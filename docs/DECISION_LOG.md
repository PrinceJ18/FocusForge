# FocusForge — Decision Log

> **Permanent Decision Register (`docs/DECISION_LOG.md`)**  
> **Last Updated:** 2026-12-09 (Step 4)  
> **Rule:** Finalized decisions are preserved verbatim where documented. Historical Option A/B/C markers without full text in repository sources are retained explicitly and marked as **requires source confirmation** rather than inferred.

---

## Decision Categories

1. [Project Identity & Product Decisions](#1-project-identity--product-decisions)
2. [Architecture Decisions](#2-architecture-decisions)
3. [Development Workflow Decisions](#3-development-workflow-decisions)
4. [Security Decisions](#4-security-decisions)
5. [Database Decisions](#5-database-decisions)
6. [Streak-System Decisions](#6-streak-system-decisions)
7. [Documentation & Continuity Decisions](#7-documentation--continuity-decisions)
8. [Superseded Decisions Archive](#8-superseded-decisions-archive)

---

## 1. Project Identity & Product Decisions

### DEC-PROD-001 — Unified Student Productivity & Personal Finance Platform
- **Status:** Approved
- **Decision Date:** Unknown (Pre-Step 4 baseline)
- **Description:** FocusForge combines task planning, Pomodoro focus tracking, personal budgeting/expenses/splits, analytics, gamification, and AI coaching in one unified workspace targeting students and individuals seeking productivity + financial discipline.
- **Rationale:** Avoid forcing users to reconcile disconnected productivity and finance tools while enabling cross-domain correlation (`Wellness Index`, `focusDollarRatio`).
- **Source / Evidence:** [`.agents/project-context.md`](../.agents/project-context.md), [`README.md`](../README.md), [`src/lib/statistics/analyticsEngine.ts`](../src/lib/statistics/analyticsEngine.ts).
- **Related Files / Initiatives:** Core product scope.

### DEC-PROD-002 — Local Deterministic AI Coach Engine (No External LLM Dependency)
- **Status:** Approved
- **Decision Date:** Unknown (Phase 3.9.5–3.9.7 era)
- **Description:** Implement FocusForge's AI Coach as a pure TypeScript deterministic rule, trend, habit, risk, and prediction engine operating on client store inputs rather than external LLM calls.
- **Rationale:** Predictable, inspectable, offline-capable, testable (`src/lib/coach/testing/`), and keeps private financial/behavioral data inside the user's session.
- **Source / Evidence:** [`README.md`](../README.md#L64-L88), [`src/lib/coach/coachEngine.ts`](../src/lib/coach/coachEngine.ts).
- **Related Files / Initiatives:** `src/lib/coach/*`, `src/pages/CommandCenter.tsx`.

---

## 2. Architecture Decisions

### DEC-ARCH-001 — Domain-Sliced Zustand State + Isolated Services + Bounded 90-Day Hydration
- **Status:** Approved
- **Decision Date:** Unknown (Phase 5.3–5.5 era)
- **Description:** Global client state is partitioned across 8 domain slices in `src/store/slices/`, backed by Supabase queries isolated in `src/services/` or `storeUtils.ts`, with initial hydration (`loadUserData`) bounded to 90 days for high-volume time-series tables (`expenses`, `focus_sessions`, `events`, `task_completions`) alongside server lifetime aggregate RPCs.
- **Rationale:** Prevents unbounded client payload growth and isolates Supabase data boundaries while keeping guest/local persistence functional.
- **Source / Evidence:** [`src/store/useStore.ts#L57-L102`](../src/store/useStore.ts#L57-L102), [`20261005000000_aggregate_rpc_foundation.sql`](../supabase/migrations/20261005000000_aggregate_rpc_foundation.sql), [`.agents/architecture.md`](../.agents/architecture.md).
- **Related Files / Initiatives:** `src/store/*`, `src/services/*`.

### DEC-ARCH-002 — Fixed vs Variable Recurring Expense Separation
- **Status:** Approved
- **Decision Date:** Unknown (Phase 2B / Phase 7.3.1A code headers)
- **Description:** Expenses linked to a recurring bill (`recurring_expense_id IS NOT NULL`) are classified as fixed obligations and excluded from daily variable burn rate / discretionary daily allowance pacing, while still included in accounting totals (`monthlySpent`). Unpaid active bills (overdue + upcoming within current month) are reserved from discretionary remaining budget.
- **Rationale:** Prevent scheduled monthly fixed obligations from distorting variable daily spending limits and forecasts.
- **Source / Evidence:** [`src/lib/statistics/expenseClassification.ts`](../src/lib/statistics/expenseClassification.ts), [`src/lib/financialEngine.ts`](../src/lib/financialEngine.ts).
- **Related Files / Initiatives:** Finance / Recurring Expense Accounting.

### DEC-ARCH-003 — Dashboard Customization via Existing `user_preferences.dashboard_hidden_widgets`
- **Status:** Approved
- **Decision Date:** 2026-07-18 (`implementation_plan.md` timestamp)
- **Description:** Store hidden dashboard widget IDs as a comma-separated string in the existing `user_preferences.dashboard_hidden_widgets` column without adding new tables or drag-and-drop state.
- **Rationale:** Minimal schema/store footprint for UI-only customization.
- **Source / Evidence:** [`implementation_plan.md`](../implementation_plan.md), [`src/components/dashboard/DashboardCustomizeDrawer.tsx`](../src/components/dashboard/DashboardCustomizeDrawer.tsx).
- **Related Files / Initiatives:** Dashboard customization (`Phase D1.4`).

---

## 3. Development Workflow Decisions

### DEC-WF-001 — Role Separation & Ownership
- **Status:** Approved
- **Decision Date:** 2026-12-09 (Preserved in Step 4 prompt)
- **Description:**
  - **ChatGPT** acts as **Development Architect** (planning, decomposition, independent verification).
  - **Antigravity** acts as **Implementation Engineer** (inspection, implementation, verification, implementation reporting).
  - **User** retains **Product Ownership and final approval authority**.
- **Rationale:** Clear accountability, independent review of every step, and strict change control.
- **Source / Evidence:** Step 4 governance instruction (`PHASE 4.1`), aligned with [`.agents/AGENTS.md`](../.agents/AGENTS.md) and [`.agents/workflow.md`](../.agents/workflow.md).
- **Related Files / Initiatives:** All FocusForge phases.

### DEC-WF-002 — Step-by-Step Gated Execution & Independent Verification
- **Status:** Approved
- **Decision Date:** 2026-12-09 (Preserved in Step 4 prompt)
- **Description:**
  - Development proceeds **one step at a time**; full plans are divided into phases and individual steps.
  - Each implementation step requires a specific prompt.
  - Antigravity produces an implementation report after each step; ChatGPT independently verifies the implementation; **user approval is required before proceeding** to the next step.
- **Rationale:** Eliminates unverified multi-step drift and catches errors early.
- **Source / Evidence:** Step 4 governance instruction (`PHASE 4.1`).
- **Related Files / Initiatives:** All FocusForge phases.

### DEC-WF-003 — Continuity Tooling & User-Managed Git
- **Status:** Approved
- **Decision Date:** 2026-12-09 (Preserved in Step 4 prompt)
- **Description:**
  - Documentation is maintained permanently in **Markdown** inside the repository.
  - **Git operations are managed by the user** (AI agents do not perform commits/branches/pushes or alter Git state unless explicitly authorized).
  - The existing **FocusForge ChatGPT Project** remains the continuity workspace.
- **Rationale:** Keeps repository history clean under user control and ensures seamless cross-session continuity.
- **Source / Evidence:** Step 4 governance instruction (`PHASE 4.1`), Step 3/4 preservation rules.
- **Related Files / Initiatives:** Repository & Documentation System.

---

## 4. Security Decisions

### DEC-SEC-001 — Server-Authoritative XP & Private Schema Foundation
- **Status:** Approved (Implemented in migration; live sync status unverified in part)
- **Decision Date:** Unknown (Phase 6.1 / `20260711120000`)
- **Description:** Isolate core XP mutation into `private.award_xp_internal` (owned by `postgres`, `SECURITY DEFINER`, `SET search_path = pg_catalog, public, private`, schema `private` revoked from clients) and enforce ledger idempotency via partial unique index `events_xp_idempotency_idx`.
- **Rationale:** Prevent direct client-side XP inflation or replay.
- **Source / Evidence:** [`20260711120000_progression_xp_foundation.sql`](../supabase/migrations/20260711120000_progression_xp_foundation.sql).
- **Related Files / Initiatives:** Security Hardening, XP Pipeline.

### DEC-SEC-002 — Append-Only XP Event Ledger Lockdown (`events`)
- **Status:** Approved (Migration prepared; live application `[PENDING]` confirmation)
- **Decision Date:** 2026-11-07 / 2026-11-09
- **Description:** Drop authenticated `UPDATE` and `DELETE` RLS policies on `public.events`, revoke table-level `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER` from `authenticated`, `anon`, and `PUBLIC`, and revoke column-level `UPDATE` on all 7 columns while retaining `SELECT` and `INSERT` for `authenticated`.
- **Rationale:** Closes XP replay attack vector where deleting an idempotency event allowed re-earning XP.
- **Source / Evidence:** [`20261107000000_secure_xp_event_ledger.sql`](../supabase/migrations/20261107000000_secure_xp_event_ledger.sql), [`20261109000000_revoke_unneeded_events_privileges.sql`](../supabase/migrations/20261109000000_revoke_unneeded_events_privileges.sql), [`PHASE_3_STEP_1_IMPLEMENTATION_REPORT.md`](../PHASE_3_STEP_1_IMPLEMENTATION_REPORT.md).
- **Related Files / Initiatives:** Security Hardening Phase 3 / Step 1 & 1A.

### DEC-SEC-003 — Temporary Disablement of Daily Goal & Daily Challenge XP RPCs
- **Status:** Approved (Migration prepared; live application `[PENDING]` confirmation)
- **Decision Date:** 2026-11-08
- **Description:** Disable XP awards in `claim_daily_goal` and `claim_daily_challenge` (returning `xp_earned: 0, claimed: false`) while preserving signatures/return contracts and retaining a commented corrected reference implementation until: (a) daily goal configs move to a server-side table, and (b) direct client `UPDATE`/`INSERT`/`DELETE` on verification source tables (`focus_sessions`, `tasks`, `task_completions`, `expenses`) are locked down.
- **Rationale:** Accepting manipulable client/table sources as "server-authoritative" gives a false sense of security.
- **Source / Evidence:** [`20261108000000_fix_daily_xp_rpcs.sql`](../supabase/migrations/20261108000000_fix_daily_xp_rpcs.sql), [`PHASE_3_STEP_2_SECURITY_AUDIT_REPORT.md`](../PHASE_3_STEP_2_SECURITY_AUDIT_REPORT.md).
- **Related Files / Initiatives:** Security Hardening Phase 3 / Step 2.

### DEC-SEC-004 — Focus Sessions Lockdown & Mandatory `V7` Data Gate
- **Status:** Approved (Migration prepared, **NOT APPLIED**; gated on `V1–V7`)
- **Decision Date:** 2026-11-12 to 2026-11-26
- **Description:** Remove direct client write policies/privileges on `public.focus_sessions` (retaining `authenticated` `SELECT` only), route all writes through `log_focus_session()`, and harden `search_path = pg_catalog, public, private` (`OWNER TO postgres`) on `log_focus_session`, `calculate_streak`, and `get_current_streak`. Execution is strictly gated on running `V7` all-row `session_date` date validity checks first.
- **Rationale:** Prevents fabricated focus session minutes/counts/dates from inflating streaks or analytics, and avoids runtime `::date` cast crashes on bad TEXT dates.
- **Source / Evidence:** [`20261112000000_secure_focus_sessions.sql`](../supabase/migrations/20261112000000_secure_focus_sessions.sql), [`PHASE_3_STEP_3B_MIGRATION_REVIEW.md`](../PHASE_3_STEP_3B_MIGRATION_REVIEW.md).
- **Related Files / Initiatives:** Security Hardening Phase 3 / Step 3B, Streak System Overhaul.

---

## 5. Database Decisions

### DEC-DB-001 — Separate Private Financial Settings from Public Profiles
- **Status:** Approved (Migration exists; live sync `[UNKNOWN]` due to conflicting `20260802000000` header)
- **Decision Date:** 2026-08-01 (migration date)
- **Description:** Move `monthly_budget` and `total_savings` from `public.profiles` into `public.user_financial_settings` with strict owner-only RLS (`auth.uid() = user_id`), because `profiles` is readable by other authenticated users for Friends/Arena.
- **Rationale:** Protect sensitive personal financial limits from cross-user `profiles` queries.
- **Source / Evidence:** [`20260801010000_secure_financial_profiles.sql`](../supabase/migrations/20260801010000_secure_financial_profiles.sql), [`PHASE_2A_CRITICAL_VERIFICATION_REPORT.md`](../PHASE_2A_CRITICAL_VERIFICATION_REPORT.md).
- **Related Files / Initiatives:** Security / Privacy, Finance.

### DEC-DB-002 — Preserve Live `focus_sessions.session_date TEXT` & `streak` Signatures in Hardening Migration
- **Status:** Approved (Implemented in `20261112000000`; pending live `L5`/`V4`/`V7` confirmation)
- **Decision Date:** 2026-11-12 to 2026-11-22
- **Description:** Rather than altering `focus_sessions.session_date` (`TEXT` in documented Phase 3 live baseline vs `DATE` in initial migration) or dropping RPCs during security hardening, `20261112000000` uses explicit `to_char(date, 'YYYY-MM-DD')` (preserving index usage) and strict `MAX(session_date)::date` casts while matching the documented live `RETURNS TABLE` (`session_date TEXT`, `streak INTEGER`).
- **Rationale:** Minimizes blast radius during security hardening; column normalization is deferred to a dedicated future step after V7 validation.
- **Source / Evidence:** [`PHASE_3_STEP_3B_MIGRATION_REVIEW.md`](../PHASE_3_STEP_3B_MIGRATION_REVIEW.md), [`20261112000000_secure_focus_sessions.sql`](../supabase/migrations/20261112000000_secure_focus_sessions.sql), [`PHASE_1B_DATABASE_VERIFICATION.md`](../PHASE_1B_DATABASE_VERIFICATION.md).
- **Related Files / Initiatives:** Security Hardening Step 3B, Streak Overhaul.

---

## 6. Streak-System Decisions (Approved Overhaul Requirements & Historical Markers)

### 6.1 Finalized Core Streak Rules (`[APPROVED]`)

| ID | Title | Decision Description | Status | Source / Evidence |
|---|---|---|---|---|
| **DEC-STR-001** | **Target-Based Daily Qualification** | Daily normal streak qualification depends on completed focus sessions meeting the user's daily focus-time target within the applicable calendar day (not merely any `>= 1` minute session). | Approved | [`PHASE_1B_DATABASE_VERIFICATION.md#L338`](../PHASE_1B_DATABASE_VERIFICATION.md#L338), Step 4 Prompt (`4.2`) |
| **DEC-STR-002** | **Tasks Excluded from Normal Streak; Required Only for Revival** | Tasks do **not** contribute to normal streak qualification. Task completion is required **only** for revival eligibility. | Approved | [`PHASE_1B_DATABASE_VERIFICATION.md#L339-L340`](../PHASE_1B_DATABASE_VERIFICATION.md#L339-L340), Step 4 Prompt |
| **DEC-STR-003** | **Streak Break on Missed Qualifying Day** | A missed qualifying calendar day breaks the streak (subject to the single next-day revival window rules below). | Approved | [`PHASE_1B_DATABASE_VERIFICATION.md`](../PHASE_1B_DATABASE_VERIFICATION.md), Step 4 Prompt (`4.2`) |
| **DEC-STR-004** | **IST (`Asia/Kolkata`) Authoritative Timezone** | `Asia/Kolkata` (IST, UTC+05:30) is the authoritative calendar-day boundary for streak evaluation, replacing mixed browser-local/UTC/server-`CURRENT_DATE` checks. *(Historical Option marker: `Timezone: B` — see Section 6.2).* | Approved | [`PHASE_1B_DATABASE_VERIFICATION.md#L341`](../PHASE_1B_DATABASE_VERIFICATION.md#L341), Step 4 Prompt (`4.2`) |
| **DEC-STR-005** | **Mandatory Historical Daily Target Snapshots** | Historical per-day daily target snapshots are required on the server so past-day streak evaluation and revival `1.5×` calculations remain deterministic if targets change later. *(Historical Option marker: `Historical daily target handling: A`).* | Approved | [`PHASE_1B_DATABASE_VERIFICATION.md#L342`](../PHASE_1B_DATABASE_VERIFICATION.md#L342), Step 4 Prompt (`4.2`) |
| **DEC-STR-006** | **Revival Conditions (`1.5×` Target, Task Eligibility, Next-Day Window)** | Streak revival requires completing `1.5×` the revival day's focus-time target plus eligible task completion, and the revival window lasts **only the immediately following calendar day**. | Approved | [`PHASE_1B_DATABASE_VERIFICATION.md#L343-L344`](../PHASE_1B_DATABASE_VERIFICATION.md#L343-L344), Step 4 Prompt (`4.2`) |
| **DEC-STR-007** | **Revival Allowance Cap & Full-Allowance Behaviour** | **3 successful revivals** are permitted within a **rolling 30-day window**. When the allowance is full (3 used), no revival is allowed; normal target completion starts a fresh streak. *(Historical Option marker: `Allowance reset: A`).* | Approved | [`PHASE_1B_DATABASE_VERIFICATION.md#L345-L346`](../PHASE_1B_DATABASE_VERIFICATION.md#L345-L346), Step 4 Prompt (`4.2`) |
| **DEC-STR-008** | **Visual Identity & Permanent Revival Crystal Achievements** | Streak revival uses the **Energy Crystal** visual identity, and **Revival Crystal achievements are permanent** (append-only once unlocked). | Approved | [`PHASE_1B_DATABASE_VERIFICATION.md#L347`](../PHASE_1B_DATABASE_VERIFICATION.md#L347), Step 4 Prompt (`4.2`) |

### 6.2 Preserved Historical Option Markers (`[APPROVED — DETAILS REQUIRE SOURCE CONFIRMATION]`)

> **Preservation Notice:** The Option A / B / C labels below were finalized in prior product-owner alignment outside tracked repository `.md` files. Because the original option menu text is not stored inside the repository, each label is preserved verbatim **without guessing or back-filling unverified details**, and marked as requiring source confirmation from the ChatGPT project history before Phase 2 implementation.

| ID | Decision Area | Preserved Selection | Known Approved Detail (if any in repo) | Missing Detail Requiring Source Confirmation |
|---|---|---|---|---|
| **DEC-STR-OPT-01** | **Monthly calendar** | **Option C** | None in repo files | Exact UX/calendar visualization rules for Option C. |
| **DEC-STR-OPT-02** | **Crystal frequency** | **Option C** | Permanent Revival Crystal achievements (`DEC-STR-008`) | Exact unlock frequency / milestone thresholds for Option C. |
| **DEC-STR-OPT-03** | **Timezone** | **Option B** | IST (`Asia/Kolkata`) authoritative timezone (`DEC-STR-004`) | Exact Option B wording (e.g., whether fixed IST vs client offset handling). |
| **DEC-STR-OPT-04** | **Allowance reset** | **Option A** | Rolling 30-day window of 3 revivals (`DEC-STR-007`) | Exact rolling-window boundary calculation for Option A. |
| **DEC-STR-OPT-05** | **Historical daily target handling** | **Option A** | Historical daily target snapshots required (`DEC-STR-005`) | Exact snapshot timing / backfill / default-target rule for Option A. |
| **DEC-STR-OPT-06** | **Qualifying focus sessions** | **Option A** | Focus sessions + daily target required (`DEC-STR-001`) | Exact qualifying session rules for Option A (e.g., cumulative daily minutes vs single session minimum, timer mode). |
| **DEC-STR-OPT-07** | **No-due-date tasks** | **Option A** | Tasks apply only to revival eligibility (`DEC-STR-002`) | Whether/how no-due-date tasks count toward revival eligibility under Option A. |
| **DEC-STR-OPT-08** | **Streak break timing** | **Option A** | Missed qualifying day breaks streak (`DEC-STR-003`) | Exact timing / display transition when midnight IST passes under Option A. |
| **DEC-STR-OPT-09** | **Minimum streak requirement** | **Option A** | None in repo files | Minimum prior streak length required to be eligible for revival under Option A. |
| **DEC-STR-OPT-10** | **Failed revival behaviour** | **Option A** | Full allowance -> fresh streak on normal completion (`DEC-STR-007`) | Exact state transition when a user attempts/misses revival during window under Option A. |
| **DEC-STR-OPT-11** | **Counter during revival window** | **Option A** | None in repo files | How the UI/DB streak counter displays during the open revival window under Option A. |
| **DEC-STR-OPT-12** | **Revival Shield behaviour** | **Option A** | None in repo files | Exact interaction/naming between Energy Crystal / Revival Shield under Option A. |
| **DEC-STR-OPT-13** | **Revival opportunity and focus-time calculation** | **Option A** | `1.5×` revival day's target (`DEC-STR-006`) | Exact rounding rule and whether total day focus minutes vs dedicated revival minutes count under Option A. |

---

## 7. Documentation & Continuity Decisions

### DEC-DOC-001 — `docs/` as Central Permanent Continuity Hub
- **Status:** Approved (Step 2 & Step 3 implemented; Step 4 completing master docs)
- **Decision Date:** 2026-12-08
- **Description:** Establish `docs/` as the permanent project-management and architectural continuity system (`INDEX.md`, `STATUS.md`, `MASTER_CONTEXT.md`, `DECISION_LOG.md`, `architecture/`, `database/`, `adr/`, `initiatives/`, `tasks/`, `testing/`, `archive/`), while preserving `.agents/` as engineering governance and keeping existing root reports untouched until archival/consolidation is explicitly approved.
- **Rationale:** Consolidates scattered knowledge, enforces evidence-based status reporting, and gives future sessions a deterministic recovery path.
- **Source / Evidence:** [`docs/INDEX.md`](./INDEX.md), Step 3 & Step 4 approvals.
- **Related Files / Initiatives:** Permanent Documentation & Continuity System.

---

## 8. Superseded Decisions Archive

| ID | Superseded Decision | Replacement / Reason | Source |
|---|---|---|---|
| **DEC-SUP-001** | Direct client `INSERT/UPDATE/DELETE` RLS policies on `focus_sessions` & `events` (`20260525`, `20260703`) | **Superseded** by `log_focus_session` / `award_xp_internal` + `20261107`, `20261109`, `20261112` hardening migrations (pending live confirmation). | [`20261107000000`](../supabase/migrations/20261107000000_secure_xp_event_ledger.sql), [`20261112000000`](../supabase/migrations/20261112000000_secure_focus_sessions.sql) |
| **DEC-SUP-002** | Broad `events_user_reference_idx` (`20260706180000`) | **Superseded** by domain-scoped `events_focus_completion_reference_idx` (`20260708180000`) and `events_xp_idempotency_idx` (`20260711120000`). | [`20260708180000`](../supabase/migrations/20260708180000_fix_events_index_and_constraint.sql), [`20260711120000`](../supabase/migrations/20260711120000_progression_xp_foundation.sql) |
| **DEC-SUP-003** | Client-amount-trusted `claim_daily_goal` / `claim_daily_challenge` (`20260715120000`) | **Superseded** by disabled RPC design in `20261108000000` (until source tables & server goal table are secured). | [`20261108000000`](../supabase/migrations/20261108000000_fix_daily_xp_rpcs.sql) |
| **DEC-SUP-004** | Storing `monthly_budget` & `total_savings` on `public.profiles` (`20260525`) | **Superseded** in migration `20260801010000` by `public.user_financial_settings` (live verification pending). | [`20260801010000`](../supabase/migrations/20260801010000_secure_financial_profiles.sql) |
| **DEC-SUP-005** | Focus-session-only (`>= 1` min, any client local date) streak calculation (`20260707120000`, `statsUtils.ts`) | **Superseded in design** by Approved Streak System Overhaul decisions (`DEC-STR-001`–`DEC-STR-008`, pending Phase 2+ implementation). | [`PHASE_1B_DATABASE_VERIFICATION.md`](../PHASE_1B_DATABASE_VERIFICATION.md) |
| **DEC-SUP-006** | Initial Phase 1 Streak Audit errors (`Math.max`, guest streak no-app-load claim, inverted `current_streak` framing) | **Superseded** by verified corrections in `PHASE_1B_DATABASE_VERIFICATION.md` Section 5. | [`PHASE_1B_DATABASE_VERIFICATION.md`](../PHASE_1B_DATABASE_VERIFICATION.md) |
