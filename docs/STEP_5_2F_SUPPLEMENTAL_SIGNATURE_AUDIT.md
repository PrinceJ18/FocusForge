# FocusForge — Step 5.2F Supplemental Audit: Function Signatures & Final Evidence

> **Audit File:** `docs/STEP_5_2F_SUPPLEMENTAL_SIGNATURE_AUDIT.md`  
> **Audit Date:** 2026-12-10  
> **Audit Scope:** Strictly Read-Only Supplemental Verification of Migration-Derived Function Signatures, Return Types, Overloads, and Gate `G2d` SQL Validity  
> **Preservation Notice:** Only this file was created. `docs/STEP_5_2F_FINAL_ACCEPTANCE_REPORT.md`, all 7 `docs/database/*.md` files, `docs/INDEX.md`, `docs/STATUS.md`, `docs/MASTER_CONTEXT.md`, `docs/DECISION_LOG.md`, `.agents/*`, `src/*`, `supabase/migrations/*`, and the pre-existing unstaged edit in `PHASE_1B_DATABASE_VERIFICATION.md` were untouched. Zero SQL was executed against Supabase, and zero Git operations were performed.  
> **Final Supplemental Verdict:** **`PASS WITH MINOR ISSUES`**

---

## 1. Scope & Read-Only Confirmation (`[VERIFIED]`)

This supplemental audit closes the signature-evidence gap identified in ChatGPT's independent review of [`docs/STEP_5_2F_FINAL_ACCEPTANCE_REPORT.md`](./STEP_5_2F_FINAL_ACCEPTANCE_REPORT.md) and validates the static PostgreSQL SQL correctness of Gate `G2d` in [`docs/database/LIVE_VERIFICATION_GATES.md#L143-L162`](./database/LIVE_VERIFICATION_GATES.md#L143-L162).

- **Sources inspected:** All `46` SQL migration files under `supabase/migrations/*.sql`, [`docs/STEP_5_2F_FINAL_ACCEPTANCE_REPORT.md`](./STEP_5_2F_FINAL_ACCEPTANCE_REPORT.md), [`docs/database/RPCS_AND_TRIGGERS.md`](./database/RPCS_AND_TRIGGERS.md), [`docs/database/LIVE_VERIFICATION_GATES.md`](./database/LIVE_VERIFICATION_GATES.md), [`PHASE_1B_DATABASE_VERIFICATION.md`](../PHASE_1B_DATABASE_VERIFICATION.md#L195-L218), and [`PHASE_3_STEP_3B_MIGRATION_REVIEW.md`](../PHASE_3_STEP_3B_MIGRATION_REVIEW.md#L235-L265).
- **Evidence rules applied:** Every argument list and return type below is copied directly from the final effective `CREATE [OR REPLACE] FUNCTION` header in `supabase/migrations/*.sql` (never inferred). Live database state (`pg_proc`, `pg_trigger`, `pg_roles`) remains **`[UNKNOWN]`** pending manual operator execution of live SQL gates.

---

## 2. Complete Migration-Derived Function Signature Inventory (`29 / 29`)

*Convention:* Unqualified function names (`log_focus_session` in `20260706180000`, `generate_unique_friend_code` and `auto_set_friend_code` in `20260726020000`, `generate_unique_friend_code` in `20260728000000`) resolve to `public` under PostgreSQL default migration search path and were later schema-qualified (`public.*`) where replaced. Repeated `CREATE OR REPLACE FUNCTION` headers for the same schema, name, and argument types replace the same `pg_proc` routine in place and are counted once.

### 2.1 Private Schema Functions (`3` Total: `2` Non-Trigger + `1` Trigger)

| Function Name | Schema | Argument Signature (Ordered Types) | Return Type | Trigger Function | Trigger Association | First Definition | Latest Definition | Drop / Replacement History | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| `award_xp_internal` | `private` | `(UUID, INTEGER, TEXT, TEXT, TEXT, JSONB DEFAULT '{}'::jsonb)` | `INTEGER` | No | — | [`20260711120000#L46`](../supabase/migrations/20260711120000_progression_xp_foundation.sql#L46) | [`20260711120000#L46`](../supabase/migrations/20260711120000_progression_xp_foundation.sql#L46) | Single `CREATE OR REPLACE FUNCTION`; `ALTER OWNER TO postgres` at `#L144`. No `DROP`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `is_valid_task_occurrence` | `private` | `(DATE, TEXT, INTEGER, TEXT[], DATE, DATE)` | `BOOLEAN` | No | — | [`20260711123000#L6`](../supabase/migrations/20260711123000_task_completion_xp_pipeline.sql#L6) | [`20260711123000#L6`](../supabase/migrations/20260711123000_task_completion_xp_pipeline.sql#L6) | Single `CREATE OR REPLACE FUNCTION`; `ALTER OWNER TO postgres` at `#L102`. No `DROP`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `enforce_milestone_ownership` | `private` | `()` | `TRIGGER` | Yes | `trg_enforce_milestone_ownership` (`BEFORE INSERT OR UPDATE` on `public.goal_milestones`, [`20261013010000#L71`](../supabase/migrations/20261013010000_goals_milestones_security_hardening.sql#L71)) | [`20261013010000#L32`](../supabase/migrations/20261013010000_goals_milestones_security_hardening.sql#L32) | [`20261013010000#L32`](../supabase/migrations/20261013010000_goals_milestones_security_hardening.sql#L32) | Single `CREATE OR REPLACE FUNCTION`; `ALTER OWNER TO postgres` at `#L68`. No `DROP FUNCTION`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |

### 2.2 Public Non-Trigger Functions (`18` Total)

| Function Name | Schema | Argument Signature (Ordered Types) | Return Type | Trigger Function | Trigger Association | First Definition | Latest Definition | Drop / Replacement History | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| `log_focus_session` | `public` | `(DATE, INTEGER, TEXT, DATE)` | `TABLE (id UUID, user_id UUID, session_date TEXT, minutes INTEGER, sessions_count INTEGER, xp_earned INTEGER, total_xp INTEGER, streak INTEGER, last_active_date TEXT)` | No | — | [`20260706180000#L79`](../supabase/migrations/20260706180000_focus_sessions_uniqueness.sql#L79) *(3-arg `(DATE, INTEGER, TEXT)`)* | [`20261112000000#L118`](../supabase/migrations/20261112000000_secure_focus_sessions.sql#L118) *(pending)* | `20260706180000#L79` (3-arg) → dropped at `20260707120000#L67`; pre-drop `20260707120000#L68` + initial 4-arg `CREATE` at `#L70` → explicit `DROP` (`20260708180000#L25`) + recreation (`#L27`) → subsequent `CREATE OR REPLACE` (`20261112000000#L118`). | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `calculate_streak` | `public` | `(UUID, DATE)` | `TABLE (r_streak INTEGER, r_last_active_date TEXT)` | No | — | [`20260707120000#L4`](../supabase/migrations/20260707120000_streak_calculation_repair.sql#L4) | [`20261112000000#L267`](../supabase/migrations/20261112000000_secure_focus_sessions.sql#L267) *(pending)* | `CREATE OR REPLACE` at `20260707120000#L4` → `CREATE OR REPLACE` at `20261112000000#L267` (`OWNER TO postgres` `#L334`). No `DROP`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `get_current_streak` | `public` | `(DATE)` | `TABLE (streak INTEGER, last_active_date TEXT)` | No | — | [`20260707120000#L219`](../supabase/migrations/20260707120000_streak_calculation_repair.sql#L219) | [`20261112000000#L341`](../supabase/migrations/20261112000000_secure_focus_sessions.sql#L341) *(pending)* | `CREATE OR REPLACE` at `20260707120000#L219` *(returned `current_streak`)* → `CREATE OR REPLACE` at `20261112000000#L341` *(corrected to `streak`, `OWNER TO postgres` `#L400`)*. No `DROP`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `complete_task` | `public` | `(UUID, DATE)` | `JSONB` | No | — | [`20260711123000#L108`](../supabase/migrations/20260711123000_task_completion_xp_pipeline.sql#L108) | [`20260801030000#L28`](../supabase/migrations/20260801030000_task_status_v2_safe.sql#L28) | `CREATE OR REPLACE` at `20260711123000#L108` → `20260801020000#L35` → `20260801030000#L28`. No `DROP`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `uncomplete_task` | `public` | `(UUID, DATE)` | `JSONB` | No | — | [`20260711123000#L260`](../supabase/migrations/20260711123000_task_completion_xp_pipeline.sql#L260) | [`20260801030000#L121`](../supabase/migrations/20260801030000_task_status_v2_safe.sql#L121) | `CREATE OR REPLACE` at `20260711123000#L260` → `20260801020000#L127` → `20260801030000#L121`. No `DROP`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `mark_task_wont_do` | `public` | `(UUID, DATE)` | `JSONB` | No | — | [`20260801020000#L164`](../supabase/migrations/20260801020000_task_status_v2.sql#L164) | [`20260801030000#L158`](../supabase/migrations/20260801030000_task_status_v2_safe.sql#L158) | `CREATE OR REPLACE` at `20260801020000#L164` → `20260801030000#L158`. No `DROP`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `complete_milestone` | `public` | `(UUID)` | `JSONB` | No | — | [`20261013000000#L151`](../supabase/migrations/20261013000000_goals_and_milestones.sql#L151) | [`20261013010000#L206`](../supabase/migrations/20261013010000_goals_milestones_security_hardening.sql#L206) | `CREATE OR REPLACE` at `20261013000000#L151` → `20261013010000#L206`. No `DROP`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `uncomplete_milestone` | `public` | `(UUID)` | `JSONB` | No | — | [`20261013000000#L279`](../supabase/migrations/20261013000000_goals_and_milestones.sql#L279) | [`20261013010000#L341`](../supabase/migrations/20261013010000_goals_milestones_security_hardening.sql#L341) | `CREATE OR REPLACE` at `20261013000000#L279` → `20261013010000#L341`. No `DROP`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `complete_goal` | `public` | `(UUID)` | `JSONB` | No | — | [`20261013000000#L350`](../supabase/migrations/20261013000000_goals_and_milestones.sql#L350) | [`20261013010000#L413`](../supabase/migrations/20261013010000_goals_milestones_security_hardening.sql#L413) | `CREATE OR REPLACE` at `20261013000000#L350` → `20261013010000#L413`. No `DROP`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `unlock_achievement` | `public` | `(TEXT)` | `JSONB` | No | — | [`20260712210000#L3`](../supabase/migrations/20260712210000_server_authoritative_achievements.sql#L3) | [`20260712210000#L3`](../supabase/migrations/20260712210000_server_authoritative_achievements.sql#L3) | Single `CREATE OR REPLACE`; `ALTER OWNER TO postgres` at `#L233`. No `DROP`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `unlock_milestone` | `public` | `(text, text, text, text)` | `json` | No | — | [`20260715121000#L11`](../supabase/migrations/20260715121000_server_authoritative_milestones.sql#L11) | [`20260715121000#L11`](../supabase/migrations/20260715121000_server_authoritative_milestones.sql#L11) | Single `CREATE OR REPLACE` at `20260715121000#L11`; grants patched in [`20260715122000#L11-L13`](../supabase/migrations/20260715122000_server_authoritative_security_patch.sql#L11-L13). No `DROP`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `claim_daily_goal` | `public` | `(date, text DEFAULT 'all', int DEFAULT 10)` | `json` | No | — | [`20260715120000#L19`](../supabase/migrations/20260715120000_server_authoritative_daily_claims.sql#L19) | [`20261108000000#L46`](../supabase/migrations/20261108000000_fix_daily_xp_rpcs.sql#L46) *(pending)* | `CREATE OR REPLACE` at `20260715120000#L19` → grants patched `20260715122000#L3-L5` → `CREATE OR REPLACE` at `20261108000000#L46` (`OWNER TO postgres` `#L81`). No `DROP`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `claim_daily_challenge` | `public` | `(text, date, int DEFAULT 20)` | `json` | No | — | [`20260715120000#L97`](../supabase/migrations/20260715120000_server_authoritative_daily_claims.sql#L97) | [`20261108000000#L115`](../supabase/migrations/20261108000000_fix_daily_xp_rpcs.sql#L115) *(pending)* | `CREATE OR REPLACE` at `20260715120000#L97` → grants patched `20260715122000#L7-L9` → `CREATE OR REPLACE` at `20261108000000#L115` (`OWNER TO postgres` `#L175`). No `DROP`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `get_lifetime_focus_stats` | `public` | `()` | `TABLE (total_minutes BIGINT, total_sessions BIGINT)` | No | — | [`20261005000000#L37`](../supabase/migrations/20261005000000_aggregate_rpc_foundation.sql#L37) | [`20261005000000#L37`](../supabase/migrations/20261005000000_aggregate_rpc_foundation.sql#L37) | Single `CREATE OR REPLACE`. No `DROP`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `get_lifetime_task_stats` | `public` | `()` | `TABLE (completed_tasks BIGINT)` | No | — | [`20261005000000#L93`](../supabase/migrations/20261005000000_aggregate_rpc_foundation.sql#L93) | [`20261005000000#L93`](../supabase/migrations/20261005000000_aggregate_rpc_foundation.sql#L93) | Single `CREATE OR REPLACE`. No `DROP`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `get_available_months` | `public` | `()` | `TABLE (month TEXT)` | No | — | [`20261005000000#L159`](../supabase/migrations/20261005000000_aggregate_rpc_foundation.sql#L159) | [`20261005000000#L159`](../supabase/migrations/20261005000000_aggregate_rpc_foundation.sql#L159) | Single `CREATE OR REPLACE`. No `DROP`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `is_arena_member` | `public` | `(UUID, UUID)` | `BOOLEAN` | No | — | [`20260815000000#L8`](../supabase/migrations/20260815000000_arena_rls_security_definer_patch.sql#L8) | [`20260815000000#L8`](../supabase/migrations/20260815000000_arena_rls_security_definer_patch.sql#L8) | Single `CREATE OR REPLACE`. No `DROP`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `generate_unique_friend_code` | `public` | `()` | `TEXT` | No | — | [`20260726020000#L11`](../supabase/migrations/20260726020000_add_friend_code_to_profiles.sql#L11) *(unqualified)* | [`20260729000000#L16`](../supabase/migrations/20260729000000_friends_bootstrap.sql#L16) | `CREATE OR REPLACE` at `20260726020000#L11` → `20260728000000#L10` → `20260728100000#L45` → `20260729000000#L16`. No `DROP`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |

### 2.3 Public Trigger Functions (`8` Total)

| Function Name | Schema | Argument Signature (Ordered Types) | Return Type | Trigger Function | Trigger Association | First Definition | Latest Definition | Drop / Replacement History | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| `handle_new_user` | `public` | `()` | `trigger` | Yes | `on_auth_user_created` (`AFTER INSERT` on `auth.users`, latest [`20260729000000#L170`](../supabase/migrations/20260729000000_friends_bootstrap.sql#L170)) | [`20260728000000#L31`](../supabase/migrations/20260728000000_friends_system_production.sql#L31) | [`20260729000000#L126`](../supabase/migrations/20260729000000_friends_bootstrap.sql#L126) | `CREATE OR REPLACE` at `20260728000000#L31` → `20260728100000#L67` → `20260729000000#L126`. No `DROP FUNCTION`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `auto_set_friend_code` | `public` | `()` | `TRIGGER` | Yes | `trg_auto_set_friend_code` (`BEFORE INSERT` on `public.profiles`, [`20260726020000#L44`](../supabase/migrations/20260726020000_add_friend_code_to_profiles.sql#L44)) | [`20260726020000#L32`](../supabase/migrations/20260726020000_add_friend_code_to_profiles.sql#L32) *(unqualified)* | [`20260726020000#L32`](../supabase/migrations/20260726020000_add_friend_code_to_profiles.sql#L32) | Single `CREATE OR REPLACE`. No `DROP FUNCTION`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `prevent_friend_code_update` | `public` | `()` | `trigger` | Yes | `enforce_friend_code_immutability` (`BEFORE UPDATE` on `public.profiles WHEN (OLD.friend_code IS NOT NULL)`, [`20260729000000#L119`](../supabase/migrations/20260729000000_friends_bootstrap.sql#L119)) | [`20260729000000#L108`](../supabase/migrations/20260729000000_friends_bootstrap.sql#L108) | [`20260729000000#L108`](../supabase/migrations/20260729000000_friends_bootstrap.sql#L108) | Single `CREATE OR REPLACE`. No `DROP FUNCTION`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `update_friend_requests_updated_at` | `public` | `()` | `trigger` | Yes | `set_friend_requests_updated_at` (`BEFORE UPDATE` on `public.friend_requests`, [`20260729000000#L207`](../supabase/migrations/20260729000000_friends_bootstrap.sql#L207)) | [`20260729000000#L198`](../supabase/migrations/20260729000000_friends_bootstrap.sql#L198) | [`20260729000000#L198`](../supabase/migrations/20260729000000_friends_bootstrap.sql#L198) | Single `CREATE OR REPLACE`. No `DROP FUNCTION`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `handle_friendship_arena_enrollment` | `public` | `()` | `TRIGGER` | Yes | `on_friendship_created` (`AFTER INSERT OR UPDATE` on `public.friends WHEN (NEW.deleted_at IS NULL)`, latest [`20260802000000#L314`](../supabase/migrations/20260802000000_consolidated_schema_sync.sql#L314)) | [`20260801000000#L6`](../supabase/migrations/20260801000000_live_arena_automation.sql#L6) | [`20260802000000#L277`](../supabase/migrations/20260802000000_consolidated_schema_sync.sql#L277) | `CREATE OR REPLACE` at `20260801000000#L6` → `20260802000000#L277`. No `DROP FUNCTION`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `update_arenas_updated_at` | `public` | `()` | `trigger` | Yes | `set_arenas_updated_at` (`BEFORE UPDATE` on `public.arenas`, latest [`20260812000000#L278`](../supabase/migrations/20260812000000_arena_schema_repair.sql#L278)) | [`20260730000000#L40`](../supabase/migrations/20260730000000_arena_foundation.sql#L40) | [`20260812000000#L269`](../supabase/migrations/20260812000000_arena_schema_repair.sql#L269) | `CREATE OR REPLACE` at `20260730000000#L40` → `20260802000000#L127` → `20260812000000#L269`. No `DROP FUNCTION`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `compute_arena_total_score` | `public` | `()` | `trigger` | Yes | `trg_compute_arena_total_score` (`BEFORE INSERT OR UPDATE` on `public.arena_scores`, conditional in [`20260812000000#L183-L190`](../supabase/migrations/20260812000000_arena_schema_repair.sql#L183-L190)) | [`20260812000000#L160`](../supabase/migrations/20260812000000_arena_schema_repair.sql#L160) | [`20260812000000#L160`](../supabase/migrations/20260812000000_arena_schema_repair.sql#L160) | Single `CREATE OR REPLACE` (`pg_proc` always created; trigger object attached only if `arena_scores.total_score` is non-generated). | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |
| `update_daily_progress_snapshots_updated_at` | `public` | `()` | `TRIGGER` | Yes | `tr_daily_progress_snapshots_updated_at` (`BEFORE UPDATE` on `public.daily_progress_snapshots`, [`20260824#L53`](../supabase/migrations/20260824_create_daily_progress_snapshots.sql#L53)) | [`20260824#L43`](../supabase/migrations/20260824_create_daily_progress_snapshots.sql#L43) | [`20260824#L43`](../supabase/migrations/20260824_create_daily_progress_snapshots.sql#L43) | Single `CREATE OR REPLACE`. No `DROP FUNCTION`. | `VERIFIED` (repo SQL) / `UNKNOWN` (live DB) |

---

## 3. Overload Analysis & `DROP FUNCTION` Verification (`[VERIFIED]`)

Scanning all `46` SQL files under `supabase/migrations/*.sql` yields exactly **`52`** `CREATE OR REPLACE FUNCTION` statements (`0` bare `CREATE FUNCTION` statements without `OR REPLACE`; `4` additional grep hits are SQL comments `-- ...`, `0` dynamic-SQL `EXECUTE` function definitions), **`3`** `DROP FUNCTION` statements, and `0` `CREATE PROCEDURE` statements. Note that `public.compute_arena_total_score()` is defined as a top-level `CREATE OR REPLACE FUNCTION` ([`20260812000000#L160`](../supabase/migrations/20260812000000_arena_schema_repair.sql#L160)), while its trigger attachment `trg_compute_arena_total_score` (`#L185`) is inside a conditional `DO $$` block.

1. **Do any two surviving functions share the same `(schema, name)` with different argument signatures?**  
   **No (`[VERIFIED]` across migration files).** All `29` distinct surviving `(schema, function_name, ordered_arg_types)` identities map `1:1` to `(schema, function_name)` (`0` surviving overloads in repository SQL). Keyed strictly by `(schema, function_name, ordered_arg_types)`, **`15`** historical identities (`14` surviving + `1` dropped 3-arg `log_focus_session`) have `1` definition (`15` statements) and **`15`** surviving identities have multiple definitions (`9×2 + 5×3 + 1×4 = 37` statements; `15 + 37 = 52`). Across the `30` historical signatures (`29` surviving + `1` dropped), the **`22`** subsequent same-identity definitions (`9×1 + 5×2 + 1×3`) classify into **`21`** replacements without an intervening `DROP` (including `20261112000000#L118`) plus **`1`** recreation after an intervening `DROP` (`20260708180000#L25,#L27` on 4-arg `log_focus_session`), with **`1`** argument-signature transition (`public.log_focus_session` `3` args → `4` args).
2. **Is every `DROP FUNCTION` statement accounted for?**  
   **Yes (`3 / 3` `[VERIFIED]`):**
   - [`20260707120000_streak_calculation_repair.sql#L67`](../supabase/migrations/20260707120000_streak_calculation_repair.sql#L67): `DROP FUNCTION IF EXISTS public.log_focus_session(DATE, INTEGER, TEXT);`
   - [`20260707120000_streak_calculation_repair.sql#L68`](../supabase/migrations/20260707120000_streak_calculation_repair.sql#L68): `DROP FUNCTION IF EXISTS public.log_focus_session(DATE, INTEGER, TEXT, DATE);`
   - [`20260708180000_fix_events_index_and_constraint.sql#L25`](../supabase/migrations/20260708180000_fix_events_index_and_constraint.sql#L25): `DROP FUNCTION IF EXISTS public.log_focus_session(DATE, INTEGER, TEXT, DATE);`
3. **Was the historical 3-argument `public.log_focus_session(DATE, INTEGER, TEXT)` dropped before replacement?**  
   **Yes (`[VERIFIED]`).** It was created in [`20260706180000#L79`](../supabase/migrations/20260706180000_focus_sessions_uniqueness.sql#L79) (unqualified `log_focus_session` in `public`) and explicitly dropped at [`20260707120000#L67`](../supabase/migrations/20260707120000_streak_calculation_repair.sql#L67) immediately before the 4-argument `public.log_focus_session(DATE, INTEGER, TEXT, DATE)` definition at `#L70`.
4. **Live `pg_proc` caveat (`[UNKNOWN]`):** Whether any out-of-band function overload or legacy 3-arg `log_focus_session` survives in the live Supabase database cannot be proven statically; verify live with `pg_proc` (`V4` / `G1b` / `G2d`).

---

## 4. Function-Count Reconciliation (`[VERIFIED]`)

Every category and definition-history count reconciles mathematically across [`STEP_5_2F_FINAL_ACCEPTANCE_REPORT.md`](./STEP_5_2F_FINAL_ACCEPTANCE_REPORT.md), [`RPCS_AND_TRIGGERS.md`](./database/RPCS_AND_TRIGGERS.md), and the `52` `CREATE OR REPLACE FUNCTION` / `3` `DROP FUNCTION` statements verified in Section 2:

| Metric | Exact Count | Partition Check | Evidence |
|---|---|---|---|
| Private non-trigger functions | **`2`** | `award_xp_internal`, `is_valid_task_occurrence` | `VERIFIED` (repo SQL) |
| Public non-trigger functions | **`18`** | `3` focus/streak + `6` tasks/goals/milestones + `7` achievements/claims/analytics + `2` arena/friends | `VERIFIED` (repo SQL) |
| Private trigger functions | **`1`** | `enforce_milestone_ownership` | `VERIFIED` (repo SQL) |
| Public trigger functions | **`8`** | `handle_new_user`, `auto_set_friend_code`, `prevent_friend_code_update`, `update_friend_requests_updated_at`, `handle_friendship_arena_enrollment`, `update_arenas_updated_at`, `compute_arena_total_score`, `update_daily_progress_snapshots_updated_at` | `VERIFIED` (repo SQL) |
| **Total trigger functions** | **`9`** | `1` private + `8` public | `VERIFIED` (repo SQL) |
| **Total distinct final `pg_proc` identities** | **`29`** | `2 + 18 + 1 + 8 = 29` (`20` non-trigger + `9` trigger = `29`; `3` private + `26` public = `29`) | `VERIFIED` (repo SQL) |
| **Identities with `1` definition (`1×`)** | **`15`** historical (`14` surviving + `1` dropped) | `3` private + `11` surviving public (`14 × 1 = 14`) + `1` dropped 3-arg `log_focus_session` (`1`) = `15` statements | `VERIFIED` (repo SQL) |
| **Identities with multiple definitions** | **`15`** surviving (`0` dropped) | `9` with `2×` (`18`) + `5` with `3×` (`15`, incl. 4-arg `log_focus_session`) + `1` with `4×` (`4`, `generate_unique_friend_code`) = `37` statements; `14 + 15 = 29` surviving (`15 + 37 = 52` total) | `VERIFIED` (repo SQL) |
| **Historical distinct `(schema, name, arg_types)`** | **`30`** | `29` surviving identities + `1` dropped 3-arg `public.log_focus_session(DATE, INTEGER, TEXT)` | `VERIFIED` (repo SQL) |
| **Subsequent same-identity definitions** | **`22`** | `9×1 + 5×2 + 1×3 = 22`: **`21`** replacements without intervening `DROP` (incl. `20261112000000#L118`) + **`1`** recreation after intervening `DROP` (`20260708180000#L25,#L27` on 4-arg `log_focus_session`) | `VERIFIED` (repo SQL) |
| **Argument-signature transitions** | **`1`** | `public.log_focus_session` (`3` args `20260706180000#L79` → dropped `20260707120000#L67` → `4` args `#L70`) | `VERIFIED` (repo SQL) |
| **Total `CREATE [OR REPLACE] FUNCTION` statements** | **`52`** | `15 + 37 = 52` (equivalently `30` initial definitions + `21` replacements + `1` recreation after `DROP` = `52`) | `VERIFIED` (repo SQL) |
| **Total `DROP FUNCTION` statements** | **`3`** | `20260707120000#L67`, `20260707120000#L68`, `20260708180000#L25` | `VERIFIED` (repo SQL) |
| **Surviving overloads in repo SQL** | **`0`** | Every surviving `(schema, name)` has `1` unique argument signature (live DB state `[UNKNOWN]`) | `VERIFIED` (repo SQL) |

*(Note: `9` trigger functions map to `9` migration-defined trigger attachments — `8` unconditional + `1` conditional `trg_compute_arena_total_score` in [`20260812000000#L183-L190`](../supabase/migrations/20260812000000_arena_schema_repair.sql#L183-L190) — whereas live **`pg_trigger`** objects remain **`[UNKNOWN]`** (`8` or `9` if matching migrations) and the migration-derived `pg_proc` surviving function identity count remains **`29`**.)*

---

## 5. Gate `G2d` SQL Validity Assessment (`docs/database/LIVE_VERIFICATION_GATES.md#L143-L162`)

Inspected SQL in [`docs/database/LIVE_VERIFICATION_GATES.md#L147-L162`](./database/LIVE_VERIFICATION_GATES.md#L147-L162):

```sql
SELECT
  n.nspname AS schema_name,
  p.proname AS function_name,
  pg_get_function_arguments(p.oid) AS arguments,
  p.proowner::regrole AS owner,
  p.prosecdef AS security_definer,
  array_to_string(p.proconfig, ', ') AS config,
  p.proacl::text AS acl_raw,
  has_function_privilege('PUBLIC', p.oid, 'EXECUTE') AS public_exec,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec,
  has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_exec
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND p.proname = 'mark_task_wont_do';
```

### Static Assessment Breakdown

1. **Read-Only Behavior:** **PASS (`[VERIFIED]`).** Pure catalog `SELECT` over `pg_catalog.pg_proc` and `pg_catalog.pg_namespace` invoking read-only metadata functions (`pg_get_function_arguments`, `array_to_string`, `has_function_privilege`) and `regrole`/`text` casts. No DDL, DML, or lock side effects.
2. **Argument Resolution:** **PASS (`[VERIFIED]`).** Passing `p.oid` (type `oid`) as the second argument resolves to PostgreSQL's `has_function_privilege(name, oid, text)` (`has_function_privilege_name_id`) signature unambiguously — avoiding `regprocedure` text parsing/overload risks — and `'EXECUTE'` is the valid privilege string for functions.
3. **Role Handling — Uppercase `'PUBLIC'` Runtime Failure Risk (`#L155`) [ISSUE IDENTIFIED]:**
   - In PostgreSQL's backend (`src/backend/utils/adt/acl.c` → `get_role_oid_or_public`), the first argument of `has_function_privilege(name, oid, text)` is checked via **case-sensitive `strcmp(rolname, "public") == 0`** before calling `get_role_oid(rolname, false)`.
   - Because `'PUBLIC'` is passed as a single-quoted string literal rather than an unquoted SQL keyword, PostgreSQL does **not** fold `'PUBLIC'` to lowercase `'public'`. Passing `'PUBLIC'` fails `strcmp(..., "public")`, looks up a literal role named `"PUBLIC"` in `pg_authid`, and **risks failing at runtime with `ERROR: role "PUBLIC" does not exist`** (official PostgreSQL documentation uses lowercase `'public'`).
   - *(Note: `L6` in [`PHASE_1B_DATABASE_VERIFICATION.md#L212`](../PHASE_1B_DATABASE_VERIFICATION.md#L212) shares the same `'PUBLIC'` literal inside `ARRAY['PUBLIC', ...]`, whereas [`PHASE_3_STEP_3B_MIGRATION_REVIEW.md#L256-L258`](../PHASE_3_STEP_3B_MIGRATION_REVIEW.md#L256-L258) queries `pg_roles` for `'anon'`, `'authenticated'`, `'service_role'` without `'PUBLIC'`.)*
4. **Supabase Named Roles (`#L156-L158`):** `'anon'`, `'authenticated'`, and `'service_role'` are Supabase-provisioned PostgreSQL roles rather than vanilla PostgreSQL defaults. Their existence in `pg_authid` depends on the target Supabase database environment (`[UNKNOWN]` statically) and fails with `role "..." does not exist` if run against a non-Supabase PostgreSQL instance.
5. **Action Required Before Live Execution:** Flagged for manual validation and recommended fix in a future documentation pass: change `'PUBLIC'` → `'public'` on `LIVE_VERIFICATION_GATES.md#L155` (and verify/guard `pg_roles` existence if executed outside standard Supabase). Meanwhile, `#L154` (`p.proacl::text`) safely shows `PUBLIC` ACL entries (`NULL` or `=X/...`).

---

## 6. Findings & Unresolved Uncertainties

| ID | Severity | Location | Finding / Uncertainty | Status |
|---|---|---|---|---|
| **SUP-01** | **Minor / Functional SQL Risk** | [`docs/database/LIVE_VERIFICATION_GATES.md#L155`](./database/LIVE_VERIFICATION_GATES.md#L155) | `has_function_privilege('PUBLIC', p.oid, 'EXECUTE')` uses uppercase `'PUBLIC'` instead of PostgreSQL's expected lowercase `'public'`, risking `ERROR: role "PUBLIC" does not exist` during live execution (`acl.c` `strcmp` check). Flagged for manual validation / correction before running `G2d`. | `[VERIFIED]` from PG semantics / `[UNKNOWN]` live execution |
| **SUP-02** | **Minor / Citation Typo** | [`docs/database/RPCS_AND_TRIGGERS.md#L56`](./database/RPCS_AND_TRIGGERS.md#L56) | `unlock_milestone` row cites `20260715122000#L11-13` (which patches `REVOKE`/`GRANT` only), whereas the function definition and `search_path` reside in [`20260715121000#L11-L20`](../supabase/migrations/20260715121000_server_authoritative_milestones.sql#L11-L20). Non-blocking; schedule cleanup when database docs are next unlocked. | `[VERIFIED]` |
| **SUP-03** | **Unresolved Live State** | Live Supabase DB | Exact live `pg_proc` signatures (including whether pending `20261112000000` / `20261108000000` are applied, whether any legacy overload survived, and whether `trg_compute_arena_total_score` is attached) remain `[UNKNOWN]` until live verification gates run. | `[UNKNOWN]` |

---

## 7. Final Supplemental Verdict

**Supplemental Verdict: `PASS WITH MINOR ISSUES`**

- **Signature & Overload Evidence:** **`PASS`** — All `29` migration-derived functions have verified argument types, return types, trigger associations, first/latest definitions, and `DROP`/`CREATE OR REPLACE` histories; `0` surviving overloads exist in repository SQL; and the `2 + 18 + 1 + 8 = 29` (`9` trigger functions) classification is fully reconciled.
- **Gate `G2d` SQL Validity:** **Flagged Minor Issue (`SUP-01`)** — Read-only and `p.oid`/`'EXECUTE'` resolution are valid, **but** uppercase `'PUBLIC'` at `LIVE_VERIFICATION_GATES.md#L155` risks a PostgreSQL `role "PUBLIC" does not exist` error unless changed to `'public'`, and `rpcs` documentation has one minor migration-filename citation typo (`SUP-02`).

**Stopped after Step 5.2F Supplemental Audit.** Awaiting ChatGPT's independent review and the user's explicit approval before proceeding.
