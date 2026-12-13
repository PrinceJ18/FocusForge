# FocusForge Database Schema Reference

> **Status Legend:** `[VERIFIED]` = Observed in `supabase/migrations/*.sql`; `[REPORTED]` = Documented live baseline/drift; `[UNKNOWN]` = Unverified live production state.  
> **Live Sync Notice:** Repository SQL defines the intended evolution across 46 migrations, but live production columns/types require verification via [`LIVE_VERIFICATION_GATES.md`](./LIVE_VERIFICATION_GATES.md).

---

## 1. Schemas, Extensions & Storage (`[VERIFIED]`)

| Object | Kind | Definition & Source |
|---|---|---|
| `public` | Schema | Application tables, RPCs, and views (Supabase default). |
| `private` | Schema | Created in [`20260711120000`](../../supabase/migrations/20260711120000_progression_xp_foundation.sql#L6-L11); all access revoked from `PUBLIC`, `anon`, and `authenticated`. Houses internal helpers (`award_xp_internal`, `is_valid_task_occurrence`, `enforce_milestone_ownership`). |
| `auth` | Schema | Supabase-managed (`auth.users` referenced by FKs and `on_auth_user_created` trigger). |
| `pg_trgm` | Extension | Enabled in [`20260728000000`](../../supabase/migrations/20260728000000_friends_system_production.sql#L7), [`20260728100000`](../../supabase/migrations/20260728100000_friends_system_bootstrap.sql#L9), [`20260729000000`](../../supabase/migrations/20260729000000_friends_bootstrap.sql#L5) for trigram search on `profiles.display_name`. |
| `storage.buckets` (`avatars`) | Bucket | Created in [`20260910000000`](../../supabase/migrations/20260910000000_create_avatar_storage.sql#L2-L10): `public = true`, `file_size_limit = 5242880` (5 MB), `allowed_mime_types = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']`. |

---

## 2. `public` Tables Inventory (`23` Tables)

### 2.1 Core User, Progression & Snapshots

#### 1. `public.profiles`
- **Primary Key / FK:** `id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE` (`20260525174459#L20`).
- **Cumulative Columns `[VERIFIED]`:**
  - `display_name text DEFAULT ''` (`20260525174459#L21`)
  - `avatar_url text DEFAULT ''` (`20260525174459#L22`)
  - `xp integer DEFAULT 0` (`20260525174459#L23`)
  - `streak integer DEFAULT 0` (`20260525174459#L24`)
  - `last_active_date text DEFAULT ''` (`20260525174459#L25`)
  - `badges jsonb DEFAULT '[]'::jsonb` (`20260525174459#L28`)
  - `daily_challenge_claims jsonb DEFAULT '{"date": "", "claimed": []}'::jsonb` (`20260715120000#L16`)
  - `friend_code text` — `NOT NULL`, `UNIQUE` (`profiles_friend_code_key`), `CHECK (friend_code = UPPER(friend_code))`, `CHECK (LENGTH(friend_code) = 7)` (`20260726020000#L7-8`, `20260729000000#L90-104`, overriding 6-char generator in `20260726020000`)
  - `level integer NOT NULL DEFAULT 1` (`20260729000000#L9-13`)
  - `created_at timestamptz DEFAULT now()`, `updated_at timestamptz DEFAULT now()` (`20260525174459#L29-30`)
- **Dropped / Ambiguous Columns `[UNKNOWN]` live:** `monthly_budget numeric DEFAULT 5000` and `total_savings numeric DEFAULT 0` (`20260525174459#L26-27`) were migrated and dropped in [`20260801010000#L39-40`](../../supabase/migrations/20260801010000_secure_financial_profiles.sql#L39-L40), but [`20260802000000#L1-25`](../../supabase/migrations/20260802000000_consolidated_schema_sync.sql#L1-L25) comments reported them present live (`[REPORTED]`). Requires `L1` live check.

#### 2. `public.user_preferences`
- **Origin:** [`20260703192144`](../../supabase/migrations/20260703192144_create_preferences_table.sql#L3-L72); repeated in [`20260706161500`](../../supabase/migrations/20260706161500_repair_missing_tables.sql#L115-L184).
- **PK / FK:** `user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`.
- **Columns (`[VERIFIED]`):**
  - Appearance: `theme` (`'dark'`), `accent_color` (`'purple'`), `card_style` (`'modern'`), `animation` (`'full'`), `font_size` (`'medium'`), `ui_density` (`'comfortable'`).
  - Focus: `default_pomodoro` (`25`), `default_short_break` (`5`), `default_long_break` (`15`), `auto_start_next_session` (`false`), `auto_start_break` (`false`), `auto_start_focus` (`false`), `play_completion_sound` (`true`), `enable_timer_notifications` (`true`), `show_full_screen_mode` (`false`), `focus_ring_style` (`'gradient'`), `default_timer_mode` (`'pomodoro'`).
  - Goals *(mutable current values only — not historical snapshots)*: `default_daily_focus_goal` (`120`), `default_task_goal` (`5`), `default_xp_goal` (`100`), `default_budget_goal` (`5000`), `enable_goal_focus`, `enable_goal_tasks`, `enable_goal_xp`, `enable_goal_budget` (`true`), `goal_difficulty` (`'medium'`), `goal_order` (`'focus,tasks,xp,budget'`).
  - Notifications: 10 `notify_*` booleans (`true`), `reminder_time` (`'09:00'`), `notification_sound` (`'default'`).
  - Finance: `currency` (`'₹'`), `default_monthly_budget` (`5000`), `budget_alert_low_warning` (`true`), `budget_alert_overspending` (`true`), `recurring_expense_reminder` (`true`), `week_start_day` (`'monday'`).
  - Analytics & Accessibility: `default_dashboard_view` (`'weekly'`), `default_analytics_chart` (`'bar'`), `preferred_date_format` (`'yyyy-MM-dd'`), `preferred_time_format` (`'12h'`), `high_contrast` (`false`), `keyboard_navigation` (`false`), `screen_reader_support` (`false`), `created_at`, `updated_at`.
- **Drift Note `[REPORTED]`:** `implementation_plan.md` & `docs/DECISION_LOG.md` (`DEC-ARCH-003`) reference `user_preferences.dashboard_hidden_widgets`, which does **not** appear in tracked `user_preferences` migrations (`[VERIFIED]`; live presence `[UNKNOWN]`).

#### 3. `public.events`
- **Origin:** [`20260703185015#L3-L11`](../../supabase/migrations/20260703185015_create_events_table.sql#L3-L11), repaired in [`20260706161500#L6-L15`](../../supabase/migrations/20260706161500_repair_missing_tables.sql#L6-L15).
- **Columns:** `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`, `user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`, `timestamp timestamptz DEFAULT now()`, `type text NOT NULL`, `category text NOT NULL`, `reference_id text`, `metadata jsonb DEFAULT '{}'::jsonb`.

#### 4. `public.daily_progress_snapshots`
- **Origin:** [`20260824_create_daily_progress_snapshots.sql#L9-L30`](../../supabase/migrations/20260824_create_daily_progress_snapshots.sql#L9-L30).
- **PK / FK:** `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`, `user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`.
- **Columns:** `snapshot_date DATE NOT NULL`, `daily_progress_percentage NUMERIC(5,2) NOT NULL DEFAULT 0`, `productivity_score NUMERIC(5,2) NOT NULL DEFAULT 0`, `financial_score NUMERIC(5,2) NOT NULL DEFAULT 0`, `focus_minutes INTEGER NOT NULL DEFAULT 0`, `tasks_completed INTEGER NOT NULL DEFAULT 0`, `tasks_total INTEGER NOT NULL DEFAULT 0`, `current_streak INTEGER NOT NULL DEFAULT 0`, `monthly_budget NUMERIC(12,2) NOT NULL DEFAULT 0`, `remaining_budget NUMERIC(12,2) NOT NULL DEFAULT 0`, `today_spending NUMERIC(12,2) NOT NULL DEFAULT 0`, `daily_allowance NUMERIC(12,2) NOT NULL DEFAULT 0`, `remaining_safe_spending NUMERIC(12,2) NOT NULL DEFAULT 0`, `created_at TIMESTAMPTZ DEFAULT now()`, `updated_at TIMESTAMPTZ DEFAULT now()`.
- **Unique Constraint:** `CONSTRAINT uq_daily_progress_snapshots_user_date UNIQUE (user_id, snapshot_date)`.
- **Streak Overhaul Gap `[VERIFIED]`:** Stores achieved `focus_minutes` and `tasks_total`, but **lacks** historical `focus_target_minutes`.

---

### 2.2 Focus & Productivity Tables

#### 5. `public.focus_sessions`
- **Migration Definition (`20260525174459#L123-L130` `[VERIFIED]`):**
  - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`, `user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`, `session_date date NOT NULL DEFAULT CURRENT_DATE`, `minutes integer NOT NULL DEFAULT 0`, `sessions_count integer DEFAULT 1`, `created_at timestamptz DEFAULT now()`.
- **Constraint (`20260706180000#L47-L49` `[VERIFIED]`):** `focus_sessions_user_id_session_date_key UNIQUE (user_id, session_date)`.
- **Documented Live Schema Drift (`[REPORTED]` in `PHASE_3_STEP_3B_MIGRATION_REVIEW.md` & `20261112000000`):** Live table has **5 columns only**: `session_date` is **`TEXT`** (not `DATE`), and **`created_at` does NOT exist** in live DB. Pending `V6`/`V7` live verification (`[UNKNOWN]`).

#### 6. `public.task_sections`
- **Origin:** [`20260706160000#L4-L13`](../../supabase/migrations/20260706160000_extend_task_system.sql#L4-L13).
- **Columns:** `id uuid PK`, `user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`, `name text NOT NULL`, `icon text NOT NULL DEFAULT 'folder'`, `color text NOT NULL DEFAULT '#a855f7'`, `sort_order integer DEFAULT 0`, `created_at timestamptz DEFAULT now()`, `updated_at timestamptz DEFAULT now()`.

#### 7. `public.tasks`
- **Origin & Extensions:** [`20260525174459#L87-L97`](../../supabase/migrations/20260525174459_create_spendwise_tables.sql#L87-L97) + [`20260706160000#L45-L55`](../../supabase/migrations/20260706160000_extend_task_system.sql#L45-L55) + `20260801020000` / `20260801030000`.
- **Columns:** `id uuid PK`, `user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`, `title text NOT NULL DEFAULT ''`, `priority text NOT NULL DEFAULT 'medium'`, `deadline date`, `completed boolean DEFAULT false` *(dropped in [`20260801020000`](../../supabase/migrations/20260801020000_task_status_v2.sql#L14-L15), preserved in [`20260801030000`](../../supabase/migrations/20260801030000_task_status_v2_safe.sql#L9-L11,L101-L189) — live presence `[UNKNOWN]`)*, `status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'wont_do'))`, `subject text DEFAULT ''`, `description text NOT NULL DEFAULT ''`, `section_id uuid REFERENCES task_sections(id) ON DELETE SET NULL`, `scheduled_date date`, `has_no_end_date boolean NOT NULL DEFAULT false`, `reminder_enabled boolean NOT NULL DEFAULT false`, `reminder_time text`, `recurrence_type text NOT NULL DEFAULT 'none'`, `recurrence_interval integer DEFAULT 1`, `recurrence_weekdays text[]`, `recurrence_end_date date`, `created_at timestamptz DEFAULT now()`, `completed_at timestamptz`, `updated_at timestamptz DEFAULT now()`.
- **Execution-Order Risk (`[VERIFIED]` in SQL):** If `20260801020000` runs first and drops `completed`, running `20260801030000` afterward fails at runtime (`UPDATE ... WHERE completed = true` and `INSERT ... (..., completed, ...)` fail with `column "completed" does not exist`).

#### 8. `public.task_completions`
- **Origin & V2:** [`20260706160000#L63-L73`](../../supabase/migrations/20260706160000_extend_task_system.sql#L63-L73) + `20260801020000` / `20260801030000`.
- **Columns:** `id uuid PK`, `user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`, `task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE`, `occurrence_date date NOT NULL`, `completed boolean NOT NULL DEFAULT true` *(dropped in [`20260801020000#L29-30`](../../supabase/migrations/20260801020000_task_status_v2.sql#L29-L30), preserved in [`20260801030000#L21-23`](../../supabase/migrations/20260801030000_task_status_v2_safe.sql#L21-L23) — subject to the same runtime failure if `080102` dropped `completed` before `080103` ran `[VERIFIED]`)*, `status text NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'wont_do'))`, `completed_at timestamptz DEFAULT now()`, `created_at timestamptz DEFAULT now()`, `updated_at timestamptz DEFAULT now()`.
- **Constraint:** `CONSTRAINT unique_task_occurrence UNIQUE(task_id, occurrence_date)`.

#### 9. `public.goals`
- **Origin & Hardening:** [`20261013000000#L26-L43`](../../supabase/migrations/20261013000000_goals_and_milestones.sql#L26-L43) + [`20261013010000#L172-L195`](../../supabase/migrations/20261013010000_goals_milestones_security_hardening.sql#L172-L195).
- **Columns:** `id UUID PK`, `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`, `title TEXT NOT NULL`, `description TEXT NOT NULL DEFAULT ''`, `period TEXT NOT NULL CHECK (IN ('daily', 'weekly', 'monthly', 'custom', 'long_term'))`, `progress_method TEXT NOT NULL CHECK (IN ('milestone', 'manual'))`, `manual_progress_pct INTEGER NOT NULL DEFAULT 0 CHECK (BETWEEN 0 AND 100)`, `start_date DATE NOT NULL DEFAULT CURRENT_DATE`, `deadline DATE`, `status TEXT NOT NULL DEFAULT 'in_progress' CHECK (IN ('in_progress', 'completed', 'delayed', 'abandoned'))`, `is_strict BOOLEAN NOT NULL DEFAULT false`, `base_xp INTEGER NOT NULL DEFAULT 50`, `bonus_xp INTEGER NOT NULL DEFAULT 25`, `completed_at TIMESTAMPTZ`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
- **Added CHECK Constraints (`20261013010000`):** `goals_base_xp_non_negative (base_xp >= 0)`, `goals_bonus_xp_non_negative (bonus_xp >= 0)`, `goals_deadline_after_start (deadline IS NULL OR deadline >= start_date)`.

#### 10. `public.goal_milestones`
- **Origin & Hardening:** [`20261013000000#L73-L85`](../../supabase/migrations/20261013000000_goals_and_milestones.sql#L73-L85) + [`20261013010000#L185-L188`](../../supabase/migrations/20261013010000_goals_milestones_security_hardening.sql#L185-L188).
- **Columns:** `id UUID PK`, `goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE`, `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`, `title TEXT NOT NULL`, `completed BOOLEAN NOT NULL DEFAULT false`, `completed_at TIMESTAMPTZ`, `xp_reward INTEGER NOT NULL DEFAULT 10` (`CHECK (xp_reward >= 0)` via `goal_milestones_xp_reward_non_negative`), `sort_order INTEGER NOT NULL DEFAULT 0`, `linked_task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`.

---

### 2.3 Finance & Splits Tables

#### 11. `public.user_financial_settings`
- **Origin:** [`20260801010000#L3-L9`](../../supabase/migrations/20260801010000_secure_financial_profiles.sql#L3-L9).
- **Columns:** `user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`, `monthly_budget numeric DEFAULT 5000`, `total_savings numeric DEFAULT 0`, `created_at timestamptz DEFAULT now()`, `updated_at timestamptz DEFAULT now()`.

#### 12. `public.expenses`
- **Origin & Extension:** [`20260525174459#L52-L61`](../../supabase/migrations/20260525174459_create_spendwise_tables.sql#L52-L61), [`20260706170000#L2-L5`](../../supabase/migrations/20260706170000_link_recurring_expenses.sql#L2-L5), [`20260802000000#L32-L37`](../../supabase/migrations/20260802000000_consolidated_schema_sync.sql#L32-L37).
- **Columns:** `id uuid PK`, `user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`, `title text NOT NULL DEFAULT ''`, `amount numeric NOT NULL DEFAULT 0`, `category text NOT NULL DEFAULT 'other'`, `note text DEFAULT ''`, `expense_date date NOT NULL DEFAULT CURRENT_DATE`, `recurring_expense_id uuid REFERENCES public.recurring_expenses(id) ON DELETE SET NULL`, `recurring_occurrence_date date`, `created_at timestamptz DEFAULT now()`.

#### 13. `public.recurring_expenses`
- **Origin & Repair:** [`20260703191155#L3-L26`](../../supabase/migrations/20260703191155_create_recurring_expenses.sql#L3-L26) + [`20260706161500#L53-L76`](../../supabase/migrations/20260706161500_repair_missing_tables.sql#L53-L76).
- **Columns:** `id uuid PK`, `user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`, `name text NOT NULL DEFAULT ''`, `amount numeric NOT NULL DEFAULT 0`, `category text NOT NULL DEFAULT 'other'`, `description text DEFAULT ''`, `start_date date NOT NULL DEFAULT CURRENT_DATE`, `end_date date`, `frequency text NOT NULL DEFAULT 'monthly'`, `custom_interval integer DEFAULT 30`, `payment_date date NOT NULL DEFAULT CURRENT_DATE`, `reminder text NOT NULL DEFAULT 'same-day'`, `reminder_custom_days integer DEFAULT 0`, `notification boolean DEFAULT true`, `icon text DEFAULT 'tag'`, `color text DEFAULT '#8b5cf6'`, `auto_confirm boolean DEFAULT false`, `auto_add boolean DEFAULT false`, `last_payment_date date`, `status text DEFAULT 'active'`, `created_at timestamptz DEFAULT now()`, `updated_at timestamptz DEFAULT now()`.
- **CHECK Constraints (`20260706161500`):** `recurring_expenses_amount_check (amount >= 0)`, `recurring_expenses_end_date_check (end_date IS NULL OR end_date >= start_date)`, `recurring_expenses_interval_check (custom_interval IS NULL OR custom_interval > 0)`.

#### 14. `public.savings_goals`
- **Origin:** [`20260525174459#L156-L166`](../../supabase/migrations/20260525174459_create_spendwise_tables.sql#L156-L166).
- **Columns:** `id uuid PK`, `user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`, `title text NOT NULL DEFAULT ''`, `target_amount numeric NOT NULL DEFAULT 0`, `current_amount numeric DEFAULT 0`, `deadline date`, `color text DEFAULT '#06b6d4'`, `created_at timestamptz DEFAULT now()`, `updated_at timestamptz DEFAULT now()`.

#### 15. `public.custom_categories`
- **Origin:** [`20260525174459#L192-L199`](../../supabase/migrations/20260525174459_create_spendwise_tables.sql#L192-L199).
- **Columns:** `id uuid PK`, `user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`, `name text NOT NULL DEFAULT ''`, `icon text DEFAULT 'tag'`, `color text DEFAULT '#8b5cf6'`, `created_at timestamptz DEFAULT now()`.

#### 16. `public.splits`
- **Origin:** [`20261004000000#L16-L25`](../../supabase/migrations/20261004000000_create_splits_table.sql#L16-L25).
- **Columns:** `id uuid PK`, `user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`, `name text NOT NULL DEFAULT ''`, `amount numeric NOT NULL DEFAULT 0`, `type text NOT NULL DEFAULT 'owe' CHECK (type IN ('owe', 'owed'))`, `date text NOT NULL DEFAULT ''`, `settled boolean NOT NULL DEFAULT false`, `created_at timestamptz DEFAULT now()`.

---

### 2.4 Friends & Productivity Arena Tables

> **Fork/Repair Note (`[VERIFIED]`):** Social & Arena tables evolved through overlapping definitions (`20260726000000`–`20260812000000`). The descriptions below reflect the reconciled state targeted by [`20260729000000_friends_bootstrap.sql`](../../supabase/migrations/20260729000000_friends_bootstrap.sql) and [`20260812000000_arena_schema_repair.sql`](../../supabase/migrations/20260812000000_arena_schema_repair.sql). Exact live columns depend on which early vs repair migrations ran (`[UNKNOWN]`).

#### 17. `public.friend_requests`
- **Latest Reconciled Schema (`20260727000000` / `20260728100000` / `20260729000000`):** `id UUID PK`, `sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`, `receiver_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`, `status TEXT NOT NULL DEFAULT 'pending'` (`CHECK (IN ('pending', 'accepted', 'rejected'))` in `0729` or also `'cancelled'` in `072600`/`0727`/`0728`/`072810`), `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `deleted_at TIMESTAMPTZ`.
- **Constraints:** Self-check (`sender_id <> receiver_id`) and unique pair (`UNIQUE (sender_id, receiver_id)`).

#### 18. `public.friends`
- **Latest Reconciled Schema (`20260727000000` / `20260729000000`):** `id UUID PK`, `user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`, `friend_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `deleted_at TIMESTAMPTZ`.
- **Constraints / Uniqueness:** Self-check (`user_id <> friend_id`) and `friends_user_friend_unique_idx UNIQUE (LEAST(user_id, friend_id), GREATEST(user_id, friend_id))` (`20260729000000#L229`).

#### 19. `public.arenas`
- **Latest Reconciled Schema (`20260812000000#L25-L54`):** `id UUID PK`, `name TEXT NOT NULL`, `description TEXT`, `owner_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE`, `visibility TEXT NOT NULL DEFAULT 'friends_only' CHECK (visibility IN ('private', 'friends_only'))`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
- **Legacy Optional Columns (`20260726000000` / `20260726010000`):** `slug TEXT UNIQUE` (NOT NULL dropped in `0812`), `is_default BOOLEAN`, `created_by UUID REFERENCES public.profiles(id)`.

#### 20. `public.arena_members`
- **Latest Reconciled Schema (`20260812000000#L61-L95`):** `id UUID PK`, `arena_id UUID NOT NULL REFERENCES public.arenas(id) ON DELETE CASCADE`, `user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE` *(early [`20260726000000#L47`](../../supabase/migrations/20260726000000_create_productivity_arena.sql#L47) referenced `auth.users(id)`, replaced by `profiles(id)` in [`20260730000000#L19`](../../supabase/migrations/20260730000000_arena_foundation.sql#L19) and `20260812000000#L64`)*, `joined_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `left_at TIMESTAMPTZ` *(legacy optional columns: `active boolean` from `20260726000000#L49`, `deleted_at timestamptz` from `20260726010000#L29`)*.
- **Constraint:** Unique on `(arena_id, user_id)` (`arena_members_unique_active` / `uq_arena_membership`).

#### 21. `public.arena_scores`
- **Latest Reconciled Schema (`20260812000000#L102-L157`):** `id UUID PK`, `arena_id UUID NOT NULL REFERENCES public.arenas(id) ON DELETE CASCADE`, `user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`, `focus_points NUMERIC NOT NULL DEFAULT 0`, `task_points NUMERIC NOT NULL DEFAULT 0`, `challenge_points NUMERIC NOT NULL DEFAULT 0`, `streak_bonus NUMERIC NOT NULL DEFAULT 0`, `total_score NUMERIC NOT NULL DEFAULT 0` *(either `GENERATED ALWAYS` from `20260730000000` or trigger-maintained by `trg_compute_arena_total_score`)*, `last_calculated_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `period_type TEXT NOT NULL DEFAULT 'weekly' CHECK (IN ('weekly', 'monthly'))`, `period_start DATE NOT NULL DEFAULT CURRENT_DATE`. *(Legacy optional cols from `20260726000000`: `period_end` made nullable in `0812`, `arena_score`, `rank`, etc.)*
- **Uniqueness:** Old `arena_scores_unique` `(arena_id, user_id)` dropped; unique index `idx_arena_scores_period_unique` on `(arena_id, user_id, period_type, period_start)`.

#### 22. `public.hall_of_fame`
- **Latest Reconciled Schema (`20260812000000#L242-L262`):** `id UUID PK`, `arena_id UUID NOT NULL REFERENCES public.arenas(id) ON DELETE CASCADE`, `period_type TEXT NOT NULL CHECK (IN ('weekly', 'monthly'))`, `period_start DATE NOT NULL`, `period_end DATE NOT NULL`, `champion_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`, `display_name_snapshot TEXT`, `avatar_url_snapshot TEXT`, `level_snapshot INTEGER NOT NULL DEFAULT 1`, `total_score NUMERIC NOT NULL DEFAULT 0`, `focus_points NUMERIC NOT NULL DEFAULT 0`, `task_points NUMERIC NOT NULL DEFAULT 0`, `challenge_points NUMERIC NOT NULL DEFAULT 0`, `streak_bonus NUMERIC NOT NULL DEFAULT 0`, `member_count INTEGER NOT NULL DEFAULT 1`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`. *(Legacy [`20260726000000#L73-83`](../../supabase/migrations/20260726000000_create_productivity_arena.sql#L73-L83) used `winner_user_id` referencing `auth.users(id)` and `arena_score`; [`20260726010000#L17-19`](../../supabase/migrations/20260726010000_refine_productivity_arena.sql#L17-L19) also added `winner_username TEXT` and `winner_avatar_url TEXT` prior to the `20260730020000` snapshot redesign.)*
- **Uniqueness:** `idx_hall_of_fame_arena_period` on `(arena_id, period_type, period_start)`.

#### 23. `public.arena_activity`
- **Latest Reconciled Schema (`20260812000000#L198-L235`):** `id UUID PK`, `arena_id UUID REFERENCES public.arenas(id) ON DELETE CASCADE`, `user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`, `activity_type TEXT NOT NULL` *(restrictive `CHECK` constraint from `20260726000000` dropped in `0812`)*, `title TEXT NOT NULL DEFAULT ''`, `description TEXT`, `metadata JSONB DEFAULT '{}'::jsonb`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`.

---

## 3. Core Entity Relationship Overview (`[VERIFIED]`)

```text
auth.users (1) ──┬── (1) profiles ──┬──< daily_progress_snapshots (user_id)
                 │                  ├──< friend_requests (sender_id, receiver_id)
                 │                  ├──< friends (user_id, friend_id)
                 │                  ├──< arenas (owner_id / created_by)
                 │                  ├──< arena_members (user_id) >── arenas
                 │                  ├──< arena_scores (user_id) >── arenas
                 │                  ├──< hall_of_fame (champion_user_id) >── arenas
                 │                  └──< arena_activity (user_id) >── arenas
                 ├── (1) user_financial_settings (user_id)
                 ├── (1) user_preferences (user_id)
                 ├──< focus_sessions (user_id)
                 ├──< events (user_id)
                 ├──< task_sections ──< tasks ──┬──< task_completions (task_id)
                 │                              └──< goal_milestones (linked_task_id, <=1 active)
                 ├──< goals ──< goal_milestones (goal_id)
                 ├──< recurring_expenses ──< expenses (recurring_expense_id)
                 ├──< savings_goals
                 ├──< custom_categories
                 └──< splits
```
