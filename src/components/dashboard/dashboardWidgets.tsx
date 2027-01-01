import React, { useEffect, useState, useMemo, useCallback } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Sparkles, Award, Timer, CheckSquare, Zap, Calendar, BarChart3,
  TrendingUp, Lightbulb, Activity, PiggyBank, Flame, Brain, Shield,
  Wallet, Target, Plus, Play, XCircle, ArrowRight, RotateCcw, AlertTriangle, Star
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { formatCurrency } from '../../lib/formatUtils';
import { formatFocusTime } from '../../lib/formatUtils';
import { getISTToday } from '../../lib/dateUtils';
import { supabase } from '../../lib/supabase';

import DashboardWidget from './DashboardWidget';
import KpiCard from './KpiCard';
import InsightCard from '../analytics/InsightCard';
import TrendChart from '../analytics/TrendChart';
import AiCoachWidget from './AiCoachWidget';
import { UserAvatar } from '../ui/UserAvatar';

// Import Types
import { useStore, Task, RecurringExpense } from '../../store/useStore';

export type WidgetCategory = 'Overview' | 'Productivity' | 'Finance' | 'Analytics' | 'Insights';

export interface WidgetLayout {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
}

export interface DashboardContextData {
  profile: any;
  user: any;
  stats: any;
  greeting: string;
  displayName: string;
  levelInfo: any;
  estimatedTimeLeft: number;
  productivityScore: number;
  prodLabel: string;
  financialScore: number;
  finLabel: string;
  smartInsights: any[];
  focusTrendData: any[];
  expenseTrendData: any[];
  recommendations: string[];
  productivityScoreExplanation: any;
  achievementsPreview: any;
  upcomingBills: RecurringExpense[];
  recentEvents: any[];
  savingsSummary: any;
  todayExpensesAmount: number;
  budgetRemaining: number;
  availableBudget: number;
  budgetDeficit: number;
  todayCompletedCount: number;
  todayTaskOccurrences: any[];
  todayDate: Date;
  preferences: any;
  taskSections: any[];

  // Phase 3.7 additions
  dailyBrief: string[];
  dailyProgress: {
    focus: { pct: number; current: number; target: number };
    tasks: { pct: number; current: number; target: number };
    budget: { pct: number; spent: number; limit: number };
    streak: { value: number; score: number };
    overall: number;
  };
  smartRecommendations: Array<{
    icon: LucideIcon;
    title: string;
    action: string;
    color: string;
    priority: 'high' | 'medium' | 'low';
  }>;
  quickContinueItems: Array<{
    icon: LucideIcon;
    label: string;
    sublabel: string;
    page: any;
    color: string;
  }>;
  goalTrackerData: {
    focus: { current: number; target: number; label: string; color: string; icon: LucideIcon };
    tasks: { current: number; target: number; label: string; color: string; icon: LucideIcon };
    budget: { current: number; target: number; label: string; color: string; icon: LucideIcon; isInverse?: boolean };
    savings: { current: number; target: number; label: string; color: string; icon: LucideIcon } | null;
    streak: { current: number; longest: number; label: string; color: string; icon: LucideIcon };
  };

  // Actions
  setShowCustomize: (show: boolean) => void;
  setPage: (page: any) => void;
  setShowQuickAddTask: (show: boolean) => void;
  setShowQuickAddExpense: (show: boolean) => void;
  handleStartTimer: (mins: number) => void;
  handleToggleTask: (task: Task, completed: boolean, dateStr: string) => void;
  setSelectedTaskDetails: (details: any) => void;
  getScoreColor: (score: number) => string;
}

export interface WidgetProps {
  context: DashboardContextData;
  layout: WidgetLayout;
}

export interface WidgetConfig {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  component: React.FC<WidgetProps>;
  defaultSize: { w: number; h: number; colSpan?: number };
  defaultOrder: number;
  category: WidgetCategory;
  defaultVisible: boolean;
  minimumSize: { w: number; h: number };
  maximumSize: { w: number; h: number };
}

// ----------------------------------------------------
// WIDGET COMPONENTS
// ----------------------------------------------------

const HeroWidget: React.FC<WidgetProps> = ({ context }) => {
  const { greeting, displayName, levelInfo, profile, todayDate, setShowCustomize, stats, todayCompletedCount, todayTaskOccurrences, budgetRemaining, availableBudget, budgetDeficit, dailyBrief, dailyProgress } = context;

  const focusMinutes = stats.todayMinutes ?? 0;
  const streak = profile.streak ?? 0;
  const tasksTotal = todayTaskOccurrences?.length ?? 0;
  const tasksDone = todayCompletedCount ?? 0;

  const heroStats = [
    { icon: Timer, label: "Today's Focus", value: formatFocusTime(focusMinutes), color: '#a855f7' },
    { icon: CheckSquare, label: "Today's Tasks", value: `${tasksDone} / ${tasksTotal}`, color: '#06b6d4' },
    { icon: Wallet, label: budgetDeficit > 0 ? 'Budget Deficit' : 'Available Budget', value: formatCurrency(budgetDeficit > 0 ? budgetDeficit : (availableBudget ?? 0)), color: budgetDeficit > 0 ? '#ef4444' : '#10b981' },
    { icon: Flame, label: 'Current Streak', value: `${streak} ${streak === 1 ? 'Day' : 'Days'}`, color: '#f59e0b' },
  ];

  return (
    <DashboardWidget
      icon={Sparkles}
      title="Dashboard"
      badge={format(todayDate, 'EEE, MMM d')}
      size="hero"
      colSpan={12}
      gradient="linear-gradient(135deg, rgba(168,85,247,0.12), rgba(236,72,153,0.06), rgba(6,182,212,0.05))"
      iconBg="rgba(168,85,247,0.2)"
      iconColor="#a855f7"
      headerAction={
        <button
          onClick={() => setShowCustomize(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-background-card-hover border border-border hover:bg-background-card-hover text-text-primary rounded-lg text-xs font-semibold backdrop-blur-sm transition-all"
        >
          Customize
        </button>
      }
    >
      <div className="flex flex-col gap-4">
        {/* Greeting + Profile row */}
        <div className="flex items-center gap-4">
          <div
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center flex-shrink-0 text-xl font-black relative"
            style={{
              boxShadow: '0 0 24px rgba(168,85,247,0.3)',
            }}
          >
            <UserAvatar profile={profile} size="lg" className="!w-full !h-full rounded-2xl" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold text-text-primary" style={{ fontFamily: 'Space Grotesk' }}>
              {greeting}, {displayName}! 👋
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              Level {levelInfo.level} • {levelInfo.title} — {profile.xp} XP Total
            </p>
          </div>
        </div>

        {/* Smart Daily Brief — contextual sentences */}
        {dailyBrief && dailyBrief.length > 0 && (
          <div className="daily-brief-sentences">
            {dailyBrief.map((sentence, idx) => (
              <span key={idx} className="daily-brief-chip">
                {sentence}
              </span>
            ))}
          </div>
        )}

        {/* Daily summary chips */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {heroStats.map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl"
                style={{
                  background: `${stat.color}08`,
                  border: `1px solid ${stat.color}18`,
                }}
              >
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{ background: `${stat.color}15`, color: stat.color }}
                >
                  <Icon size={14} />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] text-text-muted uppercase tracking-wider leading-tight truncate">{stat.label}</div>
                  <div className="text-xs font-bold text-text-primary leading-tight mt-0.5">{stat.value}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </DashboardWidget>
  );
};


// -------------------------------------------------------
// DailyProgressRingWidget — Phase 3.7 composite daily ring
// -------------------------------------------------------
function DailyProgressArc({ value, max, color, size = 120, strokeWidth = 8, offset = 0 }: { value: number; max: number; color: string; size?: number; strokeWidth?: number; offset?: number }) {
  const radius = (size - strokeWidth * 2) / 2 - offset;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(Math.max(value, 0), max);
  const progress = max > 0 ? clamped / max : 0;
  const dashOffset = circumference * (1 - progress);
  return (
    <circle
      cx={size / 2} cy={size / 2} r={radius}
      fill="none" stroke={color} strokeWidth={strokeWidth}
      strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={dashOffset}
      style={{ transform: 'rotate(-90deg)', transformOrigin: '50% 50%', transition: 'stroke-dashoffset 1.2s cubic-bezier(0.4,0,0.2,1)' }}
    />
  );
}

const DailyProgressRingWidget: React.FC<WidgetProps> = ({ context }) => {
  const { dailyProgress, getScoreColor, setPage } = context;
  const overall = dailyProgress.overall;
  const ringSize = 130;
  const overallColor = getScoreColor(overall);

  const metrics = [
    { label: 'Focus', pct: dailyProgress.focus.pct, color: '#a855f7', detail: `${dailyProgress.focus.current}/${dailyProgress.focus.target} min` },
    { label: 'Tasks', pct: dailyProgress.tasks.pct, color: '#06b6d4', detail: `${dailyProgress.tasks.current}/${dailyProgress.tasks.target}` },
    { label: 'Budget', pct: dailyProgress.budget.pct, color: '#10b981', detail: dailyProgress.budget.limit > 0 ? `${formatCurrency(dailyProgress.budget.spent)}/${formatCurrency(dailyProgress.budget.limit)}` : 'No limit' },
    { label: 'Streak', pct: dailyProgress.streak.score, color: '#f59e0b', detail: `${dailyProgress.streak.value} days` },
  ];

  return (
    <>
      <h2 className="dashboard-section-title w-full col-span-12">Daily Progress</h2>
      <DashboardWidget icon={Target} title="Daily Progress" badge={`${overall}%`} colSpan={12} iconBg={`${overallColor}1a`} iconColor={overallColor}>
        <div className="daily-progress-ring-layout">
          {/* SVG composite ring */}
          <div className="daily-progress-ring-container">
            <svg width={ringSize} height={ringSize} viewBox={`0 0 ${ringSize} ${ringSize}`}>
              {/* Track rings */}
              {[0, 10, 20, 30].map((offset, i) => (
                <circle key={`track-${i}`} cx={ringSize / 2} cy={ringSize / 2} r={(ringSize - 16) / 2 - offset} fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth={7} />
              ))}
              {/* Progress arcs */}
              <DailyProgressArc value={metrics[0].pct} max={100} color={metrics[0].color} size={ringSize} strokeWidth={7} offset={0} />
              <DailyProgressArc value={metrics[1].pct} max={100} color={metrics[1].color} size={ringSize} strokeWidth={7} offset={10} />
              <DailyProgressArc value={metrics[2].pct} max={100} color={metrics[2].color} size={ringSize} strokeWidth={7} offset={20} />
              <DailyProgressArc value={metrics[3].pct} max={100} color={metrics[3].color} size={ringSize} strokeWidth={7} offset={30} />
            </svg>
            {/* Center value */}
            <div className="daily-progress-ring-center">
              <div className="text-2xl font-black" style={{ color: overallColor, fontFamily: 'Space Grotesk' }}>{overall}%</div>
              <div className="text-[9px] text-text-muted uppercase tracking-wider font-semibold">Overall</div>
            </div>
          </div>

          {/* Metric breakdown */}
          <div className="daily-progress-metrics">
            {metrics.map(m => (
              <div key={m.label} className="daily-progress-metric-row">
                <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: m.color }} />
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-semibold text-text-primary">{m.label}</span>
                    <span className="text-[10px] font-bold" style={{ color: m.color }}>{m.pct}%</span>
                  </div>
                  <div className="daily-progress-bar-track">
                    <div className="daily-progress-bar-fill" style={{ width: `${m.pct}%`, background: m.color }} />
                  </div>
                  <div className="text-[10px] text-text-muted mt-0.5">{m.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </DashboardWidget>
    </>
  );
};

const SnapshotWidget: React.FC<WidgetProps> = ({ context }) => {
  const { stats, preferences, estimatedTimeLeft, todayCompletedCount, todayTaskOccurrences, todayExpensesAmount, budgetRemaining, availableBudget, budgetDeficit, profile, setPage } = context;
  const monthlySpent = profile.monthly_budget - budgetRemaining;
  const focusMinutesToday = stats.todayMinutes ?? 0;
  return (
    <>
      <h2 className="dashboard-section-title w-full col-span-12">Today's Snapshot</h2>
      <KpiCard
        icon={Timer}
        title="Focus Time"
        value={formatFocusTime(focusMinutesToday)}
        valueColor="#a855f7"
        iconBg="rgba(168,85,247,0.15)"
        iconColor="#a855f7"
        colSpan={3}
        progressBar={{ value: focusMinutesToday, max: preferences.default_daily_focus_goal || 120, gradient: 'linear-gradient(90deg, #a855f7, #7c3aed)' }}
        footer={estimatedTimeLeft > 0 ? `${formatFocusTime(estimatedTimeLeft)} remaining` : 'Daily goal reached! 🎉'}
        onClick={() => setPage('productivity')}
      />
      <KpiCard
        icon={CheckSquare}
        title="Tasks Completed"
        value={`${todayCompletedCount}/${todayTaskOccurrences.length}`}
        valueColor="#06b6d4"
        iconBg="rgba(6,182,212,0.15)"
        iconColor="#06b6d4"
        colSpan={3}
        progressBar={{ value: todayCompletedCount, max: Math.max(1, todayTaskOccurrences.length), gradient: 'linear-gradient(90deg, #06b6d4, #0891b2)' }}
        onClick={() => setPage('productivity')}
      />
      <KpiCard
        icon={Wallet}
        title="Spent Today"
        value={formatCurrency(todayExpensesAmount)}
        valueColor="#ec4899"
        iconBg="rgba(236,72,153,0.15)"
        iconColor="#ec4899"
        colSpan={3}
        onClick={() => setPage('finance')}
      />
      {profile.monthly_budget > 0 || budgetDeficit > 0 ? (
        <KpiCard
          icon={Target}
          title={budgetDeficit > 0 ? 'Budget Deficit' : 'Available Budget'}
          value={formatCurrency(budgetDeficit > 0 ? budgetDeficit : (availableBudget ?? 0))}
          valueColor={budgetDeficit > 0 ? '#ef4444' : '#10b981'}
          iconBg={budgetDeficit > 0 ? 'rgba(239,68,68,0.15)' : 'rgba(16,185,129,0.15)'}
          iconColor={budgetDeficit > 0 ? '#ef4444' : '#10b981'}
          colSpan={3}
          progressBar={{ value: Math.min(monthlySpent, profile.monthly_budget), max: Math.max(1, profile.monthly_budget), gradient: budgetDeficit > 0 ? 'linear-gradient(90deg, #ef4444, #f59e0b)' : 'linear-gradient(90deg, #10b981, #06b6d4)' }}
          footer={profile.monthly_budget > 0 ? `${Math.round((monthlySpent / profile.monthly_budget) * 100)}% Budget Spent` : 'No budget set'}
          onClick={() => setPage('finance')}
        />
      ) : (
        <DashboardWidget size="kpi" colSpan={3} icon={Target} title="Budget Remaining" iconBg="rgba(16,185,129,0.12)" iconColor="#10b981">
          <div className="flex flex-col items-center justify-center h-full text-center mt-[-8px]">
            <p className="text-[11px] text-text-muted mb-2">Create your first monthly budget.</p>
            <button onClick={() => setPage('finance')} className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-text-primary rounded-lg text-[10px] font-bold transition-colors">
              Create Budget
            </button>
          </div>
        </DashboardWidget>
      )}
    </>
  );
};

const QuickActionsWidget: React.FC<WidgetProps> = ({ context }) => {
  const { handleStartTimer, setShowQuickAddTask, setShowQuickAddExpense, setPage } = context;
  return (
    <>
      <h2 className="dashboard-section-title w-full col-span-12">Quick Actions</h2>
      <DashboardWidget
        icon={Zap}
        title="Command Center"
        colSpan={12}
        iconBg="rgba(168,85,247,0.12)"
        iconColor="#a855f7"
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button onClick={() => handleStartTimer(25)} className="flex flex-col items-center gap-2 p-4 rounded-xl bg-purple-500/8 border border-purple-500/15 hover:bg-purple-500/15 hover:border-purple-500/30 transition-all group">
            <div className="w-10 h-10 rounded-xl bg-purple-500/15 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Play size={20} className="text-purple-400" />
            </div>
            <span className="text-xs font-bold text-purple-400">Start Focus</span>
          </button>
          <button onClick={() => setShowQuickAddTask(true)} className="flex flex-col items-center gap-2 p-4 rounded-xl bg-cyan-500/8 border border-cyan-500/15 hover:bg-cyan-500/15 hover:border-cyan-500/30 transition-all group">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Plus size={20} className="text-cyan-400" />
            </div>
            <span className="text-xs font-bold text-cyan-400">Add Task</span>
          </button>
          <button onClick={() => setShowQuickAddExpense(true)} className="flex flex-col items-center gap-2 p-4 rounded-xl bg-pink-500/8 border border-pink-500/15 hover:bg-pink-500/15 hover:border-pink-500/30 transition-all group">
            <div className="w-10 h-10 rounded-xl bg-pink-500/15 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Wallet size={20} className="text-pink-400" />
            </div>
            <span className="text-xs font-bold text-pink-400">Add Expense</span>
          </button>
          <button onClick={() => setPage('finance')} className="flex flex-col items-center gap-2 p-4 rounded-xl bg-green-500/8 border border-green-500/15 hover:bg-green-500/15 hover:border-green-500/30 transition-all group">
            <div className="w-10 h-10 rounded-xl bg-green-500/15 flex items-center justify-center group-hover:scale-110 transition-transform">
              <PiggyBank size={20} className="text-green-400" />
            </div>
            <span className="text-xs font-bold text-green-400">Savings Goal</span>
          </button>
        </div>
      </DashboardWidget>
    </>
  );
};

const TodaysTasksWidget: React.FC<WidgetProps> = ({ context }) => {
  const { todayTaskOccurrences, setShowQuickAddTask, setPage, handleToggleTask, setSelectedTaskDetails, taskSections } = context;
  return (
    <>
      <h2 className="dashboard-section-title w-full col-span-12">Today's Work</h2>
      <DashboardWidget
        icon={CheckSquare}
        title="Today's Tasks"
        badge={`${todayTaskOccurrences.length}`}
        size="auto"
        colSpan={8}
        scrollable
        iconBg="rgba(168,85,247,0.12)"
        iconColor="#a855f7"
        headerAction={
          <div className="flex gap-2">
            <button onClick={() => setShowQuickAddTask(true)} className="px-3 py-1.5 bg-purple-500/10 border border-purple-500/20 text-purple-400 hover:bg-purple-500/20 rounded-lg text-xs font-semibold">Quick Add</button>
            <button onClick={() => setPage('productivity')} className="px-3 py-1.5 bg-slate-900 border border-border hover:bg-slate-800 text-text-secondary rounded-lg text-xs font-semibold">Manage Board</button>
          </div>
        }
      >
        <div className="space-y-2">
          {todayTaskOccurrences.length === 0 ? (
            <div className="text-center py-6 px-4 flex flex-col items-center justify-center h-full min-h-[140px]">
              <div className="w-12 h-12 rounded-2xl bg-purple-500/10 flex items-center justify-center mb-3">
                <CheckSquare size={24} className="text-purple-400" />
              </div>
              <h3 className="text-sm font-bold text-text-primary mb-1">🎉 You're all caught up!</h3>
              <p className="text-xs text-text-muted mb-4 max-w-[200px] mx-auto">Enjoy your free time or create a new task.</p>
              <button onClick={() => setShowQuickAddTask(true)} className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-text-primary rounded-xl text-xs font-bold transition-colors">
                + Add Task
              </button>
            </div>
          ) : (
            todayTaskOccurrences.map(({ task, status, occurrenceDate }) => {
              const section = taskSections.find((s) => s.id === task.section_id);
              const isHigh = task.priority === 'high';
              const isMed = task.priority === 'medium';
              const priorityColor = isHigh ? '#ef4444' : isMed ? '#f59e0b' : '#10b981';

              return (
                <div key={`${task.id}_${occurrenceDate}`} onClick={() => setSelectedTaskDetails({ task, status, date: occurrenceDate })} className="p-3 rounded-xl border border-border bg-white/[0.01] hover:bg-white/[0.03] transition-colors cursor-pointer flex items-center justify-between gap-3 text-xs">
                  <button onClick={(e) => { e.stopPropagation(); if (status !== 'wont_do') handleToggleTask(task, status === 'completed', occurrenceDate); }} disabled={status === 'wont_do'} className={`transition-colors ${status === 'wont_do' ? 'opacity-50 cursor-not-allowed' : 'text-text-muted hover:text-text-primary'}`} style={{ color: status === 'completed' ? '#10b981' : status === 'wont_do' ? '#f97316' : 'var(--text-muted)' }}>
                    {status === 'completed' ? <CheckSquare size={16} className="text-green-500" /> : status === 'wont_do' ? <XCircle size={16} className="text-orange-500" /> : <div className="w-4 h-4 rounded border border-white/20 hover:border-purple-400 transition-colors" />}
                  </button>
                  <div className="flex-1 min-w-0 text-left">
                    <span className="font-semibold text-text-primary block truncate" style={{ textDecoration: (status === 'completed' || status === 'wont_do') ? 'line-through' : 'none', color: (status === 'completed' || status === 'wont_do') ? 'rgba(255,255,255,0.4)' : 'white' }}>{task.title}</span>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded uppercase" style={{ backgroundColor: `${priorityColor}15`, color: priorityColor }}>{task.priority}</span>
                      {section && <span className="text-[9px] font-bold px-1.5 py-0.5 rounded" style={{ backgroundColor: `${section.color}15`, color: section.color }}>{section.name}</span>}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </DashboardWidget>
    </>
  );
};

const UpcomingBillsWidget: React.FC<WidgetProps> = ({ context }) => {
  const { upcomingBills, setPage } = context;
  return (
    <DashboardWidget
      icon={Calendar}
      title="Upcoming Bills"
      badge={`${upcomingBills.length}`}
      size="auto"
      colSpan={4}
      scrollable
      iconBg="rgba(236,72,153,0.12)"
      iconColor="#ec4899"
      headerAction={<button onClick={() => setPage('finance')} className="px-3 py-1.5 bg-slate-900 border border-border hover:bg-slate-800 text-text-secondary rounded-lg text-xs font-semibold">View All</button>}
    >
      <div className="space-y-2">
        {upcomingBills.length === 0 ? (
          <div className="text-center py-6 px-4 flex flex-col items-center justify-center h-full min-h-[140px]">
            <div className="w-12 h-12 rounded-2xl bg-pink-500/10 flex items-center justify-center mb-3">
              <Calendar size={24} className="text-pink-400" />
            </div>
            <h3 className="text-sm font-bold text-text-primary mb-1">No upcoming payments.</h3>
            <p className="text-xs text-text-muted">You're all clear.</p>
          </div>
        ) : (
          upcomingBills.map(bill => (
            <div key={bill.id} className="flex items-center justify-between p-3 rounded-xl bg-white/[0.02] border border-border group hover:bg-white/[0.04] transition-colors cursor-pointer" onClick={() => setPage('finance')}>
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-sm flex-shrink-0" style={{ color: bill.color, border: `1px solid ${bill.color}30` }}>{bill.icon}</div>
                <div className="min-w-0 flex-1"><div className="text-xs font-bold text-text-primary group-hover:text-pink-400 transition-colors truncate">{bill.name}</div><div className="text-[10px] text-text-muted">Due: {format(parseISO(bill.payment_date), 'MMM d')}</div></div>
              </div>
              <div className="text-sm font-bold text-text-primary font-mono">{formatCurrency(bill.amount)}</div>
            </div>
          ))
        )}
      </div>
    </DashboardWidget>
  );
};

const FocusTrendWidget: React.FC<WidgetProps> = ({ context }) => {
  const { focusTrendData, setPage, handleStartTimer } = context;
  const hasFocus = focusTrendData && focusTrendData.some(d => d.focus > 0);
  return (
    <>
      <h2 className="dashboard-section-title w-full col-span-12">Analytics & Trends</h2>
      <DashboardWidget icon={BarChart3} title="Focus Trend" size="medium" colSpan={6} iconBg="rgba(168,85,247,0.12)" iconColor="#a855f7" headerAction={<button onClick={() => setPage('analytics')} className="px-3 py-1.5 bg-slate-900 border border-border hover:bg-slate-800 text-text-secondary rounded-lg text-xs font-semibold">Details</button>}>
        {!hasFocus ? (
          <div className="flex flex-col items-center justify-center h-full text-center py-6">
            <div className="w-12 h-12 rounded-2xl bg-purple-500/10 flex items-center justify-center mb-3">
              <Play size={24} className="text-purple-400" />
            </div>
            <p className="text-xs text-text-muted mb-4 max-w-[200px]">Start your first focus session today.</p>
            <button onClick={() => handleStartTimer(25)} className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-text-primary rounded-xl text-xs font-bold transition-colors">
              Start Focus
            </button>
          </div>
        ) : (
          <TrendChart data={focusTrendData} xKey="name" yKey="focus" color="#a855f7" height={160} />
        )}
      </DashboardWidget>
    </>
  );
};

const ExpenseTrendWidget: React.FC<WidgetProps> = ({ context }) => {
  const { expenseTrendData, setPage, setShowQuickAddExpense } = context;
  const hasExpense = expenseTrendData && expenseTrendData.some(d => d.spent > 0);
  return (
    <DashboardWidget icon={TrendingUp} title="Expense Trend" size="medium" colSpan={6} iconBg="rgba(236,72,153,0.12)" iconColor="#ec4899" headerAction={<button onClick={() => setPage('analytics')} className="px-3 py-1.5 bg-slate-900 border border-border hover:bg-slate-800 text-text-secondary rounded-lg text-xs font-semibold">Details</button>}>
      {!hasExpense ? (
        <div className="flex flex-col items-center justify-center h-full text-center py-6">
          <div className="w-12 h-12 rounded-2xl bg-pink-500/10 flex items-center justify-center mb-3">
            <Wallet size={24} className="text-pink-400" />
          </div>
          <p className="text-xs text-text-muted mb-4 max-w-[200px]">Track your first expense to unlock financial insights.</p>
          <button onClick={() => setShowQuickAddExpense(true)} className="px-4 py-2 bg-pink-600 hover:bg-pink-500 text-text-primary rounded-xl text-xs font-bold transition-colors">
            + Add Expense
          </button>
        </div>
      ) : (
        <TrendChart data={expenseTrendData} xKey="name" yKey="spent" color="#ec4899" height={160} />
      )}
    </DashboardWidget>
  );
};

const AiInsightsWidget: React.FC<WidgetProps> = ({ context }) => {
  const { smartRecommendations } = context;

  // Priority order mapping for sort
  const priorityOrder = { high: 0, medium: 1, low: 2 };
  const sortedRecs = [...smartRecommendations].sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

  return (
    <>
      <h2 className="dashboard-section-title w-full col-span-12">Insights & Activity</h2>
      <DashboardWidget icon={Lightbulb} title="Smart Recommendations" size="medium" colSpan={6} scrollable iconBg="rgba(245,158,11,0.12)" iconColor="#f59e0b">
        <div className="space-y-2">
          {sortedRecs.length === 0 ? (
            <div className="text-center py-6 px-4 flex flex-col items-center justify-center h-full min-h-[140px]">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/10 flex items-center justify-center mb-3">
                <Star size={24} className="text-amber-400" />
              </div>
              <h3 className="text-sm font-bold text-text-primary mb-1">You're on track!</h3>
              <p className="text-xs text-text-muted max-w-[200px] mx-auto">Keep using FocusForge. We'll surface smart recommendations here.</p>
            </div>
          ) : (
            sortedRecs.map((rec, idx) => {
              const Icon = rec.icon;
              return (
                <div
                  key={idx}
                  className="smart-rec-card"
                  style={{ borderLeftColor: rec.color }}
                >
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: `${rec.color}15`, color: rec.color }}>
                    <Icon size={16} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold text-text-primary">{rec.title}</div>
                    <div className="text-[10px] text-text-muted mt-0.5">{rec.action}</div>
                  </div>
                  <span className="smart-rec-priority" style={{ background: `${rec.color}15`, color: rec.color }}>{rec.priority}</span>
                </div>
              );
            })
          )}
        </div>
      </DashboardWidget>
    </>
  );
};

const RecentActivityWidget: React.FC<WidgetProps> = ({ context }) => {
  const { recentEvents, setPage } = context;

  // Relative time formatter
  const getRelativeTime = (timestamp: string): string => {
    const now = new Date();
    const then = parseISO(timestamp);
    const diffMs = now.getTime() - then.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return format(then, 'MMM d');
  };

  const getCategoryConfig = (category: string) => {
    switch (category) {
      case 'tasks': return { icon: CheckSquare, color: '#06b6d4', bg: 'rgba(6,182,212,0.12)' };
      case 'focus': return { icon: Timer, color: '#a855f7', bg: 'rgba(168,85,247,0.12)' };
      case 'finance': return { icon: Wallet, color: '#ec4899', bg: 'rgba(236,72,153,0.12)' };
      default: return { icon: Activity, color: '#10b981', bg: 'rgba(16,185,129,0.12)' };
    }
  };

  return (
    <DashboardWidget icon={Activity} title="Activity Timeline" size="medium" colSpan={6} scrollable iconBg="rgba(16,185,129,0.12)" iconColor="#10b981">
      <div className="activity-timeline">
        {recentEvents.length === 0 ? (
          <div className="text-center py-6 px-4 flex flex-col items-center justify-center h-full min-h-[140px]">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 flex items-center justify-center mb-3">
              <Activity size={24} className="text-emerald-400" />
            </div>
            <h3 className="text-sm font-bold text-text-primary mb-1">No activity yet</h3>
            <p className="text-xs text-text-muted max-w-[200px] mx-auto mb-3">Complete a task or start a focus session to build your timeline.</p>
            <button onClick={() => setPage('productivity')} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-text-primary rounded-xl text-xs font-bold transition-colors">
              Go to Productivity
            </button>
          </div>
        ) : (
          recentEvents.slice(0, 8).map((e, idx) => {
            const config = getCategoryConfig(e.category);
            const Icon = config.icon;
            return (
              <div key={e.id} className="activity-timeline-item">
                <div className="activity-timeline-line-container">
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: config.bg, color: config.color }}>
                    <Icon size={13} />
                  </div>
                  {idx < recentEvents.length - 1 && <div className="activity-timeline-connector" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-text-primary truncate">{e.metadata.title || e.type}</span>
                    <span className="text-[10px] text-text-muted flex-shrink-0">{getRelativeTime(e.timestamp)}</span>
                  </div>
                  {e.metadata.description && (
                    <p className="text-[10px] text-text-muted mt-0.5 truncate">{e.metadata.description}</p>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </DashboardWidget>
  );
};

const SavingsWidget: React.FC<WidgetProps> = ({ context }) => {
  const { savingsSummary, setPage } = context;
  return (
    <>
      <h2 className="dashboard-section-title w-full col-span-12">Savings</h2>
      <DashboardWidget icon={PiggyBank} title="Savings Progress" badge={savingsSummary ? `${savingsSummary.count} goal${savingsSummary.count !== 1 ? 's' : ''}` : '0'} size="auto" colSpan={12} iconBg="rgba(16,185,129,0.12)" iconColor="#10b981" headerAction={<button onClick={() => setPage('finance')} className="px-3 py-1.5 bg-slate-900 border border-border hover:bg-slate-800 text-text-secondary rounded-lg text-xs font-semibold">Manage</button>}>
        {!savingsSummary ? (
          <div className="text-center py-6 px-4 flex flex-col items-center justify-center h-full">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 flex items-center justify-center mb-3">
              <PiggyBank size={24} className="text-emerald-400" />
            </div>
            <h3 className="text-sm font-bold text-text-primary mb-1">No savings goal</h3>
            <p className="text-xs text-text-muted mb-4 max-w-[200px] mx-auto">Start saving for something meaningful.</p>
            <button onClick={() => setPage('finance')} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-text-primary rounded-xl text-xs font-bold transition-colors">
              Create Goal
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="sm:col-span-2 p-4 rounded-xl bg-white/[0.02] border border-border">
              <div className="flex items-center gap-2 mb-3"><div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: savingsSummary.goal.color || '#10b981' }} /><span className="text-sm font-bold text-text-primary truncate flex-1">{savingsSummary.goal.title}</span></div>
              <div className="w-full bg-slate-900 h-2.5 rounded-full overflow-hidden mb-2"><div className="h-full rounded-full" style={{ background: `linear-gradient(90deg, ${savingsSummary.goal.color || '#10b981'}, #06b6d4)`, width: `${savingsSummary.pct}%`, transition: 'width 0.8s ease' }} /></div>
              <div className="flex justify-between text-xs"><span className="text-text-muted">{formatCurrency(savingsSummary.goal.current_amount)} saved</span><span className="text-text-primary font-bold">{savingsSummary.pct}%</span></div>
            </div>
            <div className="p-4 rounded-xl bg-white/[0.02] border border-border text-center flex flex-col justify-center"><div className="text-[10px] text-text-muted uppercase tracking-wider font-semibold mb-1">Remaining</div><div className="text-lg font-black text-amber-400" style={{ fontFamily: 'Space Grotesk' }}>{formatCurrency(savingsSummary.remaining)}</div><div className="text-[10px] text-text-muted mt-0.5">of {formatCurrency(savingsSummary.goal.target_amount)}</div></div>
            <div className="p-4 rounded-xl bg-white/[0.02] border border-border text-center flex flex-col justify-center"><div className="text-[10px] text-text-muted uppercase tracking-wider font-semibold mb-1">{savingsSummary.goal.deadline ? 'Deadline' : 'Total Saved'}</div><div className="text-lg font-black text-green-400" style={{ fontFamily: 'Space Grotesk' }}>{savingsSummary.goal.deadline ? format(parseISO(savingsSummary.goal.deadline), 'MMM d') : formatCurrency(savingsSummary.totalSaved)}</div><div className="text-[10px] text-text-muted mt-0.5">{savingsSummary.goal.deadline ? format(parseISO(savingsSummary.goal.deadline), 'yyyy') : `across ${savingsSummary.count} goals`}</div></div>
          </div>
        )}
      </DashboardWidget>
    </>
  );
};

// -------------------------------------------------------
// GoalTrackerWidget — Phase 3.7 multi-goal progress bars
// -------------------------------------------------------
const GoalTrackerWidget: React.FC<WidgetProps> = ({ context }) => {
  const { goalTrackerData, setPage } = context;

  const goals = [
    goalTrackerData.focus,
    goalTrackerData.tasks,
    goalTrackerData.budget,
    ...(goalTrackerData.savings ? [goalTrackerData.savings] : []),
  ];

  return (
    <>
      <h2 className="dashboard-section-title w-full col-span-12">Goals & Progress</h2>
      <DashboardWidget icon={Target} title="Goal Tracker" size="medium" colSpan={6} scrollable iconBg="rgba(168,85,247,0.12)" iconColor="#a855f7" headerAction={<button onClick={() => setPage('analytics')} className="px-3 py-1.5 bg-slate-900 border border-border hover:bg-slate-800 text-text-secondary rounded-lg text-xs font-semibold">Details</button>}>
        <div className="space-y-3">
          {goals.map((goal) => {
            const Icon = goal.icon;
            const isInverse = 'isInverse' in goal && goal.isInverse;
            const pct = goal.target > 0 ? Math.min(100, Math.round((goal.current / goal.target) * 100)) : 0;
            const displayPct = isInverse ? Math.max(0, 100 - pct) : pct;
            const barColor = isInverse
              ? (pct > 90 ? '#ef4444' : pct > 70 ? '#f59e0b' : goal.color)
              : goal.color;
            return (
              <div key={goal.label} className="goal-tracker-row">
                <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: `${goal.color}15`, color: goal.color }}>
                  <Icon size={14} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-[11px] font-semibold text-text-primary truncate">{goal.label}</span>
                    <span className="text-[10px] font-bold" style={{ color: barColor }}>
                      {isInverse ? `${formatCurrency(goal.current)} / ${formatCurrency(goal.target)}` : `${goal.current} / ${goal.target}`}
                    </span>
                  </div>
                  <div className="daily-progress-bar-track">
                    <div className="daily-progress-bar-fill" style={{ width: `${displayPct}%`, background: barColor }} />
                  </div>
                </div>
              </div>
            );
          })}

          {/* Streak row — special */}
          <div className="goal-tracker-row">
            <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(245,158,11,0.15)', color: '#f59e0b' }}>
              <Flame size={14} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex justify-between items-center">
                <span className="text-[11px] font-semibold text-text-primary">{goalTrackerData.streak.label}</span>
                <span className="text-[10px] font-bold text-amber-400">{goalTrackerData.streak.current} day{goalTrackerData.streak.current !== 1 ? 's' : ''}</span>
              </div>
            </div>
          </div>

          {/* Conditional Streak Revival row (only shown when yesterday IST was missed & eligible) */}
          <StreakRevivalRow />
        </div>
      </DashboardWidget>
    </>
  );
};

// -------------------------------------------------------
// StreakRevivalRow — Phase 4.1.1 (Minimal inline revival UI)
// -------------------------------------------------------
const MAX_REVIVALS_30D = 5;

function shiftISODate(isoDate: string, deltaDays: number): string {
  const baseMs = Date.parse(`${isoDate}T00:00:00Z`);
  return new Date(baseMs + deltaDays * 86_400_000).toISOString().slice(0, 10);
}

const StreakRevivalRow: React.FC = () => {
  const user = useStore((s) => s.user);
  const focusSessions = useStore((s) => s.focusSessions);
  const preferences = useStore((s) => s.preferences);
  const updateProfile = useStore((s) => s.updateProfile);
  const showNotification = useStore((s) => s.showNotification);

  const [revivalsUsed30d, setRevivalsUsed30d] = useState<number>(0);
  const [revivedMissedDates, setRevivedMissedDates] = useState<Set<string>>(new Set());
  const [snapshotTarget, setSnapshotTarget] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const todayIST = getISTToday();
  const yesterdayIST = shiftISODate(todayIST, -1);
  const dayBeforeIST = shiftISODate(todayIST, -2);
  const windowStartIST = shiftISODate(todayIST, -29);

  // Load rolling 30-day revival ledger & yesterday's target snapshot gracefully
  useEffect(() => {
    if (!user?.id) return;
    let active = true;

    (async () => {
      try {
        const [revivalsRes, snapRes] = await Promise.all([
          supabase
            .from('streak_revivals')
            .select('missed_date, revived_on_date')
            .eq('user_id', user.id)
            .gte('revived_on_date', windowStartIST),
          supabase
            .from('daily_progress_snapshots')
            .select('focus_target_minutes')
            .eq('user_id', user.id)
            .eq('snapshot_date', yesterdayIST)
            .maybeSingle(),
        ]);

        if (!active) return;

        if (!revivalsRes.error && Array.isArray(revivalsRes.data)) {
          setRevivalsUsed30d(revivalsRes.data.length);
          setRevivedMissedDates(new Set(revivalsRes.data.map((r) => r.missed_date)));
        }

        if (!snapRes.error && snapRes.data && typeof snapRes.data.focus_target_minutes === 'number' && snapRes.data.focus_target_minutes > 0) {
          setSnapshotTarget(snapRes.data.focus_target_minutes);
        }
      } catch {
        // Migration not yet applied or offline — keep UI silent without crashing
      }
    })();

    return () => {
      active = false;
    };
  }, [user?.id, yesterdayIST, windowStartIST]);

  const eligibility = useMemo(() => {
    let yesterdayMinutes = 0;
    let todayMinutes = 0;
    let dayBeforeHasSession = false;

    for (const s of focusSessions) {
      const d = s.session_date?.slice(0, 10);
      if (d === yesterdayIST) yesterdayMinutes += s.minutes || 0;
      if (d === todayIST) todayMinutes += s.minutes || 0;
      if (d === dayBeforeIST && (s.minutes || 0) > 0) dayBeforeHasSession = true;
    }

    const dayBeforeActive = dayBeforeHasSession || revivedMissedDates.has(dayBeforeIST);
    const alreadyRevived = revivedMissedDates.has(yesterdayIST);
    const baseTarget =
      snapshotTarget && snapshotTarget > 0
        ? snapshotTarget
        : preferences?.default_daily_focus_goal && preferences.default_daily_focus_goal > 0
          ? preferences.default_daily_focus_goal
          : 120;
    const requiredMinutes = Math.ceil(baseTarget * 1.5);
    const remaining = Math.max(0, MAX_REVIVALS_30D - revivalsUsed30d);

    return {
      show:
        Boolean(user?.id) &&
        yesterdayMinutes === 0 &&
        dayBeforeActive &&
        !alreadyRevived &&
        remaining > 0,
      todayMinutes,
      requiredMinutes,
      remaining,
      canRestore: todayMinutes >= requiredMinutes,
    };
  }, [user?.id, focusSessions, yesterdayIST, todayIST, dayBeforeIST, revivedMissedDates, snapshotTarget, preferences?.default_daily_focus_goal, revivalsUsed30d]);

  const handleRestoreStreak = useCallback(async () => {
    if (!user?.id || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const { data, error } = await supabase.rpc('revive_streak', { p_today: todayIST });

      if (error) {
        const msg = (error.message || '').toLowerCase();
        const isMissingRpc = error.code === 'PGRST202' || msg.includes('could not find the function') || msg.includes('does not exist');
        showNotification({
          type: 'error',
          title: isMissingRpc ? 'Revival Unavailable' : 'Restore Failed',
          message: isMissingRpc
            ? 'Streak revival is not enabled on the database yet. Please apply the latest migration.'
            : error.message || 'Could not restore streak. Please try again.',
        });
        return;
      }

      if (!data || typeof data !== 'object') {
        showNotification({
          type: 'error',
          title: 'Restore Failed',
          message: 'Unexpected response from streak revival service.',
        });
        return;
      }

      if (typeof data.revivals_used_30d === 'number') {
        setRevivalsUsed30d(data.revivals_used_30d);
      }

      if (data.revived === true) {
        setRevivedMissedDates((prev) => new Set(prev).add(yesterdayIST));
        updateProfile({
          ...(typeof data.streak === 'number' ? { streak: data.streak } : {}),
          ...(typeof data.last_active_date === 'string' && data.last_active_date.length > 0
            ? { last_active_date: data.last_active_date }
            : {}),
        });
        showNotification({
          type: 'xp',
          title: 'Streak Restored!',
          message: `Your streak is back to ${data.streak} day${data.streak === 1 ? '' : 's'} (${data.revivals_remaining_30d}/${MAX_REVIVALS_30D} revivals left).`,
        });
        return;
      }

      if (data.already_revived === true || data.reason === 'already_revived') {
        setRevivedMissedDates((prev) => new Set(prev).add(yesterdayIST));
        if (typeof data.streak === 'number') {
          updateProfile({ streak: data.streak });
        }
        showNotification({
          type: 'info',
          title: 'Already Restored',
          message: 'Yesterday’s missed day has already been revived.',
        });
        return;
      }

      switch (data.reason) {
        case 'revival_limit_reached':
          setRevivalsUsed30d(MAX_REVIVALS_30D);
          showNotification({
            type: 'info',
            title: 'Revival Limit Reached',
            message: `You have used all ${MAX_REVIVALS_30D} streak revivals in the last 30 days.`,
          });
          break;
        case 'insufficient_minutes':
          if (typeof data.target_minutes === 'number' && data.target_minutes > 0) {
            setSnapshotTarget(data.target_minutes);
          }
          showNotification({
            type: 'info',
            title: 'More Focus Needed',
            message: `Log ${data.required_minutes}m focus today (1.5× yesterday’s target). Currently ${data.achieved_minutes}m.`,
          });
          break;
        case 'yesterday_not_missed':
          showNotification({
            type: 'info',
            title: 'No Revival Needed',
            message: 'Yesterday already has recorded focus activity.',
          });
          break;
        case 'no_prior_streak':
          showNotification({
            type: 'info',
            title: 'No Prior Streak',
            message: 'No active streak ended the day before yesterday.',
          });
          break;
        default:
          showNotification({
            type: 'error',
            title: 'Restore Failed',
            message: 'Unable to revive streak right now.',
          });
      }
    } catch {
      showNotification({
        type: 'error',
        title: 'Restore Failed',
        message: 'Network error while attempting to restore your streak.',
      });
    } finally {
      setIsSubmitting(false);
    }
  }, [user?.id, isSubmitting, todayIST, yesterdayIST, showNotification, updateProfile]);

  if (!eligibility.show) return null;

  const pct = eligibility.requiredMinutes > 0
    ? Math.min(100, Math.round((eligibility.todayMinutes / eligibility.requiredMinutes) * 100))
    : 0;

  return (
    <div className="goal-tracker-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '0.5rem' }}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(168,85,247,0.15)', color: '#c084fc' }}>
            <Sparkles size={14} />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-text-primary truncate">Yesterday missed (IST)</div>
            <div className="text-[10px] text-text-muted">{eligibility.remaining}/{MAX_REVIVALS_30D} revivals left (30d)</div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleRestoreStreak}
          disabled={!eligibility.canRestore || isSubmitting}
          className="px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-colors flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
          style={{
            background: eligibility.canRestore ? 'rgba(168,85,247,0.2)' : 'rgba(148,163,184,0.1)',
            color: eligibility.canRestore ? '#d8b4fe' : 'var(--text-muted)',
            border: eligibility.canRestore ? '1px solid rgba(168,85,247,0.35)' : '1px solid var(--border-color)',
          }}
        >
          {isSubmitting ? 'Restoring...' : 'Restore Streak'}
        </button>
      </div>
      <div>
        <div className="flex justify-between items-center mb-1">
          <span className="text-[10px] text-text-muted">1.5× Focus Revival Progress</span>
          <span className="text-[10px] font-bold text-purple-300">{eligibility.todayMinutes} / {eligibility.requiredMinutes}m</span>
        </div>
        <div className="daily-progress-bar-track">
          <div className="daily-progress-bar-fill" style={{ width: `${pct}%`, background: eligibility.canRestore ? '#a855f7' : '#64748b' }} />
        </div>
      </div>
    </div>
  );
};

// -------------------------------------------------------
// QuickContinueWidget — Phase 3.7 "Continue Where You Left Off"
// -------------------------------------------------------
const QuickContinueWidget: React.FC<WidgetProps> = ({ context }) => {
  const { quickContinueItems, setPage } = context;
  return (
    <DashboardWidget icon={RotateCcw} title="Continue Where You Left Off" size="medium" colSpan={6} scrollable iconBg="rgba(6,182,212,0.12)" iconColor="#06b6d4">
      <div className="space-y-2">
        {quickContinueItems.length === 0 ? (
          <div className="text-center py-6 px-4 flex flex-col items-center justify-center h-full min-h-[140px]">
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 flex items-center justify-center mb-3">
              <RotateCcw size={24} className="text-cyan-400" />
            </div>
            <h3 className="text-sm font-bold text-text-primary mb-1">Nothing to resume</h3>
            <p className="text-xs text-text-muted max-w-[200px] mx-auto">Start a task or focus session. Quick resume links will appear here.</p>
          </div>
        ) : (
          quickContinueItems.map((item, idx) => {
            const Icon = item.icon;
            return (
              <button
                key={idx}
                onClick={() => setPage(item.page)}
                className="quick-continue-card"
              >
                <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: `${item.color}12`, color: item.color }}>
                  <Icon size={18} />
                </div>
                <div className="flex-1 min-w-0 text-left">
                  <div className="text-xs font-bold text-text-primary truncate">{item.label}</div>
                  <div className="text-[10px] text-text-muted mt-0.5">{item.sublabel}</div>
                </div>
                <ArrowRight size={14} className="text-slate-600 flex-shrink-0" />
              </button>
            );
          })
        )}
      </div>
    </DashboardWidget>
  );
};

// -------------------------------------------------------
// AiCoachDashboardWidget — Phase 3.10A AI Coach Dashboard
// -------------------------------------------------------
const AiCoachDashboardWidget: React.FC<WidgetProps> = () => {
  return <AiCoachWidget />;
};

// ----------------------------------------------------
// REGISTRY
// ----------------------------------------------------

export const WIDGET_REGISTRY: WidgetConfig[] = [
  { id: 'hero', title: 'Daily Brief', description: 'Smart greeting with daily context', icon: Sparkles, component: HeroWidget, defaultSize: { w: 12, h: 1, colSpan: 12 }, defaultOrder: 0, category: 'Overview', defaultVisible: true, minimumSize: { w: 12, h: 1 }, maximumSize: { w: 12, h: 2 } },
  { id: 'kpiMetrics', title: 'Daily Progress', description: 'Composite daily progress ring', icon: Target, component: DailyProgressRingWidget, defaultSize: { w: 12, h: 1, colSpan: 12 }, defaultOrder: 1, category: 'Overview', defaultVisible: true, minimumSize: { w: 12, h: 1 }, maximumSize: { w: 12, h: 2 } },
  { id: 'snapshot', title: "Today's Snapshot", description: 'Focus, Tasks, Expenses, Budget', icon: Timer, component: SnapshotWidget, defaultSize: { w: 12, h: 1, colSpan: 12 }, defaultOrder: 2, category: 'Overview', defaultVisible: true, minimumSize: { w: 12, h: 1 }, maximumSize: { w: 12, h: 2 } },
  { id: 'aiCoach', title: 'Intelligent Insights', description: 'Real-time insights that adapt to your activity', icon: Brain, component: AiCoachDashboardWidget, defaultSize: { w: 12, h: 2, colSpan: 12 }, defaultOrder: 3, category: 'Overview', defaultVisible: true, minimumSize: { w: 12, h: 1 }, maximumSize: { w: 12, h: 4 } },
  { id: 'quickActions', title: 'Quick Actions', description: 'Command center shortcuts', icon: Zap, component: QuickActionsWidget, defaultSize: { w: 12, h: 1, colSpan: 12 }, defaultOrder: 4, category: 'Overview', defaultVisible: true, minimumSize: { w: 6, h: 1 }, maximumSize: { w: 12, h: 2 } },
  { id: 'todaysTasks', title: "Today's Tasks", description: 'Task list for today', icon: CheckSquare, component: TodaysTasksWidget, defaultSize: { w: 8, h: 2, colSpan: 8 }, defaultOrder: 5, category: 'Productivity', defaultVisible: true, minimumSize: { w: 4, h: 1 }, maximumSize: { w: 12, h: 4 } },
  { id: 'upcomingBills', title: 'Upcoming Bills', description: 'Recurring payment schedule', icon: Calendar, component: UpcomingBillsWidget, defaultSize: { w: 4, h: 2, colSpan: 4 }, defaultOrder: 6, category: 'Finance', defaultVisible: true, minimumSize: { w: 4, h: 1 }, maximumSize: { w: 6, h: 4 } },
  { id: 'goalTracker', title: 'Goal Tracker', description: 'Multi-goal progress overview', icon: Target, component: GoalTrackerWidget, defaultSize: { w: 6, h: 2, colSpan: 6 }, defaultOrder: 7, category: 'Productivity', defaultVisible: true, minimumSize: { w: 4, h: 1 }, maximumSize: { w: 6, h: 4 } },
  { id: 'quickContinue', title: 'Quick Continue', description: 'Resume where you left off', icon: RotateCcw, component: QuickContinueWidget, defaultSize: { w: 6, h: 2, colSpan: 6 }, defaultOrder: 8, category: 'Productivity', defaultVisible: true, minimumSize: { w: 4, h: 1 }, maximumSize: { w: 6, h: 4 } },
  { id: 'focusTrend', title: 'Focus Trend', description: '7-day focus chart', icon: BarChart3, component: FocusTrendWidget, defaultSize: { w: 6, h: 2, colSpan: 6 }, defaultOrder: 9, category: 'Analytics', defaultVisible: true, minimumSize: { w: 4, h: 2 }, maximumSize: { w: 12, h: 4 } },
  { id: 'expenseTrend', title: 'Expense Trend', description: '7-day expense chart', icon: TrendingUp, component: ExpenseTrendWidget, defaultSize: { w: 6, h: 2, colSpan: 6 }, defaultOrder: 10, category: 'Analytics', defaultVisible: true, minimumSize: { w: 4, h: 2 }, maximumSize: { w: 12, h: 4 } },
  { id: 'aiInsights', title: 'Smart Recommendations', description: 'Prioritized action items', icon: Lightbulb, component: AiInsightsWidget, defaultSize: { w: 6, h: 2, colSpan: 6 }, defaultOrder: 11, category: 'Insights', defaultVisible: true, minimumSize: { w: 4, h: 2 }, maximumSize: { w: 12, h: 4 } },
  { id: 'recentActivity', title: 'Recent Activity', description: 'Event timeline', icon: Activity, component: RecentActivityWidget, defaultSize: { w: 6, h: 2, colSpan: 6 }, defaultOrder: 12, category: 'Insights', defaultVisible: true, minimumSize: { w: 4, h: 2 }, maximumSize: { w: 12, h: 4 } },
  { id: 'savings', title: 'Savings Progress', description: 'Savings goal tracker', icon: PiggyBank, component: SavingsWidget, defaultSize: { w: 12, h: 2, colSpan: 12 }, defaultOrder: 13, category: 'Finance', defaultVisible: true, minimumSize: { w: 6, h: 2 }, maximumSize: { w: 12, h: 4 } },
];
