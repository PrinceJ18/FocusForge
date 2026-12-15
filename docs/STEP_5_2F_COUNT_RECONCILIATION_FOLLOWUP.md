# FocusForge — Step 5.2F Count Reconciliation: Follow-Up Audit

> **Report File:** `docs/STEP_5_2F_COUNT_RECONCILIATION_FOLLOWUP.md`  
> **Date:** 2026-12-10  
> **Scope:** Strictly Read-Only Re-Scan of All `46` SQL Migrations & Exact Per-Identity Function Reconciliation (`(schema, function_name, ordered_argument_types)`)  
> **Preservation Notice:** Created only this follow-up report. Did **not** overwrite `docs/STEP_5_2F_MINOR_FINDINGS_REMEDIATION_REPORT.md`, did **not** touch `SUP-01`/`SUP-02` fixes, `.agents/*`, `docs/INDEX.md`, `docs/STATUS.md`, `src/*`, `supabase/migrations/*`, or `PHASE_1B_DATABASE_VERIFICATION.md`. Zero SQL executed, zero live Supabase connections opened, and zero Git commands run.

---

## 1. Root Cause of the Prior Mathematical Discrepancy (`[VERIFIED]`)

Independent review of Section 6 in [`docs/STEP_5_2F_MINOR_FINDINGS_REMEDIATION_REPORT.md`](./STEP_5_2F_MINOR_FINDINGS_REMEDIATION_REPORT.md#L78-L90) caught a genuine grouping contradiction:

1. Row 5 (`Identities with multiple definitions`) previously stated `9 with 2× (18) + 4 with 3× (12) + 2 with 4× (8) = 38`. That grouped by **`(schema, function_name)`** (treating `1` definition of 3-arg `log_focus_session` + `3` definitions of 4-arg `log_focus_session` as one `"4×"` group).
2. Row 6 (`Replacement definitions preserving existing arg signature`) previously stated `9×1 + 4×2 + 1×3 = 20` plus `+ 2` on 4-arg `log_focus_session` (`= 22`). Writing `9 two-def, 4 three-def, 2 four-def` in Row 5 while using `9×1 + 4×2 + 1×3` in Row 6 conflated `(schema, name)` grouping with `(schema, name, ordered_argument_types)` grouping and did not reconcile cleanly on its own arithmetic (`9×1 + 4×2 + 2×3` would equal `23`, not `20`).

**Resolution:** When every migration statement is keyed strictly by exact identity **`(schema, function_name, ordered_argument_types)`**, `public.log_focus_session(DATE, INTEGER, TEXT)` (1 definition, dropped) and `public.log_focus_session(DATE, INTEGER, TEXT, DATE)` (3 definitions, surviving) are separated cleanly, producing **`30`** historical identities (`15 × 1 + 9 × 2 + 5 × 3 + 1 × 4 = 52` statements) and **`29`** surviving identities (`14 × 1 + 9 × 2 + 5 × 3 + 1 × 4 = 51` statements, with `9×1 + 5×2 + 1×3 = 22` subsequent same-identity definitions: **`21` replacements without an intervening `DROP` + `1` recreation after an intervening `DROP`**).

---

## 2. Scan Methodology Across All `46` SQL Migrations (`[VERIFIED]`)

1. Checked [`.agents/AGENTS.md`](../.agents/AGENTS.md), [`.agents/workflow.md`](../.agents/workflow.md), [`.agents/supabase-rules.md`](../.agents/supabase-rules.md), and [`.agents/security.md`](../.agents/security.md) before scanning.
2. Re-scanned all **`46`** `.sql` files under `supabase/migrations/` for:
   - `CREATE [OR REPLACE] FUNCTION`: **`52`** actual SQL statements (all `52` use `CREATE OR REPLACE FUNCTION`; `0` bare `CREATE FUNCTION` statements without `OR REPLACE`; `4` grep matches are SQL comments `-- ...`; `0` `CREATE PROCEDURE` statements; `0` dynamic-SQL `EXECUTE '...'` function definitions).
   - `DROP FUNCTION`: **`3`** statements (`20260707120000#L67`, `20260707120000#L68`, `20260708180000#L25`).
   - `CREATE SCHEMA`: Only `private` is created (`20260711120000#L6`, `20260711123000#L3`); `0` session-level `SET search_path` statements exist outside function headers. Under PostgreSQL's default migration `search_path`, the `4` schema-unqualified function statements (`20260706180000#L79`, `20260726020000#L11,#L32`, `20260728000000#L10`) resolve to `public`.
3. Keyed every definition strictly by **`(schema, function_name, ordered_argument_types)`** (ignoring parameter names and defaults for identity; noting `INT` = `INTEGER` alias in PostgreSQL).

---

## 3. Separate Accounting: `public.log_focus_session` Identities (`[VERIFIED]`)

Because `public.log_focus_session` underwent one argument-signature change, PostgreSQL identity rules split its history into **two distinct identities**:

| Identity `(schema, function_name, ordered_argument_types)` | Status | `CREATE` Statements (Exact Lines) | `DROP` Statements (Exact Lines) | Return Signature Evolution | Subsequent Same-Identity Definitions |
|---|---|---|---|---|---|
| **`public.log_focus_session(DATE, INTEGER, TEXT)`** | **Historical — DROPPED** | `1`: [`20260706180000#L79`](../supabase/migrations/20260706180000_focus_sessions_uniqueness.sql#L79) *(unqualified `log_focus_session`)* | `1`: [`20260707120000#L67`](../supabase/migrations/20260707120000_streak_calculation_repair.sql#L67) | 7-col `TABLE (id UUID, user_id UUID, session_date DATE, minutes INTEGER, sessions_count INTEGER, xp_earned INTEGER, total_xp INTEGER)` | **`0`** |
| **`public.log_focus_session(DATE, INTEGER, TEXT, DATE)`** | **SURVIVING** *(pending `20261112000000`)* | `3`: [`20260707120000#L70`](../supabase/migrations/20260707120000_streak_calculation_repair.sql#L70) *(initial CREATE)* → [`20260708180000#L27`](../supabase/migrations/20260708180000_fix_events_index_and_constraint.sql#L27) *(recreation after DROP)* → [`20261112000000#L118`](../supabase/migrations/20261112000000_secure_focus_sessions.sql#L118) *(subsequent `CREATE OR REPLACE`)* | `2`: [`20260707120000#L68`](../supabase/migrations/20260707120000_streak_calculation_repair.sql#L68) *(pre-drop guard before initial `#L70`)*, [`20260708180000#L25`](../supabase/migrations/20260708180000_fix_events_index_and_constraint.sql#L25) *(explicit `DROP` before `#L27` recreation)* | `20260707`/`20260708`: 9-col `TABLE (... session_date DATE, ..., current_streak INTEGER, last_active_date TEXT)` → `20261112`: 9-col `TABLE (... session_date TEXT, ..., streak INTEGER, last_active_date TEXT)` | **`2`** (`1` recreation after intervening `DROP` at `20260708180000#L27` + `1` replacement without intervening `DROP` at `20261112000000#L118`) |

- **Argument-signature transitions (`1` total):** Dropping `public.log_focus_session(DATE, INTEGER, TEXT)` at `20260707120000#L67` and replacing it with `public.log_focus_session(DATE, INTEGER, TEXT, DATE)` at `20260707120000#L70`.
- **All `3 / 3` `DROP FUNCTION` statements accounted for:** `20260707120000#L67` (`3`-arg retirement), `20260707120000#L68` (`4`-arg pre-drop guard before initial `CREATE`), and `20260708180000#L25` (`4`-arg explicit `DROP` before `#L27` recreation).

---

## 4. Complete Per-Identity Inventory (`30` Historical = `29` Surviving + `1` Dropped)

### 4.1 Dropped / Historical-Only Identities (`1` Identity, `1` `CREATE`, `1` `DROP`, `0` Replacements)

| # | Schema | Function Name | Ordered Argument Types | Effective / Historical Return Type | `CREATE` Count | Replacements | `DROP` Count | Migration & Line Evidence (`CREATE` / `DROP`) | Status & Classification |
|---|---|---|---|---|---|---|---|---|---|
| H1 | `public` | `log_focus_session` | `(DATE, INTEGER, TEXT)` | `TABLE (id UUID, user_id UUID, session_date DATE, minutes INTEGER, sessions_count INTEGER, xp_earned INTEGER, total_xp INTEGER)` | `1` | `0` | `1` | **CREATE:** [`20260706180000#L79`](../supabase/migrations/20260706180000_focus_sessions_uniqueness.sql#L79) *(unqualified)* · **DROP:** [`20260707120000#L67`](../supabase/migrations/20260707120000_streak_calculation_repair.sql#L67) | **Dropped** (`[VERIFIED]` repo SQL / `[UNKNOWN]` live DB) |

### 4.2 Surviving Identities (`29` Identities, `51` `CREATE`s, `2` `DROP`s, `22` Subsequent Same-Identity Definitions: `21` Replacements + `1` Recreation After `DROP`)

#### A. Surviving Identities Defined `1×` (`14` Identities: `3` `private` + `11` `public` = `14` `CREATE`s, `0` Replacements)

| # | Schema | Function Name | Ordered Argument Types | Effective Return Type | Trigger? | `CREATE` Count | Replacements | `DROP` Count | Migration & Line Evidence | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `private` | `award_xp_internal` | `(UUID, INTEGER, TEXT, TEXT, TEXT, JSONB)` | `INTEGER` | No | `1` | `0` | `0` | [`20260711120000#L46`](../supabase/migrations/20260711120000_progression_xp_foundation.sql#L46) | `[VERIFIED]` repo SQL |
| 2 | `private` | `enforce_milestone_ownership` | `()` | `TRIGGER` | Yes (`trg_enforce_milestone_ownership`) | `1` | `0` | `0` | [`20261013010000#L32`](../supabase/migrations/20261013010000_goals_milestones_security_hardening.sql#L32) | `[VERIFIED]` repo SQL |
| 3 | `private` | `is_valid_task_occurrence` | `(DATE, TEXT, INTEGER, TEXT[], DATE, DATE)` | `BOOLEAN` | No | `1` | `0` | `0` | [`20260711123000#L6`](../supabase/migrations/20260711123000_task_completion_xp_pipeline.sql#L6) | `[VERIFIED]` repo SQL |
| 4 | `public` | `auto_set_friend_code` | `()` | `TRIGGER` | Yes (`trg_auto_set_friend_code`) | `1` | `0` | `0` | [`20260726020000#L32`](../supabase/migrations/20260726020000_add_friend_code_to_profiles.sql#L32) *(unqualified)* | `[VERIFIED]` repo SQL |
| 5 | `public` | `compute_arena_total_score` | `()` | `trigger` | Yes (`trg_compute_arena_total_score`, conditional) | `1` | `0` | `0` | [`20260812000000#L160`](../supabase/migrations/20260812000000_arena_schema_repair.sql#L160) | `[VERIFIED]` repo SQL |
| 6 | `public` | `get_available_months` | `()` | `TABLE (month TEXT)` | No | `1` | `0` | `0` | [`20261005000000#L159`](../supabase/migrations/20261005000000_aggregate_rpc_foundation.sql#L159) | `[VERIFIED]` repo SQL |
| 7 | `public` | `get_lifetime_focus_stats` | `()` | `TABLE (total_minutes BIGINT, total_sessions BIGINT)` | No | `1` | `0` | `0` | [`20261005000000#L37`](../supabase/migrations/20261005000000_aggregate_rpc_foundation.sql#L37) | `[VERIFIED]` repo SQL |
| 8 | `public` | `get_lifetime_task_stats` | `()` | `TABLE (completed_tasks BIGINT)` | No | `1` | `0` | `0` | [`20261005000000#L93`](../supabase/migrations/20261005000000_aggregate_rpc_foundation.sql#L93) | `[VERIFIED]` repo SQL |
| 9 | `public` | `is_arena_member` | `(UUID, UUID)` | `BOOLEAN` | No | `1` | `0` | `0` | [`20260815000000#L8`](../supabase/migrations/20260815000000_arena_rls_security_definer_patch.sql#L8) | `[VERIFIED]` repo SQL |
| 10 | `public` | `prevent_friend_code_update` | `()` | `trigger` | Yes (`enforce_friend_code_immutability`) | `1` | `0` | `0` | [`20260729000000#L108`](../supabase/migrations/20260729000000_friends_bootstrap.sql#L108) | `[VERIFIED]` repo SQL |
| 11 | `public` | `unlock_achievement` | `(TEXT)` | `JSONB` | No | `1` | `0` | `0` | [`20260712210000#L3`](../supabase/migrations/20260712210000_server_authoritative_achievements.sql#L3) | `[VERIFIED]` repo SQL |
| 12 | `public` | `unlock_milestone` | `(TEXT, TEXT, TEXT, TEXT)` | `json` | No | `1` | `0` | `0` | [`20260715121000#L11`](../supabase/migrations/20260715121000_server_authoritative_milestones.sql#L11) | `[VERIFIED]` repo SQL |
| 13 | `public` | `update_daily_progress_snapshots_updated_at` | `()` | `TRIGGER` | Yes (`tr_daily_progress_snapshots_updated_at`) | `1` | `0` | `0` | [`20260824#L43`](../supabase/migrations/20260824_create_daily_progress_snapshots.sql#L43) | `[VERIFIED]` repo SQL |
| 14 | `public` | `update_friend_requests_updated_at` | `()` | `trigger` | Yes (`set_friend_requests_updated_at`) | `1` | `0` | `0` | [`20260729000000#L198`](../supabase/migrations/20260729000000_friends_bootstrap.sql#L198) | `[VERIFIED]` repo SQL |

#### B. Surviving Identities Defined Multiple Times (`15` Identities = `37` `CREATE`s, `2` `DROP`s, `22` Subsequent Same-Identity Definitions: `21` Replacements Without Intervening `DROP` + `1` Recreation After `DROP`)

| # | Schema | Function Name | Ordered Argument Types | Effective Return Type | Trigger? | `CREATE` Count | Subsequent Defs | `DROP` Count | Exact Migration & Line Chain | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| 15 | `public` | `calculate_streak` | `(UUID, DATE)` | `TABLE (r_streak INTEGER, r_last_active_date TEXT)` | No | `2` | `1` *(replacement)* | `0` | [`20260707120000#L4`](../supabase/migrations/20260707120000_streak_calculation_repair.sql#L4) → [`20261112000000#L267`](../supabase/migrations/20261112000000_secure_focus_sessions.sql#L267) *(pending)* | `[VERIFIED]` repo SQL |
| 16 | `public` | `claim_daily_challenge` | `(TEXT, DATE, INT)` | `json` | No | `2` | `1` *(replacement)* | `0` | [`20260715120000#L97`](../supabase/migrations/20260715120000_server_authoritative_daily_claims.sql#L97) → [`20261108000000#L115`](../supabase/migrations/20261108000000_fix_daily_xp_rpcs.sql#L115) *(pending)* | `[VERIFIED]` repo SQL |
| 17 | `public` | `claim_daily_goal` | `(DATE, TEXT, INT)` | `json` | No | `2` | `1` *(replacement)* | `0` | [`20260715120000#L19`](../supabase/migrations/20260715120000_server_authoritative_daily_claims.sql#L19) → [`20261108000000#L46`](../supabase/migrations/20261108000000_fix_daily_xp_rpcs.sql#L46) *(pending)* | `[VERIFIED]` repo SQL |
| 18 | `public` | `complete_goal` | `(UUID)` | `JSONB` | No | `2` | `1` *(replacement)* | `0` | [`20261013000000#L350`](../supabase/migrations/20261013000000_goals_and_milestones.sql#L350) → [`20261013010000#L413`](../supabase/migrations/20261013010000_goals_milestones_security_hardening.sql#L413) | `[VERIFIED]` repo SQL |
| 19 | `public` | `complete_milestone` | `(UUID)` | `JSONB` | No | `2` | `1` *(replacement)* | `0` | [`20261013000000#L151`](../supabase/migrations/20261013000000_goals_and_milestones.sql#L151) → [`20261013010000#L206`](../supabase/migrations/20261013010000_goals_milestones_security_hardening.sql#L206) | `[VERIFIED]` repo SQL |
| 20 | `public` | `get_current_streak` | `(DATE)` | `TABLE (streak INTEGER, last_active_date TEXT)` *(prior `current_streak`)* | No | `2` | `1` *(replacement)* | `0` | [`20260707120000#L219`](../supabase/migrations/20260707120000_streak_calculation_repair.sql#L219) → [`20261112000000#L341`](../supabase/migrations/20261112000000_secure_focus_sessions.sql#L341) *(pending)* | `[VERIFIED]` repo SQL |
| 21 | `public` | `handle_friendship_arena_enrollment` | `()` | `TRIGGER` | Yes (`on_friendship_created`) | `2` | `1` *(replacement)* | `0` | [`20260801000000#L6`](../supabase/migrations/20260801000000_live_arena_automation.sql#L6) → [`20260802000000#L277`](../supabase/migrations/20260802000000_consolidated_schema_sync.sql#L277) | `[VERIFIED]` repo SQL |
| 22 | `public` | `mark_task_wont_do` | `(UUID, DATE)` | `JSONB` | No | `2` | `1` *(replacement)* | `0` | [`20260801020000#L164`](../supabase/migrations/20260801020000_task_status_v2.sql#L164) → [`20260801030000#L158`](../supabase/migrations/20260801030000_task_status_v2_safe.sql#L158) | `[VERIFIED]` repo SQL |
| 23 | `public` | `uncomplete_milestone` | `(UUID)` | `JSONB` | No | `2` | `1` *(replacement)* | `0` | [`20261013000000#L279`](../supabase/migrations/20261013000000_goals_and_milestones.sql#L279) → [`20261013010000#L341`](../supabase/migrations/20261013010000_goals_milestones_security_hardening.sql#L341) | `[VERIFIED]` repo SQL |
| 24 | `public` | `complete_task` | `(UUID, DATE)` | `JSONB` | No | `3` | `2` *(replacements)* | `0` | [`20260711123000#L108`](../supabase/migrations/20260711123000_task_completion_xp_pipeline.sql#L108) → [`20260801020000#L35`](../supabase/migrations/20260801020000_task_status_v2.sql#L35) → [`20260801030000#L28`](../supabase/migrations/20260801030000_task_status_v2_safe.sql#L28) | `[VERIFIED]` repo SQL |
| 25 | `public` | `handle_new_user` | `()` | `trigger` | Yes (`on_auth_user_created`) | `3` | `2` *(replacements)* | `0` | [`20260728000000#L31`](../supabase/migrations/20260728000000_friends_system_production.sql#L31) → [`20260728100000#L67`](../supabase/migrations/20260728100000_friends_system_bootstrap.sql#L67) → [`20260729000000#L126`](../supabase/migrations/20260729000000_friends_bootstrap.sql#L126) | `[VERIFIED]` repo SQL |
| 26 | `public` | `log_focus_session` | `(DATE, INTEGER, TEXT, DATE)` | `TABLE (id UUID, user_id UUID, session_date TEXT, minutes INTEGER, sessions_count INTEGER, xp_earned INTEGER, total_xp INTEGER, streak INTEGER, last_active_date TEXT)` | No | `3` | `2` *(`1` recreation after `DROP` + `1` replacement)* | `2` | **DROP:** [`20260707120000#L68`](../supabase/migrations/20260707120000_streak_calculation_repair.sql#L68) · **Initial CREATE:** [`20260707120000#L70`](../supabase/migrations/20260707120000_streak_calculation_repair.sql#L70) → (**DROP** [`20260708180000#L25`](../supabase/migrations/20260708180000_fix_events_index_and_constraint.sql#L25)) **Recreation:** [`20260708180000#L27`](../supabase/migrations/20260708180000_fix_events_index_and_constraint.sql#L27) → **Replacement:** [`20261112000000#L118`](../supabase/migrations/20261112000000_secure_focus_sessions.sql#L118) *(pending)* | `[VERIFIED]` repo SQL |
| 27 | `public` | `uncomplete_task` | `(UUID, DATE)` | `JSONB` | No | `3` | `2` *(replacements)* | `0` | [`20260711123000#L260`](../supabase/migrations/20260711123000_task_completion_xp_pipeline.sql#L260) → [`20260801020000#L127`](../supabase/migrations/20260801020000_task_status_v2.sql#L127) → [`20260801030000#L121`](../supabase/migrations/20260801030000_task_status_v2_safe.sql#L121) | `[VERIFIED]` repo SQL |
| 28 | `public` | `update_arenas_updated_at` | `()` | `trigger` | Yes (`set_arenas_updated_at`) | `3` | `2` *(replacements)* | `0` | [`20260730000000#L40`](../supabase/migrations/20260730000000_arena_foundation.sql#L40) → [`20260802000000#L127`](../supabase/migrations/20260802000000_consolidated_schema_sync.sql#L127) → [`20260812000000#L269`](../supabase/migrations/20260812000000_arena_schema_repair.sql#L269) | `[VERIFIED]` repo SQL |
| 29 | `public` | `generate_unique_friend_code` | `()` | `TEXT` | No | `4` | `3` *(replacements)* | `0` | [`20260726020000#L11`](../supabase/migrations/20260726020000_add_friend_code_to_profiles.sql#L11) *(unqualified)* → [`20260728000000#L10`](../supabase/migrations/20260728000000_friends_system_production.sql#L10) *(unqualified)* → [`20260728100000#L45`](../supabase/migrations/20260728100000_friends_system_bootstrap.sql#L45) → [`20260729000000#L16`](../supabase/migrations/20260729000000_friends_bootstrap.sql#L16) | `[VERIFIED]` repo SQL |

---

## 5. Corrected Arithmetic Reconciliation (`52` `CREATE`s + `3` `DROP`s) (`[VERIFIED]`)

Every figure below derives strictly from summing Sections 3 and 4 by identity `(schema, function_name, ordered_argument_types)`:

| Metric | Historical (`30` Identities) | Surviving (`29` Identities) | Dropped (`1` Identity) | Exact Arithmetic Proof |
|---|---|---|---|---|
| **Identities with `1` `CREATE` (`1×`)** | **`15`** | `14` | `1` (`H1`) | `14 + 1 = 15` (`15 × 1 = 15` `CREATE`s) |
| **Identities with `2` `CREATE`s (`2×`)** | **`9`** | `9` | `0` | `9 × 2 = 18` `CREATE`s; `9 × (2 - 1) = 9` subsequent replacements (no intervening `DROP`) |
| **Identities with `3` `CREATE`s (`3×`)** | **`5`** | `5` (`#24–#28`, incl. 4-arg `log_focus_session`) | `0` | `5 × 3 = 15` `CREATE`s; `5 × (3 - 1) = 10` subsequent definitions (`9` replacements without intervening `DROP` + `1` recreation after `DROP` at `20260708180000#L27`) |
| **Identities with `4` `CREATE`s (`4×`)** | **`1`** | `1` (`#29`: `generate_unique_friend_code`) | `0` | `1 × 4 = 4` `CREATE`s; `1 × (4 - 1) = 3` subsequent replacements (no intervening `DROP`) |
| **Total distinct identities** | **`30`** | **`29`** (`14` single + `15` multi) | **`1`** (`1` single + `0` multi) | `15 + 9 + 5 + 1 = 30`; surviving `14 + 9 + 5 + 1 = 29` |
| **Total `CREATE [OR REPLACE] FUNCTION` statements** | **`52`** | **`51`** (`14 + 37`) | **`1`** (`1 × 1`) | `15 + 18 + 15 + 4 = 52`; surviving `14 + 18 + 15 + 4 = 51`; `51 + 1 = 52` |
| **Initial definitions (`1` per identity)** | **`30`** | **`29`** | **`1`** | `29 + 1 = 30` |
| **Subsequent same-identity definitions (total)** | **`22`** | **`22`** | **`0`** | `15(0) + 9(1) + 5(2) + 1(3) = 0 + 9 + 10 + 3 = 22` (`21` + `1`) |
| ↳ *Replacements without intervening `DROP`* | **`21`** | **`21`** | `0` | `9` (`2×`) `+ 9` (`3×`: `2+2+1+2+2`) `+ 3` (`4×`) `= 21` (includes `20261112000000#L118`) |
| ↳ *Recreation after intervening `DROP`* | **`1`** | **`1`** | `0` | `public.log_focus_session(DATE, INTEGER, TEXT, DATE)`: dropped at `20260708180000#L25`, recreated at `#L27` |
| **Statements partition check** | **`52`** | **`51`** (`29 + 22`) | **`1`** (`1 + 0`) | `30` initial `+ 21` replacements `+ 1` recreation after `DROP` `= 52` |
| **Argument-signature transitions** | **`1`** | — | — | `H1` `log_focus_session(DATE, INTEGER, TEXT)` → `#26` `log_focus_session(DATE, INTEGER, TEXT, DATE)` |
| **Total `DROP FUNCTION` statements** | **`3`** | `2` pre-create/pre-recreate (`#26`) | `1` retirement (`H1`) | `20260707120000#L67` (`1`) + `20260707120000#L68` (`1`) + `20260708180000#L25` (`1`) = `3` |
| **Surviving overloads in repository SQL** | — | **`0`** | — | All `29` surviving `(schema, name, arg_types)` map `1:1` to `(schema, name)` |
| **Trigger functions vs Trigger objects (`pg_trigger`)** | — | **`9`** trigger functions (`29` surviving identities) | — | `1` `private` (`#2`) + `8` `public` (`#4,#5,#10,#13,#14,#21,#25,#28`) = `9`; `9` migration trigger attachments (`8` unconditional + `1` conditional `#5`/`20260812000000#L183-190`); live `pg_trigger` `[UNKNOWN]` |

### Why Previous Remediation Report Section 6 Needed Correction
- Grouping strictly by **`(schema, function_name, ordered_argument_types)`** and distinguishing post-`DROP` recreation fixes both issues cleanly:
  1. Multi-definition counts across all `30` identities are **`9 × 2 + 5 × 3 + 1 × 4`** (NOT `9 × 2 + 4 × 3 + 2 × 4` — because `log_focus_session` splits into `1 × 1`-def dropped identity `H1` + `1 × 3`-def surviving identity `#26`).
  2. Therefore the `22` subsequent same-identity definitions **`9(1) + 5(2) + 1(3) = 22`** agree directly with `9` two-def, `5` three-def, and `1` four-def identities, and classify accurately as **`21` replacements without an intervening `DROP` + `1` recreation after an intervening `DROP`** (`20260708180000#L25,#L27`).

---

## 6. Remaining Ambiguities, Edge Cases & Limitations (`[UNKNOWN]` Live State)

1. **`CREATE OR REPLACE` Return-Column Compatibility (`20261112000000#L118,#L341`):** Neither `public.log_focus_session(DATE, INTEGER, TEXT, DATE)` nor `public.get_current_streak(DATE)` is preceded by `DROP FUNCTION` in `20261112000000`. In PostgreSQL, `CREATE OR REPLACE FUNCTION` fails if an existing live function has different `OUT` / `RETURNS TABLE` column names or types (`session_date DATE`/`current_streak INTEGER` from `20260707`/`20260708` vs live reported `session_date TEXT`/`streak INTEGER`). Live `pg_proc` return columns remain `[UNKNOWN]` until verified live (`V4` / `L5`).
2. **Forked `20260801020000` vs `20260801030000` Migrations:** Both timestamped migrations exist sequentially in `supabase/migrations/` and both `CREATE OR REPLACE` `complete_task`, `uncomplete_task`, and `mark_task_wont_do` with identical argument lists (`20260801030000` safely guards against missing `completed` column). Whether live DB executed one or both is `[UNKNOWN]`.
3. **Conditional Trigger Attachment (`20260812000000#L160-191`):** `public.compute_arena_total_score()` (`pg_proc`) is created unconditionally (`#L160`), whereas trigger object `trg_compute_arena_total_score` (`#L185`) is attached inside `DO $$` only when `arena_scores.total_score` is non-generated (`8` vs `9` live `pg_trigger` rows is `[UNKNOWN]`).
4. **Prior Remediation Report Untouched By Design:** `docs/STEP_5_2F_MINOR_FINDINGS_REMEDIATION_REPORT.md#L78-L90` was **not** overwritten during this follow-up audit per prompt instructions; syncing its Section 6 table with this follow-up report awaits explicit approval.

---

## 7. Follow-Up Verdict & Preservation Confirmation

- **Follow-Up Audit Status:** **`RECONCILED — ALL 52 CREATEs, 3 DROPs, 30 HISTORICAL IDENTITIES, AND 29 SURVIVING IDENTITIES ACCOUNTED FOR`** (repository SQL `[VERIFIED]`; live Supabase state `[UNKNOWN]`).
- **Preservation Verified:** Zero SQL executed, zero live DB connections, zero Git operations, zero edits to `supabase/migrations/*`, `src/*`, `.agents/*`, `docs/INDEX.md`, `docs/STATUS.md`, `docs/MASTER_CONTEXT.md`, `docs/DECISION_LOG.md`, `docs/database/*`, prior `STEP_5_2F*` reports, or `PHASE_1B_DATABASE_VERIFICATION.md`.
