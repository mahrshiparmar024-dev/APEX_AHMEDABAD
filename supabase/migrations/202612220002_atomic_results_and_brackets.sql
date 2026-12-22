-- Results and bracket replacement share row locks with captain confirmations.
CREATE OR REPLACE FUNCTION public.submit_match_result(p_actor_id uuid,p_body jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m matches%ROWTYPE; p profiles%ROWTYPE; a int := (p_body->>'scoreA')::int;
  b int := (p_body->>'scoreB')::int; w uuid; proof text := p_body->>'proofImageUrl';
BEGIN
  SELECT * INTO p FROM profiles WHERE id=p_actor_id AND NOT must_change_password;
  SELECT * INTO m FROM matches WHERE id=(p_body->>'matchId')::uuid FOR UPDATE;
  IF m.id IS NULL OR p.id IS NULL OR NOT (p.role='super_admin' OR (p.role='referee' AND m.referee_id=p.id)) THEN
    RAISE EXCEPTION 'Assigned official required';
  END IF;
  IF m.status IN ('completed','forfeit','disputed') THEN RAISE EXCEPTION 'Result is locked'; END IF;
  w := COALESCE((p_body->>'winnerId')::uuid,CASE WHEN a>b THEN m.team_a_id WHEN b>a THEN m.team_b_id END);
  IF m.team_a_id IS NULL OR m.team_b_id IS NULL OR a=b OR a<0 OR b<0 OR a>10000 OR b>10000 OR
    w IS DISTINCT FROM (CASE WHEN a>b THEN m.team_a_id ELSE m.team_b_id END)
  THEN RAISE EXCEPTION 'Invalid result'; END IF;
  IF NULLIF(proof,'') IS NOT NULL THEN
    IF proof !~ ('^/api/uploads/match-proofs/' || m.id::text || '/[a-zA-Z0-9_-]+\.(jpg|png)$') OR
      NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='match-proofs' AND name=substr(proof,length('/api/uploads/match-proofs/')+1))
    THEN RAISE EXCEPTION 'Unknown match proof'; END IF;
    INSERT INTO match_proofs(match_id,uploaded_by,image_url,notes) VALUES(m.id,p.id,proof,p_body->>'proofNotes');
  END IF;
  UPDATE matches SET score_a=a,score_b=b,winner_id=w,map_scores=COALESCE(p_body->'mapScores','[]'::jsonb),
    status='awaiting_confirmation',team_a_confirmed=false,team_b_confirmed=false,updated_at=now() WHERE id=m.id;
  IF COALESCE((p_body->>'finalize')::boolean,false) THEN
    PERFORM advance_match_winner(m.id,w,a,b,COALESCE(p_body->'mapScores','[]'::jsonb),'completed',p.id,'Result finalized by official');
  ELSE
    INSERT INTO audit_log(actor_id,actor_role,action,entity_type,entity_id,metadata)
    VALUES(p.id,p.role,'results.submitted_for_confirmation','match',m.id,jsonb_build_object('scoreA',a,'scoreB',b));
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_match_result(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.submit_match_result(uuid,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.replace_tournament_bracket(p_actor_id uuid,p_tournament_id uuid,p_matches jsonb,p_seeds jsonb,p_reason text,p_method seeding_method DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t tournaments%ROWTYPE; row jsonb;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM profiles WHERE id=p_actor_id AND role='super_admin' AND NOT must_change_password) THEN RAISE EXCEPTION 'Super admin required'; END IF;
  SELECT * INTO t FROM tournaments WHERE id=p_tournament_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Tournament missing'; END IF;
  PERFORM 1 FROM matches WHERE tournament_id=t.id ORDER BY id FOR UPDATE;
  IF EXISTS(SELECT 1 FROM matches WHERE tournament_id=t.id AND
    (status IN ('check_in','live','awaiting_confirmation','disputed','forfeit') OR
      team_a_checked_in_at IS NOT NULL OR team_b_checked_in_at IS NOT NULL OR
      (status='completed' AND team_a_id IS NOT NULL AND team_b_id IS NOT NULL)))
  THEN RAISE EXCEPTION 'Bracket is locked after play starts'; END IF;
  IF jsonb_array_length(p_matches)=0 OR jsonb_array_length(p_seeds)<2 OR jsonb_array_length(p_seeds)>t.team_cap THEN RAISE EXCEPTION 'Invalid bracket size'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_matches) x WHERE (x->>'tournament_id')::uuid IS DISTINCT FROM t.id) THEN RAISE EXCEPTION 'Tournament mismatch'; END IF;
  FOR row IN SELECT value FROM jsonb_array_elements(p_seeds) LOOP
    UPDATE teams SET seed=(row->>'seed')::int WHERE id=(row->>'id')::uuid AND game_id=t.game_id AND status='approved';
    IF NOT FOUND THEN RAISE EXCEPTION 'Ineligible bracket team'; END IF;
  END LOOP;
  DELETE FROM matches WHERE tournament_id=t.id;
  INSERT INTO matches SELECT * FROM jsonb_populate_recordset(NULL::matches,p_matches);
  UPDATE tournaments SET status='active',seeding_method=COALESCE(p_method,seeding_method) WHERE id=t.id;
  INSERT INTO audit_log(actor_id,actor_role,action,entity_type,entity_id,reason,metadata)
    VALUES(p_actor_id,'super_admin','bracket.replaced','tournament',t.id,p_reason,jsonb_build_object('matches',jsonb_array_length(p_matches)));
END;
$$;
REVOKE ALL ON FUNCTION public.replace_tournament_bracket(uuid,uuid,jsonb,jsonb,text,seeding_method) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.replace_tournament_bracket(uuid,uuid,jsonb,jsonb,text,seeding_method) TO service_role;

CREATE OR REPLACE FUNCTION public.dispute_action(p_actor_id uuid,p_body jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p profiles%ROWTYPE; m matches%ROWTYPE; d disputes%ROWTYPE; team teams%ROWTYPE;
  act text := p_body->>'action'; resolution dispute_status; w uuid; a int; b int;
BEGIN
  SELECT * INTO p FROM profiles WHERE id=p_actor_id AND NOT must_change_password;
  IF NOT FOUND THEN RAISE EXCEPTION 'Session required'; END IF;
  IF act IN ('raise','counter') THEN
    SELECT * INTO m FROM matches WHERE id=(p_body->>'matchId')::uuid FOR UPDATE;
    SELECT * INTO team FROM teams WHERE id=(p_body->>'teamId')::uuid AND captain_id=p.id;
    IF m.id IS NULL OR team.id IS NULL OR (team.id IS DISTINCT FROM m.team_a_id AND team.id IS DISTINCT FROM m.team_b_id) THEN RAISE EXCEPTION 'Participant required'; END IF;
    IF EXISTS(SELECT 1 FROM jsonb_array_elements_text(COALESCE(p_body->'evidenceUrls','[]'::jsonb)) url WHERE url NOT LIKE '/api/uploads/match-proofs/' || m.id::text || '/%') THEN RAISE EXCEPTION 'Evidence must belong to this match'; END IF;
    IF NULLIF(btrim(p_body->>'text'),'') IS NULL THEN RAISE EXCEPTION 'Reason required'; END IF;
    SELECT * INTO d FROM disputes WHERE match_id=m.id AND status='open' FOR UPDATE;
    IF act='raise' THEN
      IF d.id IS NOT NULL OR m.status NOT IN ('awaiting_confirmation','completed') THEN RAISE EXCEPTION 'Dispute unavailable'; END IF;
      IF EXISTS(SELECT 1 FROM matches WHERE id IN(m.next_match_id,m.loser_next_match_id) AND status<>'scheduled') THEN RAISE EXCEPTION 'Downstream play started'; END IF;
      INSERT INTO disputes(match_id,raised_by_team_id,raised_by_user_id,reason,evidence_urls)
      VALUES(m.id,team.id,p.id,btrim(p_body->>'text'),COALESCE(p_body->'evidenceUrls','[]'::jsonb)) RETURNING * INTO d;
      UPDATE matches SET status='disputed',updated_at=now() WHERE id=m.id;
    ELSE
      IF d.id IS NULL OR d.raised_by_team_id=team.id THEN RAISE EXCEPTION 'Only opposing captain may counter an open dispute'; END IF;
      UPDATE disputes SET counter_claim=btrim(p_body->>'text'),counter_evidence_urls=COALESCE(p_body->'evidenceUrls','[]'::jsonb) WHERE id=d.id RETURNING * INTO d;
    END IF;
  ELSIF act='resolve' THEN
    IF p.role<>'super_admin' THEN RAISE EXCEPTION 'Super admin required'; END IF;
    -- Lock match before dispute to match the ordering of raise/counter.
    SELECT * INTO d FROM disputes WHERE id=(p_body->>'disputeId')::uuid;
    SELECT * INTO m FROM matches WHERE id=d.match_id FOR UPDATE;
    SELECT * INTO d FROM disputes WHERE id=d.id FOR UPDATE;
    IF d.id IS NULL OR d.status<>'open' THEN RAISE EXCEPTION 'Open dispute required'; END IF;
    resolution := (p_body->>'resolution')::dispute_status;
    IF resolution='upheld' THEN
      IF m.winner_id IS NULL THEN RAISE EXCEPTION 'Result missing'; END IF;
      PERFORM advance_match_winner(m.id,m.winner_id,m.score_a,m.score_b,m.map_scores,'completed',p.id,p_body->>'resolutionNotes');
    ELSIF resolution='overridden' THEN
      a:=(p_body->>'scoreA')::int; b:=(p_body->>'scoreB')::int; w:=(p_body->>'winnerId')::uuid;
      IF a IS NULL OR b IS NULL OR a=b OR w IS DISTINCT FROM (CASE WHEN a>b THEN m.team_a_id ELSE m.team_b_id END) THEN RAISE EXCEPTION 'Invalid result'; END IF;
      PERFORM advance_match_winner(m.id,w,a,b,'[]','completed',p.id,p_body->>'resolutionNotes');
    ELSIF resolution='replay_ordered' THEN
      UPDATE matches SET winner_id=null,score_a=0,score_b=0,map_scores='[]',status='scheduled',team_a_confirmed=false,team_b_confirmed=false,
        team_a_checked_in_at=null,team_b_checked_in_at=null,updated_at=now() WHERE id=m.id;
      -- Clear both winner and loser destinations, including an unused GF reset.
      UPDATE matches SET team_a_id=CASE WHEN id=m.next_match_id AND m.next_match_slot='a' OR id=m.loser_next_match_id AND m.loser_next_match_slot='a' THEN null ELSE team_a_id END,
        team_b_id=CASE WHEN id=m.next_match_id AND m.next_match_slot='b' OR id=m.loser_next_match_id AND m.loser_next_match_slot='b' THEN null ELSE team_b_id END,
        updated_at=now() WHERE id IN(m.next_match_id,m.loser_next_match_id);
    ELSE RAISE EXCEPTION 'Invalid resolution'; END IF;
    UPDATE disputes SET status=resolution,resolution_notes=p_body->>'resolutionNotes',resolved_by=p.id,resolved_at=now() WHERE id=d.id RETURNING * INTO d;
  ELSE RAISE EXCEPTION 'Unsupported action'; END IF;
  INSERT INTO audit_log(actor_id,actor_role,action,entity_type,entity_id,reason,metadata)
    VALUES(p.id,p.role,'dispute.'||act,'dispute',d.id,COALESCE(p_body->>'text',p_body->>'resolutionNotes'),'{}');
  RETURN jsonb_build_object('ok',true,'dispute',to_jsonb(d));
END;
$$;
REVOKE ALL ON FUNCTION public.dispute_action(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.dispute_action(uuid,jsonb) TO service_role;
