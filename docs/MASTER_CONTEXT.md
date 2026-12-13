# FocusForge — Master Technical & Product Context

> **Canonical Reference Document (`docs/MASTER_CONTEXT.md`)**  
> **Repository:** `d:\SWE Project\FocusForge Ad`  
> **Last Updated:** 2026-12-09 (Step 4)  
> **Evidence Discipline:** Every major claim below is tagged `[VERIFIED]`, `[REPORTED]`, `[APPROVED]`, `[HISTORICAL]`, `[PENDING]`, or `[UNKNOWN]`. Do not assume live Supabase state matches tracked SQL migrations without running live SQL checks.

---

## 1. Project Identity

- **Project Name:** **FocusForge** `[VERIFIED]` ([README.md](../README.md), [src/App.tsx](../src/App.tsx)).
- **Product Objective & Core Value Proposition:** A unified web application combining productivity workflows (tasks, Pomodoro focus sessions, long-term goals, analytics) with personal finance discipline (budgeting, daily allowance pacing, expense tracking, recurring bills, roommate splits, savings goals), gamification (XP, levels, streaks, achievements, social arenas), and a local deterministic AI Coach (`[VERIFIED]` across `src/pages/*` and `src/lib/*`).
- **Target Audience:** Primarily college/university students and individual learners, as well as freelancers, young professionals, and budget-conscious users `[REPORTED]` ([.agents/project-context.md](../.agents/project-context.md)).
- **Focus-to-Finance Concept:** FocusForge links attention discipline and financial discipline in a single daily operating loop `[VERIFIED]`:
  - Combined daily/periodic composite indicators including the **Wellness Index** (`0.45 * productivityScore + 0.45 * financialScore + 0.10 * streakWeight`) and **`focusDollarRatio`** (focus minutes per unit spent) in [`src/lib/statistics/analyticsEngine.ts`](../src/lib/statistics/analyticsEngine.ts).
  - Unified daily progress ring and daily snapshot persistence (`focus`, `tasks`, `budget`, `streak`) in [`src/pages/Dashboard.tsx`](../src/pages/Dashboard.tsx) and [`src/services/dailySnapshotService.ts`](../src/services/dailySnapshotService.ts).
- **Major Product Capabilities:** Dashboard, Focus & Pomodoro, Tasks (including sections & recurring occurrences), Personal Finance & Recurring Bill Reservations, Expense Splits, Goals & Milestones, Analytics & Reports, Achievements/XP/Streaks, Social Friends & Productivity Arena, Notifications, and deterministic AI Coach / Command Center `[VERIFIED]`.

---

## 2. Technology Stack (Verified Against `package.json` & Repo Config)

| Layer | Package / Technology | Verified Version / Config | Status | Source |
|---|---|---|---|---|
| **UI Library** | `react`, `react-dom` | `^18.3.1` | `[VERIFIED]` | [`package.json`](../package.json#L17-L18) |
| **Language** | `typescript` | `^5.5.3` (`strict: true`, `noEmit: true`) | `[VERIFIED]` | [`package.json`](../package.json#L34), [`tsconfig.app.json`](../tsconfig.app.json) |
| **Build Tool** | `vite`, `@vitejs/plugin-react` | `^5.4.2`, `^4.3.1` (manual chunks: React, Recharts, Supabase, date-fns) | `[VERIFIED]` | [`package.json`](../package.json#L26,L36), [`vite.config.ts`](../vite.config.ts) |
| **Styling** | `tailwindcss`, `postcss`, `autoprefixer` | `^3.4.1`, `^10.4.35`, `^10.4.18` | `[VERIFIED]` | [`package.json`](../package.json#L27,L32-L33) |
| **Icons** | `lucide-react` | `^0.344.0` | `[VERIFIED]` | [`package.json`](../package.json#L16) |
| **State Management** | `zustand` | `^5.0.13` | `[VERIFIED]` | [`package.json`](../package.json#L20) |
| **Charts** | `recharts` | `^3.8.1` | `[VERIFIED]` | [`package.json`](../package.json#L19) |
| **Date Utilities** | `date-fns` | `^4.3.0` | `[VERIFIED]` | [`package.json`](../package.json#L15) |
| **Backend SDK** | `@supabase/supabase-js` | `^2.111.0` | `[VERIFIED]` | [`package.json`](../package.json#L14) |
| **Linting** | `eslint`, `typescript-eslint`, `@eslint/js`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh` | `^9.9.1`, `^8.3.0`, `^9.9.1`, `^5.1.0-rc.0`, `^0.4.11` | `[VERIFIED]` | [`package.json`](../package.json#L23-L35), [`eslint.config.js`](../eslint.config.js) |
| **Database / Auth / Realtime / Storage** | Supabase (PostgreSQL, GoTrue Auth, RLS, PL/pgSQL RPCs, Triggers, Realtime, Storage `avatars`) | `postgres-version: 17.6.1.155`, `cli-latest: v2.122.0` (`supabase/.temp/`) | `[REPORTED]` (live server not queried directly) | [`supabase/.temp/`](../supabase/.temp/), [`supabase/migrations/`](../supabase/migrations/) |
| **Automated Test Runner** | Jest / Vitest / Playwright / Cypress | **None installed** (custom Coach QA harness in `src/lib/coach/testing/` only) | `[VERIFIED]` | [`package.json`](../package.json), [`TESTING.md`](../TESTING.md) |

> **Documentation Drift Note `[VERIFIED]`:** [`.agents/project-context.md`](../.agents/project-context.md#L176-L180) mentions `Framer Motion` and `Chart.js`; neither dependency exists in `package.json` or `src/`.

---

## 3. Application Architecture

### 3.1 Frontend Architecture & Routing `[VERIFIED]`
- Entry point: [`src/main.tsx`](../src/main.tsx) → [`src/App.tsx`](../src/App.tsx).
- **Navigation model:** State-driven page switching via `currentPage` in Zustand (`navigationSlice`), rather than URL-path router libraries (`react-router` is not installed). `KNOWN_PAGES` in [`src/App.tsx`](../src/App.tsx#L51-L55) routes across 12 lazy-loaded views: `dashboard`, `finance`, `productivity`, `analytics`, `splits`, `reports`, `achievements`, `settings`, `friends`, `arena`, `notifications`, `command-center` (`AuthScreen` renders when `!user`; `WeeklyReport` renders inside `Reports.tsx`).
- **Root background hooks (mounted once in `App.tsx#L98-L101`):**
  1. `useTimerEngine()` — Pomodoro countdown, `Date.now()` deadline tracking, `log_focus_session` RPC / guest streak computation.
  2. `useDailyGoalWatcher()` — Day-change history snapshot, goal completion notifications, and `claim_daily_goal` RPC calls.
  3. `useArenaEngine()` — Active arena discovery, milestone/activity logging, debounced `arena_scores` upserts.
  4. `useGoalDeadlineWatcher()` — Deadline checks for long-term goals.
- **Error boundaries & UI primitives:** `PageErrorBoundary`, `ErrorBoundary`, and shared primitives in `src/components/ui/` (`Badge`, `Button`, `Card`, `EmptyState`, `Loading`, `Modal`, `UserAvatar`, `WidgetHeader`).

### 3.2 State Management & Domain Slices `[VERIFIED]`
- Primary store ([`src/store/useStore.ts`](../src/store/useStore.ts)) persists partial client state to `localStorage` (`spendwise-storage`) and composes **8 slices** in `src/store/slices/`:
  1. `authSlice.ts` — `user`, `profile`, `setUser`, `updateProfile`, `addXP` (guest/local guard), `setProfileXPAuthoritative`.
  2. `navigationSlice.ts` — `currentPage`, `setPage`, `dataLoaded`, `lifetimeAggregates` (`defaultLifetimeAggregates`).
  3. `financeSlice.ts` — `expenses`, `savingsGoals`, `customCategories`, `recurringExpenses`, `splits`.
  4. `productivitySlice.ts` — `tasks`, `taskSections`, `taskCompletions`.
  5. `focusSlice.ts` — `focusSessions`, timer duration/deadline/mode state, per-user timer snapshots (`userTimerStates`).
  6. `settingsSlice.ts` — `preferences`, DOM theme/density/contrast application (`applyPreferencesToDOM`).
  7. `eventsSlice.ts` — `notifications`, `events`.
  8. `goalsSlice.ts` — `goals`, `goalMilestones`.
- **Note on drift `[VERIFIED]`:** [`ARCHITECTURE.md`](../ARCHITECTURE.md#L17) refers to an `arenaSlice`, which does **not** exist in `src/store/slices/`.
- **Secondary store ([`src/store/useDailyGoalsStore.ts`](../src/store/useDailyGoalsStore.ts)):** Persisted purely in `localStorage` (`focusforge-daily-goals`), storing daily goal configs, up to 90 days of `history`, custom goal progress, notification flags, and `dailyXPStart`. No Supabase table backs daily goal configurations `[VERIFIED]`.

### 3.3 Services, Utilities & Data Flow `[VERIFIED]`
- **Service layer (`src/services/`):**
  - `dailySnapshotService.ts` — Read/UPSERT to `daily_progress_snapshots` with in-memory diff cache.
  - `arenaService.ts` — Arena CRUD, leaderboard fetching, client score calculation helper.
  - `championService.ts` — Weekly/monthly champion calculation & `hall_of_fame` archiving.
  - `activityService.ts` — `arena_activity` reads and deduplicated logging.
  - `friendService.ts` — Friend search (`friend_code` / `display_name`), requests, friendships, friend preview.
  - `notificationService.ts` — Notification aggregation/handling.
- **Data hydration flow (`loadUserData()` in `src/store/useStore.ts#L57-L270`):**
  - On authenticated login/session load, `Promise.all` fetches **90-day bounded** `expenses`, `focus_sessions`, `events`, `task_completions`, plus unbounded `tasks`, `savings_goals`, `custom_categories`, `profiles`, `recurring_expenses`, `user_preferences`, `task_sections`, `splits`, `goals`, `goal_milestones`, and calls RPCs `get_current_streak`, `get_lifetime_focus_stats`, `get_lifetime_task_stats`, `get_available_months`.
- **Guest / offline fallback:** When `user === null`, CRUD helpers (`storeUtils.ts`, `useTimerEngine.ts`, `events.ts`, `useDailyGoalWatcher.ts`) update Zustand/localStorage locally without Supabase writes `[VERIFIED]`.

### 3.4 Authentication & Authorization Boundaries `[VERIFIED]`
- Authentication uses Supabase Auth (`supabase.auth.getSession()`, `onAuthStateChange` in `src/App.tsx`), supporting email/password and OAuth flows (`AuthScreen.tsx`), with anon key client initialized in [`src/lib/supabase.ts`](../src/lib/supabase.ts).
- Authorization relies on PostgreSQL Row Level Security (RLS) plus `SECURITY DEFINER` RPCs (`auth.uid()` resolution inside PostgreSQL) for authoritative progression mutations (`complete_task`, `uncomplete_task`, `mark_task_wont_do`, `log_focus_session`, `get_current_streak`, `unlock_achievement`, `unlock_milestone`, `complete_milestone`, `complete_goal`, `claim_daily_goal`, `claim_daily_challenge`).
- **Critical caveat `[REPORTED]`:** Several tables (`profiles`, `events`, `focus_sessions`, `hall_of_fame`, `friends`, `arena_scores`, `tasks`, `task_completions`) have documented security/RLS gaps and pending hardening migrations (see `docs/STATUS.md`).

---

## 4. Product Domains — Current Implementation State

| Domain | Primary Files (`src/`) | Implemented State | Gaps / Pending / Reported Issues |
|---|---|---|---|
| **Dashboard** | `pages/Dashboard.tsx`, `components/dashboard/*`, `TodaysGoalsCard.tsx`, `services/dailySnapshotService.ts` | `[VERIFIED]` Greeting, daily brief, composite progress ring, KPIs, widget show/hide customization drawer (`dashboard_hidden_widgets`), reactive `daily_progress_snapshots` upsert. | Quick-start timer (`handleStartTimer`, `Dashboard.tsx#L284-L289`) does not set `timerDeadline`/`timerRunDurationSeconds` `[VERIFIED]`. |
| **Focus & Pomodoro** | `pages/Productivity.tsx`, `hooks/useTimerEngine.ts`, `store/slices/focusSlice.ts`, `lib/statsUtils.ts` | `[VERIFIED]` Deadline-based Pomodoro/Break/Long Break timer, XP tier calculation, `log_focus_session` RPC (auth) & local `computeStreak` (guest). | Frontend reads `returned.current_streak` (`useTimerEngine.ts#L171`) vs `streak` in `20261112000000` & Phase 3 live baseline `[VERIFIED]`. Hardening migration `20261112000000` is `[PENDING]`. |
| **Tasks & Productivity** | `pages/Productivity.tsx`, `components/tasks/*`, `lib/taskRecurrence.ts`, `store/storeUtils.ts` | `[VERIFIED]` Sections, list & calendar views, recurring occurrences (`task_completions`), `pending`/`completed`/`wont_do` status v2 via RPCs. | Currently tasks do not contribute to streak (matches Overhaul Req #2 for normal streaks; revival eligibility is `[PENDING]`). |
| **Finance** | `pages/Finance.tsx`, `lib/financialEngine.ts`, `lib/recurringUtils.ts`, `lib/statistics/expenseClassification.ts`, `components/finance/*` | `[VERIFIED]` Expenses, custom categories, monthly budget, fixed vs variable expense separation, unpaid recurring bill reservation, overdue vs upcoming month bills, auto-add & payment uniqueness index (`20261001000000`). | Live schema drift check needed for `profiles.monthly_budget`/`total_savings` vs `user_financial_settings` (`20260801010000`) `[UNKNOWN]`. |
| **Analytics** | `pages/Analytics.tsx`, `lib/statistics/analyticsEngine.ts`, `components/analytics/*` | `[VERIFIED]` `7d`/`30d`/`90d`/`all` periods, full paginated historical fetch (`Analytics.tsx#L118-L128`), category pie, trend charts, heatmap, `focusDollarRatio`, forecasting. | Client-side heavy computation (`Analytics.tsx` 1,056 lines; `analyticsEngine.ts` 738 lines) `[VERIFIED]`. |
| **Expense Buddy / Roommate Splitter** | `pages/Splits.tsx`, `store/slices/financeSlice.ts`, `supabase/migrations/20261004000000_create_splits_table.sql` | `[VERIFIED]` Quick equal-split calculator, `owe`/`owed` ledger, settle & delete persisted to `public.splits` with user-scoped RLS. | Simple user-local tracker (no multi-user shared split invites) `[VERIFIED]`. |
| **Savings Goals & Long-Term Goals** | `pages/Finance.tsx` (`savings` tab), `components/goals/*`, `store/goalsStoreUtils.ts`, `store/goalsSyncUtils.ts`, `hooks/useGoalDeadlineWatcher.ts` | `[VERIFIED]` Financial `savings_goals` CRUD + Goal & Milestone system (`goals`, `goal_milestones`, task linking, deadline alerts, hardened server RPCs `20261013010000`). | Daily goals (`useDailyGoalsStore`) remain `localStorage`-only `[VERIFIED]`. |
| **Rewards, XP, Badges & Streaks** | `pages/Achievements.tsx`, `lib/events.ts`, `lib/levels.ts`, `lib/statsUtils.ts`, `hooks/useDailyGoalWatcher.ts`, `components/AchievementNotification.tsx`, `XPNotification.tsx` | `[VERIFIED]` XP/level progression, badges, milestones, server `unlock_achievement` / `unlock_milestone`, `claim_daily_goal` / `claim_daily_challenge` callers. | `ach_500_tasks` skipped (`events.ts#L353`); `Achievements.tsx#L69` uses UTC date; daily XP RPCs disabled in unverified `20261108000000`; Streak Overhaul is `[PENDING]` Phase 2+. |
| **Arena / Social** | `pages/Arena.tsx`, `pages/Friends.tsx`, `components/arena/*`, `components/friends/*`, `services/arenaService.ts`, `championService.ts`, `activityService.ts`, `friendService.ts` | `[VERIFIED]` Friend codes & friend request lifecycle, auto-enrollment into global arena via trigger, weekly/monthly leaderboards, Hall of Fame archiving, activity feed. | Client calculates/upserts `arena_scores`; open `hall_of_fame` INSERT policy `[REPORTED]`; `docs/PRODUCTIVITY_ARENA.md` describes non-existent files `[VERIFIED]`. |
| **Wellness Index** | `lib/statistics/analyticsEngine.ts#L600-L607`, `pages/Analytics.tsx#L307-L355` | `[VERIFIED]` Implemented composite score (`0–100`) weighted 45% Productivity, 45% Financial Health, 10% Streak (`Developing` / `Balanced` / `Strong` / `Elite`), consumed by Analytics UI and AI Coach. | Uses period-scaled `120m` focus target heuristic (`analyticsEngine.ts#L578`) and hardcoded `savingsProgressPct: 50` in `analyticsEngine.ts#L595` `[VERIFIED]`. |
| **AI Coach** | `pages/CommandCenter.tsx`, `src/lib/coach/*`, `hooks/useCoach.ts`, `components/coach/*`, `components/dashboard/AiCoachWidget.tsx`, `components/analytics/AnalyticsCoachInsights.tsx`, `components/reports/ReportsCoachInsights.tsx` | `[VERIFIED]` Deterministic rule/risk/habit/trend/prediction/timeline engine with in-memory cache, profiler, validator, and `lib/coach/testing/` QA harness. | `evaluateStreakLossRisk` & `calculateStreakRisk` claim completing a task preserves streak (false for normal streaks) `[VERIFIED]`. |

---

## 5. Database Architecture (Migration-Based Inventory)

> **Live Sync Caveat:** Live PostgreSQL metadata (`pg_catalog`, `pg_policies`, `supabase_migrations.schema_migrations`) has **NOT** been directly queried in this environment `[UNKNOWN]`. Schema drift between tracked SQL migrations and the live database has occurred previously (`20260802000000` and Phase 3 reconciliation) `[REPORTED]`.

### 5.1 Migration Inventory (`VERIFIED`: `46` SQL files in `supabase/migrations/`)
- **Core schema (`20260525`–`20260706`):** `profiles`, `expenses`, `tasks`, `focus_sessions`, `savings_goals`, `custom_categories`, `events`, `recurring_expenses`, `user_preferences`, `task_sections`, `task_completions`.
- **Progression, Streaks & Daily Claims (`20260706`–`20260715`):** `focus_sessions` uniqueness (`20260706180000`), streak RPCs (`20260707120000`), events index fix (`20260708180000`), `private.award_xp_internal` & XP ledger (`20260711120000`), task XP pipeline (`20260711123000`), achievements (`20260712210000`), daily claims (`20260715120000`), milestones (`20260715121000`), security patch (`20260715122000`).
- **Social, Arena & Security Sync (`20260726`–`20260815`):** `friends`, `friend_requests`, `arenas`, `arena_members`, `arena_scores`, `hall_of_fame`, `arena_activity`, `user_financial_settings` (`20260801010000`), task status v2 (`20260801020000` / `20260801030000`), consolidated schema sync (`20260802000000`), arena repair/RLS patches (`20260812000000`, `20260815000000`).
- **Snapshots, Storage, Splits, Aggregates, Goals (`20260824`–`20261013`):** `daily_progress_snapshots` (`20260824`), avatar storage bucket (`20260910`), recurring payment uniqueness (`20261001`), `splits` (`20261004`), aggregate RPCs (`20261005`), `goals` & `goal_milestones` + hardening (`20261013000000`, `20261013010000`).
- **Phase 3 Hardening Migrations (`20261107`–`20261112` — `[PENDING]` live verification):** `20261107000000_secure_xp_event_ledger.sql`, `20261108000000_fix_daily_xp_rpcs.sql`, `20261109000000_revoke_unneeded_events_privileges.sql`, `20261112000000_secure_focus_sessions.sql`.

### 5.2 Key RPCs, Triggers & RLS Model `[VERIFIED in SQL]` / `[REPORTED]`
- **`private` schema (`20260711120000`):** Schema revoked from `PUBLIC`, `anon`, `authenticated`; houses `private.award_xp_internal`, `private.is_valid_task_occurrence`, and `private.enforce_milestone_ownership` (`SECURITY DEFINER`, owned by `postgres`).
- **Key public RPCs:** `log_focus_session`, `calculate_streak` (revoked from clients), `get_current_streak`, `complete_task`, `uncomplete_task`, `mark_task_wont_do`, `unlock_achievement`, `unlock_milestone`, `claim_daily_goal`, `claim_daily_challenge`, `complete_milestone`, `uncomplete_milestone`, `complete_goal`, `get_lifetime_focus_stats`, `get_lifetime_task_stats`, `get_available_months`.
- **Database Triggers in migrations:** `trg_auto_set_friend_code` (`profiles`), `handle_new_user` / signup triggers (`friends` bootstrap migrations), `on_friendship_created` (`friends` → arena enrollment), `set_arenas_updated_at` (`arenas`), `trg_compute_arena_total_score` (`arena_scores` in `20260812000000`), `tr_daily_progress_snapshots_updated_at` (`daily_progress_snapshots`), `trg_enforce_milestone_ownership` (`goal_milestones`).
- **Generated TypeScript Definitions (`src/lib/supabase.ts`):** Hand-maintained `Database` type (`src/lib/supabase.ts#L8-L160`) is **outdated** `[VERIFIED]` — missing multiple tables and containing stale columns (`profiles.monthly_budget`, `profiles.total_savings`, `focus_sessions.created_at`).

---

## 6. Authoritative Engineering Standards (`.agents/`)

The `.agents/` directory remains the **authoritative engineering governance layer** `[APPROVED]`:
- [`.agents/AGENTS.md`](../.agents/AGENTS.md) — Primary AI engineering standards, safety rules, verification checklist.
- [`.agents/workflow.md`](../.agents/workflow.md) — Mandatory understand → analyze → plan → review → design → implement → self-review → verify → document cycle.
- [`.agents/architecture.md`](../.agents/architecture.md) — Layered frontend/backend separation and reuse standards.
- [`.agents/security.md`](../.agents/security.md) & [`.agents/supabase-rules.md`](../.agents/supabase-rules.md) — Trust boundaries, RLS requirements, server-side authority.
- [`.agents/coding-standards.md`](../.agents/coding-standards.md), [`.agents/testing.md`](../.agents/testing.md), [`.agents/debugging.md`](../.agents/debugging.md), [`.agents/ui-design.md`](../.agents/ui-design.md) — Implementation, QA, debugging, and UI rules.
- [`.agents/project-context.md`](../.agents/project-context.md) & [`.agents/roadmap.md`](../.agents/roadmap.md) — Early baseline context/roadmap (now partially superseded by `docs/MASTER_CONTEXT.md` and `docs/STATUS.md`).

---

## 7. Documentation Conventions (`docs/`)

| Document / Folder | Responsibility |
|---|---|
| [`docs/INDEX.md`](./INDEX.md) | Master navigation map separating existing vs planned docs and referencing `.agents/` and root reports. |
| [`docs/STATUS.md`](./STATUS.md) | Single live checkpoint for completed work, active initiatives, reported bugs, verification status, and exact next step. |
| [`docs/MASTER_CONTEXT.md`](./MASTER_CONTEXT.md) | Canonical identity, stack, architecture, domain inventory, DB overview, and governance links (this document). |
| [`docs/DECISION_LOG.md`](./DECISION_LOG.md) | Permanent register of `Approved`, `Proposed`, `Superseded`, and `Rejected` decisions across all domains. |
| `docs/architecture/` | Future deep-dive architecture specs, module maps, and data flow diagrams. |
| `docs/database/` | Future schema reference, RLS matrix, RPC contracts, migration apply ledger, and accurate deployment runbook. |
| `docs/adr/` | Numbered Architecture Decision Records for complex engineering tradeoffs. |
| `docs/initiatives/` | Long-running multi-phase initiatives (`security-hardening/`, `streak-overhaul/`). |
| `docs/tasks/` | Task-level continuity specs and handoffs once task IDs and mappings are assigned. |
| `docs/testing/` | QA procedures, manual verification checklists, and test status tracking. |
| `docs/archive/` | Retired plans and superseded documentation (only moved when explicitly approved). |
