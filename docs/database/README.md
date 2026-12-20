# FocusForge Database Documentation Hub

> **Directory:** `docs/database/`  
> **Created:** 2026-12-09 (Step 5.2)  
> **Source Authority:** Derived strictly from inspected SQL migrations in [`supabase/migrations/`](../../supabase/migrations/), client types in [`src/lib/supabase.ts`](../../src/lib/supabase.ts), governance rules in [`.agents/supabase-rules.md`](../../.agents/supabase-rules.md), and existing phase audit/reconciliation reports.

---

## 1. Evidence & Drift Rules (Mandatory)

Every database claim across `docs/database/` obeys the FocusForge evidence classification system:

| Tag | Meaning |
|---|---|
| **`[VERIFIED]`** | Directly observed in tracked repository SQL migrations, TypeScript files, or directory state. |
| **`[REPORTED]`** | Documented in prior audit/review reports or migration header comments (e.g., Phase 3 live baseline metadata), **not** freshly executed against live PostgreSQL. |
| **`[APPROVED]`** | Explicitly finalized product or architecture decision (see [`docs/DECISION_LOG.md`](../DECISION_LOG.md)). |
| **`[HISTORICAL]`** | Superseded or drifted earlier schema/doc statement retained for historical context. |
| **`[PENDING]`** | Prepared migration or planned verification step not confirmed applied/completed live. |
| **`[UNKNOWN]`** | Live production database state that cannot be verified without running read-only SQL in Supabase. |

> [!CAUTION]
> **Do NOT equate migration files with live production state.**  
> In FocusForge, live schema drift has been documented previously (e.g., [`20260802000000_consolidated_schema_sync.sql`](../../supabase/migrations/20260802000000_consolidated_schema_sync.sql), `focus_sessions.session_date` `TEXT` vs `DATE`, `focus_sessions.created_at` absent live, and `profiles.monthly_budget`/`total_savings` ambiguity). Always inspect [`LIVE_VERIFICATION_GATES.md`](./LIVE_VERIFICATION_GATES.md) before applying DDL or relying on assumed live state.

---

## 2. Documents in `docs/database/`

| Document | Scope & Contents |
|---|---|
| [`README.md`](./README.md) | This hub: evidence rules, document map, governance summary, and client-type / deployment drift warnings. |
| [`SCHEMA_REFERENCE.md`](./SCHEMA_REFERENCE.md) | All `23` `public` tables, `private` schema, `'avatars'` storage bucket, columns, defaults, PKs/FKs, `CHECK`/`UNIQUE` constraints, and `src/lib/supabase.ts` drift. |
| [`RLS_AND_PRIVILEGES.md`](./RLS_AND_PRIVILEGES.md) | RLS status, policy expressions, table/column/schema ACLs, `storage.objects` policies, and unpatched privilege gaps. |
| [`RPCS_AND_TRIGGERS.md`](./RPCS_AND_TRIGGERS.md) | All `29` repository-derived surviving function identities (`20` non-trigger RPCs/helpers [`18` `public` + `2` `private`] + `9` trigger functions [`8` `public` + `1` `private`]), `9` migration-defined trigger attachments (`8` unconditional + `1` conditional `trg_compute_arena_total_score`; live `pg_proc`/`pg_trigger` `[UNKNOWN]`), `SECURITY DEFINER`/`search_path` posture, and cross-table dependencies. |
| [`INDEXES_AND_REALTIME.md`](./INDEXES_AND_REALTIME.md) | Performance indexes, idempotency partial unique indexes, constraint-backed unique indexes, and `supabase_realtime` publications. |
| [`MIGRATION_LEDGER.md`](./MIGRATION_LEDGER.md) | Chronological inventory of all `46` SQL migrations, naming anomalies, repair/fork chains, pending Phase 3 items, and `DEPLOYMENT.md` staleness. |
| [`LIVE_VERIFICATION_GATES.md`](./LIVE_VERIFICATION_GATES.md) | Consolidated live read-only verification gates (`V1–V7`, `L1–L6`, Phase 3 Step 1/2 checks) required before production mutations. |

---

## 3. High-Level Backend Topology (`[VERIFIED]` in Repository)

- **Backend Platform (`[REPORTED]`):** Supabase PostgreSQL (`postgres-version: 17.6.1.155` in `supabase/.temp/`), GoTrue Auth (`auth.users`), PostgREST, Realtime (`supabase_realtime`), and Storage (`avatars`).
- **Database Footprint (`[VERIFIED]` in migrations):**
  - **`46`** SQL migrations under [`supabase/migrations/`](../../supabase/migrations/) (`20260525174459`–`20261112000000`).
  - **`23`** `public` tables across Core, Finance/Splits, Tasks/Goals, Progression/XP, Friends/Arena, and Daily Snapshots.
  - **`1`** locked-down **`private`** schema isolating internal XP & validation/ownership helpers.
  - **`1`** Storage bucket (`avatars`, public read, 5 MB limit, owner-folder writes).
  - **`1`** PostgreSQL extension enabled in migrations (`pg_trgm`).
  - **`29`** repository-derived surviving function identities: **`20`** non-trigger RPC/helper functions (`18` in `public` + `2` in `private`) + **`9`** trigger functions (`8` in `public` + `1` in `private`), mapped to **`9`** migration-defined trigger attachments (`1` on `auth.users` + `7` unconditional on `public` tables + `1` conditional `trg_compute_arena_total_score` in `20260812000000#L183-L190`; live `pg_proc`/`pg_trigger` state **`[UNKNOWN]`**).
  - **`3`** Realtime-enabled tables (`arena_scores`, `arena_members`, `arena_activity`).

---

## 4. Known Repository Documentation & Type Drift (`[VERIFIED]`)

1. **[`src/lib/supabase.ts`](../../src/lib/supabase.ts#L8-L160) (`Database` TypeScript type is stale):**
   - Covers only **10 tables** (`profiles`, `expenses`, `tasks`, `focus_sessions`, `savings_goals`, `custom_categories`, `task_sections`, `task_completions`, `goals`, `goal_milestones`).
   - **Omits 13 tables:** `events`, `recurring_expenses`, `user_preferences`, `user_financial_settings`, `daily_progress_snapshots`, `splits`, `friend_requests`, `friends`, `arenas`, `arena_members`, `arena_scores`, `hall_of_fame`, `arena_activity`.
   - Retains `profiles.monthly_budget` & `profiles.total_savings` (dropped in [`20260801010000`](../../supabase/migrations/20260801010000_secure_financial_profiles.sql#L39-L40)) and `focus_sessions.created_at` (absent in reported live schema) + `tasks.completed` / `task_completions.completed` (depends on `080102` vs `080103`).
2. **[`DEPLOYMENT.md`](../../DEPLOYMENT.md#L12-L23) (Stale migration list):**
   - References non-existent migration filenames (`20260703192000_create_profiles_table.sql`, `20260704090000_update_tasks_table.sql`, `20260707200000_create_friends_tables.sql`, etc.). Use [`MIGRATION_LEDGER.md`](./MIGRATION_LEDGER.md) instead.
3. **[`.agents/supabase-rules.md`](../../.agents/supabase-rules.md) (Governance baseline):**
   - Authoritative ruleset requiring RLS on every user-owned table, server-side authority, UUID PKs, no exposed `service_role` key, and migration-driven schema evolution.

---

## 5. Related Continuity Documents

- [`docs/INDEX.md`](../INDEX.md) — Central documentation hub
- [`docs/STATUS.md`](../STATUS.md) — Current project checkpoint & initiative blockers
- [`docs/MASTER_CONTEXT.md`](../MASTER_CONTEXT.md) — Full product & application context
- [`docs/DECISION_LOG.md`](../DECISION_LOG.md) — Approved security, database, and streak decisions (`DEC-SEC-*`, `DEC-DB-*`, `DEC-STR-*`)
