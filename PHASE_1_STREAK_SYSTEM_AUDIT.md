# PHASE 1 — STREAK SYSTEM & DATABASE AUDIT

> **FocusForge Streak System Overhaul — Phase 1 Deliverable**
>
> Generated: 2026-11-30
>
> Repository: `d:\SWE Project\FocusForge Ad` — Branch: `main`
>
> Status: **READ-ONLY AUDIT — No files modified, no SQL executed, no DB state changed, no migrations applied.**

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Repository Structure and Relevant Files](#2-repository-structure-and-relevant-files)
3. [Existing Streak Architecture](#3-existing-streak-architecture)
4. [Existing Focus Session Architecture](#4-existing-focus-session-architecture)
5. [Existing Daily Goal Architecture](#5-existing-daily-goal-architecture)
6. [Existing Task Eligibility Architecture](#6-existing-task-eligibility-architecture)
7. [Database Table Inventory](#7-database-table-inventory)
8. [RPC and Function Inventory](#8-rpc-and-function-inventory)
9. [Trigger Inventory](#9-trigger-inventory)
10. [RLS and Permission Audit](#10-rls-and-permission-audit)
11. [Existing Data Synchronization Flow](#11-existing-data-synchronization-flow)
12. [Comparison Against Approved Requirements](#12-comparison-against-approved-requirements)
13. [Risks and Technical Limitations](#13-risks-and-technical-limitations)
14. [Files and Database Objects Potentially Affected](#14-files-and-database-objects-potentially-affected)
15. [Recommended Architecture Considerations](#15-recommended-architecture-considerations)
16. [Questions and Unknowns](#16-questions-and-unknowns)

---

## 1. Executive Summary

### Current State

FocusForge's streak system is **focus-session-only**: a streak represents consecutive calendar days with at least one recorded focus session. Task completions do NOT contribute to streak. The system has two independent calculation paths:

| Path | Source | Location | Authority |
|------|--------|----------|-----------|
| **Server-side** (authenticated) | `calculate_streak()` RPC | `20260707120000_streak_calculation_repair.sql` | ✅ Authoritative |
| **Client-side** (guest only) | `computeStreak()` | `src/lib/statsUtils.ts:209-231` | Local-only |

### Key Architectural Findings

1. **No competing streak calculations** — the two paths are cleanly separated by authentication status.
2. **Known column-name mismatch**: The live `get_current_streak()` returns `current_streak` but the pending migration (`20261112000000`) renames it to `streak`. Three frontend references read `current_streak` and will break once the migration is applied.
3. **Daily goals are localStorage-only** — not persisted to Supabase. History limited to 90 days. No server-side daily target snapshots.
4. **Tasks do NOT count toward streak** — this is a gap if the overhaul intends to include them.
5. **Guest streak display is stale** — `computeStreak()` only runs on session completion, so the badge shows old values until the next session.
6. **The streak daily goal is trivially satisfied** — checking `profile.streak >= 1` means it's always "completed" after any focus session, regardless of multi-day continuity.
7. **`daily_progress_snapshots` table stores `current_streak`** — persists the streak value as part of daily snapshots, but this is a point-in-time copy, not an authoritative source.

### Verification Status Legend

- **VERIFIED** — Directly read and confirmed from repository source code
- **PARTIALLY VERIFIED** — Confirmed from migration SQL; live DB state not independently queried
- **UNKNOWN** — Insufficient evidence to confirm
- **NOT APPLICABLE** — Not relevant to current architecture

---

## 2. Repository Structure and Relevant Files

### Streak Calculation Core

| File | Lines | Role | Status |
|------|-------|------|--------|
| [statsUtils.ts](file:///d:/SWE%20Project/FocusForge%20Ad/src/lib/statsUtils.ts#L209-L231) | 209–231 | `computeStreak()` — client-side guest-only calculation | VERIFIED |
| [dateUtils.ts](file:///d:/SWE%20Project/FocusForge%20Ad/src/lib/dateUtils.ts#L7-L8) | 7–8 | `formatLocalDate()` — local YYYY-MM-DD | VERIFIED |

### Streak Consumers — Hooks

| File | Key Lines | Role | Status |
|------|-----------|------|--------|
| [useTimerEngine.ts](file:///d:/SWE%20Project/FocusForge%20Ad/src/hooks/useTimerEngine.ts) | 134–173, 280–285 | Triggers streak update on session completion | VERIFIED |
| [useDailyGoalWatcher.ts](file:///d:/SWE%20Project/FocusForge%20Ad/src/hooks/useDailyGoalWatcher.ts) | 34, 139–170, 173–212 | Reacts to streak changes; awards XP via RPC | VERIFIED |
| [useDailyProductivityScore.ts](file:///d:/SWE%20Project/FocusForge%20Ad/src/hooks/useDailyProductivityScore.ts#L69) | 69 | Passes `profile.streak` to score calculation | VERIFIED |
| [useArenaEngine.ts](file:///d:/SWE%20Project/FocusForge%20Ad/src/hooks/useArenaEngine.ts#L28-L73) | 28, 68–73, 169, 199 | Logs streak milestones at multiples of 5; streak in arena scores | VERIFIED |

### Streak Consumers — Components

| File | Key Lines | Role | Status |
|------|-----------|------|--------|
| [Header.tsx](file:///d:/SWE%20Project/FocusForge%20Ad/src/components/Header.tsx#L128-L134) | 128–134 | 🔥 streak badge (`{profile.streak}d`) | VERIFIED |
| [dashboardWidgets.tsx](file:///d:/SWE%20Project/FocusForge%20Ad/src/components/dashboard/dashboardWidgets.tsx) | 133, 141, 257, 766–776 | Hero/Ring/GoalTracker streak display | VERIFIED |
| [FriendProfileModal.tsx](file:///d:/SWE%20Project/FocusForge%20Ad/src/components/friends/FriendProfileModal.tsx#L22) | 22 | Friend profile shows streak | VERIFIED |

### Streak Consumers — Stores

| File | Key Lines | Role | Status |
|------|-----------|------|--------|
| [types.ts](file:///d:/SWE%20Project/FocusForge%20Ad/src/store/slices/types.ts#L191-L205) | 191–205 | `Profile.streak` (number), `Profile.last_active_date` (string) | VERIFIED |
| [useStore.ts](file:///d:/SWE%20Project/FocusForge%20Ad/src/store/useStore.ts#L93-L177) | 93, 165–177 | `get_current_streak` RPC call + result parsing | VERIFIED |
| [useDailyGoalsStore.ts](file:///d:/SWE%20Project/FocusForge%20Ad/src/store/useDailyGoalsStore.ts#L112-L123) | 112–123 | `goal_streak` configuration (type: `streak`, target: 1) | VERIFIED |

### Streak Consumers — Coach System

| File | Key Lines | Role | Status |
|------|-----------|------|--------|
| [coachRisks.ts](file:///d:/SWE%20Project/FocusForge%20Ad/src/lib/coach/coachRisks.ts#L32-L98) | 32–98 | `evaluateStreakLossRisk()` — 5-level risk scoring | VERIFIED |
| [coachEngine.ts](file:///d:/SWE%20Project/FocusForge%20Ad/src/lib/coach/coachEngine.ts#L121-L138) | 121–138, 347, 365–366, 526–533 | Streak in motivations, daily brief, weekly wins, achievements | VERIFIED |
| [coachUtils.ts](file:///d:/SWE%20Project/FocusForge%20Ad/src/lib/coach/coachUtils.ts#L359-L366) | 359–366 | `calculateStreakRisk()` — boolean risk flag | VERIFIED |
| [coachRules.ts](file:///d:/SWE%20Project/FocusForge%20Ad/src/lib/coach/coachRules.ts) | (import) | Uses `calculateStreakRisk` from coachUtils | VERIFIED |

### Streak Consumers — Utilities

| File | Key Lines | Role | Status |
|------|-----------|------|--------|
| [scoreUtils.ts](file:///d:/SWE%20Project/FocusForge%20Ad/src/lib/scoreUtils.ts) | 31–35 | Streak × 2, capped at 10 points (15% consistency component) | VERIFIED |
| [dailyGoalsUtils.ts](file:///d:/SWE%20Project/FocusForge%20Ad/src/lib/dailyGoalsUtils.ts#L96-L99) | 96–99 | Streak goal: `profile.streak >= 1` → checkbox | VERIFIED |

### Streak Consumers — Services

| File | Key Lines | Role | Status |
|------|-----------|------|--------|
| [dailySnapshotService.ts](file:///d:/SWE%20Project/FocusForge%20Ad/src/services/dailySnapshotService.ts#L18) | 18, 50, 140 | `current_streak` field in `DailySnapshotData` | VERIFIED |
| [Dashboard.tsx](file:///d:/SWE%20Project/FocusForge%20Ad/src/pages/Dashboard.tsx#L579) | 579, 587 | Passes `dailyProgress.streak.value` as `current_streak` to snapshot | VERIFIED |

### Database Migrations (streak-related)

| File | Role | Status |
|------|------|--------|
| [20260525174459_create_spendwise_tables.sql](file:///d:/SWE%20Project/FocusForge%20Ad/supabase/migrations/20260525174459_create_spendwise_tables.sql) | Initial schema: `profiles.streak`, `focus_sessions` table | VERIFIED |
| [20260706180000_focus_sessions_uniqueness.sql](file:///d:/SWE%20Project/FocusForge%20Ad/supabase/migrations/20260706180000_focus_sessions_uniqueness.sql) | Dedup + UNIQUE constraint + initial `log_focus_session` (3-arg, no streak) | VERIFIED |
| [20260707120000_streak_calculation_repair.sql](file:///d:/SWE%20Project/FocusForge%20Ad/supabase/migrations/20260707120000_streak_calculation_repair.sql) | `calculate_streak()`, `log_focus_session()` (4-arg, with streak), `get_current_streak()`, backfill | VERIFIED |
| [20260712210000_server_authoritative_achievements.sql](file:///d:/SWE%20Project/FocusForge%20Ad/supabase/migrations/20260712210000_server_authoritative_achievements.sql) | `unlock_achievement()` — reads `profiles.streak` for `ach_30_day_streak`; reads `focus_sessions` for `ach_100_pomodoros` and `ach_250_hours_focus` | VERIFIED |
| [20260715120000_server_authoritative_daily_claims.sql](file:///d:/SWE%20Project/FocusForge%20Ad/supabase/migrations/20260715120000_server_authoritative_daily_claims.sql) | `claim_daily_goal()` — XP only, no streak update | VERIFIED |
| [20260824_create_daily_progress_snapshots.sql](file:///d:/SWE%20Project/FocusForge%20Ad/supabase/migrations/20260824_create_daily_progress_snapshots.sql) | `daily_progress_snapshots` table with `current_streak` column | VERIFIED |
| [20261112000000_secure_focus_sessions.sql](file:///d:/SWE%20Project/FocusForge%20Ad/supabase/migrations/20261112000000_secure_focus_sessions.sql) | Hardening: revoke direct writes, harden search_path, rename `current_streak` → `streak` in returns | VERIFIED — **NOT APPLIED** |

---

## 3. Existing Streak Architecture

### 3.1 Server-Side Streak Calculation (Authenticated Path)

**Function:** `public.calculate_streak(p_user_id UUID, p_today DATE)`

**Location:** Originally defined in [20260707120000_streak_calculation_repair.sql:4-60](file:///d:/SWE%20Project/FocusForge%20Ad/supabase/migrations/20260707120000_streak_calculation_repair.sql#L4-L60); redefined in [20261112000000_secure_focus_sessions.sql:267-331](file:///d:/SWE%20Project/FocusForge%20Ad/supabase/migrations/20261112000000_secure_focus_sessions.sql#L267-L331) (pending).

**Algorithm:**
1. Find the most recent `session_date` for the user from `focus_sessions`.
2. Determine start date: check if `p_today` has a session → use `p_today`; else check `p_today - 1` → use `p_today - 1`; else → streak is 0.
3. Loop backward counting consecutive calendar days with sessions.
4. Return `r_streak` (count) and `r_last_active_date` (most recent session date as TEXT).

**Key properties:**
- SECURITY DEFINER, owned by `postgres`
- Internal helper — EXECUTE revoked from `PUBLIC`, `anon`, `authenticated`
- Only callable internally by `log_focus_session()` and `get_current_streak()`
- Uses TEXT column `session_date` with DATE comparisons

**Status:** VERIFIED (migration source)

### 3.2 Client-Side Streak Calculation (Guest Path)

**Function:** `computeStreak(lastActiveDate: string, currentStreak: number): number`

**Location:** [statsUtils.ts:209-231](file:///d:/SWE%20Project/FocusForge%20Ad/src/lib/statsUtils.ts#L209-L231)

**Algorithm:**
1. If no `lastActiveDate` → return 1 (new streak).
2. Compare `lastActiveDate` to today using `differenceInCalendarDays`.
3. Same day (diff = 0) → keep current streak.
4. Next day (diff = 1) → increment by 1.
5. Gap ≥ 2 days → reset to 1.

**Called from:** [useTimerEngine.ts:281](file:///d:/SWE%20Project/FocusForge%20Ad/src/hooks/useTimerEngine.ts#L281) — ONLY in the `else` (guest) branch.

**Status:** VERIFIED

### 3.3 Streak Data Flow

```
                            ┌────────────────────────────────────────┐
                            │           Timer Completion             │
                            │       (useTimerEngine.ts:108)          │
                            └────────────────┬───────────────────────┘
                                             │
                           ┌─────────────────┴──────────────────┐
                           ▼                                    ▼
                  ┌────────────────┐                   ┌────────────────┐
                  │  Authenticated │                   │     Guest      │
                  │   (user != null)│                   │  (user == null)│
                  └────────┬───────┘                   └────────┬───────┘
                           │                                    │
                           ▼                                    ▼
              supabase.rpc('log_focus_session')     computeStreak(lastActive, streak)
              [useTimerEngine.ts:138]               [useTimerEngine.ts:281]
                           │                                    │
                           ▼                                    │
                  ┌─────────────────────┐                       │
                  │  log_focus_session   │                       │
                  │  (SQL RPC)          │                       │
                  │  → upsert session   │                       │
                  │  → award XP         │                       │
                  │  → calculate_streak │                       │
                  │  → update profiles  │                       │
                  └─────────┬───────────┘                       │
                            │                                    │
                            ▼                                    ▼
                   Returns: {                          Returns: newStreak (number)
                     current_streak,                            │
                     last_active_date,                          │
                     total_xp, ...                              │
                   }                                            │
                            │                                    │
                            ▼                                    ▼
              state.updateProfile({                state.updateProfile({
                streak: returned.current_streak,     streak: newStreak,
                last_active_date: ...,               last_active_date: today,
              })  [L171]                           })  [L282-284]
                            │                                    │
                            └──────────────┬─────────────────────┘
                                           ▼
                              ┌──────────────────────────┐
                              │  Zustand profile.streak  │
                              │  updated reactively      │
                              └──────────────┬───────────┘
                                             │
                   ┌──────────┬──────────┬───┴────┬──────────┬──────────┐
                   ▼          ▼          ▼        ▼          ▼          ▼
              Header.tsx   Dashboard  DailyGoal  ProdScore ArenaEngine CoachEngine
              🔥 badge     Widgets    Watcher    scoreUtils milestone   risks/brief
```

### 3.4 Startup Streak Synchronization

On `loadUserData()` ([useStore.ts:93](file:///d:/SWE%20Project/FocusForge%20Ad/src/store/useStore.ts#L93)):

1. `get_current_streak({ p_today: todayLocal })` RPC is called.
2. Result is parsed: looks for `current_streak` property ([useStore.ts:170-171](file:///d:/SWE%20Project/FocusForge%20Ad/src/store/useStore.ts#L170-L171)).
3. If RPC fails, falls back to `profileRes.data?.streak`.
4. The verified streak is written to the Zustand store.

**Key detail:** `get_current_streak()` internally calls `calculate_streak()`, then compares with `profiles.streak`. If stale, it atomically updates the profile row. This ensures streak is always fresh on login.

**Status:** VERIFIED

---

## 4. Existing Focus Session Architecture

### 4.1 Database Schema

**Table:** `public.focus_sessions`

| Column | Type (Initial Schema) | Type (Live DB) | Nullable | Notes |
|--------|----------------------|----------------|----------|-------|
| `id` | UUID (PK) | UUID | NOT NULL | `gen_random_uuid()` default |
| `user_id` | UUID (FK → auth.users) | UUID | NOT NULL | CASCADE delete |
| `session_date` | DATE | TEXT | NOT NULL | DEFAULT `CURRENT_DATE`; UNIQUE with `user_id` |
| `minutes` | INTEGER | INTEGER | NOT NULL | DEFAULT 0 |
| `sessions_count` | INTEGER | INTEGER | — | DEFAULT 1 |

> [!IMPORTANT]
> The initial migration defines `session_date` as `DATE`, but the live database stores it as `TEXT` (YYYY-MM-DD strings). The pending migration (`20261112000000`) adds explicit `to_char()` casts to handle this mismatch. This TEXT vs DATE discrepancy is a known pre-existing condition.

**Constraint:** `focus_sessions_user_id_session_date_key` — UNIQUE on `(user_id, session_date)` — added by [20260706180000_focus_sessions_uniqueness.sql](file:///d:/SWE%20Project/FocusForge%20Ad/supabase/migrations/20260706180000_focus_sessions_uniqueness.sql#L31-L51).

**Index:** `focus_sessions_user_date_idx` on `(user_id, session_date DESC)`.

**Note:** The initial schema includes a `created_at` column, but it does **NOT** exist in the live database (confirmed during Phase 3 reconciliation).

**Status:** VERIFIED

### 4.2 Write Path

All authenticated writes flow through `log_focus_session()` RPC. No direct client-side `INSERT/UPDATE/DELETE` on `focus_sessions` exists in the codebase.

Guest users record sessions locally in Zustand ([useTimerEngine.ts:262-278](file:///d:/SWE%20Project/FocusForge%20Ad/src/hooks/useTimerEngine.ts#L262-L278)) — these are never persisted to Supabase.

### 4.3 Read Path

- **Hydration:** `loadUserData()` → `supabase.from('focus_sessions').select('*').eq('user_id', userId).gte('session_date', cutoffDateStr)` — bounded to 90 days. ([useStore.ts:82](file:///d:/SWE%20Project/FocusForge%20Ad/src/store/useStore.ts#L82))
- **Statistics:** `statsUtils.ts` functions filter the Zustand `focusSessions` array by date.
- **Arena:** `useArenaEngine.ts` filters by `isSameWeek`/`isSameMonth` for arena score calculation.
- **Achievements:** `unlock_achievement()` RPC queries `focus_sessions` server-side for `ach_100_pomodoros` and `ach_250_hours_focus`.

**Status:** VERIFIED

---

## 5. Existing Daily Goal Architecture

### 5.1 Storage

Daily goal configurations are stored **entirely in localStorage** via Zustand persist:

- **Store:** `useDailyGoalsStore` → localStorage key `'focusforge-daily-goals'`
- **NOT** persisted to any Supabase table
- **History** limited to 90 days (`slice(0, 90)`)
- **No server-side daily goal configuration table exists**

**Status:** VERIFIED

### 5.2 Streak-Related Goal

The default goals include a "Maintain Streak" goal:

```typescript
{
  id: 'goal_streak',
  type: 'streak',
  name: 'Maintain Streak',
  target: 1,
  unit: 'checkbox',
  enabled: true,
}
```

**Evaluation** ([dailyGoalsUtils.ts:96-99](file:///d:/SWE%20Project/FocusForge%20Ad/src/lib/dailyGoalsUtils.ts#L96-L99)):
```typescript
case 'streak':
  current = profile.streak >= 1 ? 1 : 0;
```

> [!WARNING]
> This goal is **trivially satisfied** — `profile.streak >= 1` is true after any single focus session in the user's history. It does NOT check whether the streak was maintained from the previous day. The name "Maintain Streak" implies checking for `streak >= 2` (continuity from yesterday), but the implementation only checks for a non-zero value.

### 5.3 XP Claiming

`claim_daily_goal()` RPC handles XP awards for goal completion:
- Individual goal: 10 XP per goal
- All goals complete: bonus XP (default 25)
- Idempotency via `reference_id` pattern: `daily_goal_{goalId}_{date}`

**The RPC does NOT modify streak** — it only awards XP and inserts events.

**Status:** VERIFIED

---

## 6. Existing Task Eligibility Architecture

### Tasks Do NOT Count Toward Streak

**Status:** VERIFIED — Confirmed across all three streak calculation implementations:

1. **`calculate_streak()`** (server-side) — queries ONLY `focus_sessions` table. No reference to `tasks` or `task_completions`.
2. **`computeStreak()`** (client-side) — pure date math against `lastActiveDate`. Does not query tasks.
3. **`get_current_streak()`** — delegates to `calculate_streak()`.

### Coach System Anomaly

The coach engine's `evaluateStreakLossRisk()` ([coachRisks.ts:39-44](file:///d:/SWE%20Project/FocusForge%20Ad/src/lib/coach/coachRisks.ts#L39-L44)) considers both focus AND tasks for the "has activity today" check:

```typescript
const todayCompletedTasks = tasks.filter(...).length;
const todayFocus = analytics.todayFocusMin;
const hasActivityToday = todayCompletedTasks > 0 || todayFocus > 0;
```

Similarly, `calculateStreakRisk()` ([coachUtils.ts:359-366](file:///d:/SWE%20Project/FocusForge%20Ad/src/lib/coach/coachUtils.ts#L359-L366)):
```typescript
return todayFocusMinutes === 0 && todayCompletedTasks === 0;
```

> [!WARNING]
> **Behavioral inconsistency:** The coach system tells users their streak is "safe" if they've completed tasks, but tasks DON'T actually count toward the streak. A user who completes 10 tasks but no focus sessions would see "streak secured" in the coach while their actual streak resets at midnight.

**Status:** VERIFIED — This is a confirmed logic discrepancy.

---

## 7. Database Table Inventory

### 7.1 Tables Directly Involved in Streak System

| Table | Streak Role | Schema Source |
|-------|------------|---------------|
| `public.profiles` | Stores `streak` (int, default 0) and `last_active_date` (text, default '') | [20260525174459](file:///d:/SWE%20Project/FocusForge%20Ad/supabase/migrations/20260525174459_create_spendwise_tables.sql#L19-L31) |
| `public.focus_sessions` | Source data for streak calculation — one row per user per day | [20260525174459](file:///d:/SWE%20Project/FocusForge%20Ad/supabase/migrations/20260525174459_create_spendwise_tables.sql#L122-L130) |
| `public.events` | Idempotency guard for `log_focus_session()` via `reference_id` | [20260703185015](file:///d:/SWE%20Project/FocusForge%20Ad/supabase/migrations/20260703185015_create_events_table.sql) |
| `public.daily_progress_snapshots` | Stores `current_streak` as a daily snapshot field | [20260824](file:///d:/SWE%20Project/FocusForge%20Ad/supabase/migrations/20260824_create_daily_progress_snapshots.sql) |

### 7.2 Tables Tangentially Related

| Table | Relationship |
|-------|-------------|
| `public.tasks` | Coach system checks tasks for streak risk, but tasks don't contribute to streak |
| `public.task_completions` | Records recurring task completion occurrences — not used for streak |
| `public.arena_scores` | Stores `streak_bonus` field — computed from productivity score which includes streak |
| `public.recurring_expenses` | No streak relationship |
| `public.savings_goals` | No streak relationship |

**Status:** VERIFIED (from migration files)

---

## 8. RPC and Function Inventory

### 8.1 Streak-Related RPCs

#### `public.calculate_streak(p_user_id UUID, p_today DATE)`

| Property | Value |
|----------|-------|
| **Returns** | `TABLE (r_streak INTEGER, r_last_active_date TEXT)` |
| **Security** | `SECURITY DEFINER`, `postgres` owner |
| **search_path** | `public` (live) / `pg_catalog, public, private` (pending migration) |
| **EXECUTE grants** | Revoked from PUBLIC, anon, authenticated — internal only |
| **Callers** | `log_focus_session()`, `get_current_streak()` |
| **Status** | VERIFIED — defined in [20260707120000](file:///d:/SWE%20Project/FocusForge%20Ad/supabase/migrations/20260707120000_streak_calculation_repair.sql#L4-L60) |

#### `public.log_focus_session(p_session_date DATE, p_minutes INTEGER, p_reference_id TEXT, p_today DATE)`

| Property | Live Value | Pending Migration Value |
|----------|-----------|------------------------|
| **Returns** | `TABLE (id UUID, user_id UUID, session_date DATE, minutes INTEGER, sessions_count INTEGER, xp_earned INTEGER, total_xp INTEGER, current_streak INTEGER, last_active_date TEXT)` | `... session_date TEXT, ... streak INTEGER, ...` |
| **Security** | `SECURITY DEFINER`, `postgres` owner | Same |
| **search_path** | `public` | `pg_catalog, public, private` |
| **EXECUTE grants** | PUBLIC revoked; `authenticated` granted | Same |
| **Frontend callers** | `useTimerEngine.ts:138` | — |
| **Status** | VERIFIED |

> [!IMPORTANT]
> **Column name mismatch:** Live DB returns `current_streak`; pending migration returns `streak`. Frontend reads `returned.current_streak` at three locations (see Section 3.4). These will break when the migration is applied.

#### `public.get_current_streak(p_today DATE)`

| Property | Live Value | Pending Migration Value |
|----------|-----------|------------------------|
| **Returns** | `TABLE (current_streak INTEGER, last_active_date TEXT)` | `TABLE (streak INTEGER, last_active_date TEXT)` |
| **Security** | `SECURITY DEFINER`, `postgres` owner | Same |
| **search_path** | `public` | `pg_catalog, public, private` |
| **EXECUTE grants** | PUBLIC revoked; `authenticated` granted | Same |
| **Frontend callers** | `useStore.ts:93` (loadUserData) | — |
| **Status** | VERIFIED |

### 8.2 Related RPCs (Non-Streak)

| Function | Streak Relationship | Status |
|----------|-------------------|--------|
| `claim_daily_goal(date, text, int)` | Awards XP only; does NOT modify streak | VERIFIED |
| `claim_daily_challenge(text, date, int)` | Awards XP only; does NOT modify streak | VERIFIED |
| `unlock_achievement(text)` | Reads `profiles.streak >= 30` for `ach_30_day_streak` qualification; reads `focus_sessions` for `ach_100_pomodoros` and `ach_250_hours_focus` | VERIFIED |
| `get_lifetime_focus_stats()` | Aggregates `focus_sessions` — no streak involvement | VERIFIED |
| `private.award_xp_internal(...)` | XP ledger function — no streak involvement | PARTIALLY VERIFIED |

---

## 9. Trigger Inventory

### Triggers on `focus_sessions`

**None found.** No migration defines a trigger on `public.focus_sessions`.

**Status:** VERIFIED (searched all 46 migration files)

### Triggers on `profiles`

**None found** related to streak updates. Profile updates to `streak` and `last_active_date` are performed explicitly within RPC function bodies.

### Triggers on `daily_progress_snapshots`

| Trigger | Function | Action |
|---------|----------|--------|
| `tr_daily_progress_snapshots_updated_at` | `update_daily_progress_snapshots_updated_at()` | BEFORE UPDATE → sets `updated_at = now()` |

**Status:** VERIFIED — from [20260824](file:///d:/SWE%20Project/FocusForge%20Ad/supabase/migrations/20260824_create_daily_progress_snapshots.sql#L52-L56)

---

## 10. RLS and Permission Audit

### 10.1 `public.focus_sessions` — Current Live State

| Policy | Command | USING / WITH CHECK |
|--------|---------|-------------------|
| "Users can view own focus sessions" | SELECT | `auth.uid() = user_id` |
| "Users can insert own focus sessions" | INSERT | `auth.uid() = user_id` |
| "Users can update own focus sessions" | UPDATE | `auth.uid() = user_id` |
| "Users can delete own focus sessions" | DELETE | `auth.uid() = user_id` |

**Status:** PARTIALLY VERIFIED — from initial migration; pending migration drops INSERT/UPDATE/DELETE policies.

### 10.2 `public.focus_sessions` — After Pending Migration

| Policy | Command | USING |
|--------|---------|-------|
| "Users can view own sessions" | SELECT | `auth.uid() = user_id` (preserved) |

INSERT, UPDATE, DELETE policies → **DROPPED**.

Privileges:
- `authenticated`: SELECT only
- `anon`: ALL revoked (including SELECT)
- `PUBLIC`: ALL revoked

**Status:** VERIFIED (from [20261112000000](file:///d:/SWE%20Project/FocusForge%20Ad/supabase/migrations/20261112000000_secure_focus_sessions.sql#L48-L95))

### 10.3 `public.profiles` — Streak-Related

| Policy | Command | Applies |
|--------|---------|---------|
| "Users can view own profile" | SELECT | `auth.uid() = id` |
| "Users can update own profile" | UPDATE | `auth.uid() = id` |

**Note:** `SECURITY DEFINER` functions (owned by `postgres`) bypass RLS when updating `profiles.streak` and `profiles.last_active_date`.

**Status:** VERIFIED

### 10.4 `public.daily_progress_snapshots`

| Policy | Command | USING / WITH CHECK |
|--------|---------|-------------------|
| "Users can select own daily snapshots" | SELECT | `auth.uid() = user_id` |
| "Users can insert own daily snapshots" | INSERT | `auth.uid() = user_id` |
| "Users can update own daily snapshots" | UPDATE | `auth.uid() = user_id` |

**Note:** Direct client-side UPSERT from `saveDailySnapshot()` in `dailySnapshotService.ts`.

**Status:** VERIFIED

---

## 11. Existing Data Synchronization Flow

### 11.1 Streak Update Lifecycle (Authenticated)

```
1. Timer completes → useTimerEngine.ts:138
   │
2. supabase.rpc('log_focus_session', { p_session_date, p_minutes, p_reference_id, p_today })
   │
3. Inside RPC (atomic transaction):
   ├── Insert event (idempotency guard via reference_id)
   ├── UPDATE profiles SET xp += v_xp_earned
   ├── UPSERT focus_sessions (minutes += new, sessions_count += 1)
   ├── SELECT FROM calculate_streak(user_id, p_today)
   └── UPDATE profiles SET streak = v_calculated, last_active_date = v_last_active
   │
4. RPC returns: { id, user_id, session_date, minutes, sessions_count, xp_earned, total_xp, current_streak, last_active_date }
   │
5. Frontend atomically updates Zustand:
   ├── upsertFocusSessionLocal(returned session data)
   ├── updateProfile({ xp: total_xp, streak: current_streak, last_active_date })
   └── incrementSessionCount()
   │
6. Reactive effects cascade:
   ├── useDailyGoalWatcher → goal completion detection → XP via claim_daily_goal
   ├── useDailyProductivityScore → recalculates score
   ├── useArenaEngine → logs milestone if streak % 5 === 0
   ├── Header → 🔥 badge re-renders
   └── Dashboard → widgets re-render
```

### 11.2 Startup Synchronization

```
1. Auth state change → loadUserData(userId)
   │
2. Parallel fetch:
   ├── supabase.from('focus_sessions').select('*')       → Zustand focusSessions
   ├── supabase.from('profiles').select('*')             → base profile
   └── supabase.rpc('get_current_streak', { p_today })   → verified streak
   │
3. get_current_streak internally:
   ├── Calls calculate_streak(uid, p_today)
   ├── Compares with stored profiles.streak
   └── If stale → UPDATE profiles SET streak = ..., last_active_date = ...
   │
4. Frontend uses max(rpcStreak, profileStreak) as verified value
   │
5. Store hydrated with verified streak
```

### 11.3 Daily Progress Snapshots

```
1. Dashboard.tsx renders → computes dailyProgress
   │
2. useEffect → saveDailySnapshot(userId, today, { current_streak: profile.streak, ... })
   │
3. dailySnapshotService → supabase.from('daily_progress_snapshots').upsert(...)
   │
4. One row per user per day (UNIQUE constraint)
```

**Key point:** `daily_progress_snapshots.current_streak` is a **copy** of `profile.streak` at render time. It is NOT an authoritative source and NOT used to calculate streak.

**Status:** VERIFIED

---

## 12. Comparison Against Approved Requirements

> [!NOTE]
> No formal "approved requirements" document was found in the repository for the Streak System Overhaul. This section compares the current implementation against common expectations for a streak system and known business logic questions.

### Business Logic Questions — Answered

| # | Question | Current Answer | Evidence |
|---|----------|---------------|----------|
| 1 | What activities count toward streak? | Focus sessions ONLY | `calculate_streak()` queries only `focus_sessions` |
| 2 | What is the minimum qualifying duration? | Any duration ≥ 1 minute | `log_focus_session()` validates `p_minutes >= 1` |
| 3 | How is streak calculated? | Consecutive calendar days (backward loop) | `calculate_streak()` algorithm |
| 4 | What timezone is used? | Client sends local date via `formatLocalDate()`; server validates ±1-2 day tolerance | `useTimerEngine.ts:132`, RPC validations |
| 5 | When does a streak break? | At midnight — if no focus session on a calendar day, the next session resets streak to 1 | `calculate_streak()`: starts from today or yesterday, loops backward |
| 6 | Is there a grace period? | Yes — `calculate_streak()` checks both `p_today` and `p_today - 1` | Lines 298-310 of pending migration |
| 7 | Do tasks count? | NO | Confirmed across all streak calculation paths |
| 8 | Is streak persisted? | Yes — `profiles.streak` and `profiles.last_active_date` | Updated atomically in RPCs |
| 9 | Are streak achievements server-authoritative? | YES — `ach_30_day_streak` verified via `profiles.streak >= 30` in `unlock_achievement()` | [20260712210000](file:///d:/SWE%20Project/FocusForge%20Ad/supabase/migrations/20260712210000_server_authoritative_achievements.sql#L131-L134) |
| 10 | Is historical longest streak tracked? | NO — only current streak is stored | `profiles` has no `longest_streak` column |

---

## 13. Risks and Technical Limitations

### RISK-1: Column Name Mismatch (Migration Pending)

**Severity:** HIGH — Will cause frontend breakage when migration is applied.

**Description:** The pending migration `20261112000000` changes return column names:
- `log_focus_session()`: `current_streak` → `streak`
- `get_current_streak()`: `current_streak` → `streak`

**Affected frontend locations:**
| File | Line | Current Code | Required Change |
|------|------|-------------|----------------|
| `useTimerEngine.ts` | 171 | `returned.current_streak` | → `returned.streak` |
| `useStore.ts` | 170 | `'current_streak' in streakData` | → `'streak' in streakData` |
| `useStore.ts` | 171 | `streakData.current_streak` | → `streakData.streak` |

**Status:** VERIFIED — Known from Phase 3. Must be coordinated with migration application.

### RISK-2: Coach Streak Risk False Positives

**Severity:** MEDIUM — UX inconsistency, not data corruption.

**Description:** `evaluateStreakLossRisk()` and `calculateStreakRisk()` count tasks as "activity" for streak risk evaluation, but tasks don't actually contribute to streak. Users who complete tasks but no focus sessions will receive a false "streak safe" signal while their actual streak resets at midnight.

**Affected files:**
- [coachRisks.ts:39-44](file:///d:/SWE%20Project/FocusForge%20Ad/src/lib/coach/coachRisks.ts#L39-L44)
- [coachUtils.ts:359-366](file:///d:/SWE%20Project/FocusForge%20Ad/src/lib/coach/coachUtils.ts#L359-L366)

**Status:** VERIFIED

### RISK-3: Guest Streak Stale Display

**Severity:** LOW — Only affects anonymous users.

**Description:** Guest users' streak is recalculated only when a focus session completes. If a guest misses 3 days and returns, their Header badge still shows the old streak value until they complete a session.

**Root cause:** No periodic streak refresh for guest users. `computeStreak()` is not called on app load — only on session completion.

**Status:** VERIFIED

### RISK-4: Trivial Streak Daily Goal

**Severity:** LOW — UX issue, not a bug.

**Description:** The "Maintain Streak" daily goal checks `profile.streak >= 1`, which is true after any single focus session in the user's entire history. It never becomes "incomplete" once the user has started their first streak.

**Status:** VERIFIED — [dailyGoalsUtils.ts:96-99](file:///d:/SWE%20Project/FocusForge%20Ad/src/lib/dailyGoalsUtils.ts#L96-L99)

### RISK-5: No Longest Streak Tracking

**Severity:** LOW — Feature gap.

**Description:** The database only stores `profiles.streak` (current). There is no `longest_streak` column. If a streak resets, the historical peak is lost. Badge evaluation uses the current value, so a user who had a 30-day streak but let it lapse loses the ability to prove it (though the badge itself persists in `profiles.badges` once awarded).

**Status:** VERIFIED

### RISK-6: No Server-Side Daily Goal Persistence

**Severity:** MEDIUM — Data loss risk.

**Description:** Daily goal configurations, history, and targets are stored in localStorage only. If the user clears browser data, switches browsers, or uses a new device, all daily goal history is lost. There is no Supabase table for daily goal configurations.

**Status:** VERIFIED

### RISK-7: session_date TEXT vs DATE Type Mismatch

**Severity:** MEDIUM — Requires careful migration handling.

**Description:** The initial schema defines `session_date` as `DATE`, but the live database column is `TEXT`. The pending migration adds explicit casts (`to_char()`, `::date`) to handle this. The prerequisite V7 diagnostic (which checks all stored values are valid ISO dates) has NOT been run.

**Status:** VERIFIED — See Phase 3 reports for details.

### RISK-8: Concurrent Session Race Condition

**Severity:** LOW — Unlikely in practice.

**Description:** If a user completes two focus sessions simultaneously (e.g., from two browser tabs), `log_focus_session()` does not use explicit row locking on `profiles` during the XP update. However, the event idempotency guard (`events_user_reference_idx`) prevents duplicate XP awards, and `calculate_streak()` is idempotent (recalculates from source data). The risk is limited to a transient XP race (last-write-wins on `profiles.xp`).

**Status:** VERIFIED

---

## 14. Files and Database Objects Potentially Affected

### Database Objects (Future Phases)

| Object | Potential Change | Reason |
|--------|-----------------|--------|
| `profiles` table | Add `longest_streak` column | Track historical peak |
| `focus_sessions` table | No change needed | Already the streak data source |
| `tasks` / `task_completions` | May become streak contributors | If overhaul includes task activity |
| `calculate_streak()` | May need to query tasks table | If tasks count toward streak |
| `log_focus_session()` | Return column rename pending | `current_streak` → `streak` |
| `get_current_streak()` | Return column rename pending | Same as above |
| `daily_progress_snapshots` | May need schema update | If streak definition changes |
| New table? | Daily goal persistence | If goals move to Supabase |

### Frontend Files (Future Phases)

| File | Potential Change | Reason |
|------|-----------------|--------|
| `useTimerEngine.ts:171` | Column name update | `current_streak` → `streak` |
| `useStore.ts:170-171` | Column name update | Same |
| `coachRisks.ts:39-44` | Align streak risk with actual definition | Tasks → streak consistency |
| `coachUtils.ts:359-366` | Same as above | `calculateStreakRisk()` |
| `dailyGoalsUtils.ts:96-99` | Update streak goal logic | `>= 1` → meaningful check |
| `statsUtils.ts:209-231` | May need update | If streak definition changes for guest |
| `scoreUtils.ts:31-35` | May need update | If streak weighting changes |
| `dailySnapshotService.ts` | Schema alignment | If snapshot fields change |
| `Dashboard.tsx:579` | Schema alignment | Passes `current_streak` to snapshot |

---

## 15. Recommended Architecture Considerations

### 15.1 Define "Activity" Formally

Before implementing any changes, the overhaul should formally define what constitutes a "streak-qualifying activity":
- Focus sessions only (current)
- Focus sessions + task completions
- Focus sessions + task completions + other actions

This definition must be consistent across: `calculate_streak()`, `computeStreak()`, coach risk evaluation, and UI messaging.

### 15.2 Add Longest Streak Tracking

Add `profiles.longest_streak` column and update atomically in `log_focus_session()`:
```sql
SET longest_streak = GREATEST(COALESCE(longest_streak, 0), v_calculated_streak)
```

### 15.3 Coordinate Migration with Frontend Changes

The pending `20261112000000` migration MUST be applied simultaneously with frontend column-name updates. A deployment plan should:
1. Run V7 diagnostic
2. Update frontend references
3. Apply migration
4. Verify end-to-end

### 15.4 Fix Coach Streak Risk Consistency

Align `evaluateStreakLossRisk()` and `calculateStreakRisk()` with the actual streak definition. If only focus sessions count, the coach should not consider task completions as "streak-safe" activity.

### 15.5 Consider Server-Side Daily Goal Persistence

If daily goals are part of the streak overhaul, consider migrating them to a Supabase table to prevent localStorage data loss.

### 15.6 Guest Streak Refresh

Consider calling `computeStreak()` during app initialization (not just on session completion) to show accurate streak values for returning guest users.

---

## 16. Questions and Unknowns

| # | Question | Status | Notes |
|---|----------|--------|-------|
| 1 | Should tasks count toward streak in the overhaul? | UNKNOWN | Requires product decision |
| 2 | Should there be a minimum focus duration for streak credit? | UNKNOWN | Currently any duration ≥ 1 min counts |
| 3 | Should the grace period be configurable? | UNKNOWN | Currently hardcoded as ±1 day |
| 4 | Should "freeze" or "shield" mechanics exist? | UNKNOWN | No current implementation |
| 5 | Is the V7 diagnostic confirmed clean? | UNKNOWN | Has NOT been executed |
| 6 | Are there any `session_date` values with invalid date strings in production? | UNKNOWN | V7 must verify this |
| 7 | Should daily goal configs be server-persisted? | UNKNOWN | Currently localStorage only |
| 8 | Should `longest_streak` be a new column or derived from history? | UNKNOWN | Architecture decision needed |
| 9 | Is there a formal requirements document for the Streak System Overhaul? | UNKNOWN | Not found in repository |
| 10 | Should guest streak behavior match authenticated behavior more closely? | UNKNOWN | Product decision |

---

## Final Confirmation

> [!IMPORTANT]
> **Phase 1 Audit Completion Statement**
>
> ✅ No source code files were modified during this audit.
>
> ✅ No migration files were created, edited, or executed.
>
> ✅ No SQL was executed against Supabase or any database.
>
> ✅ No database tables, functions, triggers, policies, or permissions were modified.
>
> ✅ No data was reset, truncated, or deleted.
>
> ✅ No automated fixes or refactoring were performed.
>
> This report is based entirely on static inspection of repository source code, migration SQL files, and verified findings from prior Phase 3 audit sessions.
>
> **Phase 2 must NOT begin without explicit approval.**

---

*End of Phase 1 Streak System Audit*
