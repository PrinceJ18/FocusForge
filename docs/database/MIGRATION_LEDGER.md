# FocusForge Database Migration Ledger

> **Total Files (`[VERIFIED]`):** **`46`** `.sql` files in `supabase/migrations/`.  
> **Critical Rule:** Presence of a file in this ledger proves **only** that the `.sql` file exists in the repository (`[VERIFIED]`). Live application status in `supabase_migrations.schema_migrations` is **`[UNKNOWN]`** unless verified live (see [`LIVE_VERIFICATION_GATES.md`](./LIVE_VERIFICATION_GATES.md)).

---

## 1. Anomalies, Overlapping Sequences & Stale Docs (`[VERIFIED]`)

1. **Duplicate Timestamps:** None (`0` duplicates across all 46 files).
2. **Naming Prefix Anomaly:** File **#36** ([`20260824_create_daily_progress_snapshots.sql`](../../supabase/migrations/20260824_create_daily_progress_snapshots.sql)) uses an **8-digit date prefix** (`YYYYMMDD_`), unlike the 14-digit `YYYYMMDDHHMMSS_` prefix used by the other 45 files.
3. **Known Overlapping / Repair Sequences:**
   - **Core Repair (#2–#4 vs #6):** `20260706161500` repeats `events`, `recurring_expenses` (adding 3 `CHECK` constraints), and `user_preferences`.
   - **Friends / Profiles Chain (#19–#23):** `20260726020000` (6-char `friend_code`), `20260727000000`, `20260728000000` (7-char + `handle_new_user`), `20260728100000` (public `USING (true)` profile read), and `20260729000000` (`auth.uid() IS NOT NULL` profile read + `handle_new_user()` referencing `monthly_budget`/`total_savings` dropped later in `20260801010000`).
   - **Arena Fork & Sync (#17–#18, #24–#28, #32–#35):** `20260726000000`/`010000` vs `20260730000000`–`030000` diverged; `20260802000000` documents live schema drift; `20260812000000` reconciles both schemas; `20260815000000` eliminates recursive SELECT RLS.
   - **Task V2 Fork (#30 vs #31):** `20260801020000` drops `completed` booleans; `20260801030000_task_status_v2_safe.sql` keeps them and omits explicit `OWNER`/`REVOKE`/`GRANT` on `mark_task_wont_do`.
4. **Stale [`DEPLOYMENT.md`](../../DEPLOYMENT.md#L12-L23):** Lists **non-existent** migration filenames (`20260703192000_create_profiles_table.sql`, `20260704090000_update_tasks_table.sql`, etc.). Do not use `DEPLOYMENT.md`'s list as an execution guide.

---

## 2. Chronological Migration Inventory (`46` Files)

| # | Migration Filename | Domain / Purpose | Live Status / Initiative Link |
|---|---|---|---|
| 1 | `20260525174459_create_spendwise_tables.sql` | Initial `profiles`, `expenses`, `tasks`, `focus_sessions`, `savings_goals`, `custom_categories` + RLS + 3 indexes | `[UNKNOWN]` live (`[HISTORICAL]` superseded in part) |
| 2 | `20260703185015_create_events_table.sql` | `events` ledger + 4 RLS policies + index | `[UNKNOWN]` (`20261107`/`20261109` harden `events`) |
| 3 | `20260703191155_create_recurring_expenses.sql` | `recurring_expenses` + RLS + index | `[UNKNOWN]` |
| 4 | `20260703192144_create_preferences_table.sql` | `user_preferences` + RLS (`SELECT`/`INSERT`/`UPDATE`) | `[UNKNOWN]` |
| 5 | `20260706160000_extend_task_system.sql` | `task_sections`, `tasks` recurrence cols, `task_completions` + RLS + indexes | `[UNKNOWN]` |
| 6 | `20260706161500_repair_missing_tables.sql` | Idempotent repair of `events`, `recurring_expenses` (+3 `CHECK`s), `user_preferences` | `[UNKNOWN]` |
| 7 | `20260706170000_link_recurring_expenses.sql` | `expenses.recurring_expense_id` & `recurring_occurrence_date` + index | `[UNKNOWN]` |
| 8 | `20260706180000_focus_sessions_uniqueness.sql` | Deduplicates `focus_sessions`, adds `UNIQUE(user_id, session_date)`, 3-arg `log_focus_session` | `[HISTORICAL]` RPC replaced by #9/#10 |
| 9 | `20260707120000_streak_calculation_repair.sql` | `calculate_streak`, 4-arg `log_focus_session`, `get_current_streak`, backfill | `[HISTORICAL]` (`[REPORTED]` live `streak` vs `current_streak` drift) |
| 10 | `20260708180000_fix_events_index_and_constraint.sql` | `events_focus_completion_reference_idx` + `ON CONFLICT ON CONSTRAINT` | `[UNKNOWN]` (hardened by #46) |
| 11 | `20260711120000_progression_xp_foundation.sql` | `private` schema, `events_xp_idempotency_idx`, `private.award_xp_internal` (`DEC-SEC-001`) | `[UNKNOWN]` (`[PARTIALLY VERIFIED]` in Phase 1B) |
| 12 | `20260711123000_task_completion_xp_pipeline.sql` | `private.is_valid_task_occurrence`, `complete_task`, `uncomplete_task` | `[UNKNOWN]` (updated by #30/#31) |
| 13 | `20260712210000_server_authoritative_achievements.sql` | `public.unlock_achievement(TEXT)` (11 achievements) | `[UNKNOWN]` (broken queries if #29 applied) |
| 14 | `20260715120000_server_authoritative_daily_claims.sql` | `profiles.daily_challenge_claims`, `claim_daily_goal`, `claim_daily_challenge` | `[HISTORICAL]` (`DEC-SUP-003`; disabled in #44) |
| 15 | `20260715121000_server_authoritative_milestones.sql` | `public.unlock_milestone` | `[UNKNOWN]` |
| 16 | `20260715122000_server_authoritative_security_patch.sql` | `PUBLIC`/`anon` revoke + `authenticated` grant for #14/#15 RPCs | `[UNKNOWN]` |
| 17 | `20260726000000_create_productivity_arena.sql` | Initial Arena & Friends tables + RLS + indexes | `[HISTORICAL]` reconciled in #32/#34 |
| 18 | `20260726010000_refine_productivity_arena.sql` | Arena visibility/created_by, soft-delete `deleted_at`, Hall of Fame cols | `[HISTORICAL]` reconciled in #34 |
| 19 | `20260726020000_add_friend_code_to_profiles.sql` | `profiles.friend_code`, 6-char generator, `trg_auto_set_friend_code` | `[UNKNOWN]` (`trg_auto_set_friend_code` stays) |
| 20 | `20260727000000_friends_system_repair.sql` | `friend_requests` & `friends` referencing `profiles(id)` + RLS | `[UNKNOWN]` |
| 21 | `20260728000000_friends_system_production.sql` | `pg_trgm`, 7-char `generate_unique_friend_code`, `handle_new_user` | `[UNKNOWN]` |
| 22 | `20260728100000_friends_system_bootstrap.sql` | Idempotent `profiles`/`friends` bootstrap + public SELECT | `[HISTORICAL]` narrowed by #23 |
| 23 | `20260729000000_friends_bootstrap.sql` | `profiles.level`, `friend_code` length/upper checks, `profiles` `auth.uid() IS NOT NULL` SELECT, `friends_user_friend_unique_idx` | `[UNKNOWN]` |
| 24 | `20260730000000_arena_foundation.sql` | Refactored `arenas`, `arena_members`, `arena_scores` (`GENERATED ALWAYS`) | `[HISTORICAL]` reconciled in #34 |
| 25 | `20260730010000_arena_leaderboards.sql` | `arena_scores` period cols + `supabase_realtime` (`arena_scores`, `arena_members`) | `[UNKNOWN]` |
| 26 | `20260730020000_arena_champions.sql` | `hall_of_fame` snapshot schema + open `WITH CHECK (true)` INSERT | `[UNKNOWN]` |
| 27 | `20260730030000_arena_activity.sql` | `arena_activity` + RLS + `supabase_realtime` | `[UNKNOWN]` |
| 28 | `20260801000000_live_arena_automation.sql` | `handle_friendship_arena_enrollment()` + `on_friendship_created` | `[UNKNOWN]` |
| 29 | `20260801010000_secure_financial_profiles.sql` | Creates `user_financial_settings`; drops `profiles.monthly_budget` & `total_savings` (`DEC-DB-001`) | `[UNKNOWN]` (`20260802` header conflicts) |
| 30 | `20260801020000_task_status_v2.sql` | Adds `status` & **drops** `completed` on `tasks`/`task_completions` | `[UNKNOWN]` (vs #31) |
| 31 | `20260801030000_task_status_v2_safe.sql` | Adds `status`, **preserves** `completed`, defines `mark_task_wont_do` | `[UNKNOWN]` (vs #30) |
| 32 | `20260802000000_consolidated_schema_sync.sql` | Syncs `expenses` recurring cols, Arena tables, Realtime, friendship trigger | `[UNKNOWN]` |
| 33 | `20260802100000_arena_member_self_join.sql` | Updates `arena_members` & `arena_scores` INSERT policies | `[UNKNOWN]` (repeated in #34) |
| 34 | `20260812000000_arena_schema_repair.sql` | Full Arena repair, conditional `trg_compute_arena_total_score`, `ASSERT` checks | `[UNKNOWN]` |
| 35 | `20260815000000_arena_rls_security_definer_patch.sql` | `public.is_arena_member()` + non-recursive Arena SELECT policies (`arenas` `USING (true)`) | `[UNKNOWN]` |
| 36 | `20260824_create_daily_progress_snapshots.sql` | `daily_progress_snapshots` + `tr_daily_progress_snapshots_updated_at` *(8-digit date prefix)* | `[UNKNOWN]` (checked in `L1–L4`) |
| 37 | `20260910000000_create_avatar_storage.sql` | `'avatars'` bucket + 4 `storage.objects` policies | `[UNKNOWN]` |
| 38 | `20261001000000_recurring_payment_uniqueness.sql` | `idx_expenses_recurring_occurrence_unique` | `[UNKNOWN]` |
| 39 | `20261004000000_create_splits_table.sql` | `splits` table + 4 RLS policies | `[UNKNOWN]` |
| 40 | `20261005000000_aggregate_rpc_foundation.sql` | `get_lifetime_focus_stats`, `get_lifetime_task_stats`, `get_available_months` | `[UNKNOWN]` |
| 41 | `20261013000000_goals_and_milestones.sql` | `goals`, `goal_milestones`, indexes, milestone/goal RPCs | `[UNKNOWN]` (hardened in #42) |
| 42 | `20261013010000_goals_milestones_security_hardening.sql` | `enforce_milestone_ownership` trigger, active task-link index, column grants, XP checks, goal validation | `[UNKNOWN]` |
| 43 | `20261107000000_secure_xp_event_ledger.sql` | **Security Phase 3 Step 1:** Drops `events` UPDATE/DELETE policies & grants (`DEC-SEC-002`) | `[PENDING]` / `[UNKNOWN]` live state |
| 44 | `20261108000000_fix_daily_xp_rpcs.sql` | **Security Phase 3 Step 2:** Disables `claim_daily_goal` & `claim_daily_challenge` (`DEC-SEC-003`) | `[PENDING]` / `[UNKNOWN]` live state |
| 45 | `20261109000000_revoke_unneeded_events_privileges.sql` | **Security Phase 3 Step 1A:** Revokes `TRUNCATE`, `REFERENCES`, `TRIGGER` on `events` | `[PENDING]` / `[UNKNOWN]` live state |
| 46 | `20261112000000_secure_focus_sessions.sql` | **Security Phase 3 Step 3B:** Locks `focus_sessions` writes; hardens 3 focus RPCs (`DEC-SEC-004`, `DEC-DB-002`) | **`[PENDING]` — NOT APPLIED** (blocked on `V1–V7`) |
