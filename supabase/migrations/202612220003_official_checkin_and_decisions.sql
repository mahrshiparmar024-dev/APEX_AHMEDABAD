CREATE OR REPLACE FUNCTION public.official_checkin_action(p_actor_id uuid,p_body jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p profiles%ROWTYPE; m matches%ROWTYPE; act text:=p_body->>'action';
BEGIN
  SELECT * INTO p FROM profiles WHERE id=p_actor_id AND NOT must_change_password;
  IF NOT FOUND OR p.role NOT IN ('super_admin','referee') THEN RAISE EXCEPTION 'Official required'; END IF;
  SELECT * INTO m FROM matches WHERE id=(p_body->>'matchId')::uuid FOR UPDATE;
  IF NOT FOUND OR (p.role='referee' AND m.referee_id IS DISTINCT FROM p.id) THEN RAISE EXCEPTION 'Assigned official required'; END IF;
  IF act='undo_forfeit' THEN
    IF p.role<>'super_admin' OR m.status<>'forfeit' THEN RAISE EXCEPTION 'Super admin and forfeited match required'; END IF;
    UPDATE matches SET status='scheduled',winner_id=null,score_a=0,score_b=0,map_scores='[]',
      team_a_checked_in_at=null,team_b_checked_in_at=null,team_a_confirmed=false,team_b_confirmed=false,updated_at=now() WHERE id=m.id;
    UPDATE matches SET team_a_id=CASE WHEN id=m.next_match_id AND m.next_match_slot='a' OR id=m.loser_next_match_id AND m.loser_next_match_slot='a' THEN null ELSE team_a_id END,
      team_b_id=CASE WHEN id=m.next_match_id AND m.next_match_slot='b' OR id=m.loser_next_match_id AND m.loser_next_match_slot='b' THEN null ELSE team_b_id END,
      updated_at=now() WHERE id IN(m.next_match_id,m.loser_next_match_id);
  ELSIF act IN ('open_window','manual_checkin') THEN
    IF m.status NOT IN ('scheduled','check_in') THEN RAISE EXCEPTION 'Check-in state is locked'; END IF;
    IF act='manual_checkin' THEN
      IF p_body->>'side'='a' AND m.team_a_id IS NOT NULL THEN m.team_a_checked_in_at:=COALESCE(m.team_a_checked_in_at,now());
      ELSIF p_body->>'side'='b' AND m.team_b_id IS NOT NULL THEN m.team_b_checked_in_at:=COALESCE(m.team_b_checked_in_at,now());
      ELSE RAISE EXCEPTION 'Participant side required'; END IF;
    END IF;
    UPDATE matches SET team_a_checked_in_at=m.team_a_checked_in_at,team_b_checked_in_at=m.team_b_checked_in_at,
      status=CASE WHEN m.team_a_checked_in_at IS NOT NULL AND m.team_b_checked_in_at IS NOT NULL THEN 'live'::match_status ELSE 'check_in'::match_status END,
      updated_at=now() WHERE id=m.id;
  ELSE RAISE EXCEPTION 'Unsupported action'; END IF;
  INSERT INTO audit_log(actor_id,actor_role,action,entity_type,entity_id,reason,metadata)
    VALUES(p.id,p.role,'checkin.'||act,'match',m.id,p_body->>'reason','{}');
END;
$$;
REVOKE ALL ON FUNCTION public.official_checkin_action(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.official_checkin_action(uuid,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.registration_decision(p_actor_id uuid,p_body jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p profiles%ROWTYPE; t teams%ROWTYPE; g games%ROWTYPE; act text:=p_body->>'action'; target uuid;
BEGIN
  SELECT * INTO p FROM profiles WHERE id=p_actor_id AND NOT must_change_password;
  IF NOT FOUND OR p.role NOT IN ('super_admin','college_coordinator') THEN RAISE EXCEPTION 'Registration official required'; END IF;
  IF act NOT IN ('approve','reject','waitlist','request_changes') THEN RAISE EXCEPTION 'Unsupported action'; END IF;
  IF act IN ('reject','request_changes') AND NULLIF(btrim(p_body->>'reason'),'') IS NULL THEN RAISE EXCEPTION 'Reason required'; END IF;
  FOR target IN SELECT value::uuid FROM jsonb_array_elements_text(p_body->'teamIds') ORDER BY value LOOP
    SELECT * INTO t FROM teams WHERE id=target FOR UPDATE;
    IF NOT FOUND OR (p.role='college_coordinator' AND (p.college_id IS NULL OR p.college_id IS DISTINCT FROM t.college_id)) THEN RAISE EXCEPTION 'Team outside official scope'; END IF;
    IF t.status IN ('draft','disqualified') THEN RAISE EXCEPTION 'Team cannot be reviewed in this state'; END IF;
    IF act='approve' THEN
      SELECT * INTO g FROM games WHERE id=t.game_id;
      IF NOT t.consent_accepted OR NOT t.captain_email_verified OR
        (SELECT count(*) FROM players WHERE team_id=t.id AND NOT is_substitute)<>g.team_size OR
        (SELECT count(*) FROM players WHERE team_id=t.id AND is_substitute)>g.subs_allowed OR
        (SELECT count(*) FROM players WHERE team_id=t.id AND is_captain)<>1 OR
        EXISTS(SELECT 1 FROM players WHERE team_id=t.id AND (NOT verified OR id_doc_url IS NULL))
      THEN RAISE EXCEPTION 'Complete verified roster and consent required'; END IF;
    END IF;
    UPDATE teams SET status=CASE act WHEN 'approve' THEN 'approved'::team_status WHEN 'reject' THEN 'rejected'::team_status WHEN 'waitlist' THEN 'waitlisted'::team_status ELSE 'pending'::team_status END,
      reject_reason=CASE WHEN act='approve' THEN null ELSE p_body->>'reason' END,
      admin_notes=CASE WHEN p_body ? 'adminNotes' THEN p_body->>'adminNotes' ELSE admin_notes END,
      reviewed_at=now(),reviewed_by=p.id,updated_at=now() WHERE id=t.id;
    INSERT INTO audit_log(actor_id,actor_role,action,entity_type,entity_id,reason,metadata)
      VALUES(p.id,p.role,'registration.'||act,'team',t.id,p_body->>'reason','{}');
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.registration_decision(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.registration_decision(uuid,jsonb) TO service_role;
