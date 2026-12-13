# FocusForge Database Indexes & Realtime Publications

> **Evidence Notice:** All indexes, unique constraints, and `supabase_realtime` publications below are **`[VERIFIED]`** in `supabase/migrations/*.sql`. Actual live index/publication state in PostgreSQL remains **`[UNKNOWN]`** until queried via [`LIVE_VERIFICATION_GATES.md`](./LIVE_VERIFICATION_GATES.md).

---

## 1. Unique Constraints & Partial Unique Indexes (`[VERIFIED]`)

| Table | Constraint / Index Name | Definition | Purpose & Source |
|---|---|---|---|
| **`focus_sessions`** | `focus_sessions_user_id_session_date_key` *(UNIQUE constraint)* | `UNIQUE (user_id, session_date)` | Ensures one aggregate daily focus row per user per date (`ON CONFLICT` target in `log_focus_session`) ([`20260706180000#L47-49`](../../supabase/migrations/20260706180000_focus_sessions_uniqueness.sql#L47-L49)). |
| **`events`** | `events_focus_completion_reference_idx` *(partial unique index)* | `UNIQUE (user_id, reference_id) WHERE reference_id IS NOT NULL AND type = 'focus_session_completed'` | Replaced broader `events_user_reference_idx` (`20260706180000#L74`, dropped in `20260708180000#L17`) ([`20260708180000#L19-22`](../../supabase/migrations/20260708180000_fix_events_index_and_constraint.sql#L19-L22)). |
| **`events`** | `events_xp_idempotency_idx` *(partial unique index)* | `UNIQUE (user_id, type, reference_id) WHERE reference_id IS NOT NULL AND metadata ? 'xp_earned'` | Atomic XP ledger idempotency enforced by `private.award_xp_internal` ([`20260711120000#L35-37`](../../supabase/migrations/20260711120000_progression_xp_foundation.sql#L35-L37)). |
| **`expenses`** | `idx_expenses_recurring_occurrence_unique` *(partial unique index)* | `UNIQUE (recurring_expense_id, recurring_occurrence_date) WHERE recurring_expense_id IS NOT NULL` | Prevents duplicate expense generation for the same recurring bill occurrence ([`20261001000000#L18-20`](../../supabase/migrations/20261001000000_recurring_payment_uniqueness.sql#L18-L20)). |
| **`task_completions`** | `unique_task_occurrence` *(UNIQUE constraint)* | `UNIQUE (task_id, occurrence_date)` | One completion record per task occurrence date ([`20260706160000#L72`](../../supabase/migrations/20260706160000_extend_task_system.sql#L72)). |
| **`goal_milestones`** | `goal_milestones_active_task_link_idx` *(partial unique index)* | `UNIQUE (linked_task_id) WHERE linked_task_id IS NOT NULL AND completed = false` | Tightened in `20261013010000` (was all rows in `20261013000000#L117`) so completed milestones release their task link for reuse ([`20261013010000#L85-89`](../../supabase/migrations/20261013010000_goals_milestones_security_hardening.sql#L85-L89)). |
| **`daily_progress_snapshots`** | `uq_daily_progress_snapshots_user_date` *(UNIQUE constraint)* | `UNIQUE (user_id, snapshot_date)` | Upsert key for daily snapshots ([`20260824#L29`](../../supabase/migrations/20260824_create_daily_progress_snapshots.sql#L29)). |
| **`profiles`** | `profiles_friend_code_key` *(UNIQUE constraint)* | `UNIQUE (friend_code)` | Enforces unique 7-char friend lookup codes ([`20260729000000#L95`](../../supabase/migrations/20260729000000_friends_bootstrap.sql#L95)). |
| **`friends`** | `friends_user_friend_unique_idx` *(unique functional index)* | `UNIQUE (LEAST(user_id, friend_id), GREATEST(user_id, friend_id))` | Symmetric duplicate prevention across user pairs ([`20260729000000#L229`](../../supabase/migrations/20260729000000_friends_bootstrap.sql#L229)); complements `friends_unique_link` (`20260727000000#L25`). |
| **`friend_requests`** | `friend_requests_sender_receiver_unique` / `friend_requests_unique_pair` | `UNIQUE (sender_id, receiver_id)` | Prevents duplicate directed friend requests ([`20260729000000#L193`](../../supabase/migrations/20260729000000_friends_bootstrap.sql#L193)). |
| **`arena_members`** | `arena_members_unique_active` / `uq_arena_membership` | `UNIQUE (arena_id, user_id)` | Single membership record per user per arena ([`20260812000000#L73-95`](../../supabase/migrations/20260812000000_arena_schema_repair.sql#L73-L95)). |
| **`arena_scores`** | `idx_arena_scores_period_unique` *(unique index)* / `arena_scores_period_unique` | `UNIQUE (arena_id, user_id, period_type, period_start)` | Supports separate `weekly` and `monthly` period scores ([`20260812000000#L156-157`](../../supabase/migrations/20260812000000_arena_schema_repair.sql#L156-L157); old `arena_scores_unique` dropped at `#L153`). |
| **`hall_of_fame`** | `idx_hall_of_fame_arena_period` / `hall_of_fame_arena_period_unique` | `UNIQUE (arena_id, period_type, period_start)` | One archived champion per arena per period ([`20260812000000#L261-262`](../../supabase/migrations/20260812000000_arena_schema_repair.sql#L261-L262)). |

---

## 2. Performance Indexes (`[VERIFIED]`)

| Table | Index Name | Columns / Operator Class | Source |
|---|---|---|---|
| **`expenses`** | `expenses_user_date_idx` | `(user_id, expense_date DESC)` | [`20260525174459#L225`](../../supabase/migrations/20260525174459_create_spendwise_tables.sql#L225) |
| **`expenses`** | `expenses_recurring_expense_idx` | `(recurring_expense_id, recurring_occurrence_date)` *(composite non-unique)* | [`20260706170000#L7-8`](../../supabase/migrations/20260706170000_link_recurring_expenses.sql#L7-8) |
| **`expenses`** | `idx_expenses_recurring_expense_id` | `(recurring_expense_id) WHERE recurring_expense_id IS NOT NULL` *(partial single-column)* | [`20260802000000#L39-41`](../../supabase/migrations/20260802000000_consolidated_schema_sync.sql#L39-L41) |
| **`recurring_expenses`** | `recurring_expenses_user_payment_idx` | `(user_id, payment_date ASC)` | [`20260703191155#L54`](../../supabase/migrations/20260703191155_create_recurring_expenses.sql#L54) |
| **`focus_sessions`** | `focus_sessions_user_date_idx` *(flagged in Phase 3A for live check)* | `(user_id, session_date DESC)` | [`20260525174459#L226`](../../supabase/migrations/20260525174459_create_spendwise_tables.sql#L226) |
| **`tasks`** | `tasks_user_id_idx` | `(user_id, completed, created_at DESC)` *(Note: invalid/dropped if `20260801020000` dropped `completed` `[UNKNOWN]`)* | [`20260525174459#L227`](../../supabase/migrations/20260525174459_create_spendwise_tables.sql#L227) |
| **`tasks`** | `tasks_section_id_idx`, `tasks_scheduled_date_idx` | `(section_id)`, `(scheduled_date)` | [`20260706160000#L58-59`](../../supabase/migrations/20260706160000_extend_task_system.sql#L58-L59) |
| **`task_sections`** | `task_sections_user_id_idx` | `(user_id)` | [`20260706160000#L41`](../../supabase/migrations/20260706160000_extend_task_system.sql#L41) |
| **`task_completions`** | `task_completions_user_id_idx`, `task_completions_task_id_idx` | `(user_id)`, `(task_id)` | [`20260706160000#L101-102`](../../supabase/migrations/20260706160000_extend_task_system.sql#L101-L102) |
| **`events`** | `events_user_timestamp_idx` | `(user_id, timestamp DESC)` | [`20260703185015#L39`](../../supabase/migrations/20260703185015_create_events_table.sql#L39) |
| **`daily_progress_snapshots`** | `idx_daily_progress_snapshots_user_id`, `..._snapshot_date`, `..._user_date` | `(user_id)`, `(snapshot_date)`, `(user_id, snapshot_date DESC)` | [`20260824#L33-40`](../../supabase/migrations/20260824_create_daily_progress_snapshots.sql#L33-L40) |
| **`goals`** | `goals_user_id_idx`, `goals_user_status_idx` | `(user_id)`, `(user_id, status)` | [`20261013000000#L126-130`](../../supabase/migrations/20261013000000_goals_and_milestones.sql#L126-L130) |
| **`goal_milestones`** | `goal_milestones_goal_id_idx`, `..._user_id_idx`, `..._linked_task_idx` | `(goal_id)`, `(user_id)`, `(linked_task_id) WHERE linked_task_id IS NOT NULL` | [`20261013000000#L132-140`](../../supabase/migrations/20261013000000_goals_and_milestones.sql#L132-L140) |
| **`profiles`** | `idx_profiles_friend_code`, `idx_profiles_display_name_trgm` | `(upper(friend_code))` or `(friend_code)`; `USING gin (display_name gin_trgm_ops)` (`20260729000000#L232-233`) | [`20260729000000#L232-233`](../../supabase/migrations/20260729000000_friends_bootstrap.sql#L232-L233) |
| **`friend_requests` & `friends`** | Sender, receiver, status, user, friend, deleted partial indexes (`WHERE deleted_at IS NULL`) | See migrations | [`20260726010000#L32-33`](../../supabase/migrations/20260726010000_refine_productivity_arena.sql#L32-L33), [`20260729000000#L235-239`](../../supabase/migrations/20260729000000_friends_bootstrap.sql#L235-L239) |
| **`arenas` / `arena_*` / `hall_of_fame` *(reconciled/current migrations)*** | `idx_arenas_owner_id`, `idx_arenas_visibility`, `idx_arenas_created_by`, `idx_arena_members_arena_user`, `idx_arena_members_deleted`, `idx_arena_scores_leaderboard` *(3-col `(arena_id, period_type, period_start)` in `20260812000000#L474`)*, `idx_arena_activity_arena_id`, `idx_arena_activity_created_at` | Arena lookup, membership, soft-deletes (`WHERE deleted_at IS NULL`), leaderboards, activity pagination | [`20260726010000#L34-36`](../../supabase/migrations/20260726010000_refine_productivity_arena.sql#L34-L36), [`20260812000000#L471-475`](../../supabase/migrations/20260812000000_arena_schema_repair.sql#L471-L475) |
| **`arena_*` / `hall_of_fame` *(`[HISTORICAL]` early `20260726000000` indexes — live presence `[UNKNOWN]`)*** | `idx_arena_scores_leaderboard` *(4-col `(arena_id, period_type, period_start, arena_score DESC)`)*, `idx_arena_scores_user(user_id)`, `idx_hall_of_fame_arena(arena_id, period_type, period_start)`, `idx_arena_activity_created(created_at DESC)`, `idx_arena_activity_user(user_id)` | Legacy Arena indexes (`20260726000000`); because `20260812000000#L474` uses `CREATE INDEX IF NOT EXISTS idx_arena_scores_leaderboard`, the 4-col version survives if `20260726000000` ran first | [`20260726000000#L105-113`](../../supabase/migrations/20260726000000_create_productivity_arena.sql#L105-L113) |

---

## 3. Supabase Realtime Publication (`supabase_realtime`) `[VERIFIED]`

The following tables are conditionally added to `ALTER PUBLICATION supabase_realtime ADD TABLE ...` (guarded by `pg_publication_tables` existence checks):

| Table | First Added | Also Synced In | Purpose |
|---|---|---|---|
| **`public.arena_scores`** | [`20260730010000#L27`](../../supabase/migrations/20260730010000_arena_leaderboards.sql#L27) | [`20260802000000#L254`](../../supabase/migrations/20260802000000_consolidated_schema_sync.sql#L254) | Live Arena leaderboard updates |
| **`public.arena_members`** | [`20260730010000#L34`](../../supabase/migrations/20260730010000_arena_leaderboards.sql#L34) | [`20260802000000#L261`](../../supabase/migrations/20260802000000_consolidated_schema_sync.sql#L261) | Live membership joins/leaves |
| **`public.arena_activity`** | [`20260730030000#L62`](../../supabase/migrations/20260730030000_arena_activity.sql#L62) | [`20260802000000#L268`](../../supabase/migrations/20260802000000_consolidated_schema_sync.sql#L268) | Live Arena activity feed |
