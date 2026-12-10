-- ============================================================================
-- APEX AHMEDABAD '26 — INITIAL DATABASE SCHEMA
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Enums
CREATE TYPE user_role AS ENUM ('captain', 'referee', 'college_coordinator', 'super_admin');
CREATE TYPE team_status AS ENUM ('draft', 'pending', 'approved', 'waitlisted', 'rejected', 'disqualified');
CREATE TYPE tournament_format AS ENUM ('single_elimination', 'double_elimination', 'round_robin');
CREATE TYPE tournament_status AS ENUM ('draft', 'registration_open', 'active', 'completed');
CREATE TYPE seeding_method AS ENUM ('random', 'manual', 'registration_time');
CREATE TYPE match_status AS ENUM ('scheduled', 'check_in', 'live', 'awaiting_confirmation', 'completed', 'disputed', 'forfeit');
CREATE TYPE bracket_side AS ENUM ('winners', 'losers', 'grand_final', 'round_robin');
CREATE TYPE dispute_status AS ENUM ('open', 'upheld', 'overridden', 'replay_ordered');
CREATE TYPE announcement_scope AS ENUM ('all', 'game', 'college', 'match');
CREATE TYPE ticket_status AS ENUM ('open', 'in_progress', 'resolved');

-- 2. Tournament Settings (single row config)
CREATE TABLE tournament_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  organizer text NOT NULL,
  mode text NOT NULL,
  venue text,
  dates_label text NOT NULL,
  entry_fee_label text NOT NULL,
  prize_pool_total text NOT NULL,
  prize_breakdown jsonb NOT NULL DEFAULT '[]'::jsonb,
  registration_deadline timestamptz NOT NULL,
  event_start_at timestamptz NOT NULL,
  rules_markdown text NOT NULL,
  rules_pdf_url text,
  schedule_phases jsonb NOT NULL DEFAULT '[]'::jsonb,
  faqs jsonb NOT NULL DEFAULT '[]'::jsonb,
  sponsors jsonb NOT NULL DEFAULT '[]'::jsonb,
  contact_email text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Colleges (9 Ahmedabad colleges)
CREATE TABLE colleges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  short_code text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  is_host boolean NOT NULL DEFAULT false,
  logo_svg_or_url text,
  city text NOT NULL DEFAULT 'Ahmedabad',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Profiles (1:1 with auth.users)
CREATE TABLE profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text,
  role user_role NOT NULL DEFAULT 'captain',
  college_id uuid REFERENCES colleges(id),
  must_change_password boolean NOT NULL DEFAULT false,
  last_active_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Games
CREATE TABLE games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  team_size int NOT NULL CHECK (team_size > 0),
  subs_allowed int NOT NULL DEFAULT 1 CHECK (subs_allowed >= 0),
  format_summary text NOT NULL,
  prize_pool text NOT NULL,
  rules_summary text,
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true
);

-- 6. Teams
CREATE TABLE teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  college_id uuid NOT NULL REFERENCES colleges(id),
  game_id uuid NOT NULL REFERENCES games(id),
  name text NOT NULL,
  tag text,
  captain_id uuid NOT NULL REFERENCES profiles(id),
  status team_status NOT NULL DEFAULT 'draft',
  reject_reason text,
  admin_notes text,
  seed int,
  draft_step int NOT NULL DEFAULT 1,
  consent_accepted boolean NOT NULL DEFAULT false,
  captain_email_verified boolean NOT NULL DEFAULT false,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX teams_unique_name_per_game_idx
  ON teams (lower(name), game_id)
  WHERE status <> 'rejected';

CREATE UNIQUE INDEX teams_one_active_per_college_game_idx
  ON teams (college_id, game_id)
  WHERE status IN ('pending', 'approved', 'waitlisted');

-- 7. Players
CREATE TABLE players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  is_captain boolean NOT NULL DEFAULT false,
  is_substitute boolean NOT NULL DEFAULT false,
  full_name text NOT NULL,
  ingame_name text NOT NULL,
  ingame_id text NOT NULL,
  phone text NOT NULL,
  email text NOT NULL,
  id_doc_url text,
  verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX players_ingame_id_idx ON players (lower(ingame_id));
CREATE INDEX players_email_idx ON players (lower(email));

-- 8. Tournaments
CREATE TABLE tournaments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL REFERENCES games(id),
  name text NOT NULL,
  format tournament_format NOT NULL,
  best_of int NOT NULL DEFAULT 1 CHECK (best_of IN (1, 3, 5)),
  team_cap int NOT NULL DEFAULT 16 CHECK (team_cap >= 2),
  seeding_method seeding_method NOT NULL DEFAULT 'registration_time',
  checkin_minutes int NOT NULL DEFAULT 15 CHECK (checkin_minutes >= 5),
  status tournament_status NOT NULL DEFAULT 'draft',
  starts_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 9. Matches
CREATE TABLE matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_code text NOT NULL UNIQUE,
  tournament_id uuid NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  bracket_side bracket_side NOT NULL DEFAULT 'winners',
  round int NOT NULL,
  position int NOT NULL,
  team_a_id uuid REFERENCES teams(id),
  team_b_id uuid REFERENCES teams(id),
  score_a int NOT NULL DEFAULT 0,
  score_b int NOT NULL DEFAULT 0,
  map_scores jsonb NOT NULL DEFAULT '[]'::jsonb,
  winner_id uuid REFERENCES teams(id),
  status match_status NOT NULL DEFAULT 'scheduled',
  scheduled_at timestamptz,
  venue_label text,
  referee_id uuid REFERENCES profiles(id),
  team_a_checked_in_at timestamptz,
  team_b_checked_in_at timestamptz,
  team_a_confirmed boolean NOT NULL DEFAULT false,
  team_b_confirmed boolean NOT NULL DEFAULT false,
  next_match_id uuid REFERENCES matches(id) ON DELETE SET NULL,
  next_match_slot text CHECK (next_match_slot IN ('a', 'b')),
  loser_next_match_id uuid REFERENCES matches(id) ON DELETE SET NULL,
  loser_next_match_slot text CHECK (loser_next_match_slot IN ('a', 'b')),
  override_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX matches_tournament_round_idx ON matches (tournament_id, bracket_side, round, position);

-- 10. Match Proofs
CREATE TABLE match_proofs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  uploaded_by uuid NOT NULL REFERENCES profiles(id),
  image_url text NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 11. Disputes
CREATE TABLE disputes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  raised_by_team_id uuid NOT NULL REFERENCES teams(id),
  raised_by_user_id uuid NOT NULL REFERENCES profiles(id),
  reason text NOT NULL,
  evidence_urls jsonb NOT NULL DEFAULT '[]'::jsonb,
  counter_claim text,
  counter_evidence_urls jsonb NOT NULL DEFAULT '[]'::jsonb,
  status dispute_status NOT NULL DEFAULT 'open',
  resolution_notes text,
  resolved_by uuid REFERENCES profiles(id),
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 12. Room Credentials (encrypted at rest)
CREATE TABLE room_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL UNIQUE REFERENCES matches(id) ON DELETE CASCADE,
  room_id_enc text NOT NULL,
  password_enc text NOT NULL,
  release_at timestamptz NOT NULL,
  created_by uuid REFERENCES profiles(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 13. Announcements
CREATE TABLE announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL,
  is_pinned boolean NOT NULL DEFAULT false,
  scope announcement_scope NOT NULL DEFAULT 'all',
  target_game_id uuid REFERENCES games(id),
  target_college_id uuid REFERENCES colleges(id),
  target_match_id uuid REFERENCES matches(id),
  send_email boolean NOT NULL DEFAULT false,
  whatsapp_status text NOT NULL DEFAULT 'placeholder_skipped',
  author_id uuid REFERENCES profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 14. Audit Log (append-only)
CREATE TABLE audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES profiles(id),
  actor_role user_role,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  reason text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION prevent_audit_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is immutable and append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_log_immutable
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_mutation();

-- 15. Support Tickets
CREATE TABLE support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  college_id uuid REFERENCES colleges(id),
  subject text NOT NULL,
  message text NOT NULL,
  status ticket_status NOT NULL DEFAULT 'open',
  admin_reply text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 16. Rate Limits (service-role only)
CREATE TABLE rate_limits (
  key text PRIMARY KEY,
  attempts int NOT NULL DEFAULT 1,
  window_reset_at timestamptz NOT NULL
);

-- ============================================================================
-- ATOMIC BRACKET ADVANCEMENT & CHECK-IN CUTOFF FUNCTIONS
-- ============================================================================

CREATE OR REPLACE FUNCTION advance_match_winner(
  p_match_id uuid,
  p_winner_id uuid,
  p_score_a int,
  p_score_b int,
  p_map_scores jsonb,
  p_status match_status,
  p_actor_id uuid,
  p_reason text DEFAULT NULL
) RETURNS void AS $$
DECLARE
  v_match matches%ROWTYPE;
  v_loser_id uuid;
BEGIN
  SELECT * INTO v_match FROM matches WHERE id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match % not found', p_match_id;
  END IF;

  IF p_winner_id IS NOT NULL AND p_winner_id <> v_match.team_a_id AND p_winner_id <> v_match.team_b_id THEN
    RAISE EXCEPTION 'Winner % is not a participant in match %', p_winner_id, p_match_id;
  END IF;

  IF p_winner_id IS NOT NULL THEN
    IF p_winner_id = v_match.team_a_id THEN
      v_loser_id := v_match.team_b_id;
    ELSE
      v_loser_id := v_match.team_a_id;
    END IF;
  END IF;

  UPDATE matches
  SET score_a = p_score_a,
      score_b = p_score_b,
      map_scores = COALESCE(p_map_scores, map_scores),
      winner_id = p_winner_id,
      status = p_status,
      override_reason = COALESCE(p_reason, override_reason),
      updated_at = now()
  WHERE id = p_match_id;

  IF p_winner_id IS NOT NULL AND v_match.next_match_id IS NOT NULL THEN
    IF v_match.next_match_slot = 'a' THEN
      UPDATE matches SET team_a_id = p_winner_id, updated_at = now() WHERE id = v_match.next_match_id;
    ELSIF v_match.next_match_slot = 'b' THEN
      UPDATE matches SET team_b_id = p_winner_id, updated_at = now() WHERE id = v_match.next_match_id;
    END IF;
  END IF;

  IF v_loser_id IS NOT NULL AND v_match.loser_next_match_id IS NOT NULL THEN
    IF v_match.loser_next_match_slot = 'a' THEN
      UPDATE matches SET team_a_id = v_loser_id, updated_at = now() WHERE id = v_match.loser_next_match_id;
    ELSIF v_match.loser_next_match_slot = 'b' THEN
      UPDATE matches SET team_b_id = v_loser_id, updated_at = now() WHERE id = v_match.loser_next_match_id;
    END IF;
  END IF;

  INSERT INTO audit_log (actor_id, action, entity_type, entity_id, reason, metadata)
  VALUES (
    p_actor_id,
    'match.advance_winner',
    'match',
    p_match_id,
    p_reason,
    jsonb_build_object('winner_id', p_winner_id, 'score_a', p_score_a, 'score_b', p_score_b, 'status', p_status)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION process_checkin_cutoffs()
RETURNS int AS $$
DECLARE
  v_row matches%ROWTYPE;
  v_count int := 0;
BEGIN
  FOR v_row IN
    SELECT * FROM matches
    WHERE status IN ('scheduled', 'check_in')
      AND scheduled_at IS NOT NULL
      AND scheduled_at <= now()
      AND team_a_id IS NOT NULL
      AND team_b_id IS NOT NULL
      AND (team_a_checked_in_at IS NULL OR team_b_checked_in_at IS NULL)
    FOR UPDATE
  LOOP
    IF v_row.team_a_checked_in_at IS NOT NULL AND v_row.team_b_checked_in_at IS NULL THEN
      PERFORM advance_match_winner(v_row.id, v_row.team_a_id, 1, 0, '[]'::jsonb, 'forfeit', NULL, 'Auto-forfeit: Team B missed check-in cutoff');
      v_count := v_count + 1;
    ELSIF v_row.team_b_checked_in_at IS NOT NULL AND v_row.team_a_checked_in_at IS NULL THEN
      PERFORM advance_match_winner(v_row.id, v_row.team_b_id, 0, 1, '[]'::jsonb, 'forfeit', NULL, 'Auto-forfeit: Team A missed check-in cutoff');
      v_count := v_count + 1;
    ELSE
      UPDATE matches
      SET status = 'forfeit',
          override_reason = 'Double forfeit: neither team checked in before cutoff',
          updated_at = now()
      WHERE id = v_row.id;
      v_count := v_count + 1;
    END IF;
  END LOOP;
  RETURN v_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Enable Realtime on live public tables
ALTER PUBLICATION supabase_realtime ADD TABLE matches, teams, announcements, match_proofs, disputes;

-- Storage Buckets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('player-ids', 'player-ids', false, 5242880, ARRAY['image/jpeg', 'image/png', 'application/pdf']),
  ('match-proofs', 'match-proofs', true, 5242880, ARRAY['image/jpeg', 'image/png'])
ON CONFLICT (id) DO NOTHING;
