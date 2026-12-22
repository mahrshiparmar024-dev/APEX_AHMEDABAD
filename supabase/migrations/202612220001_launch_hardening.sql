-- All privileged mutations go through authenticated server handlers using service_role.
-- Do not grant browser roles table writes: RLS alone cannot validate whole rosters,
-- credential verification flags, bracket transitions, or registration deadlines.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON
  public.profiles, public.teams, public.players, public.matches, public.match_proofs,
  public.disputes, public.room_credentials, public.support_tickets, public.rate_limits,
  public.tournaments, public.games, public.colleges, public.tournament_settings,
  public.announcements, public.audit_log FROM anon, authenticated;

REVOKE ALL ON FUNCTION public.advance_match_winner(uuid,uuid,int,int,jsonb,public.match_status,uuid,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.process_checkin_cutoffs() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.consume_rate_limit(text,int,int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.advance_match_winner(uuid,uuid,int,int,jsonb,public.match_status,uuid,text),
  public.process_checkin_cutoffs(), public.consume_rate_limit(text,int,int) TO service_role;
ALTER FUNCTION public.advance_match_winner(uuid,uuid,int,int,jsonb,public.match_status,uuid,text) SET search_path = public;
ALTER FUNCTION public.process_checkin_cutoffs() SET search_path = public;
ALTER FUNCTION public.consume_rate_limit(text,int,int) SET search_path = public;
ALTER FUNCTION public.auth_role() SET search_path = public;
ALTER FUNCTION public.auth_college_id() SET search_path = public;
ALTER FUNCTION public.is_super_admin() SET search_path = public;
ALTER FUNCTION public.prevent_audit_mutation() SET search_path = public;

-- SELECT * on a public team must not reveal internal notes or captain identity.
REVOKE SELECT ON public.teams FROM anon, authenticated;
GRANT SELECT (id,college_id,game_id,name,tag,status,seed,created_at) ON public.teams TO anon, authenticated;
DROP POLICY IF EXISTS "Update own safe profile" ON public.profiles;
-- Profile mutation, including clearing must_change_password, is server-only.

CREATE OR REPLACE FUNCTION public.can_upload_match_proof(p_match_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM matches m LEFT JOIN teams a ON a.id=m.team_a_id LEFT JOIN teams b ON b.id=m.team_b_id
    WHERE m.id::text=p_match_id AND (is_super_admin() OR (auth_role()='referee' AND m.referee_id=auth.uid())
      OR a.captain_id=auth.uid() OR b.captain_id=auth.uid()));
$$;
REVOKE ALL ON FUNCTION public.can_upload_match_proof(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_upload_match_proof(text) TO authenticated;
DROP POLICY IF EXISTS "Authenticated upload match proofs" ON storage.objects;
CREATE POLICY "Authenticated upload match proofs" ON storage.objects FOR INSERT WITH CHECK (
  bucket_id='match-proofs' AND auth.uid() IS NOT NULL AND public.can_upload_match_proof((storage.foldername(name))[1])
);

-- Scope ID access to the actual document reference, rather than all documents
-- uploaded by a captain who happens to also have a team at this college.
DROP POLICY IF EXISTS "Read player IDs scoped" ON storage.objects;
CREATE POLICY "Read player IDs scoped" ON storage.objects FOR SELECT USING (
  bucket_id = 'player-ids' AND (
    (storage.foldername(name))[1] = auth.uid()::text OR public.is_super_admin() OR
    (public.auth_role() = 'college_coordinator' AND EXISTS (
      SELECT 1 FROM public.players p JOIN public.teams t ON t.id = p.team_id
      WHERE t.college_id = public.auth_college_id()
        AND p.id_doc_url = '/api/uploads/player-ids/' || storage.objects.name
    ))
  )
);

-- Realtime serializes whole rows. The UI polls the projected public endpoint.
ALTER PUBLICATION supabase_realtime DROP TABLE teams, matches, announcements, match_proofs, disputes;

CREATE OR REPLACE FUNCTION public.validate_match_integrity() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.score_a < 0 OR NEW.score_b < 0 OR NEW.score_a > 10000 OR NEW.score_b > 10000 THEN
    RAISE EXCEPTION 'Invalid scores';
  END IF;
  IF NEW.team_a_id IS NOT NULL AND NEW.team_a_id = NEW.team_b_id THEN
    RAISE EXCEPTION 'A team cannot play itself';
  END IF;
  IF NEW.winner_id IS NOT NULL AND
    NEW.winner_id IS DISTINCT FROM NEW.team_a_id AND NEW.winner_id IS DISTINCT FROM NEW.team_b_id THEN
    RAISE EXCEPTION 'Winner must be a participant';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.winner_id IS DISTINCT FROM NEW.winner_id AND EXISTS (
    SELECT 1 FROM matches m WHERE m.id IN (OLD.next_match_id, OLD.loser_next_match_id)
      AND (m.status NOT IN ('scheduled') OR m.team_a_checked_in_at IS NOT NULL OR m.team_b_checked_in_at IS NOT NULL)
  ) THEN RAISE EXCEPTION 'Downstream match has started; result correction is locked'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER match_integrity BEFORE INSERT OR UPDATE ON public.matches
FOR EACH ROW EXECUTE FUNCTION public.validate_match_integrity();

CREATE OR REPLACE FUNCTION public.save_registration(p_actor_id uuid, p_body jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_game games%ROWTYPE; v_team teams%ROWTYPE; v_college colleges%ROWTYPE;
  v_player jsonb; v_team_id uuid; v_final boolean := COALESCE((p_body->>'submitFinal')::boolean, false);
  v_players jsonb := p_body->'players'; v_saved_players jsonb;
BEGIN
  -- Serialize registrations competing for the same college/game slot.
  PERFORM pg_advisory_xact_lock(hashtextextended((p_body->>'gameId') || ':' || (p_body->>'collegeId'), 0));
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_actor_id AND NOT must_change_password) THEN
    RAISE EXCEPTION 'Captain session required';
  END IF;
  SELECT * INTO v_game FROM games WHERE id = (p_body->>'gameId')::uuid AND is_active;
  IF NOT FOUND THEN RAISE EXCEPTION 'Inactive or unknown game'; END IF;
  SELECT * INTO v_college FROM colleges WHERE id = (p_body->>'collegeId')::uuid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown college'; END IF;
  IF NOT EXISTS (SELECT 1 FROM tournament_settings WHERE registration_deadline > now()) THEN
    RAISE EXCEPTION 'Registration is closed';
  END IF;
  IF length(btrim(p_body->>'name')) NOT BETWEEN 1 AND 80 OR jsonb_typeof(v_players) <> 'array' OR jsonb_array_length(v_players) > 20 THEN
    RAISE EXCEPTION 'Invalid registration';
  END IF;
  IF p_body->>'teamId' IS NOT NULL THEN
    SELECT * INTO v_team FROM teams WHERE id = (p_body->>'teamId')::uuid FOR UPDATE;
    IF NOT FOUND OR v_team.captain_id <> p_actor_id OR v_team.status NOT IN ('draft','pending') THEN
      RAISE EXCEPTION 'Team not editable by this captain';
    END IF;
    v_team_id := v_team.id;
  ELSE v_team_id := gen_random_uuid(); END IF;

  FOR v_player IN SELECT value FROM jsonb_array_elements(v_players) LOOP
    IF NULLIF(v_player->>'id_doc_url','') IS NOT NULL AND (
      v_player->>'id_doc_url' !~ ('^/api/uploads/player-ids/' || p_actor_id::text || '/[a-zA-Z0-9_-]+\.(jpg|png|pdf)$') OR
      NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'player-ids'
        AND name = substr(v_player->>'id_doc_url', length('/api/uploads/player-ids/') + 1))
    ) THEN RAISE EXCEPTION 'Document is not an uploaded captain document'; END IF;
    IF v_final AND (
      NULLIF(btrim(v_player->>'full_name'),'') IS NULL OR NULLIF(btrim(v_player->>'ingame_name'),'') IS NULL OR
      NULLIF(btrim(v_player->>'ingame_id'),'') IS NULL OR NULLIF(v_player->>'id_doc_url','') IS NULL OR
      COALESCE(v_player->>'email','') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR
      length(regexp_replace(COALESCE(v_player->>'phone',''), '[^0-9]', '', 'g')) NOT BETWEEN 10 AND 15
    ) THEN RAISE EXCEPTION 'Incomplete player'; END IF;
  END LOOP;
  IF v_final THEN
    IF NOT COALESCE((p_body->>'consentAccepted')::boolean,false) OR
      (SELECT count(*) FROM jsonb_array_elements(v_players) p WHERE (p->>'is_captain')::boolean) <> 1 OR
      (SELECT count(*) FROM jsonb_array_elements(v_players) p WHERE NOT (p->>'is_substitute')::boolean) <> v_game.team_size OR
      (SELECT count(*) FROM jsonb_array_elements(v_players) p WHERE (p->>'is_substitute')::boolean) > v_game.subs_allowed OR
      (SELECT count(DISTINCT lower(btrim(p->>'email'))) FROM jsonb_array_elements(v_players) p) <> jsonb_array_length(v_players) OR
      (SELECT count(DISTINCT lower(btrim(p->>'ingame_id'))) FROM jsonb_array_elements(v_players) p) <> jsonb_array_length(v_players)
    THEN RAISE EXCEPTION 'Invalid roster or consent'; END IF;
    IF EXISTS(SELECT 1 FROM players other JOIN teams ot ON ot.id=other.team_id
      JOIN jsonb_array_elements(v_players) input ON lower(btrim(other.email))=lower(btrim(input->>'email')) OR lower(btrim(other.ingame_id))=lower(btrim(input->>'ingame_id'))
      WHERE ot.id<>v_team_id AND ot.game_id=v_game.id AND ot.status IN('pending','approved','waitlisted'))
    THEN RAISE EXCEPTION 'Player is already registered in this game'; END IF;

  END IF;
  INSERT INTO teams(id,college_id,game_id,name,tag,captain_id,status,draft_step,consent_accepted,captain_email_verified,submitted_at)
  VALUES(v_team_id,v_college.id,v_game.id,upper(btrim(p_body->>'name')),COALESCE(NULLIF(upper(btrim(p_body->>'tag')),''),v_college.short_code),
    p_actor_id,CASE WHEN v_final OR v_team.status = 'pending' THEN 'pending'::team_status ELSE 'draft'::team_status END,
    LEAST(4,GREATEST(1,COALESCE((p_body->>'draftStep')::int,1))),COALESCE((p_body->>'consentAccepted')::boolean,false),true,
    CASE WHEN v_final THEN now() ELSE v_team.submitted_at END)
  ON CONFLICT(id) DO UPDATE SET college_id=excluded.college_id,game_id=excluded.game_id,name=excluded.name,tag=excluded.tag,
    status=excluded.status,draft_step=excluded.draft_step,consent_accepted=excluded.consent_accepted,
    captain_email_verified=true,submitted_at=excluded.submitted_at,updated_at=now()
  RETURNING * INTO v_team;
  DELETE FROM players WHERE team_id=v_team_id;
  INSERT INTO players(team_id,is_captain,is_substitute,full_name,ingame_name,ingame_id,phone,email,id_doc_url,verified)
  SELECT v_team_id,(p->>'is_captain')::boolean,(p->>'is_substitute')::boolean,btrim(p->>'full_name'),btrim(p->>'ingame_name'),
    btrim(p->>'ingame_id'),btrim(p->>'phone'),lower(btrim(p->>'email')),NULLIF(p->>'id_doc_url',''),false
  FROM jsonb_array_elements(v_players) p;
  SELECT COALESCE(jsonb_agg(to_jsonb(p)),'[]'::jsonb) INTO v_saved_players FROM players p WHERE team_id=v_team_id;
  IF v_final THEN
    INSERT INTO audit_log(actor_id,action,entity_type,entity_id,metadata)
    VALUES(p_actor_id,'team.submitted','team',v_team_id,'{}'::jsonb);
  END IF;
  RETURN jsonb_build_object('team',to_jsonb(v_team),'players',v_saved_players);
END;
$$;
REVOKE ALL ON FUNCTION public.save_registration(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.save_registration(uuid,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.captain_match_action(p_actor_id uuid,p_match_id uuid,p_team_id uuid,p_action text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_match matches%ROWTYPE; v_minutes int; v_side_a boolean;
BEGIN
  SELECT * INTO v_match FROM matches WHERE id=p_match_id FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM teams t JOIN profiles p ON p.id=t.captain_id
    WHERE t.id=p_team_id AND t.captain_id=p_actor_id AND t.status='approved' AND NOT p.must_change_password) OR
    (p_team_id IS DISTINCT FROM v_match.team_a_id AND p_team_id IS DISTINCT FROM v_match.team_b_id)
  THEN RAISE EXCEPTION 'Participant captain required'; END IF;
  v_side_a := p_team_id=v_match.team_a_id;
  IF p_action='check_in' THEN
    SELECT checkin_minutes INTO v_minutes FROM tournaments WHERE id=v_match.tournament_id;
    IF v_match.status NOT IN ('scheduled','check_in') OR v_match.scheduled_at IS NULL OR
      now() < v_match.scheduled_at-make_interval(mins=>v_minutes) OR now() >= v_match.scheduled_at
    THEN RAISE EXCEPTION 'Check-in window closed'; END IF;
    IF v_side_a THEN v_match.team_a_checked_in_at:=COALESCE(v_match.team_a_checked_in_at,now());
    ELSE v_match.team_b_checked_in_at:=COALESCE(v_match.team_b_checked_in_at,now()); END IF;
    UPDATE matches SET team_a_checked_in_at=v_match.team_a_checked_in_at,team_b_checked_in_at=v_match.team_b_checked_in_at,
      status=CASE WHEN v_match.team_a_checked_in_at IS NOT NULL AND v_match.team_b_checked_in_at IS NOT NULL THEN 'live'::match_status ELSE 'check_in'::match_status END,
      updated_at=now() WHERE id=p_match_id;
  ELSIF p_action='confirm_result' THEN
    IF v_match.status <> 'awaiting_confirmation' OR v_match.winner_id IS NULL THEN RAISE EXCEPTION 'No result awaiting confirmation'; END IF;
    IF v_side_a THEN v_match.team_a_confirmed:=true; ELSE v_match.team_b_confirmed:=true; END IF;
    UPDATE matches SET team_a_confirmed=v_match.team_a_confirmed,team_b_confirmed=v_match.team_b_confirmed,updated_at=now() WHERE id=p_match_id;
    IF v_match.team_a_confirmed AND v_match.team_b_confirmed THEN
      PERFORM advance_match_winner(p_match_id,v_match.winner_id,v_match.score_a,v_match.score_b,v_match.map_scores,'completed',p_actor_id,'Confirmed by both captains');
    END IF;
  ELSE RAISE EXCEPTION 'Unsupported action'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.captain_match_action(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.captain_match_action(uuid,uuid,uuid,text) TO service_role;
