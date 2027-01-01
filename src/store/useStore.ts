import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { supabase } from '../lib/supabase';
import { AppState } from './slices/types';
import { formatISTDate, getISTToday } from '../lib/dateUtils';
import { processAutoAddRecurringExpenses } from '../lib/recurringUtils';

import { createAuthSlice, defaultProfile } from './slices/authSlice';
import { createNavigationSlice } from './slices/navigationSlice';
import { createFinanceSlice } from './slices/financeSlice';
import { createProductivitySlice } from './slices/productivitySlice';
import { createFocusSlice } from './slices/focusSlice';
import { createSettingsSlice, defaultPreferences, applyPreferencesToDOM } from './slices/settingsSlice';
import { createEventsSlice } from './slices/eventsSlice';
import { createGoalsSlice } from './slices/goalsSlice';

// Re-export all types so existing imports don't break
export * from './slices/types';
export * from './storeUtils';
export { applyPreferencesToDOM, defaultPreferences } from './slices/settingsSlice';

export const useStore = create<AppState>()(
  persist(
    (...a) => ({
      ...createAuthSlice(...a),
      ...createNavigationSlice(...a),
      ...createFinanceSlice(...a),
      ...createProductivitySlice(...a),
      ...createFocusSlice(...a),
      ...createSettingsSlice(...a),
      ...createEventsSlice(...a),
      ...createGoalsSlice(...a),
    }),
    {
      name: 'spendwise-storage',
      partialize: (state) => ({
        profile: state.profile,
        pomodoroMinutes: state.pomodoroMinutes,
        breakMinutes: state.breakMinutes,
        longBreakMinutes: state.longBreakMinutes,
        timerSeconds: state.timerSeconds,
        timerRunning: state.timerRunning,
        timerMode: state.timerMode,
        sessionCount: state.sessionCount,
        timerDeadline: state.timerDeadline,
        lastCompletedDeadline: state.lastCompletedDeadline,
        timerRunDurationSeconds: state.timerRunDurationSeconds,
        timerOwnerId: state.timerOwnerId,
        userTimerStates: state.userTimerStates,
        preferences: state.preferences,
      }),
    }
  )
);

// Supabase data operations (kept mostly identical to avoid breaking components)
export const loadUserData = async (userId: string) => {
  const store = useStore.getState();
  const todayLocal = getISTToday();

  // Phase 5.5: Deterministic 90-day cutoff for bounded initial hydration.
  // Computed once per loadUserData() call for consistency.
  // Uses yyyy-MM-dd format (IST) for DATE columns, ISO string for TIMESTAMPTZ.
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - 90);
  const cutoffDateStr = formatISTDate(cutoffDate); // yyyy-MM-dd (IST) for DATE columns
  const cutoffTimestamp = cutoffDate.toISOString();   // ISO 8601 for TIMESTAMPTZ columns

  const [
    expensesRes, tasksRes, sessionsRes, goalsRes, catsRes, profileRes, eventsRes, recurringRes, prefsRes,
    sectionsRes, completionsRes, streakRes, splitsRes,
    // Phase 5.4: Server-side aggregate RPCs
    focusAggRes, taskAggRes, monthsAggRes,
    // Goals & Milestones
    userGoalsRes, userMilestonesRes
  ] = await Promise.all([
    // Phase 5.5: Bounded — expense_date (DATE) >= 90-day cutoff
    supabase.from('expenses').select('*').eq('user_id', userId).gte('expense_date', cutoffDateStr).order('created_at', { ascending: false }),
    // Phase 5.5: NOT bounded — tasks must include all pending/recurring tasks regardless of age
    supabase.from('tasks').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    // Phase 5.5: Bounded — session_date (DATE) >= 90-day cutoff
    supabase.from('focus_sessions').select('*').eq('user_id', userId).gte('session_date', cutoffDateStr).order('session_date', { ascending: false }),
    supabase.from('savings_goals').select('*').eq('user_id', userId),
    supabase.from('custom_categories').select('*').eq('user_id', userId),
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    // Phase 5.5: Bounded — timestamp (TIMESTAMPTZ) >= 90-day cutoff
    supabase.from('events').select('*').eq('user_id', userId).gte('timestamp', cutoffTimestamp).order('timestamp', { ascending: false }),
    supabase.from('recurring_expenses').select('*').eq('user_id', userId).order('payment_date', { ascending: true }),
    supabase.from('user_preferences').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('task_sections').select('*').eq('user_id', userId).order('sort_order', { ascending: true }),
    // Phase 5.5: Bounded — occurrence_date (DATE) >= 90-day cutoff
    supabase.from('task_completions').select('*').eq('user_id', userId).gte('occurrence_date', cutoffDateStr),
    (async () => { try { return await supabase.rpc('get_current_streak', { p_today: todayLocal }); } catch { return { data: null, error: { message: 'RPC not available' } }; } })(),
    supabase.from('splits').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    // Phase 5.4: Aggregate RPCs — no parameters needed, auth.uid() is used server-side
    (async () => { try { return await supabase.rpc('get_lifetime_focus_stats'); } catch { return { data: null, error: { message: 'Focus aggregate RPC not available' } }; } })(),
    (async () => { try { return await supabase.rpc('get_lifetime_task_stats'); } catch { return { data: null, error: { message: 'Task aggregate RPC not available' } }; } })(),
    (async () => { try { return await supabase.rpc('get_available_months'); } catch { return { data: null, error: { message: 'Available months RPC not available' } }; } })(),
    // Goals & Milestones
    supabase.from('goals').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    supabase.from('goal_milestones').select('*').eq('user_id', userId).order('sort_order', { ascending: true }),
  ]);

  if (expensesRes.data) store.setExpenses(expensesRes.data);
  else if (expensesRes.error) console.warn('[loadUserData] Expenses load failed:', expensesRes.error.message);

  if (tasksRes.data) store.setTasks(tasksRes.data);
  else if (tasksRes.error) console.warn('[loadUserData] Tasks load failed:', tasksRes.error.message);

  if (sessionsRes.data) store.setFocusSessions(sessionsRes.data);
  else if (sessionsRes.error) console.warn('[loadUserData] Focus sessions load failed:', sessionsRes.error.message);

  if (goalsRes.data) store.setSavingsGoals(goalsRes.data);
  else if (goalsRes.error) console.warn('[loadUserData] Savings goals load failed:', goalsRes.error.message);

  if (catsRes.data) store.setCustomCategories(catsRes.data);
  else if (catsRes.error) console.warn('[loadUserData] Custom categories load failed:', catsRes.error.message);
  
  if (sectionsRes && sectionsRes.data) {
    store.setTaskSections(sectionsRes.data);
  } else if (sectionsRes && sectionsRes.error) {
    console.warn('Task sections load failed:', sectionsRes.error.message);
  }
  
  if (completionsRes && completionsRes.data) {
    store.setTaskCompletions(completionsRes.data);
  } else if (completionsRes && completionsRes.error) {
    console.warn('Task completions load failed:', completionsRes.error.message);
  }
  
  if (eventsRes && eventsRes.data) {
    store.setEvents(eventsRes.data);
  } else if (eventsRes && eventsRes.error) {
    console.warn('Events table load failed:', eventsRes.error.message);
  }
  
  if (recurringRes && recurringRes.data) {
    store.setRecurringExpenses(recurringRes.data);
  } else if (recurringRes && recurringRes.error) {
    console.warn('Recurring expenses load failed:', recurringRes.error.message);
  }
  
  if (prefsRes && prefsRes.data) {
    store.updatePreferencesLocal(prefsRes.data);
  }

  if (splitsRes && splitsRes.data) {
    store.setSplits(splitsRes.data);
  } else if (splitsRes && splitsRes.error) {
    console.warn('[loadUserData] Splits load failed:', splitsRes.error.message);
  }

  if (userGoalsRes && userGoalsRes.data) {
    store.setGoals(userGoalsRes.data);
  } else if (userGoalsRes && userGoalsRes.error) {
    console.warn('[loadUserData] Goals load failed:', userGoalsRes.error.message);
  }

  if (userMilestonesRes && userMilestonesRes.data) {
    store.setGoalMilestones(userMilestonesRes.data);
  } else if (userMilestonesRes && userMilestonesRes.error) {
    console.warn('[loadUserData] Goal milestones load failed:', userMilestonesRes.error.message);
  }

  // Determine current streak and last_active_date securely from server RPC,
  // accepting both `streak` (current/20261112000000) and `current_streak` (legacy).
  // Authoritative RPC values override the parallel `profiles` SELECT to prevent stale races.
  let verifiedStreak = profileRes.data?.streak || 0;
  let verifiedLastActiveDate = profileRes.data?.last_active_date || '';
  if (streakRes.data !== null && streakRes.data !== undefined) {
    // Handling array returns or single object/integer from RPC
    const streakData = Array.isArray(streakRes.data) ? streakRes.data[0] : streakRes.data;
    if (typeof streakData === 'object' && streakData !== null) {
      if (typeof streakData.streak === 'number') {
        verifiedStreak = streakData.streak;
      } else if (typeof streakData.current_streak === 'number') {
        verifiedStreak = streakData.current_streak;
      }
      if (typeof streakData.last_active_date === 'string' && streakData.last_active_date.length > 0) {
        verifiedLastActiveDate = streakData.last_active_date;
      }
    } else if (typeof streakData === 'number') {
      verifiedStreak = streakData;
    }
  } else if (streakRes.error) {
    console.warn('Streak calculation RPC failed:', streakRes.error.message);
  }

  if (profileRes.data) {
    const updatedProfile = {
      ...profileRes.data,
      streak: verifiedStreak,
      last_active_date: verifiedLastActiveDate,
    };

    store.updateProfile({
      xp: updatedProfile.xp || 0,
      streak: updatedProfile.streak,
      last_active_date: updatedProfile.last_active_date,
      badges: updatedProfile.badges || [],
      display_name: updatedProfile.display_name || '',
      avatar_url: updatedProfile.avatar_url || '',
      daily_challenge_claims: updatedProfile.daily_challenge_claims || { date: '', claimed: [] },
    });
  }

  // ──────────────────────────────────────────────────────────────
  // Phase 5.4: Consume server-side lifetime aggregates
  // Falls back to client-side array computation if RPCs fail,
  // so lifetime metrics are never silently displayed as zero.
  // ──────────────────────────────────────────────────────────────
  {
    // Focus aggregate
    const focusAggData = focusAggRes.data;
    const focusRow = Array.isArray(focusAggData) ? focusAggData[0] : focusAggData;
    if (focusRow && typeof focusRow === 'object' && 'total_minutes' in focusRow) {
      store.setLifetimeAggregates({
        lifetimeFocusMinutes: Number(focusRow.total_minutes) || 0,
        lifetimeFocusSessions: Number(focusRow.total_sessions) || 0,
      });
    } else {
      // Fallback: compute from already-loaded client-side arrays
      if (focusAggRes.error) console.warn('[loadUserData] Focus aggregate RPC failed, using client fallback:', focusAggRes.error.message);
      const sessions = useStore.getState().focusSessions;
      store.setLifetimeAggregates({
        lifetimeFocusMinutes: sessions.reduce((sum, s) => sum + s.minutes, 0),
        lifetimeFocusSessions: sessions.reduce((sum, s) => sum + s.sessions_count, 0),
      });
    }

    // Task aggregate
    const taskAggData = taskAggRes.data;
    const taskRow = Array.isArray(taskAggData) ? taskAggData[0] : taskAggData;
    if (taskRow && typeof taskRow === 'object' && 'completed_tasks' in taskRow) {
      store.setLifetimeAggregates({
        lifetimeCompletedTasks: Number(taskRow.completed_tasks) || 0,
      });
    } else {
      // Fallback: compute from already-loaded client-side arrays
      if (taskAggRes.error) console.warn('[loadUserData] Task aggregate RPC failed, using client fallback:', taskAggRes.error.message);
      const currentStore = useStore.getState();
      const nonRecurring = currentStore.tasks.filter(
        (t) => (!t.recurrence_type || t.recurrence_type === 'none') && t.status === 'completed'
      ).length;
      const recurring = currentStore.taskCompletions.filter(
        (c) => c.status === 'completed'
      ).length;
      store.setLifetimeAggregates({
        lifetimeCompletedTasks: nonRecurring + recurring,
      });
    }

    // Available months aggregate
    const monthsAggData = monthsAggRes.data;
    if (Array.isArray(monthsAggData) && monthsAggData.length > 0) {
      store.setLifetimeAggregates({
        availableMonths: monthsAggData.map((row: { month: string }) => row.month).filter(Boolean),
      });
    } else {
      // Fallback: compute from already-loaded client-side arrays
      if (monthsAggRes.error) console.warn('[loadUserData] Available months RPC failed, using client fallback:', monthsAggRes.error.message);
      const currentStore = useStore.getState();
      const monthsSet = new Set<string>();
      currentStore.focusSessions.forEach((s) => {
        if (s.session_date) monthsSet.add(s.session_date.slice(0, 7));
      });
      currentStore.expenses.forEach((e) => {
        if (e.expense_date) monthsSet.add(e.expense_date.slice(0, 7));
      });
      currentStore.tasks.forEach((t) => {
        if (t.completed_at) monthsSet.add(t.completed_at.slice(0, 7));
        if (t.created_at) monthsSet.add(t.created_at.slice(0, 7));
      });
      store.setLifetimeAggregates({
        availableMonths: Array.from(monthsSet).sort().reverse(),
      });
    }
  }

  store.setDataLoaded(true);
};

