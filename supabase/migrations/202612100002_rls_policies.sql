-- ============================================================================
-- APEX AHMEDABAD '26 — ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

CREATE OR REPLACE FUNCTION auth_role() RETURNS user_role AS $$
  SELECT role FROM profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION auth_college_id() RETURNS uuid AS $$
  SELECT college_id FROM profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION is_super_admin() RETURNS boolean AS $$
  SELECT COALESCE(auth_role() = 'super_admin', false);
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Enable RLS on every table
ALTER TABLE tournament_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE colleges ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE games ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE players ENABLE ROW LEVEL SECURITY;
ALTER TABLE tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE match_proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE room_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;

-- Public Reference Tables
CREATE POLICY "Public read tournament_settings" ON tournament_settings FOR SELECT USING (true);
CREATE POLICY "Admin manage tournament_settings" ON tournament_settings FOR ALL USING (is_super_admin());

CREATE POLICY "Public read colleges" ON colleges FOR SELECT USING (true);
CREATE POLICY "Admin manage colleges" ON colleges FOR ALL USING (is_super_admin());

CREATE POLICY "Public read games" ON games FOR SELECT USING (true);
CREATE POLICY "Admin manage games" ON games FOR ALL USING (is_super_admin());

-- Profiles
CREATE POLICY "Read own or admin profile" ON profiles
  FOR SELECT USING (
    id = auth.uid()
    OR is_super_admin()
    OR (auth_role() = 'college_coordinator' AND college_id = auth_college_id())
  );

CREATE POLICY "Update own safe profile" ON profiles
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = (SELECT p.role FROM profiles p WHERE p.id = auth.uid())
    AND college_id IS NOT DISTINCT FROM (SELECT p.college_id FROM profiles p WHERE p.id = auth.uid())
  );

CREATE POLICY "Super admin manage profiles" ON profiles
  FOR ALL USING (is_super_admin());

-- Teams
CREATE POLICY "Public read approved teams" ON teams
  FOR SELECT USING (
    status = 'approved'
    OR captain_id = auth.uid()
    OR is_super_admin()
    OR auth_role() = 'college_coordinator'
  );

CREATE POLICY "Captain insert own team" ON teams
  FOR INSERT WITH CHECK (
    captain_id = auth.uid()
    AND status IN ('draft', 'pending')
  );

CREATE POLICY "Captain update own editable team" ON teams
  FOR UPDATE USING (
    captain_id = auth.uid() AND status IN ('draft', 'pending')
  )
  WITH CHECK (
    captain_id = auth.uid() AND status IN ('draft', 'pending')
  );

CREATE POLICY "Coordinator manage own college teams" ON teams
  FOR UPDATE USING (
    auth_role() = 'college_coordinator' AND college_id = auth_college_id()
  )
  WITH CHECK (
    auth_role() = 'college_coordinator' AND college_id = auth_college_id()
  );

CREATE POLICY "Super admin manage teams" ON teams
  FOR ALL USING (is_super_admin());

-- Players (sensitive columns protected; public roster exposed via view)
CREATE POLICY "Read players scoped" ON players
  FOR SELECT USING (
    is_super_admin()
    OR EXISTS (
      SELECT 1 FROM teams t
      WHERE t.id = players.team_id
        AND (
          t.captain_id = auth.uid()
          OR (auth_role() = 'college_coordinator' AND t.college_id = auth_college_id())
        )
    )
  );

CREATE POLICY "Captain manage own draft or pending players" ON players
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM teams t
      WHERE t.id = players.team_id
        AND t.captain_id = auth.uid()
        AND t.status IN ('draft', 'pending')
    )
  );

CREATE POLICY "Coordinator update own college players" ON players
  FOR UPDATE USING (
    auth_role() = 'college_coordinator'
    AND EXISTS (
      SELECT 1 FROM teams t WHERE t.id = players.team_id AND t.college_id = auth_college_id()
    )
  );

CREATE POLICY "Super admin manage players" ON players
  FOR ALL USING (is_super_admin());

-- Public safe roster view (no phone, email, or id_doc_url)
CREATE OR REPLACE VIEW public_rosters AS
  SELECT p.id, p.team_id, p.is_captain, p.is_substitute, p.full_name, p.ingame_name, p.verified
  FROM players p
  JOIN teams t ON t.id = p.team_id
  WHERE t.status = 'approved';

GRANT SELECT ON public_rosters TO anon, authenticated;

-- Tournaments
CREATE POLICY "Public read non-draft tournaments" ON tournaments
  FOR SELECT USING (status <> 'draft' OR is_super_admin() OR auth_role() IN ('college_coordinator', 'referee'));

CREATE POLICY "Super admin manage tournaments" ON tournaments
  FOR ALL USING (is_super_admin());

-- Matches
CREATE POLICY "Public read non-draft matches" ON matches
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM tournaments tr
      WHERE tr.id = matches.tournament_id
        AND (tr.status <> 'draft' OR is_super_admin() OR auth_role() IN ('college_coordinator', 'referee'))
    )
  );

CREATE POLICY "Referee update assigned matches" ON matches
  FOR UPDATE USING (
    auth_role() = 'referee' AND referee_id = auth.uid()
  );

CREATE POLICY "Super admin manage matches" ON matches
  FOR ALL USING (is_super_admin());

-- Match Proofs
CREATE POLICY "Public read match proofs" ON match_proofs FOR SELECT USING (true);

CREATE POLICY "Participants and assigned referee insert proofs" ON match_proofs
  FOR INSERT WITH CHECK (
    uploaded_by = auth.uid()
    AND (
      is_super_admin()
      OR EXISTS (
        SELECT 1 FROM matches m
        LEFT JOIN teams ta ON ta.id = m.team_a_id
        LEFT JOIN teams tb ON tb.id = m.team_b_id
        WHERE m.id = match_proofs.match_id
          AND (m.referee_id = auth.uid() OR ta.captain_id = auth.uid() OR tb.captain_id = auth.uid())
      )
    )
  );

CREATE POLICY "Super admin manage match proofs" ON match_proofs FOR ALL USING (is_super_admin());

-- Disputes
CREATE POLICY "Scoped read disputes" ON disputes
  FOR SELECT USING (
    is_super_admin()
    OR EXISTS (
      SELECT 1 FROM matches m
      LEFT JOIN teams ta ON ta.id = m.team_a_id
      LEFT JOIN teams tb ON tb.id = m.team_b_id
      WHERE m.id = disputes.match_id
        AND (
          ta.captain_id = auth.uid()
          OR tb.captain_id = auth.uid()
          OR (auth_role() = 'referee' AND m.referee_id = auth.uid())
          OR (auth_role() = 'college_coordinator' AND (ta.college_id = auth_college_id() OR tb.college_id = auth_college_id()))
        )
    )
  );

CREATE POLICY "Captain raise dispute on own match" ON disputes
  FOR INSERT WITH CHECK (
    raised_by_user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM teams t WHERE t.id = disputes.raised_by_team_id AND t.captain_id = auth.uid()
    )
  );

CREATE POLICY "Super admin manage disputes" ON disputes FOR ALL USING (is_super_admin());

-- Room Credentials (strictly server/referee/super_admin only; captains read through timed server API)
CREATE POLICY "Referee read/write assigned match room credentials" ON room_credentials
  FOR ALL USING (
    is_super_admin()
    OR (auth_role() = 'referee' AND EXISTS (
      SELECT 1 FROM matches m WHERE m.id = room_credentials.match_id AND m.referee_id = auth.uid()
    ))
  );

-- Announcements
CREATE POLICY "Public read announcements" ON announcements
  FOR SELECT USING (
    scope IN ('all', 'game', 'college')
    OR is_super_admin()
    OR auth_role() IN ('college_coordinator', 'referee')
    OR EXISTS (
      SELECT 1 FROM matches m
      JOIN teams t ON t.id IN (m.team_a_id, m.team_b_id)
      WHERE m.id = announcements.target_match_id AND t.captain_id = auth.uid()
    )
  );

CREATE POLICY "Super admin manage announcements" ON announcements FOR ALL USING (is_super_admin());

-- Audit Log (read-only for super_admin; inserts handled by service role / SECURITY DEFINER RPCs)
CREATE POLICY "Super admin read audit_log" ON audit_log FOR SELECT USING (is_super_admin());

-- Support Tickets
CREATE POLICY "Insert support_tickets" ON support_tickets FOR INSERT WITH CHECK (true);
CREATE POLICY "Read support_tickets scoped" ON support_tickets
  FOR SELECT USING (
    is_super_admin()
    OR (auth_role() = 'college_coordinator' AND college_id = auth_college_id())
  );
CREATE POLICY "Super admin update support_tickets" ON support_tickets FOR UPDATE USING (is_super_admin());

-- Storage Bucket Policies
CREATE POLICY "Upload own team player IDs" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'player-ids'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Read player IDs scoped" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'player-ids'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR is_super_admin()
      OR auth_role() = 'college_coordinator'
    )
  );

CREATE POLICY "Read match proofs public" ON storage.objects
  FOR SELECT USING (bucket_id = 'match-proofs');

CREATE POLICY "Authenticated upload match proofs" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'match-proofs' AND auth.uid() IS NOT NULL
  );
