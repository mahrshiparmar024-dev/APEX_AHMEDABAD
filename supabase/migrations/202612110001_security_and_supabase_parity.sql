-- ============================================================================
-- SECURITY & SUPABASE PARITY MIGRATION
-- 1. Atomic consume_rate_limit RPC for rateLimit.ts
-- 2. Room credentials email dispatch tracking column
-- 3. Double Elimination Grand Final bracket reset in advance_match_winner
-- ============================================================================

ALTER TABLE room_credentials
  ADD COLUMN IF NOT EXISTS credentials_email_sent_at timestamptz;

CREATE OR REPLACE FUNCTION consume_rate_limit(
  p_key text,
  p_max_attempts int,
  p_window_seconds int
)
RETURNS TABLE (
  allowed boolean,
  remaining int,
  retry_after_seconds int
) AS $$
DECLARE
  v_now timestamptz := now();
  v_row rate_limits%ROWTYPE;
BEGIN
  INSERT INTO rate_limits (key, attempts, window_reset_at)
  VALUES (p_key, 1, v_now + make_interval(secs => p_window_seconds))
  ON CONFLICT (key) DO UPDATE
    SET attempts = CASE
      WHEN rate_limits.window_reset_at <= v_now THEN 1
      ELSE rate_limits.attempts + 1
    END,
    window_reset_at = CASE
      WHEN rate_limits.window_reset_at <= v_now THEN v_now + make_interval(secs => p_window_seconds)
      ELSE rate_limits.window_reset_at
    END
  RETURNING * INTO v_row;

  allowed := v_row.attempts <= p_max_attempts;
  remaining := GREATEST(0, p_max_attempts - v_row.attempts);
  retry_after_seconds := GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_row.window_reset_at - v_now)))::int);
  RETURN NEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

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

  IF v_match.bracket_side = 'grand_final' AND v_match.round = 1 AND v_match.next_match_id IS NOT NULL THEN
    IF p_winner_id = v_match.team_b_id AND v_match.team_a_id IS NOT NULL AND v_match.team_b_id IS NOT NULL THEN
      UPDATE matches
      SET team_a_id = v_match.team_a_id,
          team_b_id = v_match.team_b_id,
          status = 'scheduled',
          updated_at = now()
      WHERE id = v_match.next_match_id;
    ELSE
      UPDATE matches
      SET status = 'completed',
          winner_id = p_winner_id,
          override_reason = 'No bracket reset required (Winners Champion won GF1)',
          updated_at = now()
      WHERE id = v_match.next_match_id;
    END IF;
  ELSE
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
