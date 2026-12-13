# FocusForge Row-Level Security & Privilege Matrix

> **Evidence Notice:** Policies and `GRANT`/`REVOKE` statements documented below are **`[VERIFIED]`** from repository `.sql` files. Whether a policy or privilege is **currently active in production** is **`[UNKNOWN]`** until verified via [`LIVE_VERIFICATION_GATES.md`](./LIVE_VERIFICATION_GATES.md).

---

## 1. Schema & Role Access Baseline (`[VERIFIED]`)

- **`private` schema (`20260711120000#L9-L11`):** `REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated`. Only `SECURITY DEFINER` functions owned by `postgres` (or `service_role`) invoke `private.*` helpers.
- **`public` schema tables:** Supabase default privileges typically grant `SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER` on new `public` tables to `anon` and `authenticated` unless explicitly revoked (`[REPORTED]` / documented in [`20261109000000`](../../supabase/migrations/20261109000000_revoke_unneeded_events_privileges.sql#L10-L15) and [`20261112000000`](../../supabase/migrations/20261112000000_secure_focus_sessions.sql#L60-L96)).

---

## 2. Table RLS Policies & Privilege Matrix (`[VERIFIED]` in Migrations)

### 2.1 User Profile, Ledger, Snapshots & Focus Tables

| Table | RLS Enabled | Policy Summary (`SELECT` / `INSERT` / `UPDATE` / `DELETE`) | Table/Column Privileges & Hardening Status |
|---|---|---|---|
| **`profiles`** | Yes (`0525#L33`, `0729#L242`) | **SELECT:** `auth.uid() IS NOT NULL` (`"Profiles are viewable by authenticated users"`, `20260729000000#L251`) <br> **INSERT:** `auth.uid() = id` (`20260525174459#L40`) <br> **UPDATE:** `auth.uid() = id` (`20260729000000#L254`) <br> **DELETE:** None | **Unpatched Gap (`[VERIFIED]`):** Any authenticated user can read all rows/fields of `profiles`; owner `UPDATE` has **no** column restrictions protecting `xp`, `level`, `streak`, `last_active_date`, `badges`, or `daily_challenge_claims`; missing account-delete RPC breaks `Settings.tsx`. |
| **`events`** | Yes (`0703185015#L14`) | **Base (`0703`/`07061615`):** All 4 ops `auth.uid() = user_id` (`authenticated`). <br> **`20261107000000` `[PENDING]`:** Drops `"Users can update own events"` & `"Users can delete own events"`. | **`20261107000000` + `20261109000000` `[PENDING]`:** Revoke table `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER` from `authenticated`, `anon`, `PUBLIC`; revoke column `UPDATE` on all 7 columns; keep `SELECT` + `INSERT` for `authenticated`. Live apply `[UNKNOWN]`. |
| **`focus_sessions`** | Yes (`0525#L132`) | **Base (`0525#L134-153`):** 4 policies `"Users can ... own focus sessions"`. <br> **Reported Live Baseline (`[REPORTED]`):** Named `"Users can ... own sessions"`. <br> **`20261112000000` `[PENDING]`:** Drops INSERT/UPDATE/DELETE `"own sessions"` policies; retains `"Users can view own sessions"` (`SELECT`). | **`20261112000000` `[PENDING]`:** Revokes `INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER` from `authenticated`; revokes all 7 table privs from `anon`/`PUBLIC`; revokes column `INSERT/UPDATE/REFERENCES` from all client roles + `SELECT` from `anon`/`PUBLIC`; grants `SELECT` to `authenticated`. **Blocked on `V1–V7`.** |
| **`daily_progress_snapshots`** | Yes (`0824#L59`) | **SELECT / INSERT / UPDATE (`authenticated`):** `auth.uid() = user_id` (`20260824#L62-82`) <br> **DELETE:** None | Direct client `INSERT`/`UPDATE` used by `dailySnapshotService.ts`. If future streak overhaul stores authoritative targets/revival state, direct writes on target/streak columns must be locked down. |
| **`user_preferences`** | Yes (`0703192144#L75`) | **SELECT / INSERT / UPDATE (`authenticated`):** `auth.uid() = user_id` <br> **DELETE:** None | No column restrictions; `default_daily_focus_goal` is client-writable. |
| **`user_financial_settings`** | Yes (`080101#L12`) | **SELECT / INSERT / UPDATE (`authenticated`):** `auth.uid() = user_id` <br> **DELETE:** None | Isolates `monthly_budget` & `total_savings` from cross-user `profiles` reads (`DEC-DB-001`). |

### 2.2 Tasks, Goals & Finance Tables

| Table | RLS Enabled | Policy Summary (`authenticated`) | Table/Column Privileges & Security Notes |
|---|---|---|---|
| **`tasks`** | Yes (`0525#L99`) | **SELECT / INSERT / UPDATE / DELETE:** `auth.uid() = user_id` | No column restrictions; clients can still directly `UPDATE tasks.status`/`completed_at` (flagged in `20261108000000#L214`). |
| **`task_sections`** | Yes (`070616#L16`) | **SELECT / INSERT / UPDATE / DELETE:** `auth.uid() = user_id` | Standard owner-scoped CRUD. |
| **`task_completions`** | Yes (`070616#L76`) | **SELECT / INSERT / UPDATE / DELETE:** `auth.uid() = user_id` | Direct client `INSERT`/`UPDATE`/`DELETE` still permitted (flagged for future lockdown in `20261108000000#L212-213`). |
| **`goals`** | Yes (`101300#L45`) | **SELECT / INSERT / UPDATE / DELETE:** `auth.uid() = user_id` | **Column-hardened (`20261013010000#L115-140`):** `REVOKE INSERT/UPDATE` then `GRANT INSERT (user_id, title, description, period, progress_method, manual_progress_pct, start_date, deadline, is_strict)` and `GRANT UPDATE (title, description, period, progress_method, manual_progress_pct, start_date, deadline, is_strict, updated_at)`. Protects `status`, `completed_at`, `base_xp`, `bonus_xp`. |
| **`goal_milestones`** | Yes (`101300#L87`) | **SELECT / INSERT / UPDATE / DELETE:** `auth.uid() = user_id` | **Column-hardened (`20261013010000#L146-162`):** `GRANT INSERT (goal_id, user_id, title, sort_order, linked_task_id)` and `GRANT UPDATE (title, sort_order, linked_task_id, updated_at)`. Protects `completed`, `completed_at`, `xp_reward`. Plus `trg_enforce_milestone_ownership` verifies parent goal & linked task ownership. |
| **`expenses`**, **`recurring_expenses`**, **`savings_goals`**, **`custom_categories`**, **`splits`** | Yes | **SELECT / INSERT / UPDATE / DELETE:** `auth.uid() = user_id` | Standard owner-scoped CRUD (`expenses`/`recurring_expenses` are also future source-table candidates for `claim_daily_*` hardening). |

### 2.3 Friends, Arena & Storage

| Table / Bucket | RLS Enabled | Policy Summary (`20260729000000`, `20260812000000`, `20260815000000`, `20260910000000`) | Known Security Gaps (`[VERIFIED]` / `[REPORTED]`) |
|---|---|---|---|
| **`friend_requests`** | Yes (`0729#L243`) | **SELECT / UPDATE:** `auth.uid() = sender_id OR auth.uid() = receiver_id` <br> **INSERT:** `auth.uid() = sender_id` <br> **DELETE (`072600#L149`):** `auth.uid() = sender_id` (not dropped in `0729`) | Sender can `UPDATE` `status` (e.g., accept own request) without receiver-only check. |
| **`friends`** | Yes (`0729#L244`) | **SELECT / INSERT / UPDATE / DELETE:** `auth.uid() = user_id OR auth.uid() = friend_id` | Any user can directly `INSERT` a friendship with another user without an accepted `friend_request`. |
| **`arenas`** | Yes (`0812#L287`) | **SELECT (`0815#L50`):** `TO authenticated USING (true)` (`arenas_select_policy`) <br> **INSERT / UPDATE / DELETE (`0812#L315-327`):** `auth.uid() = owner_id` | All authenticated users can read arena metadata (visibility enforcement relies on app/member checks). |
| **`arena_members`** | Yes (`0812#L288`) | **SELECT (`0815#L36`):** `user_id = auth.uid() OR owner OR is_arena_member(arena_id, auth.uid())` <br> **INSERT (`0812#L351`):** `user_id = auth.uid()` or arena owner <br> **UPDATE:** `auth.uid() = user_id` | `user_id = auth.uid()` allows joining any arena knowing its `arena_id`, regardless of `visibility`. |
| **`arena_scores`** | Yes (`0812#L289`) | **SELECT (`0815#L60`):** owner or `is_arena_member(arena_id, auth.uid())` <br> **INSERT (`0812#L388`):** `user_id = auth.uid()` or arena owner <br> **UPDATE (`0812#L399`):** `auth.uid() = user_id` | **High Risk `[REPORTED]`:** Clients write score components directly; vulnerable to score manipulation until moved server-side. |
| **`arena_activity`** | Yes (`0812#L290`) | **SELECT (`0815#L73`):** owner or `is_arena_member(arena_id, auth.uid())` <br> **INSERT / DELETE (`0812#L425-453`):** member of `arena_id` or owner | **Gap `[VERIFIED]`:** `INSERT` does not require `user_id = auth.uid()`, and `DELETE` permits any arena member to delete another member's activity row. |
| **`hall_of_fame`** | Yes (`0812#L291`) | **SELECT:** `TO authenticated USING (true)` <br> **INSERT:** `TO authenticated WITH CHECK (true)` | **High Risk `[REPORTED]`:** Any authenticated user can forge historical champion records. |
| **`storage.objects` (`avatars`)** | Supabase Storage | **SELECT:** `bucket_id = 'avatars'` <br> **INSERT / UPDATE / DELETE:** `bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]` | Owner-folder write isolation; public image reads (`20260910000000`). |

---

## 3. Policy-Name Divergence & Coexistence Risk (`profiles`, `friend_requests`, `friends`) `[VERIFIED]` in SQL

Across the sequential `profiles` and Friends bootstrap migrations, `DROP POLICY IF EXISTS` targets exact policy names only, creating a potential overlapping permissive-policy accumulation risk if executed sequentially (actual active live policies remain **`[UNKNOWN]`** until verified via [`LIVE_VERIFICATION_GATES.md`](./LIVE_VERIFICATION_GATES.md) `G2`):

1. **`public.profiles`:**
   - **Earlier (`20260525174459#L35-49`, `TO authenticated`):** `"Users can view own profile"` (`SELECT`), `"Users can insert own profile"` (`INSERT`), `"Users can update own profile"` (`UPDATE`).
   - **Intermediate (`20260728100000#L188-198`, omits `TO authenticated`):** Drops/creates `"Public profiles are viewable by everyone"`, `"Users can insert their own profile"`, `"Users can update own profile"`.
   - **Later (`20260729000000#L249-254`, omits `TO authenticated`):** Drops ONLY `"Public profiles are viewable by everyone"`, `"Profiles are viewable by authenticated users"`, and `"Users can update own profile"`, creating `"Profiles are viewable by authenticated users"` (`USING (auth.uid() IS NOT NULL)`) and `"Users can update own profile"` (`USING (auth.uid() = id)`, no `WITH CHECK`). It does **not** drop `"Users can view own profile"`, `"Users can insert own profile"`, or `"Users can insert their own profile"`.
2. **`public.friend_requests`:**
   - **Earlier (`20260726000000#L134-152`, `TO authenticated`):** `"Users can view friend requests involving them"`, `"Users can send friend requests"`, `"Users can update friend requests involving them"`, `"Users can cancel sent friend requests"` (`DELETE`).
   - **Intermediate (`20260727000000#L39-55` & `20260728100000#L201-214`, `TO authenticated`):** Drops/creates `"Users can view relevant friend requests"`, `"Users can create friend requests"`, `"Users can update own/received friend requests"`.
   - **Later (`20260729000000#L257-264`, omits `TO authenticated`):** Drops ONLY `"Users can view their own friend requests"`, `"Users can send friend requests"`, `"Users can update friend requests they sent or received"` and recreates those three names (applying to `PUBLIC` gated by `auth.uid()`). It does **not** drop the differently named `20260726000000`, `20260727000000`, or `20260728100000` policies (including the `DELETE` policy `"Users can cancel sent friend requests"`).
3. **`public.friends`:**
   - **Earlier (`20260726000000#L155-168`, `TO authenticated`):** `"Users can view their friendships"`, `"Users can manage their friendships"` (`INSERT`), `"Users can remove their friendships"` (`DELETE`).
   - **Intermediate (`20260727000000#L58-74` & `20260728100000#L217-230`, `TO authenticated`):** Drops/creates `"Users can view own friends list"`, `"Users can insert/update friendship records"`, `"Users can update friendship records"`.
   - **Later (`20260729000000#L267-277`, omits `TO authenticated`):** Drops ONLY `"Users can view their friends"`, `"Users can add friends"`, `"Users can remove friends"`, `"Users can delete friends"` and recreates those four names (again omitting `TO authenticated`). None of the `20260726`/`20260727`/`2026072810` names are dropped.
4. **Security & Role Impact:** Because PostgreSQL combines permissive RLS policies on the same command with logical **`OR`**, surviving earlier policies remain active alongside `20260729000000`'s policies if those migrations ran sequentially (`[VERIFIED]` PostgreSQL behavior; live existence `[UNKNOWN]`). Note also that `20260729000000` **dropped the `TO authenticated` role clause** present in earlier policies—binding those later policies to `PUBLIC` instead, though `auth.uid()` checks prevent unauthenticated `anon` matches.

---

## 4. PostgreSQL Table vs Column Privilege Semantics (`[VERIFIED]`)

Per [`20261107000000`](../../supabase/migrations/20261107000000_secure_xp_event_ledger.sql#L78-L103) and [`20261112000000`](../../supabase/migrations/20261112000000_secure_focus_sessions.sql#L72-L95):
1. PostgreSQL tracks table-level grants and column-level grants independently (`REVOKE UPDATE ON table` does **not** automatically clear `GRANT UPDATE(col) ON table`), which is why hardened migrations (`20261107`, `20261112`) issue **both** table-level and explicit column-level `REVOKE`s.
2. Notice the contrasting lockdown patterns:
   - **Whole-table client read-only (`focus_sessions` in `20261112000000#L63-95`):** Explicitly revokes `INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER` from `authenticated`, revokes all 7 table privileges (`SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER`) from `anon` and `PUBLIC`, revokes column-level `INSERT, UPDATE, REFERENCES` from `authenticated, anon, PUBLIC`, explicitly revokes column-level `SELECT` on all 5 live columns from `anon, PUBLIC`, and explicitly issues `GRANT SELECT ON public.focus_sessions TO authenticated`.
   - **Selective column-writable (`goals` / `goal_milestones` in `20261013010000`):** Revokes table-level `INSERT` / `UPDATE` from `authenticated`, then `GRANT`s only non-sensitive columns so sensitive columns (`base_xp`, `bonus_xp`, `status`, `completed`, `xp_reward`) remain protected by defaults/RPCs.
