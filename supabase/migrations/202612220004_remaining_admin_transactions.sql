CREATE OR REPLACE FUNCTION public.swap_bracket_seeds(p_actor_id uuid,p_body jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t tournaments%ROWTYPE; a teams%ROWTYPE; b teams%ROWTYPE;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM profiles WHERE id=p_actor_id AND role='super_admin' AND NOT must_change_password) THEN RAISE EXCEPTION 'Super admin required'; END IF;
  SELECT * INTO t FROM tournaments WHERE id=(p_body->>'tournamentId')::uuid FOR UPDATE;
  PERFORM 1 FROM matches WHERE tournament_id=t.id ORDER BY id FOR UPDATE;
  IF t.id IS NULL OR EXISTS(SELECT 1 FROM matches WHERE tournament_id=t.id AND
    (status<>'scheduled' OR team_a_checked_in_at IS NOT NULL OR team_b_checked_in_at IS NOT NULL))
  THEN RAISE EXCEPTION 'Seed swaps are locked after a bye or play has advanced'; END IF;
  PERFORM 1 FROM teams WHERE id IN((p_body->>'teamAId')::uuid,(p_body->>'teamBId')::uuid) ORDER BY id FOR UPDATE;
  SELECT * INTO a FROM teams WHERE id=(p_body->>'teamAId')::uuid AND game_id=t.game_id AND status='approved';
  SELECT * INTO b FROM teams WHERE id=(p_body->>'teamBId')::uuid AND game_id=t.game_id AND status='approved';
  IF a.id IS NULL OR b.id IS NULL OR a.id=b.id OR NOT EXISTS(SELECT 1 FROM matches WHERE tournament_id=t.id AND a.id IN(team_a_id,team_b_id)) OR
    NOT EXISTS(SELECT 1 FROM matches WHERE tournament_id=t.id AND b.id IN(team_a_id,team_b_id)) THEN RAISE EXCEPTION 'Eligible tournament teams required'; END IF;
  UPDATE teams SET seed=CASE WHEN id=a.id THEN b.seed ELSE a.seed END WHERE id IN(a.id,b.id);
  UPDATE matches SET team_a_id=CASE team_a_id WHEN a.id THEN b.id WHEN b.id THEN a.id ELSE team_a_id END,
    team_b_id=CASE team_b_id WHEN a.id THEN b.id WHEN b.id THEN a.id ELSE team_b_id END,updated_at=now() WHERE tournament_id=t.id;
  INSERT INTO audit_log(actor_id,actor_role,action,entity_type,entity_id,metadata)
    VALUES(p_actor_id,'super_admin','bracket.reseed_swap','tournament',t.id,jsonb_build_object('teamAId',a.id,'teamBId',b.id));
END;
$$;
REVOKE ALL ON FUNCTION public.swap_bracket_seeds(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.swap_bracket_seeds(uuid,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.save_match_schedule(p_actor_id uuid,p_body jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m matches%ROWTYPE; referee uuid:=(p_body->>'refereeId')::uuid; scheduled timestamptz:=(p_body->>'scheduledAt')::timestamptz;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM profiles WHERE id=p_actor_id AND role='super_admin' AND NOT must_change_password) THEN RAISE EXCEPTION 'Super admin required'; END IF;
  -- One short scheduling transaction at a time prevents cross-tournament double booking.
  PERFORM pg_advisory_xact_lock(772660001);
  SELECT * INTO m FROM matches WHERE id=(p_body->>'matchId')::uuid FOR UPDATE;
  IF NOT FOUND OR m.status IN('completed','forfeit') THEN RAISE EXCEPTION 'Editable match required'; END IF;
  IF referee IS NOT NULL AND NOT EXISTS(SELECT 1 FROM profiles WHERE id=referee AND role='referee') THEN RAISE EXCEPTION 'Referee account required'; END IF;
  IF scheduled IS NOT NULL AND NOT COALESCE((p_body->>'force')::boolean,false) AND EXISTS(
    SELECT 1 FROM matches x WHERE x.id<>m.id AND x.status NOT IN('completed','forfeit')
      AND abs(extract(epoch FROM (x.scheduled_at-scheduled)))<3600
      AND ((referee IS NOT NULL AND x.referee_id=referee) OR
        m.team_a_id IN(x.team_a_id,x.team_b_id) OR m.team_b_id IN(x.team_a_id,x.team_b_id))
  ) THEN RAISE EXCEPTION 'Schedule conflict'; END IF;
  UPDATE matches SET scheduled_at=scheduled,referee_id=referee,venue_label=p_body->>'venueLabel',updated_at=now() WHERE id=m.id;
  INSERT INTO audit_log(actor_id,actor_role,action,entity_type,entity_id,reason,metadata)
    VALUES(p_actor_id,'super_admin','schedule.updated','match',m.id,CASE WHEN (p_body->>'force')::boolean THEN 'Conflict override' ELSE 'Schedule updated' END,p_body-'matchId');
END;
$$;
REVOKE ALL ON FUNCTION public.save_match_schedule(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.save_match_schedule(uuid,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.team_admin_action(p_actor_id uuid,p_body jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p profiles%ROWTYPE; t teams%ROWTYPE; player players%ROWTYPE; m matches%ROWTYPE; opponent uuid;
  act text:=p_body->>'action'; verified_value boolean:=(p_body->>'verified')::boolean;
BEGIN
  SELECT * INTO p FROM profiles WHERE id=p_actor_id AND NOT must_change_password;
  SELECT * INTO t FROM teams WHERE id=(p_body->>'teamId')::uuid FOR UPDATE;
  IF p.id IS NULL OR t.id IS NULL OR p.role NOT IN('super_admin','college_coordinator') OR
    (p.role='college_coordinator' AND (p.college_id IS NULL OR p.college_id IS DISTINCT FROM t.college_id))
  THEN RAISE EXCEPTION 'Team outside official scope'; END IF;
  IF act IN('toggle_verify','replace_player') THEN
    SELECT * INTO player FROM players WHERE id=(p_body->>'playerId')::uuid AND team_id=t.id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Player missing'; END IF;
    IF act='toggle_verify' THEN
      IF verified_value AND player.id_doc_url IS NULL THEN RAISE EXCEPTION 'Document required'; END IF;
      UPDATE players SET verified=verified_value WHERE id=player.id;
    ELSE
      UPDATE players SET full_name=p_body->>'full_name',ingame_name=p_body->>'ingame_name',ingame_id=p_body->>'ingame_id',
        phone=p_body->>'phone',email=lower(p_body->>'email'),verified=false,id_doc_url=null WHERE id=player.id;
    END IF;
  ELSIF act='verify_all_uploaded' THEN
    IF NOT EXISTS(SELECT 1 FROM players WHERE team_id=t.id) OR EXISTS(SELECT 1 FROM players WHERE team_id=t.id AND id_doc_url IS NULL)
    THEN RAISE EXCEPTION 'Complete document roster required'; END IF;
    UPDATE players SET verified=true WHERE team_id=t.id;
  ELSIF act='disqualify_team' THEN
    UPDATE teams SET status='disqualified',reject_reason=p_body->>'reason',updated_at=now() WHERE id=t.id;
    -- Resolve known opponents atomically. A future TBD opponent is resolved by
    -- normal check-in cutoffs; the disqualified captain cannot check in.
    FOR m IN SELECT * FROM matches WHERE t.id IN(team_a_id,team_b_id) AND status IN('scheduled','check_in','live','awaiting_confirmation')
      AND team_a_id IS NOT NULL AND team_b_id IS NOT NULL ORDER BY round,id FOR UPDATE LOOP
      opponent:=CASE WHEN m.team_a_id=t.id THEN m.team_b_id ELSE m.team_a_id END;
      PERFORM advance_match_winner(m.id,opponent,CASE WHEN m.team_a_id=opponent THEN 1 ELSE 0 END,
        CASE WHEN m.team_b_id=opponent THEN 1 ELSE 0 END,'[]','forfeit',p.id,p_body->>'reason');
    END LOOP;
  ELSE RAISE EXCEPTION 'Unsupported action'; END IF;
  INSERT INTO audit_log(actor_id,actor_role,action,entity_type,entity_id,reason,metadata)
    VALUES(p.id,p.role,'team.'||act,'team',t.id,p_body->>'reason','{}');
END;
$$;
REVOKE ALL ON FUNCTION public.team_admin_action(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.team_admin_action(uuid,jsonb) TO service_role;
