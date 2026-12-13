# FocusForge Live Database Verification Gates

> **Purpose:** Consolidated **read-only (`SELECT`-only)** SQL verification gates that must be executed manually in the Supabase SQL Editor before applying pending security migrations (`20261107`–`20261112`), fixing drift, or designing Streak System Overhaul Phase 2 migrations.  
> **Current Status (`[UNKNOWN]`):** Live PostgreSQL execution is unavailable from the repository workspace (no `psql`, no active `supabase` CLI session, no `service_role` key, no database MCP).

---

## 1. Gate Index & Blocking Relationships

| Gate Pack | Scope | Blocks What? | Authoritative Checklist Source |
|---|---|---|---|
| **G0 — Migration History** | `supabase_migrations.schema_migrations` | Safely inspects `schema_migrations` columns and applied rows (`080101`, `080102`/`080103`, `101301`, `1107`–`1112`) without assuming a `name` column. | Included below (`G0`) |
| **`V1–V7` — Focus Sessions Pre-Apply** | `focus_sessions` policies, table/column ACLs, `log_focus_session`/`calculate_streak`/`get_current_streak` metadata & `EXECUTE` grants, live columns, all-row `session_date` validation. | **Mandatory hard gate** before applying [`20261112000000_secure_focus_sessions.sql`](../../supabase/migrations/20261112000000_secure_focus_sessions.sql). | Tracked repo baseline: [`PHASE_3_STEP_3B_MIGRATION_REVIEW.md#L169-L459`](../../PHASE_3_STEP_3B_MIGRATION_REVIEW.md#L169-L459) *(earlier `V1–V7` numbering)*; revised checklist (`V1`, `V2a`/`V2b`, `V3–V6`, `V7a–V7g`) is an **external session artifact** (`phase3_step3b_pre_application_checklist.md`, not in repository) |
| **`L1–L6` — Streak Overhaul Baseline** | Live columns, indexes, triggers, RLS, RPC metadata (`streak` vs `current_streak`), `EXECUTE` privileges across `focus_sessions`, `profiles`, `daily_progress_snapshots`, `events`, XP/daily RPCs. | **Mandatory gate** before **Streak Overhaul Phase 2** schema & migration design. | [`PHASE_1B_DATABASE_VERIFICATION.md#L135-L216`](../../PHASE_1B_DATABASE_VERIFICATION.md#L135-L216) |
| **`Q1–Q6` & `events` Checks** | `claim_daily_goal` / `claim_daily_challenge` live definitions & grants; `events` policies, grants & partial unique indexes. | Confirms **Phase 3 Step 1 & Step 2** live status (`20261107`, `20261108`, `20261109`). | [`PHASE_3_STEP_2_PRE_APPLICATION_CHECKLIST.md#L138-L280`](../../PHASE_3_STEP_2_PRE_APPLICATION_CHECKLIST.md#L138-L280), [`20261107000000#L128-218`](../../supabase/migrations/20261107000000_secure_xp_event_ledger.sql#L128-L218) |
| **G1 — Schema Drift & Cross-Dependency Checks** | Live `handle_new_user()` trigger body vs `profiles.monthly_budget`/`total_savings`, live `tasks.completed` presence, and `unlock_achievement` compatibility. | Prevents silent signup failure or runtime SQL errors if `20260801010000` dropped financial columns from `profiles`. | Included below (`G1`) |
| **G2 — Remaining Security, Task/Goal & Realtime Checks** | RLS/privileges across `friends`, `friend_requests`, `arenas`, `arena_members`, `arena_scores`, `arena_activity`, `hall_of_fame`, `goals`, `goal_milestones`, `tasks`, `task_completions`; `mark_task_wont_do` owner/`proacl`; `supabase_realtime` publication. | Verifies unpatched social/arena surfaces, `20261013010000` hardening, overlapping policy names, and Realtime replication. | Included below (`G2`) |

---

## 2. G0 & G1 Read-Only Diagnostic Queries (Copy-Paste Ready)

```sql
-- G0a. Safely discover schema_migrations columns (do NOT assume `name` exists across all CLI versions)
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'supabase_migrations'
  AND table_name = 'schema_migrations'
ORDER BY ordinal_position;

-- G0b. Retrieve all applied migration rows safely using SELECT *
SELECT *
FROM supabase_migrations.schema_migrations
ORDER BY version;

-- G1a. Check live columns on profiles and tasks (080101 and 080102 vs 080103 drift)
SELECT table_name, column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (
    (table_name = 'profiles' AND column_name IN ('monthly_budget', 'total_savings', 'friend_code', 'level', 'daily_challenge_claims'))
    OR (table_name = 'tasks' AND column_name IN ('completed', 'status'))
    OR (table_name = 'task_completions' AND column_name IN ('completed', 'status'))
  )
ORDER BY table_name, column_name;

-- G1b. Inspect live auth.users -> profiles signup trigger and friendship/goal triggers
SELECT n.nspname AS schema_name, p.proname AS function_name, pg_get_functiondef(p.oid) AS function_def
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname IN ('public', 'private')
  AND p.proname IN ('handle_new_user', 'unlock_achievement', 'mark_task_wont_do', 'handle_friendship_arena_enrollment')
ORDER BY n.nspname, p.proname;
```

---

## 3. Summary of `V1–V7` (`20261112000000` Gate) & Expected Baseline

> Run **in order (`V1` → `V7`)**; if any check diverges from expected or `V7` returns **any** invalid row, **STOP** and do not apply `20261112000000`.

| Check | Target | Expected State Before `20261112000000` (`[REPORTED]` Baseline) |
|---|---|---|
| **V1** | `pg_policies` on `focus_sessions` | 4 policies (`"Users can view/insert/update/delete own sessions"` for `authenticated`); inspect `qual` (SELECT/UPDATE/DELETE) and `with_check` (INSERT/UPDATE). |
| **V2a** | `information_schema.table_privileges` (`anon`, `authenticated`, `service_role`) | `anon` and `authenticated` expected to hold all 7 privileges prior to migration; record actual `service_role` privileges without assuming. |
| **V2b** | `pg_class.relacl` via `aclexplode` for `PUBLIC` (`grantee = 0`) | Record actual rows (`0` rows or granted privileges — both are valid before idempotent `REVOKE ... FROM PUBLIC`). |
| **V3** | `information_schema.column_privileges` (`anon`, `authenticated`, `service_role`, `PUBLIC`) | Record actual column grants on live 5 columns (`id`, `user_id`, `session_date`, `minutes`, `sessions_count`). |
| **V4** | `pg_proc` for `log_focus_session`, `calculate_streak`, `get_current_streak` | Owner `postgres`, `SECURITY DEFINER = true`, `search_path = public`, return columns: `log_focus_session` (`session_date TEXT`, `streak INTEGER`), `calculate_streak` (`r_streak INTEGER`, `r_last_active_date TEXT`), `get_current_streak` (`streak INTEGER`, `last_active_date TEXT`). Confirming live signatures prevents `CREATE OR REPLACE` failures (`[UNKNOWN]`). |
| **V5** | `has_function_privilege` (`anon`, `authenticated`, `service_role`) | `calculate_streak`: `(false, false, true)`; `get_current_streak` & `log_focus_session`: `(false, true, true)`. |
| **V6** | `information_schema.columns` on `focus_sessions` | Exactly 5 columns (`id uuid`, `user_id uuid`, `session_date text`, `minutes integer`, `sessions_count integer`); **no `created_at`**. |
| **V7a–V7g** | All-row `session_date` date validation (`V7d/V7e` via `pg_input_is_valid` on PG 16+; `V7f/V7g` fallback on PG < 16) | **0** NULL, **0** empty, **0** non-ISO, **0** invalid calendar dates. Required because `MAX(session_date)::date` in `calculate_streak` would otherwise crash on invalid strings below `MAX`. |

---

## 4. Summary of `L1–L6` (Streak Overhaul Phase 2 Gate)

Defined in [`PHASE_1B_DATABASE_VERIFICATION.md#L135-L216`](../../PHASE_1B_DATABASE_VERIFICATION.md#L135-L216):
- **`L1`:** `information_schema.columns` for `focus_sessions`, `profiles`, `daily_progress_snapshots`, `events`.
- **`L2`:** `pg_index` unique constraints and index definitions on those 4 tables.
- **`L3`:** Non-internal `pg_trigger` definitions on those 4 tables.
- **`L4`:** RLS enabled (`relrowsecurity`, `relforcerowsecurity`) and `pg_policies` on those 4 tables.
- **`L5`:** `pg_proc` metadata (`arguments`, `return_definition`, `owner`, `security_definer`, `proconfig`) for `log_focus_session`, `calculate_streak`, `get_current_streak`, `claim_daily_goal`, `claim_daily_challenge`, `unlock_achievement`, `private.award_xp_internal`.
- **`L6`:** `has_function_privilege` across `PUBLIC`, `anon`, `authenticated`, `service_role` for `log_focus_session`, `calculate_streak`, `get_current_streak`.

---

## 5. `G2` — Remaining Security, Task/Goal Lockdown & Realtime Pack (`SELECT`-Only)

Execute these read-only queries in the Supabase SQL Editor to verify live security posture across social/arena, goals, tasks, and Realtime objects (`[UNKNOWN]` until run):

```sql
-- G2a. RLS enabled status across Social, Arena, Goals, and Tasks tables
-- Purpose: Confirm RLS is enabled on all 11 tables (no unprotected table exposure).
-- Interpretation: Expect rls_enabled = true on every row.
SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS force_rls
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'friends', 'friend_requests', 'arenas', 'arena_members', 'arena_scores',
    'arena_activity', 'hall_of_fame', 'goals', 'goal_milestones', 'tasks', 'task_completions'
  )
ORDER BY c.relname;

-- G2b. Active RLS policies across the 11 tables (plus profiles duplicate-policy check)
-- Purpose: Inspect exact live policy names, target roles, qual, and with_check; detect overlapping
--          policy accumulation across 0525/0726/0727/072810 vs 0729000000.
-- Interpretation: Verify whether legacy policy names coexist or open WITH CHECK (true) policies exist.
SELECT tablename, policyname, cmd, permissive, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
    'profiles', 'friends', 'friend_requests', 'arenas', 'arena_members', 'arena_scores',
    'arena_activity', 'hall_of_fame', 'goals', 'goal_milestones', 'tasks', 'task_completions'
  )
ORDER BY tablename, cmd, policyname;

-- G2c. Table-level and column-level privileges across the 11 tables
-- Purpose: Confirm whether 20261013010000 column-level grants on goals/goal_milestones are live
--          and whether tasks/task_completions/arena_scores retain blanket client write grants.
-- Interpretation: On goals/goal_milestones, expect authenticated INSERT/UPDATE on allowed columns only;
--                 flag any unexpected PUBLIC or anon grants.
SELECT table_name, grantee, privilege_type
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND table_name IN (
    'friends', 'friend_requests', 'arenas', 'arena_members', 'arena_scores',
    'arena_activity', 'hall_of_fame', 'goals', 'goal_milestones', 'tasks', 'task_completions'
  )
  AND grantee IN ('PUBLIC', 'anon', 'authenticated', 'service_role')
ORDER BY table_name, grantee, privilege_type;

SELECT table_name, grantee, column_name, privilege_type
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND table_name IN (
    'friends', 'friend_requests', 'arenas', 'arena_members', 'arena_scores',
    'arena_activity', 'hall_of_fame', 'goals', 'goal_milestones', 'tasks', 'task_completions'
  )
  AND grantee IN ('PUBLIC', 'anon', 'authenticated', 'service_role')
ORDER BY table_name, grantee, column_name, privilege_type;

-- G2d. Inspect mark_task_wont_do owner, SECURITY DEFINER, search_path, proacl, and effective EXECUTE
-- Purpose: Confirm whether mark_task_wont_do (20260801020000/0801030000) still has PUBLIC EXECUTE
--          or missing OWNER TO postgres.
-- Interpretation: proacl IS NULL or '=X/...' indicates default PUBLIC EXECUTE is still open.
SELECT
  n.nspname AS schema_name,
  p.proname AS function_name,
  pg_get_function_arguments(p.oid) AS arguments,
  p.proowner::regrole AS owner,
  p.prosecdef AS security_definer,
  array_to_string(p.proconfig, ', ') AS config,
  p.proacl::text AS acl_raw,
  has_function_privilege('public', p.oid, 'EXECUTE') AS public_exec,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec,
  has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_exec
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND p.proname = 'mark_task_wont_do';

-- G2e. Verify supabase_realtime publication membership
-- Purpose: Confirm which tables are actively replicated over Supabase Realtime.
-- Interpretation: Expected baseline from migrations includes arena_scores, arena_members, arena_activity.
SELECT pubname, schemaname, tablename
FROM pg_publication_tables
WHERE pubname = 'supabase_realtime'
ORDER BY schemaname, tablename;
```

---

## 6. Checklist Locations in Repo / Artifacts

- **Full SQL for `L1–L6`:** [`PHASE_1B_DATABASE_VERIFICATION.md#L135-L216`](../../PHASE_1B_DATABASE_VERIFICATION.md#L135-L216)
- **Full SQL for `Q1–Q6` (`20261108000000`):** [`PHASE_3_STEP_2_PRE_APPLICATION_CHECKLIST.md#L138-L280`](../../PHASE_3_STEP_2_PRE_APPLICATION_CHECKLIST.md#L138-L280)
- **Tracked Repo `V1–V7` Baseline (`20261112000000`):** [`PHASE_3_STEP_3B_MIGRATION_REVIEW.md#L169-L459`](../../PHASE_3_STEP_3B_MIGRATION_REVIEW.md#L169-L459) *(earlier `V1–V7` numbering)*
- **Revised `V1–V7` Checklist (`V1`, `V2a`/`V2b`, `V3–V6`, `V7a–V7g`):** **External session artifact** (`phase3_step3b_pre_application_checklist.md` in the Antigravity conversation artifact directory; **not** a tracked repository file)
- **Post-migration checks for `20261107000000`:** [`20261107000000_secure_xp_event_ledger.sql#L128-L218`](../../supabase/migrations/20261107000000_secure_xp_event_ledger.sql#L128-L218)
