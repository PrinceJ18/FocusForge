# FocusForge RPCs, Internal Functions & Triggers

> **Evidence Notice:** Signatures, `search_path`, ownership, and `EXECUTE` grants below are **`[VERIFIED]`** in `supabase/migrations/*.sql` (including pending Phase 3 files). Live database definitions (`pg_proc`) remain **`[UNKNOWN]`** until verified via [`LIVE_VERIFICATION_GATES.md`](./LIVE_VERIFICATION_GATES.md).

---

## Inventory Summary (`[VERIFIED]` Across `46` Migrations)

| Category | Count | Breakdown |
|---|---|---|
| **Total PostgreSQL Functions (`pg_proc` routines)** | **`29`** | `3` in `private` schema + `26` in `public` schema |
| **Private Functions (`private.*`)** | **`3`** | `2` internal non-trigger helpers (`award_xp_internal`, `is_valid_task_occurrence`) + `1` trigger function (`enforce_milestone_ownership`) |
| **Public Non-Trigger Functions** | **`18`** | `3` focus/streak + `6` tasks/goals/milestones + `7` achievements/daily claims/analytics + `2` arena/friend helpers |
| **Total Non-Trigger RPC / Helper Functions** | **`20`** | `2` `private` + `18` `public` |
| **Total Trigger Functions** | **`9`** | `1` `private` (`enforce_milestone_ownership`) + `8` `public` trigger functions |
| **Total Migration-Defined Trigger Attachments** | **`9`** | `1` on `auth.users` + `7` unconditional on `public` tables + `1` conditional (`trg_compute_arena_total_score` in `20260812000000#L183-190`) *(distinct from trigger functions; live `pg_trigger` state remains `[UNKNOWN]` until verified live)* |

---

## 1. Private Internal Helpers & Trigger Function (`private` Schema — `3` Functions) `[VERIFIED]`

| Function Signature | Returns | Owner & Security | `search_path` | Grants | Purpose & Source |
|---|---|---|---|---|---|
| `private.award_xp_internal(p_user_id UUID, p_xp_amount INTEGER, p_event_type TEXT, p_event_category TEXT, p_reference_id TEXT, p_metadata JSONB DEFAULT '{}'::jsonb)` | `INTEGER` | `postgres`, `SECURITY DEFINER` | `pg_catalog, public, private` | `REVOKE ALL` from `PUBLIC, anon, authenticated` | Validates `p_xp_amount` (`1..10000`), inserts canonical `events` row guarded by `events_xp_idempotency_idx`, increments `profiles.xp`, returns new total XP ([`20260711120000#L46-150`](../../supabase/migrations/20260711120000_progression_xp_foundation.sql#L46-L150)). |
| `private.is_valid_task_occurrence(p_scheduled_date DATE, p_recurrence_type TEXT, p_recurrence_interval INTEGER, p_recurrence_weekdays TEXT[], p_recurrence_end_date DATE, p_occurrence_date DATE)` | `BOOLEAN` | `postgres`, `SECURITY DEFINER` | `pg_catalog, public, private` | `REVOKE ALL` from `PUBLIC, anon, authenticated` | Validates recurring task schedule occurrences (`daily`, `custom`, `weekly`, `monthly` clamped to month-end, `weekdays`) ([`20260711123000#L6-105`](../../supabase/migrations/20260711123000_task_completion_xp_pipeline.sql#L6-L105)). |
| `private.enforce_milestone_ownership()` | `TRIGGER` | `postgres`, `SECURITY DEFINER` | `pg_catalog, public` | Trigger-only (`private` schema revoked) | `BEFORE INSERT OR UPDATE` on `goal_milestones`: verifies `NEW.user_id` owns parent `goals` row and `NEW.linked_task_id` (if set) belongs to `NEW.user_id` ([`20261013010000#L32-74`](../../supabase/migrations/20261013010000_goals_milestones_security_hardening.sql#L32-L74)). |

---

## 2. Public Non-Trigger RPCs & Utility Functions (`18` Functions) `[VERIFIED]`

### 2.1 Focus & Streak Functions (`3` Functions)

| Function Signature | Latest Repo Return Definition (`20261112000000` `[PENDING]`) | Security, Owner & `search_path` | Grants & Live Reconciliation Notes |
|---|---|---|---|
| `public.log_focus_session(p_session_date DATE, p_minutes INTEGER, p_reference_id TEXT, p_today DATE)` | `TABLE (id UUID, user_id UUID, session_date TEXT, minutes INTEGER, sessions_count INTEGER, xp_earned INTEGER, total_xp INTEGER, streak INTEGER, last_active_date TEXT)` | `SECURITY DEFINER`, `OWNER postgres`, `pg_catalog, public, private` (`20261112000000#L118-260`; prior `20260708` used `public`) | `REVOKE ALL FROM PUBLIC`, `GRANT TO authenticated`. *Note `[REPORTED]`*: `service_role` reliance is implicit via `CREATE OR REPLACE` in `20261112`. Validates `p_minutes` `1..120`, `p_session_date` within `p_today ± 1 day`, awards tiered XP (`10`/`25`/`50`), upserts `focus_sessions`, updates `profiles.streak` & `last_active_date`. |
| `public.calculate_streak(p_user_id UUID, p_today DATE)` | `TABLE (r_streak INTEGER, r_last_active_date TEXT)` | `SECURITY DEFINER`, `OWNER postgres`, `pg_catalog, public, private` (`20261112000000#L267-334`) | `REVOKE ALL FROM PUBLIC, anon, authenticated` (`service_role` / internal only). Walks backwards from `p_today` (or `p_today - 1`) requiring 1+ session row per day (no daily target or IST conversion). Uses `MAX(session_date)::date`, gated on `V7`. |
| `public.get_current_streak(p_today DATE)` | `TABLE (streak INTEGER, last_active_date TEXT)` | `SECURITY DEFINER`, `OWNER postgres`, `pg_catalog, public, private` (`20261112000000#L341-400`) | `REVOKE ALL FROM PUBLIC`, `GRANT TO authenticated`. Calls `calculate_streak` for `auth.uid()`, updates `profiles.streak`/`last_active_date` when stale. **Frontend bug `[VERIFIED]`:** `useStore.ts#L170` & `useTimerEngine.ts#L171` read `current_streak` instead of `streak`. |

### 2.2 Tasks, Goals & Milestones Progression RPCs (`6` Functions)

| Function Signature | Return | Security, Owner & `search_path` | Grants & Notes |
|---|---|---|---|
| `public.complete_task(p_task_id UUID, p_occurrence_date DATE)` | `JSONB` | `SECURITY DEFINER`, `pg_catalog, public, private` (`OWNER postgres` set in `20260711123000#L254`; omitted in `080102`/`080103`) | `PUBLIC`/`anon` revoked, `authenticated` granted (`20260711123000#L255-257`). Priority XP: `high=20`, `medium=10`, `low=5`. Uses `private.award_xp_internal` & `task_completions` status `'completed'`. |
| `public.uncomplete_task(p_task_id UUID, p_occurrence_date DATE)` | `JSONB` | `SECURITY DEFINER`, `pg_catalog, public, private` (`OWNER postgres` in `20260711123000#L358`) | `PUBLIC`/`anon` revoked, `authenticated` granted. Resets to `'pending'`; does **not** deduct prior XP. |
| `public.mark_task_wont_do(p_task_id UUID, p_occurrence_date DATE)` | `JSONB` | `SECURITY DEFINER`, `pg_catalog, public, private`, **no `ALTER OWNER`** | **Security Gap `[VERIFIED]`:** [`20260801030000#L158-192`](../../supabase/migrations/20260801030000_task_status_v2_safe.sql#L158-L192) & [`20260801020000#L164-198`](../../supabase/migrations/20260801020000_task_status_v2.sql#L164-L198) omit `REVOKE ALL FROM PUBLIC, anon` and `GRANT TO authenticated`. |
| `public.complete_milestone(p_milestone_id UUID)` | `JSONB` | `SECURITY DEFINER`, `OWNER postgres`, `pg_catalog, public, private` | `PUBLIC`/`anon` revoked, `authenticated` granted (`20261013010000#L206-330`). Guards `xp_reward > 0`. |
| `public.uncomplete_milestone(p_milestone_id UUID)` | `JSONB` | `SECURITY DEFINER`, `OWNER postgres`, `pg_catalog, public, private` | `PUBLIC`/`anon` revoked, `authenticated` granted (`20261013010000#L341-399`). Non-deductible XP. |
| `public.complete_goal(p_goal_id UUID)` | `JSONB` | `SECURITY DEFINER`, `OWNER postgres`, `pg_catalog, public, private` | `PUBLIC`/`anon` revoked, `authenticated` granted (`20261013010000#L413-578`). Validates 100% milestones/manual progress + early-completion bonus eligibility (`CURRENT_DATE <= deadline` if `is_strict`). |

### 2.3 Achievements, Daily Claims & Analytics Aggregate RPCs (`7` Functions)

| Function Signature | Return | Security, Owner & `search_path` | Grants & Notes |
|---|---|---|---|
| `public.unlock_achievement(p_achievement_id TEXT)` | `JSONB` | `SECURITY DEFINER`, `OWNER postgres`, `pg_catalog, public, private` | `PUBLIC`/`anon` revoked, `authenticated` granted ([`20260712210000#L3-236`](../../supabase/migrations/20260712210000_server_authoritative_achievements.sql#L3-L236)). Validates 11 allowlisted achievements. **Cross-dependency break `[VERIFIED]`:** `ach_save_10k` (`#L139`) & `ach_budget_planner` (`#L185`) query `profiles.total_savings` / `profiles.monthly_budget`, which [`20260801010000`](../../supabase/migrations/20260801010000_secure_financial_profiles.sql#L39-L40) drops. |
| `public.unlock_milestone(p_milestone_id text, p_title text, p_description text, p_category text)` | `JSON` | `SECURITY DEFINER`, no explicit `OWNER`, `search_path = public, private` *(missing `pg_catalog`)* ([`20260715121000#L11-81`](../../supabase/migrations/20260715121000_server_authoritative_milestones.sql#L11-81)) | `PUBLIC`/`anon` revoked, `authenticated` granted ([`20260715122000#L11-13`](../../supabase/migrations/20260715122000_server_authoritative_security_patch.sql#L11-13)). Inserts `'milestone_unlocked'` event with 0 XP. |
| `public.claim_daily_goal(p_goal_date date, p_goal_id text DEFAULT 'all', p_amount int DEFAULT 10)` | `JSON` | `SECURITY DEFINER`, `OWNER postgres`, `pg_catalog, public, private` (`20261108000000`) | `PUBLIC`/`anon` revoked, `authenticated` granted. **`20261108000000` `[PENDING]`** disables XP award (`xp_earned: 0`) pending server goal table + source locks. |
| `public.claim_daily_challenge(p_challenge_id text, p_challenge_date date, p_amount int DEFAULT 20)` | `JSON` | `SECURITY DEFINER`, `OWNER postgres`, `pg_catalog, public, private` (`20261108000000`) | `PUBLIC`/`anon` revoked, `authenticated` granted. **`20261108000000` `[PENDING]`** fixes `20260715120000` swapped `award_xp_internal` args bug & disables XP award until source tables are locked down. |
| `public.get_lifetime_focus_stats()` | `TABLE (total_minutes BIGINT, total_sessions BIGINT)` | `SECURITY DEFINER`, no explicit `OWNER`, `pg_catalog, public` | `PUBLIC`/`anon` revoked, `authenticated` granted ([`20261005000000#L37-66`](../../supabase/migrations/20261005000000_aggregate_rpc_foundation.sql#L37-L66)). |
| `public.get_lifetime_task_stats()` | `TABLE (completed_tasks BIGINT)` | `SECURITY DEFINER`, no explicit `OWNER`, `pg_catalog, public` | `PUBLIC`/`anon` revoked, `authenticated` granted ([`20261005000000#L93-135`](../../supabase/migrations/20261005000000_aggregate_rpc_foundation.sql#L93-L135)). |
| `public.get_available_months()` | `TABLE (month TEXT)` | `SECURITY DEFINER`, no explicit `OWNER`, `pg_catalog, public` | `PUBLIC`/`anon` revoked, `authenticated` granted ([`20261005000000#L159-214`](../../supabase/migrations/20261005000000_aggregate_rpc_foundation.sql#L159-L214)). Assumes `focus_sessions.session_date` is `DATE` (`to_char(fs.session_date, 'YYYY-MM')`) — potential failure if live `session_date` is `TEXT`! |

### 2.4 Arena & Friend Utility Functions (`2` Functions) `[VERIFIED]`

| Function Signature | Return | Security & `search_path` | Grants & Notes |
|---|---|---|---|
| `public.is_arena_member(_arena_id UUID, _user_id UUID)` | `BOOLEAN` | `SECURITY DEFINER`, `STABLE`, `sql`, `search_path = public, pg_temp` | `REVOKE ALL FROM PUBLIC`, `GRANT EXECUTE TO authenticated` ([`20260815000000#L8-28`](../../supabase/migrations/20260815000000_arena_rls_security_definer_patch.sql#L8-L28)). Breaks RLS recursion in Arena SELECT policies. |
| `public.generate_unique_friend_code()` | `TEXT` | `SECURITY INVOKER` in `20260729000000` (`SECURITY DEFINER` in `20260728100000`), no `SET search_path` | Default (`PUBLIC` EXECUTE). Generates 7-char uppercase alphanumeric code (`20260729000000#L16-39`; 6-char in `20260726020000`). |

---

## 3. Migration-Defined Triggers (`9` Trigger Attachments: `8` Unconditional + `1` Conditional) & Trigger Functions (`9` Functions: `8` `public` + `1` `private`) `[VERIFIED]` in Repo / Live `pg_trigger` `[UNKNOWN]`

| Trigger Name | Table | Timing / Event | Trigger Function | Security / `search_path` / Risk Notes | Source |
|---|---|---|---|---|---|
| `on_auth_user_created` | `auth.users` | `AFTER INSERT` | `public.handle_new_user()` | `SECURITY DEFINER`, `search_path = public`. **High Risk `[VERIFIED]`:** `20260729000000#L132-160` inserts `monthly_budget`/`total_savings` into `profiles`; if `20260801010000` dropped those columns without updating `handle_new_user()`, new user signup fails unless patched out-of-band. | [`20260729000000#L126-172`](../../supabase/migrations/20260729000000_friends_bootstrap.sql#L126-L172) |
| `trg_auto_set_friend_code` | `public.profiles` | `BEFORE INSERT` | `public.auto_set_friend_code()` | `SECURITY INVOKER`, no `search_path`. Sets `friend_code` if null/empty. | [`20260726020000#L32-47`](../../supabase/migrations/20260726020000_add_friend_code_to_profiles.sql#L32-L47) |
| `enforce_friend_code_immutability` | `public.profiles` | `BEFORE UPDATE` (`WHEN OLD.friend_code IS NOT NULL`) | `public.prevent_friend_code_update()` | `SECURITY INVOKER`, no `search_path`. Raises exception if `friend_code` modified. | [`20260729000000#L108-123`](../../supabase/migrations/20260729000000_friends_bootstrap.sql#L108-L123) |
| `set_friend_requests_updated_at` | `public.friend_requests` | `BEFORE UPDATE` | `public.update_friend_requests_updated_at()` | `SECURITY INVOKER`, no `search_path`. Sets `NEW.updated_at = NOW()`. | [`20260729000000#L198-209`](../../supabase/migrations/20260729000000_friends_bootstrap.sql#L198-L209) |
| `on_friendship_created` | `public.friends` | `AFTER INSERT OR UPDATE` (`WHEN NEW.deleted_at IS NULL`) | `public.handle_friendship_arena_enrollment()` | `SECURITY DEFINER`, **no `SET search_path`** (security finding). Enrolls both users into `'global-arena'` (`arena_members`). | [`20260802000000#L277-318`](../../supabase/migrations/20260802000000_consolidated_schema_sync.sql#L277-L318) |
| `set_arenas_updated_at` | `public.arenas` | `BEFORE UPDATE` | `public.update_arenas_updated_at()` | `SECURITY INVOKER`, no `search_path`. Sets `NEW.updated_at = NOW()`. | [`20260812000000#L269-280`](../../supabase/migrations/20260812000000_arena_schema_repair.sql#L269-L280) |
| `trg_compute_arena_total_score` *(conditional)* | `public.arena_scores` | `BEFORE INSERT OR UPDATE` | `public.compute_arena_total_score()` | `SECURITY INVOKER`, no `search_path`. Attached only if `arena_scores.total_score` is not `GENERATED ALWAYS`. | [`20260812000000#L160-190`](../../supabase/migrations/20260812000000_arena_schema_repair.sql#L160-L190) |
| `tr_daily_progress_snapshots_updated_at` | `public.daily_progress_snapshots` | `BEFORE UPDATE` | `public.update_daily_progress_snapshots_updated_at()` | `SECURITY INVOKER`, no `search_path`. Sets `NEW.updated_at = now()`. | [`20260824#L43-56`](../../supabase/migrations/20260824_create_daily_progress_snapshots.sql#L43-L56) |
| `trg_enforce_milestone_ownership` | `public.goal_milestones` | `BEFORE INSERT OR UPDATE` | `private.enforce_milestone_ownership()` | `SECURITY DEFINER`, `OWNER postgres`, `pg_catalog, public`. Cross-table ownership enforcement. | [`20261013010000#L32-74`](../../supabase/migrations/20261013010000_goals_milestones_security_hardening.sql#L32-L74) |
