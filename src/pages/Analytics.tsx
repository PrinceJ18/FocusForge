import React, { useMemo, useState, useEffect } from 'react';
import {
  Brain,
  DollarSign,
  Zap,
  TrendingUp,
  TrendingDown,
  Target,
  Flame,
  CheckCircle2,
  Calendar,
  Clock,
  Sparkles,
  PieChart as PieIcon,
  Activity,
  Award,
  AlertCircle,
  Plus,
  Play,
  Loader2,
} from 'lucide-react';
import { useStore, type Expense, type FocusSession } from '../store/useStore';
import type { AppEvent } from '../lib/events';
import { supabase } from '../lib/supabase';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  ScatterChart,
  Scatter,
  ZAxis,
} from 'recharts';
import { CustomTooltip } from '../components/analytics/CustomTooltip';
import InsightCard from '../components/analytics/InsightCard';
import FocusHeatMap from '../components/analytics/FocusHeatMap';
import EmptyState from '../components/ui/EmptyState';
import Button from '../components/ui/Button';
import { formatFocusTime, formatCurrency } from '../lib/formatUtils';
import {
  calculateAnalyticsEngineData,
  AnalyticsPeriod,
  CATEGORY_COLORS,
} from '../lib/statistics/analyticsEngine';
import { generateInsights } from '../lib/insightUtils';
import { useCoach } from '../hooks/useCoach';
import {
  AnalyticsIntelligentSummary,
  ChartInsightPanel,
  AnalyticsPredictionsSummary,
  AnalyticsRiskOverview,
  AnalyticsBehaviourSummary,
  AnalyticsTimeline,
} from '../components/analytics/AnalyticsCoachInsights';

type AnalyticsTab = 'overview' | 'focus' | 'finance' | 'coach';

const ANALYTICS_TABS: { id: AnalyticsTab; label: string; icon: React.ElementType }[] = [
  { id: 'overview', label: 'Overview', icon: Sparkles },
  { id: 'focus', label: 'Focus & Habits', icon: Brain },
  { id: 'finance', label: 'Finance & Forecast', icon: DollarSign },
  { id: 'coach', label: 'Coach & Log', icon: Activity },
];

export default function Analytics() {
  const expenses = useStore(s => s.expenses);
  const focusSessions = useStore(s => s.focusSessions);
  const tasks = useStore(s => s.tasks);
  const profile = useStore(s => s.profile);
  const savingsGoals = useStore(s => s.savingsGoals);
  const recurringExpenses = useStore(s => s.recurringExpenses);
  const events = useStore(s => s.events);
  const setPage = useStore(s => s.setPage);
  const [period, setPeriod] = useState<AnalyticsPeriod>('30d');
  const [activeTab, setActiveTab] = useState<AnalyticsTab>('overview');
  const coach = useCoach();
  const user = useStore(s => s.user);

  // Phase 5.7: Isolated historical cache for "All" time period
  const [historicalAllCache, setHistoricalAllCache] = useState<{
    expenses: Expense[];
    focusSessions: FocusSession[];
    events: AppEvent[];
  } | null>(null);
  const [isFetchingAll, setIsFetchingAll] = useState(false);
  const [fetchAllError, setFetchAllError] = useState<string | null>(null);

  useEffect(() => {
    if (period !== 'all' || historicalAllCache) return;

    const fetchAllHistory = async () => {
      setIsFetchingAll(true);
      setFetchAllError(null);
      try {
        if (!user) throw new Error('User not authenticated.');

        const fetchAllPaginated = async <T,>(
          table: string,
          select: string,
          match: Record<string, string | number | boolean>
        ): Promise<T[]> => {
          let allData: T[] = [];
          let from = 0;
          const limit = 1000;
          while (true) {
            const { data, error } = await supabase
              .from(table)
              .select(select)
              .match(match)
              .range(from, from + limit - 1);
            if (error) throw error;
            if (!data || data.length === 0) break;
            allData = allData.concat(data as T[]);
            if (data.length < limit) break;
            from += limit;
          }
          return allData;
        };

        const [expData, sesData, evtData] = await Promise.all([
          fetchAllPaginated<Expense>('expenses', 'id, expense_date, amount, title, category, recurring_expense_id', { user_id: user.id }),
          fetchAllPaginated<FocusSession>('focus_sessions', 'id, session_date, minutes, sessions_count', { user_id: user.id }),
          fetchAllPaginated<AppEvent>('events', 'id, category, timestamp', { user_id: user.id, category: 'focus' }),
        ]);

        setHistoricalAllCache({
          expenses: expData,
          focusSessions: sesData,
          events: evtData,
        });
      } catch (err) {
        console.error('Failed to fetch full historical analytics data:', err);
        setFetchAllError(err instanceof Error ? err.message : 'Failed to load historical data');
      } finally {
        setIsFetchingAll(false);
      }
    };
    fetchAllHistory();
  }, [period, historicalAllCache, user]);

  const activeExpenses = period === 'all' && historicalAllCache ? historicalAllCache.expenses : expenses;
  const activeSessions = period === 'all' && historicalAllCache ? historicalAllCache.focusSessions : focusSessions;
  const activeEvents = period === 'all' && historicalAllCache ? historicalAllCache.events : events;

  // Compute rich analytics data via memoized engine
  const data = useMemo(() => {
    return calculateAnalyticsEngineData({
      expenses: activeExpenses,
      focusSessions: activeSessions,
      tasks, // Unbounded in store
      profile,
      savingsGoals,
      recurringExpenses,
      events: activeEvents,
      period,
    });
  }, [activeExpenses, activeSessions, tasks, profile, savingsGoals, recurringExpenses, activeEvents, period]);

  // Compute smart actionable insights
  const insights = useMemo(() => {
    return generateInsights({
      tasks,
      focusSessions: activeSessions,
      expenses: activeExpenses,
      recurringExpenses,
      profile,
      events: activeEvents,
    });
  }, [tasks, activeSessions, activeExpenses, recurringExpenses, profile, activeEvents]);

  const AnalyticsTabs = (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
      <div className="tab-group">
        {(
          [
            { id: '7d', label: '7 Days' },
            { id: '30d', label: 'This Month' },
            { id: '90d', label: '3 Months' },
            { id: 'all', label: 'All Time' },
          ] as const
        ).map((p) => (
          <button
            key={p.id}
            onClick={() => setPeriod(p.id)}
            className={`tab-pill ${period === p.id ? 'active' : ''}`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {data.hasData && !isFetchingAll && !fetchAllError && (
        <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-xs">
          <div className="px-3 py-1.5 rounded-xl bg-background-card-hover border border-border flex items-center gap-2">
            <span className="text-text-muted">Total Spend:</span>
            <span className="font-bold text-red-400 font-mono">
              {formatCurrency(data.totalSpent)}
            </span>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-background-card-hover border border-border flex items-center gap-2">
            <span className="text-text-muted">Total Focus:</span>
            <span className="font-bold text-purple-400 font-mono">
              {formatFocusTime(data.totalFocusMin)}
            </span>
          </div>
        </div>
      )}
    </div>
  );

  // If user has zero data across all models
  if (!data.hasData && !isFetchingAll) {
    return (
      <div className="page-enter py-8 space-y-6 max-w-4xl mx-auto">
        {AnalyticsTabs}
        <EmptyState
          icon={Activity}
          title="No Analytics Available Yet"
          description="Complete a few focus sessions, check off tasks, or log expenses to unlock intelligent productivity insights and financial health tracking."
          action={{
            label: 'Start Focus Session',
            onClick: () => setPage('productivity'),
            icon: Play,
          }}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="glass-card p-5 text-left flex items-start gap-4">
            <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-400 flex items-center justify-center shrink-0">
              <Brain size={20} />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-100">Deep Work Tracking</h4>
              <p className="text-xs text-text-muted mt-1">
                Measure daily focus volume, session endurance, and peak hours.
              </p>
              <button
                onClick={() => setPage('productivity')}
                className="text-xs font-semibold text-purple-400 hover:text-purple-300 mt-2 inline-flex items-center gap-1"
              >
                Launch Focus Clock →
              </button>
            </div>
          </div>

          <div className="glass-card p-5 text-left flex items-start gap-4">
            <div className="w-10 h-10 rounded-xl bg-pink-500/10 text-pink-400 flex items-center justify-center shrink-0">
              <DollarSign size={20} />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-100">Finance & Budget Runway</h4>
              <p className="text-xs text-text-muted mt-1">
                Track burn rate, categorize spending, and forecast month-end balance.
              </p>
              <button
                onClick={() => setPage('finance')}
                className="text-xs font-semibold text-pink-400 hover:text-pink-300 mt-2 inline-flex items-center gap-1"
              >
                Go to Finance →
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Phase 5.7: Loading and Error States for Lifetime Analytics
  if (period === 'all' && isFetchingAll) {
    return (
      <div className="page-enter space-y-6 text-left pb-16">
        {AnalyticsTabs}
        <div className="glass-card p-12 flex flex-col items-center justify-center text-center space-y-4 min-h-[400px]">
          <Loader2 size={32} className="animate-spin text-primary" style={{ color: '#06b6d4' }} />
          <h3 className="text-xl font-bold text-text-primary">Loading Lifetime Analytics...</h3>
          <p className="text-sm text-text-muted">Retrieving your complete historical dataset</p>
        </div>
      </div>
    );
  }

  if (period === 'all' && fetchAllError) {
    return (
      <div className="page-enter space-y-6 text-left pb-16">
        {AnalyticsTabs}
        <div className="glass-card p-12 flex flex-col items-center justify-center text-center space-y-4 min-h-[400px]">
          <div className="w-16 h-16 rounded-full flex items-center justify-center" style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}>
            <AlertCircle size={32} />
          </div>
          <h3 className="text-xl font-bold text-text-primary">Failed to load lifetime data</h3>
          <p className="text-sm text-text-muted">{fetchAllError}</p>
          <Button variant="primary" onClick={() => setPeriod('30d')}>
            Return to 30 Days
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="page-enter space-y-6 text-left pb-16">
      {/* ═══ 1. PERIOD CONTROLS & TOP SUMMARY ═══ */}
      {AnalyticsTabs}



      {/* ═══ 2. TOP KPI SCORECARDS GRID ═══ */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Overall Wellness Score */}
        <div className="stat-card">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-text-muted font-semibold uppercase tracking-wider">
              Wellness Index
            </span>
            <span
              className="text-[10px] font-bold px-2 py-0.5 rounded-full"
              style={{
                backgroundColor:
                  data.overallWellnessScore >= 75
                    ? 'rgba(16,185,129,0.15)'
                    : data.overallWellnessScore >= 50
                    ? 'rgba(168,85,247,0.15)'
                    : 'rgba(245,158,11,0.15)',
                color:
                  data.overallWellnessScore >= 75
                    ? '#10b981'
                    : data.overallWellnessScore >= 50
                    ? '#a855f7'
                    : '#f59e0b',
              }}
            >
              {data.overallWellnessLabel}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span
              className="text-3xl font-extrabold"
              style={{
                fontFamily: 'Space Grotesk',
                color:
                  data.overallWellnessScore >= 75
                    ? '#10b981'
                    : data.overallWellnessScore >= 50
                    ? '#a855f7'
                    : '#f59e0b',
              }}
            >
              {data.overallWellnessScore}
            </span>
            <span className="text-xs text-text-muted font-semibold">/ 100</span>
          </div>
          <div className="w-full bg-slate-800/80 h-1.5 rounded-full mt-3 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${data.overallWellnessScore}%`,
                background: 'linear-gradient(90deg, #a855f7, #06b6d4)',
              }}
            />
          </div>
        </div>

        {/* Productivity Score */}
        <div className="stat-card">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-text-muted font-semibold uppercase tracking-wider">
              Productivity Score
            </span>
            <span className="text-[10px] font-bold text-purple-400">
              {data.productivityScoreLabel}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span
              className="text-3xl font-extrabold text-purple-400"
              style={{ fontFamily: 'Space Grotesk' }}
            >
              {data.productivityScore}
            </span>
            <span className="text-xs text-text-muted font-semibold">
              {data.taskCompletionRate}% task rate
            </span>
          </div>
          <div className="text-[11px] text-text-muted mt-2 flex items-center justify-between">
            <span>{data.completedTasksCount} tasks done</span>
            <span>{formatFocusTime(data.totalFocusMin)} focus</span>
          </div>
        </div>

        {/* Financial Discipline Score */}
        <div className="stat-card">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-text-muted font-semibold uppercase tracking-wider">
              Financial Health
            </span>
            <span
              className="text-[10px] font-bold px-2 py-0.5 rounded-full"
              style={{
                backgroundColor:
                  data.budgetHealth === 'Healthy'
                    ? 'rgba(16,185,129,0.15)'
                    : data.budgetHealth === 'Warning'
                    ? 'rgba(245,158,11,0.15)'
                    : 'rgba(239,68,68,0.15)',
                color:
                  data.budgetHealth === 'Healthy'
                    ? '#10b981'
                    : data.budgetHealth === 'Warning'
                    ? '#f59e0b'
                    : '#ef4444',
              }}
            >
              {data.budgetHealth}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span
              className="text-3xl font-extrabold text-pink-400"
              style={{ fontFamily: 'Space Grotesk' }}
            >
              {data.financialScore}
            </span>
            <span className="text-xs text-text-muted font-semibold">
              {data.budgetUtilizationPct}% budget used
            </span>
          </div>
          <div className="text-[11px] text-text-muted mt-2 flex items-center justify-between">
            <span>Burn: {formatCurrency(data.avgDailySpend)}/day</span>
            <span>{formatCurrency(data.availableBudget)} left</span>
          </div>
        </div>

        {/* Deep Work & Consistency */}
        <div className="stat-card">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-text-muted font-semibold uppercase tracking-wider">
              Focus Streak & Habit
            </span>
            <span className="text-[10px] font-bold text-amber-400 flex items-center gap-1">
              <Flame size={12} className="fill-amber-400" />
              {data.currentStreak}d Streak
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span
              className="text-3xl font-extrabold text-cyan-400"
              style={{ fontFamily: 'Space Grotesk' }}
            >
              {data.focusConsistencyRate}%
            </span>
            <span className="text-xs text-text-muted font-semibold">Consistency</span>
          </div>
          <div className="text-[11px] text-text-muted mt-2 flex items-center justify-between">
            <span>Avg: {formatFocusTime(data.avgSessionLength)} / session</span>
            <span>Peak: {formatFocusTime(data.longestSessionMins)}</span>
          </div>
        </div>
      </div>

      {/* ═══ 4-TAB ANALYTICS WORKSPACE ═══ */}
      <div
        className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl border border-border bg-white/[0.02] w-fit max-w-full"
        role="tablist"
        aria-label="Analytics sections"
      >
        {ANALYTICS_TABS.map((tab) => {
          const TabIcon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                isActive
                  ? 'bg-purple-500/20 text-purple-200 border border-purple-500/35 shadow-sm'
                  : 'text-text-muted hover:text-text-primary hover:bg-white/[0.04] border border-transparent'
              }`}
            >
              <TabIcon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ─── TAB 1: OVERVIEW (Default) ─── */}
      {activeTab === 'overview' && (
        <div role="tabpanel" aria-label="Overview" className="space-y-6 animate-fadeIn">
          {/* SECTION 1: INTELLIGENT INSIGHTS SUMMARY */}
          <AnalyticsIntelligentSummary coach={coach} />

          {/* FOCUS VS SPENDING CORRELATION */}
          {data.scatterData.length > 3 ? (
            <div className="glass-card p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="section-header mb-0">
                  <div
                    className="section-header-icon"
                    style={{ background: 'rgba(168,85,247,0.15)' }}
                  >
                    <Activity size={16} style={{ color: '#a855f7' }} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-100">
                      Focus vs Spending Correlation
                    </h3>
                    <p className="text-[11px] text-text-muted">
                      Daily focus minutes plotted against spending.
                    </p>
                  </div>
                </div>

                <div className="px-3 py-1 bg-purple-500/10 border border-purple-500/25 rounded-full text-xs font-semibold text-purple-400">
                  Efficiency: {data.focusDollarRatio} min focus / $1 spent
                </div>
              </div>

              <div className="h-56 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis
                      dataKey="x"
                      name="Focus (min)"
                      tick={{ fontSize: 10, fill: 'rgba(255,255,255,0.4)' }}
                      label={{
                        value: 'Focus Time (Minutes)',
                        position: 'insideBottomRight',
                        offset: -10,
                        fill: 'rgba(255,255,255,0.3)',
                        fontSize: 10,
                      }}
                    />
                    <YAxis
                      dataKey="y"
                      name="Spending ($)"
                      tick={{ fontSize: 10, fill: 'rgba(255,255,255,0.4)' }}
                      label={{
                        value: 'Spending',
                        angle: -90,
                        position: 'insideLeft',
                        fill: 'rgba(255,255,255,0.3)',
                        fontSize: 10,
                      }}
                    />
                    <ZAxis dataKey="z" range={[40, 80]} />
                    <Tooltip content={<CustomTooltip />} />
                    <Scatter data={data.scatterData} fill="#a855f7" fillOpacity={0.7} />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </div>
          ) : (
            <div className="glass-card p-6 text-center text-xs text-text-muted">
              Log at least 4 days with focus and spending activity to view the Focus vs Spending correlation chart.
            </div>
          )}
        </div>
      )}

      {/* ─── TAB 2: FOCUS & HABITS ─── */}
      {activeTab === 'focus' && (
        <div role="tabpanel" aria-label="Focus & Habits" className="space-y-6 animate-fadeIn">
          {/* Focus Area Chart + Weekly Consistency */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Main Focus Area Chart (2 cols) */}
            <div className="lg:col-span-2 glass-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="section-header mb-0">
                  <div
                    className="section-header-icon"
                    style={{ background: 'rgba(168,85,247,0.15)' }}
                  >
                    <Brain size={16} style={{ color: '#a855f7' }} />
                  </div>
                  <h3 className="text-base font-bold text-slate-100">Focus & Deep Work Velocity</h3>
                </div>

                {data.comparison.focusGrowthPct !== 0 && (
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-full flex items-center gap-1 ${
                      data.comparison.focusGrowthPct > 0
                        ? 'bg-emerald-500/10 text-emerald-400'
                        : 'bg-amber-500/10 text-amber-400'
                    }`}
                  >
                    {data.comparison.focusGrowthPct > 0 ? (
                      <TrendingUp size={12} />
                    ) : (
                      <TrendingDown size={12} />
                    )}
                    {data.comparison.focusGrowthPct > 0 ? '+' : ''}
                    {data.comparison.focusGrowthPct}% vs prior period
                  </span>
                )}
              </div>

              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.dailyTimeline}>
                    <defs>
                      <linearGradient id="focusGradientAnalytics" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#a855f7" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#a855f7" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10, fill: 'rgba(255,255,255,0.35)' }}
                      axisLine={false}
                      tickLine={false}
                      interval={Math.max(0, Math.floor(data.dailyTimeline.length / 7))}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: 'rgba(255,255,255,0.35)' }}
                      axisLine={false}
                      tickLine={false}
                      unit="m"
                    />
                    <Tooltip
                      content={<CustomTooltip />}
                      cursor={{
                        stroke: 'rgba(168,85,247,0.3)',
                        strokeWidth: 1,
                        strokeDasharray: '3 3',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="focus"
                      name="Focus (min)"
                      stroke="#a855f7"
                      fill="url(#focusGradientAnalytics)"
                      strokeWidth={2.5}
                      dot={false}
                      activeDot={{ r: 4, stroke: '#a855f7', strokeWidth: 2, fill: '#100c1e' }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              {/* Quick Highlight Pills */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-border">
                <HighlightPill
                  label="Best Day"
                  value={data.bestFocusDay.dayName}
                  sub={data.bestFocusDay.avgMinutes > 0 ? `Avg ${formatFocusTime(data.bestFocusDay.avgMinutes)}` : undefined}
                  color="#a855f7"
                />
                <HighlightPill
                  label="Prime Window"
                  value={data.bestFocusHour.timeWindow.split(' ')[0]}
                  sub={data.bestFocusHour.timeWindow.replace(/^[A-Za-z]+\s/, '')}
                  color="#06b6d4"
                />
                <HighlightPill
                  label="Avg Session"
                  value={formatFocusTime(data.avgSessionLength)}
                  sub="Per session block"
                  color="#10b981"
                />
                <HighlightPill
                  label="Longest Block"
                  value={formatFocusTime(data.longestSessionMins)}
                  sub="Deep work record"
                  color="#f59e0b"
                />
              </div>

              {/* AI Focus Chart Insight */}
              <ChartInsightPanel
                insightText={
                  coach.behaviourTrends?.focus.summary ||
                  (coach.habits
                    ? `Your peak focus window is ${coach.habits.bestFocusHour.timeWindow} with ${coach.habits.bestWeekday.dayName} being your strongest day.`
                    : '')
                }
                category="focus"
                className="mt-2"
              />
            </div>

            {/* Weekly Focus Distribution (1 col) */}
            <div className="glass-card p-5 space-y-4 flex flex-col justify-between">
              <div>
                <div className="section-header">
                  <div
                    className="section-header-icon"
                    style={{ background: 'rgba(6,182,212,0.15)' }}
                  >
                    <Calendar size={16} style={{ color: '#06b6d4' }} />
                  </div>
                  <h3 className="text-base font-bold text-slate-100">Weekly Consistency</h3>
                </div>

                <div className="h-44 w-full mt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.weeklyFocusBars} barSize={26}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                      <XAxis
                        dataKey="week"
                        tick={{ fontSize: 11, fill: 'rgba(255,255,255,0.4)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: 'rgba(255,255,255,0.4)' }}
                        axisLine={false}
                        tickLine={false}
                        unit="h"
                      />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar
                        dataKey="hours"
                        name="Focus Hours"
                        fill="url(#focusBarGradAnalytics)"
                        radius={[6, 6, 0, 0]}
                      />
                      <defs>
                        <linearGradient id="focusBarGradAnalytics" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#06b6d4" />
                          <stop offset="100%" stopColor="#a855f7" />
                        </linearGradient>
                      </defs>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="space-y-2">
                <div className="p-3 bg-background-card rounded-xl border border-border text-xs text-text-secondary">
                  <span className="font-semibold text-text-primary">Focus Target:</span> 10+ hours per week
                  delivers maximum productivity compound momentum.
                </div>

                {/* AI Consistency Chart Insight */}
                <ChartInsightPanel
                  insightText={
                    coach.habits
                      ? `Peak consistency on ${coach.habits.bestWeekday.dayName}s (${coach.habits.bestWeekday.avgFocusMinutes}m avg).`
                      : ''
                  }
                  category="consistency"
                />
              </div>
            </div>
          </div>

          {/* Priority Breakdown */}
          <div className="glass-card p-5 space-y-4">
            <div className="section-header mb-0">
              <div
                className="section-header-icon"
                style={{ background: 'rgba(16,185,129,0.15)' }}
              >
                <Target size={16} style={{ color: '#10b981' }} />
              </div>
              <h3 className="text-base font-bold text-slate-100">Task Priority Execution</h3>
            </div>

            <div className="space-y-3.5">
              {/* High Priority */}
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold text-red-400 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-red-500" />
                    High Priority
                  </span>
                  <span className="font-bold text-text-secondary">
                    {data.priorityDistribution.high.completed} /{' '}
                    {data.priorityDistribution.high.total} ({data.priorityDistribution.high.rate}%)
                  </span>
                </div>
                <div className="w-full bg-slate-800/80 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-red-500 h-full rounded-full transition-all duration-500"
                    style={{ width: `${data.priorityDistribution.high.rate}%` }}
                  />
                </div>
              </div>

              {/* Medium Priority */}
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold text-amber-400 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                    Medium Priority
                  </span>
                  <span className="font-bold text-text-secondary">
                    {data.priorityDistribution.medium.completed} /{' '}
                    {data.priorityDistribution.medium.total} ({data.priorityDistribution.medium.rate}%)
                  </span>
                </div>
                <div className="w-full bg-slate-800/80 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-amber-500 h-full rounded-full transition-all duration-500"
                    style={{ width: `${data.priorityDistribution.medium.rate}%` }}
                  />
                </div>
              </div>

              {/* Low Priority */}
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold text-blue-400 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-blue-500" />
                    Low Priority
                  </span>
                  <span className="font-bold text-text-secondary">
                    {data.priorityDistribution.low.completed} /{' '}
                    {data.priorityDistribution.low.total} ({data.priorityDistribution.low.rate}%)
                  </span>
                </div>
                <div className="w-full bg-slate-800/80 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-blue-500 h-full rounded-full transition-all duration-500"
                    style={{ width: `${data.priorityDistribution.low.rate}%` }}
                  />
                </div>
              </div>
            </div>

            {/* AI Task Chart Insight */}
            <ChartInsightPanel
              insightText={
                coach.habits?.procrastinationPatterns?.patternSummary ||
                coach.behaviourTrends?.taskCompletion?.summary ||
                ''
              }
              category="tasks"
              className="mt-2"
            />
          </div>

          {/* Focus Heat Map */}
          <FocusHeatMap period={period} />

          {/* Behaviour Dynamics */}
          <AnalyticsBehaviourSummary coach={coach} />
        </div>
      )}

      {/* ─── TAB 3: FINANCE & FORECAST ─── */}
      {activeTab === 'finance' && (
        <div role="tabpanel" aria-label="Finance & Forecast" className="space-y-6 animate-fadeIn">
          {/* Expense Trajectory + Category Allocation */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Spending Trend Area */}
            <div className="glass-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="section-header mb-0">
                  <div
                    className="section-header-icon"
                    style={{ background: 'rgba(236,72,153,0.15)' }}
                  >
                    <DollarSign size={16} style={{ color: '#ec4899' }} />
                  </div>
                  <h3 className="text-base font-bold text-slate-100">Expense Trajectory</h3>
                </div>

                {data.comparison.spendingChangePct !== 0 && (
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-full flex items-center gap-1 ${
                      data.comparison.spendingChangePct < 0
                        ? 'bg-emerald-500/10 text-emerald-400'
                        : 'bg-red-500/10 text-red-400'
                    }`}
                  >
                    {data.comparison.spendingChangePct < 0 ? '-' : '+'}
                    {Math.abs(data.comparison.spendingChangePct)}% vs prior
                  </span>
                )}
              </div>

              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.dailyTimeline}>
                    <defs>
                      <linearGradient id="spendGradAnalytics" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#ec4899" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#ec4899" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10, fill: 'rgba(255,255,255,0.35)' }}
                      axisLine={false}
                      tickLine={false}
                      interval={Math.max(0, Math.floor(data.dailyTimeline.length / 7))}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: 'rgba(255,255,255,0.35)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<CustomTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="spending"
                      name="Spending"
                      stroke="#ec4899"
                      fill="url(#spendGradAnalytics)"
                      strokeWidth={2.5}
                      dot={false}
                      activeDot={{ r: 4, stroke: '#ec4899', strokeWidth: 2, fill: '#100c1e' }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
                <div className="p-2.5 bg-background-card rounded-xl border border-border">
                  <span className="text-[10px] text-text-muted block font-semibold">Top Category</span>
                  <span className="text-xs font-bold text-text-primary truncate block mt-0.5">
                    {data.topCategory.name} ({data.topCategory.percentage}%)
                  </span>
                </div>
                <div className="p-2.5 bg-background-card rounded-xl border border-border">
                  <span className="text-[10px] text-text-muted block font-semibold">Largest Purchase</span>
                  <span className="text-xs font-bold text-red-400 truncate block mt-0.5">
                    {data.largestExpense
                      ? `${data.largestExpense.title} (${formatCurrency(data.largestExpense.amount)})`
                      : 'None'}
                  </span>
                </div>
              </div>

              {/* AI Spending Chart Insight */}
              <ChartInsightPanel
                insightText={
                  coach.habits?.spendingHabits?.summary ||
                  coach.behaviourTrends?.finance?.summary ||
                  ''
                }
                category="finance"
                className="mt-2"
              />
            </div>

            {/* Category Breakdown Donut */}
            <div className="glass-card p-5 space-y-4">
              <div className="section-header mb-0">
                <div
                  className="section-header-icon"
                  style={{ background: 'rgba(245,158,11,0.15)' }}
                >
                  <PieIcon size={16} style={{ color: '#f59e0b' }} />
                </div>
                <h3 className="text-base font-bold text-slate-100">Category Allocation</h3>
              </div>

              {data.categoryBreakdown.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.categoryBreakdown}
                          cx="50%"
                          cy="50%"
                          innerRadius={45}
                          outerRadius={75}
                          dataKey="value"
                          paddingAngle={3}
                        >
                          {data.categoryBreakdown.map((entry, i) => (
                            <Cell key={i} fill={entry.fill} stroke="transparent" />
                          ))}
                        </Pie>
                        <Tooltip content={<CustomTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {data.categoryBreakdown.slice(0, 6).map((cat) => (
                      <div key={cat.name} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 truncate">
                          <div
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: cat.fill }}
                          />
                          <span className="text-text-secondary truncate">{cat.name}</span>
                        </div>
                        <span className="font-semibold text-text-primary font-mono">
                          {formatCurrency(cat.value)}{' '}
                          <span className="text-[10px] text-text-muted">({cat.percentage}%)</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="h-44 flex items-center justify-center text-text-muted text-xs">
                  No categorized expenses logged in this period.
                </div>
              )}

              {/* AI Category Chart Insight */}
              <ChartInsightPanel
                insightText={
                  coach.behaviourTrends?.finance?.summary ||
                  (data.topCategory.name
                    ? `Primary spending velocity is concentrated in ${data.topCategory.name} (${data.topCategory.percentage}%).`
                    : '')
                }
                category="finance"
                className="mt-2"
              />
            </div>
          </div>

          {/* Predictive Month-End Forecast */}
          <div className="glass-card p-5 space-y-4">
            <div className="section-header mb-0">
              <div
                className="section-header-icon"
                style={{ background: 'rgba(236,72,153,0.15)' }}
              >
                <Zap size={16} style={{ color: '#ec4899' }} />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-100">Predictive Month-End Forecast</h3>
                <p className="text-[11px] text-text-muted">
                  Run-rate projections from your daily pace.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 bg-background-card rounded-xl border border-border space-y-1">
                <span className="text-[10px] text-text-muted font-semibold uppercase">
                  Projected Spend
                </span>
                <div className="text-lg font-bold text-text-primary">
                  {formatCurrency(data.forecast.projectedMonthEndSpend)}
                </div>
                <p className="text-[10px] text-text-muted">
                  Pacing: {formatCurrency(data.forecast.dailyBurnRate)}/day
                </p>
              </div>

              <div className="p-3.5 bg-background-card rounded-xl border border-border space-y-1">
                <span className="text-[10px] text-text-muted font-semibold uppercase">
                  Projected Focus
                </span>
                <div className="text-lg font-bold text-purple-400">
                  {data.forecast.projectedMonthEndFocusHours} hrs
                </div>
                <p className="text-[10px] text-text-muted">By end of current month</p>
              </div>

              <div className="p-3.5 bg-background-card rounded-xl border border-border flex flex-col justify-between gap-2 text-xs">
                <span className="text-[10px] text-text-muted font-semibold uppercase">Budget Runway Status</span>
                <span
                  className={`font-bold px-2.5 py-1 rounded-full w-fit ${
                    data.forecast.budgetHealthStatus === 'healthy'
                      ? 'bg-emerald-500/10 text-emerald-400'
                      : data.forecast.budgetHealthStatus === 'caution'
                      ? 'bg-amber-500/10 text-amber-400'
                      : 'bg-red-500/10 text-red-400'
                  }`}
                >
                  {data.forecast.daysUntilBudgetExhaustion !== null
                    ? `~${data.forecast.daysUntilBudgetExhaustion} days remaining`
                    : 'Within Safe Limits'}
                </span>
              </div>
            </div>
          </div>

          {/* Prediction Summary */}
          <AnalyticsPredictionsSummary coach={coach} />
        </div>
      )}

      {/* ─── TAB 4: COACH & LOG ─── */}
      {activeTab === 'coach' && (
        <div role="tabpanel" aria-label="Coach & Log" className="space-y-6 animate-fadeIn">
          {/* Trends & Recommendations */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="section-header mb-0">
                <div
                  className="section-header-icon"
                  style={{ background: 'linear-gradient(135deg, #a855f7, #ec4899)' }}
                >
                  <Sparkles size={16} className="text-text-primary" />
                </div>
                <h3 className="text-base font-bold text-slate-100">Trends & Recommendations</h3>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {insights.map((insight) => (
                <InsightCard key={insight.id} insight={insight} />
              ))}
            </div>
          </div>

          {/* Early Risk Overview */}
          <AnalyticsRiskOverview coach={coach} />

          {/* Intelligence Timeline */}
          <AnalyticsTimeline coach={coach} />
        </div>
      )}
    </div>
  );
}

function HighlightPill({
  label,
  value,
  sub,
  color,
}: {
  label: string;
  value: string;
  sub?: string;
  color: string;
}) {
  return (
    <div
      className="p-3 rounded-xl border text-center transition-all duration-300 hover:scale-[1.02]"
      style={{
        backgroundColor: `${color}08`,
        borderColor: `${color}20`,
      }}
    >
      <span className="text-[10px] text-text-muted font-semibold block uppercase tracking-wider">
        {label}
      </span>
      <span
        className="text-sm font-bold block mt-0.5 truncate"
        style={{ color, fontFamily: 'Space Grotesk' }}
      >
        {value}
      </span>
      {sub && <span className="text-[9px] text-text-muted block truncate mt-0.5">{sub}</span>}
    </div>
  );
}
