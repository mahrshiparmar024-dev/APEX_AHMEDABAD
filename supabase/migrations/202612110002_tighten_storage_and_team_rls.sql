-- ============================================================================
-- STORAGE & TEAM RLS TIGHTENING MIGRATION
-- 1. Scope college_coordinator reads on player-ids bucket to their own college
-- 2. Restrict match-proofs uploads to super_admin, assigned referee, or match captains
-- 3. Scope college_coordinator reads on non-approved teams to their own college
-- ============================================================================

DROP POLICY IF EXISTS "Read player IDs scoped" ON storage.objects;
CREATE POLICY "Read player IDs scoped" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'player-ids'
    AND (
      (storage.foldername(storage.objects.name))[1] = auth.uid()::text
      OR is_super_admin()
      OR (
        auth_role() = 'college_coordinator'
        AND auth_college_id() IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM teams t
          WHERE t.captain_id::text = (storage.foldername(storage.objects.name))[1]
            AND t.college_id = auth_college_id()
        )
      )
    )
  );

DROP POLICY IF EXISTS "Authenticated upload match proofs" ON storage.objects;
CREATE POLICY "Authenticated upload match proofs" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'match-proofs'
    AND auth.uid() IS NOT NULL
    AND (
      is_super_admin()
      OR EXISTS (
        SELECT 1 FROM matches m
        LEFT JOIN teams ta ON ta.id = m.team_a_id
        LEFT JOIN teams tb ON tb.id = m.team_b_id
        WHERE m.id::text = (storage.foldername(storage.objects.name))[1]
          AND (
            (auth_role() = 'referee' AND m.referee_id = auth.uid())
            OR ta.captain_id = auth.uid()
            OR tb.captain_id = auth.uid()
          )
      )
    )
  );

DROP POLICY IF EXISTS "Public read approved teams" ON teams;
CREATE POLICY "Public read approved teams" ON teams
  FOR SELECT USING (
    status = 'approved'
    OR captain_id = auth.uid()
    OR is_super_admin()
    OR (
      auth_role() = 'college_coordinator'
      AND auth_college_id() IS NOT NULL
      AND college_id = auth_college_id()
    )
  );
