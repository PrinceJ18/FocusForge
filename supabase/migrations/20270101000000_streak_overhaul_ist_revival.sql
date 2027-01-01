-- ============================================================================
-- FocusForge — Phase 3 / Sub-Phase 3.1 / Step 3.1.1
-- Migration: 20270101000000_streak_overhaul_ist_revival.sql
-- Status: DRAFT — NOT APPLIED (DO NOT RUN WITHOUT COMPLETING PRE-FLIGHT CHECKS)
--
-- Purpose:
--   1. Extend public.daily_progress_snapshots with nullable historical
--      focus_target_minutes so past daily targets remain preserved without
--      breaking existing snapshot rows.
--   2. Create public.streak_revivals (read-only to owner via RLS; writes
--      restricted exclusively to SECURITY DEFINER RPC public.revive_streak).
--   3. Update calculate_streak, get_current_streak, and log_focus_session to:
--        - Use Asia/Kolkata (IST) strictly via (pg_catalog.now() AT TIME ZONE 'Asia/Kolkata')::date
--        - Handle focus_sessions.session_date safely whether live column type
--          is TEXT or DATE (runtime pg_attribute check + bound EXECUTE queries)
--        - Bridge revived missed_date rows from public.streak_revivals
--        - Return `streak` and `last_active_date` (and `session_date TEXT` in
--          log_focus_session), matching the updated frontend contract
--   4. Add public.revive_streak(p_today TEXT) implementing:
--        - Auth check (auth.uid())
--        - Per-user advisory lock against concurrent double-revival races
--        - Yesterday-missed + prior-streak (yesterday - 1 active) verification
--        - Rolling 30-day cap: max 5 revivals (revived_on_date >= today - 29 days)
--        - 1.5x focus-time threshold: CEIL(yesterday_target * 1.5)
--        - Idempotent insert into public.streak_revivals + atomic profile sync
--
-- Prerequisite Warning:
--   PostgreSQL CREATE OR REPLACE FUNCTION requires RETURNS TABLE signatures to
--   match the existing live functions. Confirm live return definitions of
--   log_focus_session and get_current_streak via pre-flight queries BEFORE
--   applying this migration.
-- ============================================================================

BEGIN;

-- ============================================================================
-- A. HISTORICAL DAILY FOCUS-TARGET SNAPSHOTS
-- ============================================================================
-- Extend existing daily_progress_snapshots rather than creating a competing
-- table so daily progress history and target snapshots remain unified.
ALTER TABLE public.daily_progress_snapshots
  ADD COLUMN IF NOT EXISTS focus_target_minutes INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint
    WHERE conrelid = 'public.daily_progress_snapshots'::regclass
      AND conname = 'chk_daily_progress_snapshots_focus_target_positive'
  ) THEN
    ALTER TABLE public.daily_progress_snapshots
      ADD CONSTRAINT chk_daily_progress_snapshots_focus_target_positive
      CHECK (focus_target_minutes IS NULL OR focus_target_minutes > 0);
  END IF;
END;
$$;

COMMENT ON COLUMN public.daily_progress_snapshots.focus_target_minutes IS
  'Historical daily focus-time target (minutes) active on snapshot_date (IST). Nullable for legacy rows.';


-- ============================================================================
-- B. STREAK REVIVALS LEDGER (OWNER-SELECT ONLY; RPC-ONLY WRITES)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.streak_revivals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  missed_date TEXT NOT NULL,
  revived_on_date TEXT NOT NULL,
  target_minutes INTEGER NOT NULL,
  required_minutes INTEGER NOT NULL,
  achieved_minutes INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),

  CONSTRAINT uq_streak_revivals_user_missed_date UNIQUE (user_id, missed_date),
  CONSTRAINT chk_streak_revivals_missed_date_iso CHECK (missed_date ~ '^\d{4}-\d{2}-\d{2}$'),
  CONSTRAINT chk_streak_revivals_revived_on_iso CHECK (revived_on_date ~ '^\d{4}-\d{2}-\d{2}$'),
  CONSTRAINT chk_streak_revivals_target_positive CHECK (target_minutes > 0),
  CONSTRAINT chk_streak_revivals_required_positive CHECK (required_minutes > 0),
  CONSTRAINT chk_streak_revivals_achieved_gte_required CHECK (achieved_minutes >= required_minutes)
);

-- Supports rolling 30-day allowance lookup:
--   WHERE user_id = $1 AND revived_on_date >= to_char(today_ist - 29, 'YYYY-MM-DD')
CREATE INDEX IF NOT EXISTS idx_streak_revivals_user_revived_on
  ON public.streak_revivals (user_id, revived_on_date DESC);

-- Enable Row-Level Security
ALTER TABLE public.streak_revivals ENABLE ROW LEVEL SECURITY;

-- Owner-only SELECT policy (no INSERT/UPDATE/DELETE policies for client roles)
DROP POLICY IF EXISTS "Users can view own streak revivals" ON public.streak_revivals;
CREATE POLICY "Users can view own streak revivals"
  ON public.streak_revivals
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Strict table-level privileges: reads only for authenticated; zero direct writes
REVOKE ALL ON TABLE public.streak_revivals FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.streak_revivals FROM authenticated;
GRANT SELECT ON TABLE public.streak_revivals TO authenticated;


-- ============================================================================
-- C. IST-AUTHORITATIVE & TEXT/DATE-COMPATIBLE STREAK RPCS
-- ============================================================================

-- ----------------------------------------------------------------------------
-- C1. public.calculate_streak(p_user_id UUID, p_today DATE)
--     Internal helper: revoked from PUBLIC, anon, authenticated.
--     Counts consecutive active IST calendar days ending on p_today (or
--     p_today - 1). A day counts as active if EITHER:
--       (a) public.focus_sessions has a row for that user/date, OR
--       (b) public.streak_revivals has a row bridging that missed_date.
--     Handles focus_sessions.session_date safely whether live type is TEXT or DATE.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.calculate_streak(
  p_user_id UUID,
  p_today DATE
)
RETURNS TABLE (
  r_streak INTEGER,
  r_last_active_date TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
DECLARE
  v_effective_today DATE;
  v_session_date_is_date BOOLEAN := FALSE;
  v_streak INTEGER := 0;
  v_check_date DATE;
  v_check_date_text TEXT;
  v_has_today BOOLEAN := FALSE;
  v_has_yesterday BOOLEAN := FALSE;
  v_has_day BOOLEAN := FALSE;
  v_max_date_text TEXT := '';
BEGIN
  -- Anchor to authoritative IST date when caller passes NULL
  v_effective_today := COALESCE(
    p_today,
    (pg_catalog.now() AT TIME ZONE 'Asia/Kolkata')::date
  );

  -- Detect live column type once per call (avoids DateStyle drift & cast errors)
  SELECT pg_catalog.format_type(a.atttypid, a.atttypmod) = 'date'
    INTO v_session_date_is_date
  FROM pg_catalog.pg_attribute a
  WHERE a.attrelid = 'public.focus_sessions'::regclass
    AND a.attname = 'session_date'
    AND NOT a.attisdropped;

  v_session_date_is_date := COALESCE(v_session_date_is_date, FALSE);

  -- Determine latest valid ISO session date (never crashes on malformed TEXT rows)
  IF v_session_date_is_date THEN
    EXECUTE $sql$
      SELECT COALESCE(pg_catalog.to_char(MAX(session_date), 'YYYY-MM-DD'), '')
      FROM public.focus_sessions
      WHERE user_id = $1
    $sql$
    INTO v_max_date_text
    USING p_user_id;
  ELSE
    EXECUTE $sql$
      SELECT COALESCE(MAX(session_date::text), '')
      FROM public.focus_sessions
      WHERE user_id = $1
        AND session_date::text ~ '^\d{4}-\d{2}-\d{2}$'
    $sql$
    INTO v_max_date_text
    USING p_user_id;
  END IF;

  -- Check today (IST) for focus session or revival bridge
  v_check_date_text := pg_catalog.to_char(v_effective_today, 'YYYY-MM-DD');
  IF v_session_date_is_date THEN
    EXECUTE $sql$
      SELECT EXISTS (
        SELECT 1 FROM public.focus_sessions
        WHERE user_id = $1 AND session_date = $2
      )
    $sql$
    INTO v_has_today
    USING p_user_id, v_effective_today;
  ELSE
    EXECUTE $sql$
      SELECT EXISTS (
        SELECT 1 FROM public.focus_sessions
        WHERE user_id = $1 AND session_date::text = $2
      )
    $sql$
    INTO v_has_today
    USING p_user_id, v_check_date_text;
  END IF;

  IF NOT v_has_today THEN
    SELECT EXISTS (
      SELECT 1 FROM public.streak_revivals
      WHERE user_id = p_user_id AND missed_date = v_check_date_text
    ) INTO v_has_today;
  END IF;

  -- Check yesterday (IST) if today is not yet active
  IF v_has_today THEN
    v_check_date := v_effective_today;
  ELSE
    v_check_date_text := pg_catalog.to_char(v_effective_today - 1, 'YYYY-MM-DD');
    IF v_session_date_is_date THEN
      EXECUTE $sql$
        SELECT EXISTS (
          SELECT 1 FROM public.focus_sessions
          WHERE user_id = $1 AND session_date = $2
        )
      $sql$
      INTO v_has_yesterday
      USING p_user_id, (v_effective_today - 1);
    ELSE
      EXECUTE $sql$
        SELECT EXISTS (
          SELECT 1 FROM public.focus_sessions
          WHERE user_id = $1 AND session_date::text = $2
        )
      $sql$
      INTO v_has_yesterday
      USING p_user_id, v_check_date_text;
    END IF;

    IF NOT v_has_yesterday THEN
      SELECT EXISTS (
        SELECT 1 FROM public.streak_revivals
        WHERE user_id = p_user_id AND missed_date = v_check_date_text
      ) INTO v_has_yesterday;
    END IF;

    IF v_has_yesterday THEN
      v_check_date := v_effective_today - 1;
    ELSE
      v_check_date := NULL;
    END IF;
  END IF;

  -- Walk backwards across consecutive active/revived calendar days
  IF v_check_date IS NOT NULL THEN
    LOOP
      v_check_date_text := pg_catalog.to_char(v_check_date, 'YYYY-MM-DD');

      IF v_session_date_is_date THEN
        EXECUTE $sql$
          SELECT EXISTS (
            SELECT 1 FROM public.focus_sessions
            WHERE user_id = $1 AND session_date = $2
          )
        $sql$
        INTO v_has_day
        USING p_user_id, v_check_date;
      ELSE
        EXECUTE $sql$
          SELECT EXISTS (
            SELECT 1 FROM public.focus_sessions
            WHERE user_id = $1 AND session_date::text = $2
          )
        $sql$
        INTO v_has_day
        USING p_user_id, v_check_date_text;
      END IF;

      IF NOT v_has_day THEN
        SELECT EXISTS (
          SELECT 1 FROM public.streak_revivals
          WHERE user_id = p_user_id AND missed_date = v_check_date_text
        ) INTO v_has_day;
      END IF;

      IF v_has_day THEN
        v_streak := v_streak + 1;
        v_check_date := v_check_date - 1;
      ELSE
        EXIT;
      END IF;
    END LOOP;
  END IF;

  r_streak := v_streak;
  r_last_active_date := COALESCE(v_max_date_text, '');
  RETURN NEXT;
END;
$$;

ALTER FUNCTION public.calculate_streak(UUID, DATE) OWNER TO postgres;


-- ----------------------------------------------------------------------------
-- C2. public.get_current_streak(p_today DATE)
--     Client RPC: validates p_today against server IST date (+/- 1 day),
--     computes authoritative streak strictly using IST today, syncs
--     public.profiles when stale, and returns (streak, last_active_date).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_current_streak(
  p_today DATE
)
RETURNS TABLE (
  streak INTEGER,
  last_active_date TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
DECLARE
  v_user_id UUID;
  v_today_ist DATE;
  v_calculated_streak INTEGER;
  v_calculated_last_active TEXT;
  v_stored_streak INTEGER;
  v_stored_last_active TEXT;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Authoritative server IST calendar date
  v_today_ist := (pg_catalog.now() AT TIME ZONE 'Asia/Kolkata')::date;

  -- Allow small boundary tolerance on caller input, but evaluate strictly at v_today_ist
  IF p_today IS NOT NULL AND (p_today < v_today_ist - 1 OR p_today > v_today_ist + 1) THEN
    RAISE EXCEPTION 'Invalid current date: % is outside the IST tolerance range (+/- 1 day of %).', p_today, v_today_ist;
  END IF;

  SELECT p.streak, p.last_active_date
    INTO v_stored_streak, v_stored_last_active
  FROM public.profiles p
  WHERE p.id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found for user %', v_user_id;
  END IF;

  SELECT cs.r_streak, cs.r_last_active_date
    INTO v_calculated_streak, v_calculated_last_active
  FROM public.calculate_streak(v_user_id, v_today_ist) cs;

  IF v_stored_streak IS DISTINCT FROM v_calculated_streak
     OR v_stored_last_active IS DISTINCT FROM v_calculated_last_active THEN
    UPDATE public.profiles
    SET streak = v_calculated_streak,
        last_active_date = v_calculated_last_active,
        updated_at = pg_catalog.now()
    WHERE id = v_user_id;
  END IF;

  RETURN QUERY SELECT v_calculated_streak, v_calculated_last_active;
END;
$$;

ALTER FUNCTION public.get_current_streak(DATE) OWNER TO postgres;


-- ----------------------------------------------------------------------------
-- C3. public.log_focus_session(DATE, INTEGER, TEXT, DATE)
--     Client RPC: preserves existing 4-arg signature, XP tiers, event
--     idempotency, and 9-column return contract (session_date TEXT, streak INT).
--     Anchors date validations and streak evaluation to IST (Asia/Kolkata) and
--     writes safely regardless of whether focus_sessions.session_date is DATE or TEXT.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.log_focus_session(
  p_session_date DATE,
  p_minutes INTEGER,
  p_reference_id TEXT,
  p_today DATE
)
RETURNS TABLE (
  id UUID,
  user_id UUID,
  session_date TEXT,
  minutes INTEGER,
  sessions_count INTEGER,
  xp_earned INTEGER,
  total_xp INTEGER,
  streak INTEGER,
  last_active_date TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
DECLARE
  v_user_id UUID;
  v_today_ist DATE;
  v_session_date_is_date BOOLEAN := FALSE;
  v_reference_id TEXT;
  v_xp_earned INTEGER;
  v_total_xp INTEGER;
  v_rows_updated INTEGER;
  v_session_id UUID;
  v_session_minutes INTEGER;
  v_session_count INTEGER;
  v_calculated_streak INTEGER;
  v_calculated_last_active TEXT;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Authoritative server IST calendar date
  v_today_ist := (pg_catalog.now() AT TIME ZONE 'Asia/Kolkata')::date;

  -- Input validations
  IF p_minutes IS NULL OR p_minutes < 1 OR p_minutes > 120 THEN
    RAISE EXCEPTION 'Invalid minutes: % must be between 1 and 120.', p_minutes;
  END IF;

  IF p_session_date IS NULL OR p_session_date < v_today_ist - 1 OR p_session_date > v_today_ist + 1 THEN
    RAISE EXCEPTION 'Invalid session date: % is outside the IST tolerance range (+/- 1 day of %).', p_session_date, v_today_ist;
  END IF;

  IF p_today IS NOT NULL AND (p_today < v_today_ist - 2 OR p_today > v_today_ist + 2) THEN
    RAISE EXCEPTION 'Invalid current date: % is outside the IST tolerance range (+/- 2 days of %).', p_today, v_today_ist;
  END IF;

  IF p_reference_id IS NULL THEN
    RAISE EXCEPTION 'Reference ID cannot be null.';
  END IF;

  v_reference_id := pg_catalog.btrim(p_reference_id);
  IF pg_catalog.length(v_reference_id) = 0 OR pg_catalog.length(v_reference_id) > 100 THEN
    RAISE EXCEPTION 'Invalid reference ID: must be non-empty and maximum 100 characters.';
  END IF;

  PERFORM 1 FROM public.profiles p WHERE p.id = v_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found for user %', v_user_id;
  END IF;

  -- Server-side Focus XP tier calculation (preserved)
  IF p_minutes >= 60 THEN
    v_xp_earned := 30;
  ELSIF p_minutes >= 45 THEN
    v_xp_earned := 20;
  ELSIF p_minutes >= 25 THEN
    v_xp_earned := 10;
  ELSE
    v_xp_earned := 5;
  END IF;

  -- A. Idempotent completion event insert (duplicate reference_id fails transaction)
  INSERT INTO public.events (user_id, type, category, reference_id, metadata, timestamp)
  VALUES (
    v_user_id,
    'focus_session_completed',
    'focus',
    v_reference_id,
    pg_catalog.jsonb_build_object('minutes', p_minutes, 'xp_earned', v_xp_earned),
    pg_catalog.now()
  );

  -- B. Award XP atomically
  UPDATE public.profiles
  SET xp = COALESCE(xp, 0) + v_xp_earned,
      updated_at = pg_catalog.now()
  WHERE public.profiles.id = v_user_id;

  GET DIAGNOSTICS v_rows_updated = ROW_COUNT;
  IF v_rows_updated <> 1 THEN
    RAISE EXCEPTION 'Profile update failed: User profile not found.';
  END IF;

  SELECT p.xp INTO v_total_xp
  FROM public.profiles p
  WHERE p.id = v_user_id;

  -- C. Detect live session_date column type once and upsert safely (DATE or TEXT)
  SELECT pg_catalog.format_type(a.atttypid, a.atttypmod) = 'date'
    INTO v_session_date_is_date
  FROM pg_catalog.pg_attribute a
  WHERE a.attrelid = 'public.focus_sessions'::regclass
    AND a.attname = 'session_date'
    AND NOT a.attisdropped;

  v_session_date_is_date := COALESCE(v_session_date_is_date, FALSE);

  IF v_session_date_is_date THEN
    EXECUTE $sql$
      INSERT INTO public.focus_sessions (user_id, session_date, minutes, sessions_count)
      VALUES ($1, $2, $3, 1)
      ON CONFLICT ON CONSTRAINT focus_sessions_user_id_session_date_key
      DO UPDATE SET
        minutes = public.focus_sessions.minutes + EXCLUDED.minutes,
        sessions_count = public.focus_sessions.sessions_count + 1
      RETURNING id, minutes, sessions_count
    $sql$
    INTO v_session_id, v_session_minutes, v_session_count
    USING v_user_id, p_session_date, p_minutes;
  ELSE
    EXECUTE $sql$
      INSERT INTO public.focus_sessions (user_id, session_date, minutes, sessions_count)
      VALUES ($1, $2, $3, 1)
      ON CONFLICT ON CONSTRAINT focus_sessions_user_id_session_date_key
      DO UPDATE SET
        minutes = public.focus_sessions.minutes + EXCLUDED.minutes,
        sessions_count = public.focus_sessions.sessions_count + 1
      RETURNING id, minutes, sessions_count
    $sql$
    INTO v_session_id, v_session_minutes, v_session_count
    USING v_user_id, pg_catalog.to_char(p_session_date, 'YYYY-MM-DD'), p_minutes;
  END IF;

  -- D. Recalculate streak at authoritative IST today (including revival bridges)
  SELECT cs.r_streak, cs.r_last_active_date
    INTO v_calculated_streak, v_calculated_last_active
  FROM public.calculate_streak(v_user_id, v_today_ist) cs;

  -- E. Persist streak and last_active_date atomically
  UPDATE public.profiles
  SET streak = v_calculated_streak,
      last_active_date = v_calculated_last_active,
      updated_at = pg_catalog.now()
  WHERE public.profiles.id = v_user_id;

  RETURN QUERY SELECT
    v_session_id,
    v_user_id,
    pg_catalog.to_char(p_session_date, 'YYYY-MM-DD'),
    v_session_minutes,
    v_session_count,
    v_xp_earned,
    v_total_xp,
    v_calculated_streak,
    v_calculated_last_active;
END;
$$;

ALTER FUNCTION public.log_focus_session(DATE, INTEGER, TEXT, DATE) OWNER TO postgres;


-- ============================================================================
-- D. NEW SERVER-AUTHORITATIVE STREAK REVIVAL RPC (1.5x FOCUS, MAX 5 / 30 DAYS)
-- ============================================================================
-- Note: Returns structured JSONB so the UI can distinguish idempotent retries,
-- insufficient focus minutes, missing prior streak, and exhausted allowance
-- without brittle string-matching on exception messages.
CREATE OR REPLACE FUNCTION public.revive_streak(
  p_today TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
DECLARE
  c_max_revivals_30d CONSTANT INTEGER := 5;
  c_default_target_minutes CONSTANT INTEGER := 120;

  v_user_id UUID;
  v_today_ist DATE;
  v_yesterday DATE;
  v_day_before DATE;
  v_today_text TEXT;
  v_yesterday_text TEXT;
  v_day_before_text TEXT;
  v_window_start_text TEXT;

  v_session_date_is_date BOOLEAN := FALSE;
  v_yesterday_minutes INTEGER := 0;
  v_day_before_active BOOLEAN := FALSE;
  v_today_minutes INTEGER := 0;

  v_target_minutes INTEGER;
  v_required_minutes INTEGER;
  v_revivals_used INTEGER := 0;

  v_calculated_streak INTEGER := 0;
  v_calculated_last_active TEXT := '';
BEGIN
  -- 1. Authentication check
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Verify user profile exists
  PERFORM 1 FROM public.profiles p WHERE p.id = v_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found for user %', v_user_id;
  END IF;

  -- 2. Compute authoritative IST dates; validate optional caller p_today
  v_today_ist := (pg_catalog.now() AT TIME ZONE 'Asia/Kolkata')::date;
  IF p_today IS NOT NULL AND pg_catalog.btrim(p_today) <> '' THEN
    IF p_today !~ '^\d{4}-\d{2}-\d{2}$' THEN
      RAISE EXCEPTION 'Invalid p_today format: expected YYYY-MM-DD, got %', p_today;
    END IF;
    IF p_today::date < v_today_ist - 1 OR p_today::date > v_today_ist + 1 THEN
      RAISE EXCEPTION 'Invalid p_today: % is outside the IST tolerance range (+/- 1 day of %).', p_today, v_today_ist;
    END IF;
  END IF;

  v_yesterday := v_today_ist - 1;
  v_day_before := v_today_ist - 2;
  v_today_text := pg_catalog.to_char(v_today_ist, 'YYYY-MM-DD');
  v_yesterday_text := pg_catalog.to_char(v_yesterday, 'YYYY-MM-DD');
  v_day_before_text := pg_catalog.to_char(v_day_before, 'YYYY-MM-DD');
  v_window_start_text := pg_catalog.to_char(v_today_ist - 29, 'YYYY-MM-DD');

  -- 3. Serialize concurrent revival calls for this user inside the transaction
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text || ':streak_revival', 0)
  );

  -- Count rolling 30-day revivals (inclusive window: [today_ist - 29, today_ist])
  SELECT COUNT(*)::INTEGER
    INTO v_revivals_used
  FROM public.streak_revivals sr
  WHERE sr.user_id = v_user_id
    AND sr.revived_on_date >= v_window_start_text;

  -- 4. Idempotency check: already revived yesterday
  IF EXISTS (
    SELECT 1 FROM public.streak_revivals sr
    WHERE sr.user_id = v_user_id AND sr.missed_date = v_yesterday_text
  ) THEN
    SELECT cs.r_streak, cs.r_last_active_date
      INTO v_calculated_streak, v_calculated_last_active
    FROM public.calculate_streak(v_user_id, v_today_ist) cs;

    RETURN pg_catalog.jsonb_build_object(
      'revived', FALSE,
      'already_revived', TRUE,
      'reason', 'already_revived',
      'missed_date', v_yesterday_text,
      'revived_on_date', v_today_text,
      'streak', v_calculated_streak,
      'last_active_date', v_calculated_last_active,
      'revivals_used_30d', v_revivals_used,
      'revivals_remaining_30d', GREATEST(0, c_max_revivals_30d - v_revivals_used)
    );
  END IF;

  -- 5. Resolve live focus_sessions.session_date column type (DATE vs TEXT)
  SELECT pg_catalog.format_type(a.atttypid, a.atttypmod) = 'date'
    INTO v_session_date_is_date
  FROM pg_catalog.pg_attribute a
  WHERE a.attrelid = 'public.focus_sessions'::regclass
    AND a.attname = 'session_date'
    AND NOT a.attisdropped;

  v_session_date_is_date := COALESCE(v_session_date_is_date, FALSE);

  -- 6. Read yesterday's and today's focus minutes safely
  IF v_session_date_is_date THEN
    EXECUTE $sql$
      SELECT COALESCE(SUM(minutes), 0)::INTEGER
      FROM public.focus_sessions
      WHERE user_id = $1 AND session_date = $2
    $sql$
    INTO v_yesterday_minutes
    USING v_user_id, v_yesterday;

    EXECUTE $sql$
      SELECT COALESCE(SUM(minutes), 0)::INTEGER
      FROM public.focus_sessions
      WHERE user_id = $1 AND session_date = $2
    $sql$
    INTO v_today_minutes
    USING v_user_id, v_today_ist;

    EXECUTE $sql$
      SELECT EXISTS (
        SELECT 1 FROM public.focus_sessions
        WHERE user_id = $1 AND session_date = $2
      )
    $sql$
    INTO v_day_before_active
    USING v_user_id, v_day_before;
  ELSE
    EXECUTE $sql$
      SELECT COALESCE(SUM(minutes), 0)::INTEGER
      FROM public.focus_sessions
      WHERE user_id = $1 AND session_date::text = $2
    $sql$
    INTO v_yesterday_minutes
    USING v_user_id, v_yesterday_text;

    EXECUTE $sql$
      SELECT COALESCE(SUM(minutes), 0)::INTEGER
      FROM public.focus_sessions
      WHERE user_id = $1 AND session_date::text = $2
    $sql$
    INTO v_today_minutes
    USING v_user_id, v_today_text;

    EXECUTE $sql$
      SELECT EXISTS (
        SELECT 1 FROM public.focus_sessions
        WHERE user_id = $1 AND session_date::text = $2
      )
    $sql$
    INTO v_day_before_active
    USING v_user_id, v_day_before_text;
  END IF;

  -- Also treat a prior revival bridge on (yesterday - 1) as active
  IF NOT v_day_before_active THEN
    SELECT EXISTS (
      SELECT 1 FROM public.streak_revivals sr
      WHERE sr.user_id = v_user_id AND sr.missed_date = v_day_before_text
    ) INTO v_day_before_active;
  END IF;

  -- Confirm yesterday was actually missed
  IF v_yesterday_minutes > 0 THEN
    SELECT cs.r_streak, cs.r_last_active_date
      INTO v_calculated_streak, v_calculated_last_active
    FROM public.calculate_streak(v_user_id, v_today_ist) cs;

    RETURN pg_catalog.jsonb_build_object(
      'revived', FALSE,
      'already_revived', FALSE,
      'reason', 'yesterday_not_missed',
      'missed_date', v_yesterday_text,
      'streak', v_calculated_streak,
      'last_active_date', v_calculated_last_active,
      'revivals_used_30d', v_revivals_used,
      'revivals_remaining_30d', GREATEST(0, c_max_revivals_30d - v_revivals_used)
    );
  END IF;

  -- Confirm a streak existed ending immediately on (yesterday - 1)
  IF NOT v_day_before_active THEN
    SELECT cs.r_streak, cs.r_last_active_date
      INTO v_calculated_streak, v_calculated_last_active
    FROM public.calculate_streak(v_user_id, v_today_ist) cs;

    RETURN pg_catalog.jsonb_build_object(
      'revived', FALSE,
      'already_revived', FALSE,
      'reason', 'no_prior_streak',
      'missed_date', v_yesterday_text,
      'streak', v_calculated_streak,
      'last_active_date', v_calculated_last_active,
      'revivals_used_30d', v_revivals_used,
      'revivals_remaining_30d', GREATEST(0, c_max_revivals_30d - v_revivals_used)
    );
  END IF;

  -- 7. Enforce rolling 30-day cap (max 5 revivals)
  IF v_revivals_used >= c_max_revivals_30d THEN
    SELECT cs.r_streak, cs.r_last_active_date
      INTO v_calculated_streak, v_calculated_last_active
    FROM public.calculate_streak(v_user_id, v_today_ist) cs;

    RETURN pg_catalog.jsonb_build_object(
      'revived', FALSE,
      'already_revived', FALSE,
      'reason', 'revival_limit_reached',
      'missed_date', v_yesterday_text,
      'streak', v_calculated_streak,
      'last_active_date', v_calculated_last_active,
      'revivals_used_30d', v_revivals_used,
      'revivals_remaining_30d', 0
    );
  END IF;

  -- 8. Resolve yesterday's daily focus target (historical snapshot -> preferences -> default 120m)
  SELECT dps.focus_target_minutes
    INTO v_target_minutes
  FROM public.daily_progress_snapshots dps
  WHERE dps.user_id = v_user_id
    AND dps.snapshot_date = v_yesterday;

  IF v_target_minutes IS NULL OR v_target_minutes <= 0 THEN
    SELECT up.default_daily_focus_goal
      INTO v_target_minutes
    FROM public.user_preferences up
    WHERE up.user_id = v_user_id;
  END IF;

  IF v_target_minutes IS NULL OR v_target_minutes <= 0 THEN
    v_target_minutes := c_default_target_minutes;
  END IF;

  v_required_minutes := CEIL(v_target_minutes * 1.5)::INTEGER;

  -- 9. Enforce 1.5x focus-time threshold on today (IST)
  IF v_today_minutes < v_required_minutes THEN
    SELECT cs.r_streak, cs.r_last_active_date
      INTO v_calculated_streak, v_calculated_last_active
    FROM public.calculate_streak(v_user_id, v_today_ist) cs;

    RETURN pg_catalog.jsonb_build_object(
      'revived', FALSE,
      'already_revived', FALSE,
      'reason', 'insufficient_minutes',
      'missed_date', v_yesterday_text,
      'revived_on_date', v_today_text,
      'target_minutes', v_target_minutes,
      'required_minutes', v_required_minutes,
      'achieved_minutes', v_today_minutes,
      'streak', v_calculated_streak,
      'last_active_date', v_calculated_last_active,
      'revivals_used_30d', v_revivals_used,
      'revivals_remaining_30d', GREATEST(0, c_max_revivals_30d - v_revivals_used)
    );
  END IF;

  -- 10. Record revival idempotently
  INSERT INTO public.streak_revivals (
    user_id,
    missed_date,
    revived_on_date,
    target_minutes,
    required_minutes,
    achieved_minutes
  )
  VALUES (
    v_user_id,
    v_yesterday_text,
    v_today_text,
    v_target_minutes,
    v_required_minutes,
    v_today_minutes
  )
  ON CONFLICT ON CONSTRAINT uq_streak_revivals_user_missed_date DO NOTHING;

  -- Re-count revivals after insert (handles idempotent no-op cleanly)
  SELECT COUNT(*)::INTEGER
    INTO v_revivals_used
  FROM public.streak_revivals sr
  WHERE sr.user_id = v_user_id
    AND sr.revived_on_date >= v_window_start_text;

  -- 11. Recalculate authoritative streak (now bridged across v_yesterday) and sync profile
  SELECT cs.r_streak, cs.r_last_active_date
    INTO v_calculated_streak, v_calculated_last_active
  FROM public.calculate_streak(v_user_id, v_today_ist) cs;

  UPDATE public.profiles
  SET streak = v_calculated_streak,
      last_active_date = v_calculated_last_active,
      updated_at = pg_catalog.now()
  WHERE id = v_user_id;

  RETURN pg_catalog.jsonb_build_object(
    'revived', TRUE,
    'already_revived', FALSE,
    'reason', 'revived',
    'missed_date', v_yesterday_text,
    'revived_on_date', v_today_text,
    'target_minutes', v_target_minutes,
    'required_minutes', v_required_minutes,
    'achieved_minutes', v_today_minutes,
    'streak', v_calculated_streak,
    'last_active_date', v_calculated_last_active,
    'revivals_used_30d', v_revivals_used,
    'revivals_remaining_30d', GREATEST(0, c_max_revivals_30d - v_revivals_used)
  );
END;
$$;

ALTER FUNCTION public.revive_streak(TEXT) OWNER TO postgres;


-- ============================================================================
-- E. FUNCTION EXECUTE PRIVILEGES & POSTGREST SCHEMA RELOAD
-- ============================================================================
REVOKE ALL ON FUNCTION public.calculate_streak(UUID, DATE) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.get_current_streak(DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_current_streak(DATE) TO authenticated;

REVOKE ALL ON FUNCTION public.log_focus_session(DATE, INTEGER, TEXT, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_focus_session(DATE, INTEGER, TEXT, DATE) TO authenticated;

REVOKE ALL ON FUNCTION public.revive_streak(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revive_streak(TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
