import React, { useState, useMemo, useEffect } from 'react';
import {
  Trophy, Zap, Flame, Award, Star, Activity, Map, Sparkles,
  Search, Filter, Calendar, DollarSign, ArrowRight, Target
} from 'lucide-react';
import Button from '../components/ui/Button';
import { useStore } from '../store/useStore';
import { supabase } from '../lib/supabase';
import { useDailyProductivityScore } from '../hooks/useDailyProductivityScore';
import { format, parseISO, isWithinInterval, subDays, startOfWeek, startOfMonth, startOfYear } from 'date-fns';
import { getLevelInfo } from '../lib/levels';
import { ACHIEVEMENTS, MILESTONES } from '../lib/events';
import { ALL_BADGES, getEarnedBadgeIds } from '../lib/statsUtils';
import { getISTToday } from '../lib/dateUtils';
import {
  calculateTodaySessions,
  calculateTodayFocus,
  calculateTodayTasks,
  isDateToday,
} from '../lib/statistics';

const DAILY_CHALLENGES = [
  { id: 'c1', text: 'Complete 2 focus sessions', reward: 20, icon: '⏱', color: '#a855f7' },
  { id: 'c2', text: 'Add 3 expenses', reward: 10, icon: '💸', color: '#ec4899' },
  { id: 'c3', text: 'Complete 5 tasks', reward: 25, icon: '✅', color: '#10b981' },
  { id: 'c4', text: 'Focus for 60+ minutes', reward: 30, icon: '🧠', color: '#06b6d4' },
];

function checkChallengeCompletion(
  id: string,
  { focusSessions, tasks, expenses }: { focusSessions: any[]; tasks: any[]; expenses: any[] }
): boolean {
  if (id === 'c1') return calculateTodaySessions(focusSessions) >= 2;
  if (id === 'c2') {
    return expenses.filter(e => isDateToday(e.expense_date) || (e.created_at && isDateToday(e.created_at))).length >= 3;
  }
  if (id === 'c3') return calculateTodayTasks(tasks) >= 5;
  if (id === 'c4') return calculateTodayFocus(focusSessions) >= 60;
  return false;
}

const XP_EVENT_MAP: Record<string, string> = {
  task_completed: 'Task Completed',
  pomodoro_completed: 'Focus Session',
  daily_goals_completed: 'All Daily Goals',
  daily_goal: 'Daily Goal',
  daily_challenge: 'Daily Challenge',
  achievement_unlocked: 'Achievement Unlocked',
  milestone_unlocked: 'Milestone Unlocked',
  xp_earned: 'Action Completed',
  badge_earned: 'Badge Earned'
};
// Single source of truth for month-level financial calculations.
export default function Achievements() {
  const expenses = useStore(s => s.expenses);
  const tasks = useStore(s => s.tasks);
  const focusSessions = useStore(s => s.focusSessions);
  const savingsGoals = useStore(s => s.savingsGoals);
  const profile = useStore(s => s.profile);
  const user = useStore(s => s.user);
  const events = useStore(s => s.events);
  const addXP = useStore(s => s.addXP);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'focus' | 'finance' | 'tasks' | 'xp' | 'achievements' | 'reports'>('all');
  const [timeFilter, setTimeFilter] = useState<'all' | 'today' | 'week' | 'month' | 'year'>('all');

  // Layout tab & mobile-friendly badge inspection state
  const [activeTab, setActiveTab] = useState<'overview' | 'badges' | 'achievements' | 'history'>('overview');
  const [activeLogTab, setActiveLogTab] = useState<'all' | 'xp' | 'levels'>('all');
  const [selectedBadgeId, setSelectedBadgeId] = useState<string | null>(null);

  // ═══ Daily Challenge state & logic ═══
  const today = getISTToday();
  const [claimedChallenges, setClaimedChallenges] = useState<string[]>([]);

  useEffect(() => {
    const currentDay = getISTToday();
    const savedClaims = profile?.daily_challenge_claims;
    if (savedClaims?.date === currentDay) {
      setClaimedChallenges(savedClaims.claimed || []);
    }
  }, [profile]);

  const claimChallenge = async (challengeId: string, reward: number) => {
    if (claimedChallenges.includes(challengeId)) return;
    const challengeInfo = DAILY_CHALLENGES.find(c => c.id === challengeId);

    if (user) {
      const { data, error } = await supabase.rpc('claim_daily_challenge', {
        p_challenge_id: challengeId,
        p_challenge_date: today,
        p_amount: reward,
      });
      if (error || data?.already_claimed) return;
      useStore.setState(state => ({ profile: { ...state.profile, xp: data.total_xp } }));
    } else {
      await addXP(reward);
    }

    useStore.getState().showNotification({
      type: 'challenge',
      title: 'Daily Challenge Complete',
      message: challengeInfo?.text || 'Challenge completed!',
      xp: reward,
    });

    const updatedClaims = [...claimedChallenges, challengeId];
    setClaimedChallenges(updatedClaims);
    useStore.setState(state => ({
      profile: { ...state.profile, daily_challenge_claims: { date: today, claimed: updatedClaims } },
    }));
  };

  // Stats calculation
  const totalFocusSessions = useMemo(() => focusSessions.reduce((sum, s) => sum + (s.sessions_count || 1), 0), [focusSessions]);
  const totalFocusMinutes = useMemo(() => focusSessions.reduce((sum, s) => sum + s.minutes, 0), [focusSessions]);
  const totalFocusHours = useMemo(() => +(totalFocusMinutes / 60).toFixed(1), [totalFocusMinutes]);
  const completedTasks = useMemo(() => tasks.filter(t => t.status === 'completed').length, [tasks]);
  const totalExpensesCount = useMemo(() => expenses.length, [expenses]);
  const totalSavings = useMemo(() => savingsGoals.reduce((sum, g) => sum + g.current_amount, 0), [savingsGoals]);

  const levelInfo = useMemo(() => getLevelInfo(profile.xp), [profile.xp]);

  const joinDate = useMemo(() => {
    if (user?.created_at) {
      return format(new Date(user.created_at), 'MMMM yyyy');
    }
    return format(new Date(), 'MMMM yyyy');
  }, [user]);

  const daysActive = useMemo(() => {
    if (!user?.created_at) return 1;
    const diff = new Date().getTime() - new Date(user.created_at).getTime();
    return Math.max(1, Math.ceil(diff / (1000 * 3600 * 24)));
  }, [user]);

  // Derived timeline events (Section 2: Key Milestones)
  const keyTimelineEvents = useMemo(() => {
    const list: Array<{ title: string; date: string; icon: string; desc: string; type: string }> = [];

    // Let's check first focus session
    const sortedSessions = [...focusSessions].sort((a, b) => a.session_date.localeCompare(b.session_date));
    if (sortedSessions.length > 0) {
      list.push({
        title: 'First Focus Session',
        date: sortedSessions[0].session_date,
        icon: '🎯',
        desc: 'Started your focus journey!',
        type: 'focus'
      });
    }

    // Level gains
    const levelEvents = events.filter(e => e.type === 'level_up');
    levelEvents.forEach(e => {
      list.push({
        title: `Reached Level ${e.metadata.level}`,
        date: e.timestamp.slice(0, 10),
        icon: '👑',
        desc: `Leveled up to Level ${e.metadata.level}!`,
        type: 'level'
      });
    });

    // Badge gains
    const badgeEvents = events.filter(e => e.type === 'badge_earned' || e.type === 'badge_unlocked');
    badgeEvents.forEach(e => {
      list.push({
        title: `Badge Earned: ${e.metadata.badgeName || 'New Badge'}`,
        date: e.timestamp.slice(0, 10),
        icon: '🏆',
        desc: e.metadata.description || 'Earned a new badge',
        type: 'badge'
      });
    });

    // Achievements unlocked
    const achEvents = events.filter(e => e.type === 'achievement_unlocked');
    achEvents.forEach(e => {
      list.push({
        title: `Achievement: ${e.metadata.achievementTitle || 'Unlocked'}`,
        date: e.timestamp.slice(0, 10),
        icon: '⭐',
        desc: e.metadata.description || 'Unlocked a major achievement!',
        type: 'achievement'
      });
    });

    // First task
    const completedTasksList = [...tasks].filter(t => t.status === 'completed' && t.completed_at).sort((a, b) => (a.completed_at || '').localeCompare(b.completed_at || ''));
    if (completedTasksList.length > 0) {
      list.push({
        title: 'First Task Completed',
        date: (completedTasksList[0].completed_at || '').slice(0, 10),
        icon: '✅',
        desc: `Completed: ${completedTasksList[0].title}`,
        type: 'tasks'
      });
    }

    // First expense
    const sortedExpenses = [...expenses].sort((a, b) => a.expense_date.localeCompare(b.expense_date));
    if (sortedExpenses.length > 0) {
      list.push({
        title: 'Budget Keeper Spark',
        date: sortedExpenses[0].expense_date,
        icon: '💰',
        desc: `Logged first expense: ${sortedExpenses[0].title}`,
        type: 'finance'
      });
    }

    // Daily challenge / Goals completed
    const goalEvents = events.filter(e => e.type === 'daily_goals_completed');
    goalEvents.forEach(e => {
      list.push({
        title: 'Daily Goals Completed',
        date: e.timestamp.slice(0, 10),
        icon: '🔥',
        desc: 'Completed all focus & budget daily tasks!',
        type: 'goals'
      });
    });

    // Sort chronologically (descending for presentation, or ascending - prompt shows July 2 -> July 25, which is ascending)
    return list.sort((a, b) => a.date.localeCompare(b.date));
  }, [events, focusSessions, tasks, expenses]);

  // Section 3: XP Events
  const xpEvents = useMemo(() => {
    return events.filter(e => (e.metadata?.xp_earned != null) || (e.metadata?.xpEarned != null) || (e.metadata?.amount != null && e.type === 'xp_earned')).sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [events]);

  // Section 4: Level History
  const levelHistory = useMemo(() => {
    return events.filter(e => e.type === 'level_up' || e.category === 'levels');
  }, [events]);

  // Section 5: Badge Collection mapping
  const badgeCollection = useMemo(() => {
    const earnedBadgeIds = getEarnedBadgeIds({ profile, focusSessions, tasks, savingsGoals });
    const earnedBadgeEvents = events.filter(e => e.type === 'badge_earned' || e.type === 'badge_unlocked');
    return ALL_BADGES.map(badge => {
      const unlockEvent = earnedBadgeEvents.find(e => e.metadata.badgeId === badge.id);
      const isUnlocked = earnedBadgeIds.has(badge.id) || !!unlockEvent;
      const unlockedAt = unlockEvent ? unlockEvent.timestamp : null;

      // Categorize
      let category = 'Special Events';
      if (badge.id.includes('focus')) category = 'Focus';
      else if (badge.id.includes('streak')) category = 'Streak';
      else if (badge.id.includes('xp')) category = 'Rewards';
      else if (badge.id.includes('task')) category = 'Tasks';
      else if (badge.id.includes('budget') || badge.id.includes('save')) category = 'Finance';

      return {
        ...badge,
        category,
        isUnlocked,
        unlockedAt,
        howEarned: badge.desc,
      };
    });
  }, [events, profile, focusSessions, tasks, savingsGoals]);

  // Section 6: Achievements mapping
  const achievements = useMemo(() => {
    const unlockedAchEvents = events.filter(e => e.type === 'achievement_unlocked');
    const statsObj = {
      totalFocusSessions,
      totalFocusMinutes,
      completedTasks,
      totalExpensesCount,
      totalSavings,
      longestStreak: Math.max(profile.streak || 0, 1),
      currentLevel: levelInfo.level,
      daysActive,
      totalXP: profile.xp,
    };

    return ACHIEVEMENTS.map(ach => {
      const unlockEvent = unlockedAchEvents.find(e => e.metadata.achievementId === ach.id);
      const curVal = ach.currentValue(statsObj);
      const progressPercent = Math.min(100, Math.floor((curVal / ach.targetValue) * 100));
      return {
        ...ach,
        currentVal: curVal,
        progressPercent,
        isUnlocked: !!unlockEvent || curVal >= ach.targetValue,
        unlockedAt: unlockEvent ? unlockEvent.timestamp : null,
      };
    });
  }, [events, totalFocusSessions, totalFocusMinutes, completedTasks, totalExpensesCount, totalSavings, profile.streak, levelInfo.level, daysActive, profile.xp]);

  // Productivity Score logic (Unified Source of Truth)
  const { score: productivityScore } = useDailyProductivityScore();

  // General Filter & Search logic for Activities / Events
  const filteredEvents = useMemo(() => {
    return events.filter(event => {
      // 1. Search Query
      if (searchQuery.trim() !== '') {
        const query = searchQuery.toLowerCase();
        const typeMatch = event.type.toLowerCase().includes(query);
        const catMatch = event.category.toLowerCase().includes(query);
        const descMatch = (event.metadata.description || '').toLowerCase().includes(query);
        const titleMatch = (event.metadata.title || event.metadata.badgeName || event.metadata.achievementTitle || '').toLowerCase().includes(query);
        if (!typeMatch && !catMatch && !descMatch && !titleMatch) return false;
      }

      // 2. Category Filter
      if (categoryFilter !== 'all' && event.category !== categoryFilter) {
        return false;
      }

      // 3. Time Filter
      if (timeFilter !== 'all') {
        const evDate = parseISO(event.timestamp);
        const now = new Date();
        let start = now;

        if (timeFilter === 'today') {
          start = subDays(now, 1);
        } else if (timeFilter === 'week') {
          start = startOfWeek(now);
        } else if (timeFilter === 'month') {
          start = startOfMonth(now);
        } else if (timeFilter === 'year') {
          start = startOfYear(now);
        }

        if (!isWithinInterval(evDate, { start, end: now })) {
          return false;
        }
      }

      return true;
    });
  }, [events, searchQuery, categoryFilter, timeFilter]);

  const unlockedBadgeCount = badgeCollection.filter(b => b.isUnlocked).length;
  const unlockedAchievementCount = achievements.filter(a => a.isUnlocked).length;
  const selectedBadge = selectedBadgeId ? badgeCollection.find(b => b.id === selectedBadgeId) || null : null;

  const achievementTabs: { id: 'overview' | 'badges' | 'achievements' | 'history'; label: string; icon: React.ElementType }[] = [
    { id: 'overview', label: 'Overview', icon: Map },
    { id: 'badges', label: `Badges (${unlockedBadgeCount}/${badgeCollection.length})`, icon: Award },
    { id: 'achievements', label: `Achievements (${unlockedAchievementCount}/${achievements.length})`, icon: Trophy },
    { id: 'history', label: 'History & Logs', icon: Activity },
  ];

  return (
    <div className="space-y-6 pb-16 page-enter" style={{ fontFamily: 'Inter, sans-serif' }}>

      {/* PINNED TOP 1: Compact 1-Row Hero Strip */}
      <section className="glass-card p-4 sm:p-5 relative overflow-hidden" style={{ background: 'linear-gradient(145deg, rgba(16,12,30,0.8), rgba(26,16,48,0.7))', borderColor: 'rgba(168,85,247,0.25)' }}>
        <div className="absolute top-0 right-0 w-64 h-64 bg-purple-600/10 rounded-full blur-[90px] pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 z-10 relative">
          {/* Avatar + Identity */}
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-2xl font-extrabold relative flex-shrink-0 shadow-[0_0_24px_rgba(168,85,247,0.3)]" style={{ background: 'linear-gradient(135deg, #a855f7, #ec4899)', color: 'var(--text-primary)' }}>
              {(profile.display_name || user?.email || 'U')[0].toUpperCase()}
              <div className="absolute -bottom-1.5 -right-1.5 bg-yellow-500 text-black text-[10px] font-black rounded-full px-1.5 py-0.5 border-2 border-slate-950">
                Lvl {levelInfo.level}
              </div>
            </div>
            <div className="min-w-0">
              <h2 className="text-xl sm:text-2xl font-black gradient-text tracking-tight truncate" style={{ fontFamily: 'Space Grotesk' }}>
                {profile.display_name || user?.email?.split('@')[0] || 'Explorer'}
              </h2>
              <p className="text-xs text-text-muted">Member since {joinDate} • {profile.xp} Total XP</p>
            </div>
          </div>

          {/* Compact XP bar */}
          <div className="flex-1 lg:max-w-xs w-full">
            <div className="flex justify-between items-center text-[11px] font-semibold mb-1">
              <span className="text-text-secondary">To Level {levelInfo.level + 1}</span>
              <span className="text-purple-400">{levelInfo.progress} / 100 XP</span>
            </div>
            <div className="w-full bg-slate-900 rounded-full h-2.5 overflow-hidden border border-border">
              <div className="bg-gradient-to-r from-purple-500 to-pink-500 h-full rounded-full transition-all duration-500" style={{ width: `${levelInfo.progress}%` }} />
            </div>
          </div>

          {/* Compact Inline Metric Badges */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-orange-500/10 border border-orange-500/30 text-orange-400">
              <Flame size={12} className="fill-orange-400" />
              {profile.streak}d
            </span>
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
              <Award size={12} />
              {unlockedBadgeCount}/{badgeCollection.length}
            </span>
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-pink-500/10 border border-pink-500/30 text-pink-400">
              <Trophy size={12} />
              {unlockedAchievementCount}/{achievements.length}
            </span>
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-500/10 border border-purple-500/30 text-purple-300">
              <Zap size={12} />
              Score {productivityScore}
            </span>
          </div>
        </div>
      </section>

      {/* PINNED TOP 2: Daily Challenges Bar */}
      <section className="glass-card p-4 sm:p-5">
        <h2 className="text-lg font-bold mb-4 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
          <Target size={18} style={{ color: '#a855f7' }} />
          Daily Challenges
          <span className="text-[10px] px-2 py-0.5 rounded-full ml-1 font-semibold tracking-wide uppercase" style={{ background: 'rgba(168,85,247,0.15)', color: '#a855f7' }}>Resets daily</span>
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {DAILY_CHALLENGES.map((challenge) => {
            const isDone = checkChallengeCompletion(challenge.id, { focusSessions, tasks, expenses });

            return (
              <div
                key={challenge.id}
                className="flex flex-col gap-3 p-4 rounded-2xl transition-all duration-300 relative group"
                style={{
                  background: isDone ? `${challenge.color}10` : 'rgba(255,255,255,0.03)',
                  border: `1px solid ${isDone ? challenge.color + '30' : 'var(--border-color)'}`,
                  opacity: isDone ? 1 : 0.85,
                }}
              >
                <div className="flex items-center justify-between">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-xl flex-shrink-0"
                    style={{ background: `${challenge.color}15` }}
                  >
                    {challenge.icon}
                  </div>
                  <div className="flex-shrink-0">
                    {!isDone ? (
                      <div className="text-[10px] px-2 py-1 rounded-md uppercase font-bold tracking-wider" style={{ background: 'var(--bg-card-hover)', color: 'var(--text-muted)' }}>
                        In Progress
                      </div>
                    ) : claimedChallenges.includes(challenge.id) ? (
                      <div className="text-[10px] px-2 py-1 rounded-md uppercase font-bold tracking-wider" style={{ background: 'rgba(16,185,129,0.15)', color: '#10b981' }}>
                        Claimed
                      </div>
                    ) : (
                      <Button
                        variant="neon"
                        onClick={() => claimChallenge(challenge.id, challenge.reward)}
                        className="px-3 py-1 text-xs"
                      >
                        Claim
                      </Button>
                    )}
                  </div>
                </div>
                <div className="flex-1 mt-1">
                  <p className="text-sm font-semibold" style={{ color: isDone ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                    {challenge.text}
                  </p>
                  <p className="text-xs mt-1 font-bold" style={{ color: challenge.color }}>+{challenge.reward} XP</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4-TAB NAVIGATION */}
      <div
        className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl border border-border bg-white/[0.02] w-fit max-w-full"
        role="tablist"
        aria-label="Achievements sections"
      >
        {achievementTabs.map((tab) => {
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
          {/* Journey Roadmap */}
          <div className="glass-card p-5 sm:p-6">
            <h2 className="text-xl font-bold mb-5 flex items-center gap-2 text-text-primary">
              <Map className="text-cyan-400" size={20} />
              Your Journey Roadmap
            </h2>
            <div className="flex flex-col md:flex-row items-center justify-between gap-6 p-4 bg-slate-950/30 rounded-2xl border border-border">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-purple-500/20 flex items-center justify-center text-lg font-bold border border-purple-500/40">
                  {levelInfo.level}
                </div>
                <div>
                  <div className="text-sm font-bold text-text-primary">Current Level: {levelInfo.level}</div>
                  <div className="text-xs text-text-muted">Title: {levelInfo.title}</div>
                </div>
              </div>

              <div className="flex-1 w-full flex flex-col gap-1.5">
                <div className="flex justify-between text-xs text-text-muted">
                  <span>Progress to Level {levelInfo.level + 1}</span>
                  <span>{levelInfo.progress}%</span>
                </div>
                <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden">
                  <div className="bg-cyan-400 h-full transition-all duration-500" style={{ width: `${levelInfo.progress}%` }} />
                </div>
                <div className="text-right text-[10px] text-text-muted">{levelInfo.xpToNext} XP needed to Level Up</div>
              </div>

              <div className="flex items-center gap-3">
                <ArrowRight className="text-purple-500 hidden md:block" />
                <div className="w-12 h-12 rounded-full bg-slate-900 flex items-center justify-center text-lg font-bold border border-border text-text-muted">
                  {levelInfo.level + 1}
                </div>
              </div>
            </div>

            {/* Upcoming Goals in Roadmap */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
              <div className="p-4 bg-background-card rounded-xl border border-border flex gap-3.5">
                <div className="text-2xl text-purple-400 font-bold">🏆</div>
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-purple-400 mb-0.5">Next Badge Goal</h4>
                  <div className="text-sm font-semibold text-text-primary">
                    {badgeCollection.find(b => !b.isUnlocked)?.name || 'All Badges Unlocked!'}
                  </div>
                  <p className="text-xs text-text-muted mt-1">
                    {badgeCollection.find(b => !b.isUnlocked)?.desc || 'Perfect Focus'}
                  </p>
                </div>
              </div>
              <div className="p-4 bg-background-card rounded-xl border border-border flex gap-3.5">
                <div className="text-2xl text-pink-400 font-bold">⭐</div>
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-pink-400 mb-0.5">Next Achievement</h4>
                  <div className="text-sm font-semibold text-text-primary">
                    {achievements.find(a => !a.isUnlocked)?.title || 'All Achievements Completed!'}
                  </div>
                  <p className="text-xs text-text-muted mt-1">
                    Progress: {achievements.find(a => !a.isUnlocked)?.progressPercent || 0}%
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Timelines Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Key Milestones Timeline (flattened rows — no nested glass-card) */}
            <div className="lg:col-span-2 glass-card p-5 sm:p-6">
              <h2 className="text-xl font-bold mb-5 flex items-center gap-2 text-text-primary">
                <Trophy className="text-yellow-500" size={20} />
                Key Milestones Timeline
              </h2>
              {keyTimelineEvents.length === 0 ? (
                <div className="text-center py-8 text-text-muted text-sm">No milestones logged yet. Keep focusing!</div>
              ) : (
                <div className="max-h-[400px] overflow-y-auto custom-scrollbar pr-2">
                  <div className="relative pl-6 border-l border-purple-500/20 space-y-5 ml-2">
                    {keyTimelineEvents.map((evt, idx) => (
                      <div key={idx} className="relative group pb-4 border-b border-border/40 last:border-b-0 last:pb-0">
                        <div className="absolute -left-[33px] top-1 w-4 h-4 rounded-full bg-slate-950 border-2 border-purple-500 flex items-center justify-center group-hover:scale-125 transition-transform">
                          <div className="w-1.5 h-1.5 rounded-full bg-purple-400" />
                        </div>
                        <div className="flex justify-between items-center mb-1">
                          <span className="text-[11px] font-bold text-purple-400 uppercase tracking-widest">{evt.type}</span>
                          <span className="text-xs text-text-muted flex items-center gap-1">
                            <Calendar size={10} />
                            {evt.date}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className="text-xl">{evt.icon}</span>
                          <div>
                            <h4 className="text-sm font-semibold text-text-primary">{evt.title}</h4>
                            <p className="text-xs text-text-muted">{evt.desc}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Important Milestones */}
            <div className="glass-card p-5 sm:p-6">
              <h2 className="text-xl font-bold mb-5 flex items-center gap-2 text-text-primary">
                <Sparkles className="text-pink-400" size={20} />
                Important Milestones
              </h2>
              <div className="space-y-3.5 max-h-[400px] overflow-y-auto custom-scrollbar pr-2">
                {MILESTONES.map((mile) => {
                  const statsObj = {
                    totalFocusSessions,
                    totalFocusMinutes,
                    completedTasks,
                    totalExpensesCount,
                    totalSavings,
                    longestStreak: Math.max(profile.streak || 0, 1),
                    daysActive,
                    totalXP: profile.xp,
                  };
                  const curVal = mile.currentValue(statsObj);
                  const isReached = curVal >= mile.targetValue;
                  const progressPct = Math.min(100, Math.floor((curVal / mile.targetValue) * 100));

                  return (
                    <div key={mile.id} className="p-3 bg-background-card rounded-xl border border-border flex items-center justify-between gap-3 hover:bg-background-card-hover transition-all">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-lg bg-slate-900 border border-border flex items-center justify-center text-lg shrink-0">
                          {mile.icon}
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold text-text-primary truncate">{mile.title}</h4>
                          <p className="text-[10px] text-text-muted mt-0.5 line-clamp-2">{mile.description}</p>
                          <div className="w-28 bg-slate-950 h-1 rounded-full mt-2 overflow-hidden">
                            <div className="bg-pink-500 h-full" style={{ width: `${progressPct}%` }} />
                          </div>
                        </div>
                      </div>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold shrink-0 ${isReached ? 'bg-green-500/10 text-green-400 border border-green-500/30' : 'bg-slate-800 text-text-muted'}`}>
                        {isReached ? 'Reached' : `${progressPct}%`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 2: BADGES ─── */}
      {activeTab === 'badges' && (
        <section role="tabpanel" aria-label="Badges" className="glass-card p-5 sm:p-6 animate-fadeIn space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-text-primary flex items-center gap-2.5">
                <Award className="text-purple-400" size={24} />
                Badge Collection
              </h2>
              <p className="text-xs text-text-muted mt-1">Tap or hover any badge to inspect unlock details.</p>
            </div>
            <div className="px-4 py-2 bg-purple-500/10 border border-purple-500/30 rounded-xl text-xs font-semibold text-purple-400 w-fit">
              Completion: {Math.floor((unlockedBadgeCount / badgeCollection.length) * 100)}%
            </div>
          </div>

          {/* Selected badge detail drawer (touch & click friendly) */}
          {selectedBadge && (
            <div className="p-4 rounded-xl bg-slate-950/60 border border-purple-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fadeIn">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className="w-12 h-12 rounded-full flex items-center justify-center text-2xl shrink-0"
                  style={{
                    background: selectedBadge.isUnlocked ? `linear-gradient(135deg, ${selectedBadge.color || '#a855f7'}, #101020)` : 'rgba(255,255,255,0.04)',
                    border: selectedBadge.isUnlocked ? `1px solid ${selectedBadge.color || '#a855f7'}` : '1px solid rgba(255,255,255,0.08)',
                  }}
                >
                  {selectedBadge.icon}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-sm font-bold text-text-primary">{selectedBadge.name}</h4>
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-300">
                      {selectedBadge.category}
                    </span>
                  </div>
                  <p className="text-xs text-text-secondary mt-0.5">{selectedBadge.desc}</p>
                  <p className="text-[11px] mt-1">
                    {selectedBadge.isUnlocked ? (
                      <span className="text-green-400 font-medium">
                        Unlocked: {selectedBadge.unlockedAt ? format(new Date(selectedBadge.unlockedAt), 'MMM d, h:mm a') : 'Legacy'}
                      </span>
                    ) : (
                      <span className="text-text-muted">Locked — Requirement: {selectedBadge.desc}</span>
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBadgeId(null)}
                className="px-3 py-1.5 rounded-lg border border-border text-xs font-semibold text-text-muted hover:text-text-primary self-end sm:self-center shrink-0"
              >
                Close
              </button>
            </div>
          )}

          {/* Badge Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
            {badgeCollection.map((badge) => {
              const isSelected = selectedBadgeId === badge.id;
              return (
                <button
                  key={badge.id}
                  type="button"
                  onClick={() => setSelectedBadgeId(isSelected ? null : badge.id)}
                  aria-pressed={isSelected}
                  className={`p-4 rounded-2xl border text-center flex flex-col items-center justify-center transition-all duration-300 relative group ${
                    badge.isUnlocked
                      ? `bg-background-card hover:border-purple-500/40 hover:-translate-y-1 ${isSelected ? 'border-purple-500/60 ring-1 ring-purple-500/40' : 'border-border'}`
                      : `bg-slate-900/40 opacity-60 hover:opacity-85 ${isSelected ? 'border-purple-500/50 opacity-90' : 'border-border'}`
                  }`}
                >
                  <div
                    className="w-14 h-14 rounded-full flex items-center justify-center text-3xl mb-3 relative shadow-inner"
                    style={{
                      background: badge.isUnlocked ? `linear-gradient(135deg, ${badge.color || '#a855f7'}, #101020)` : 'rgba(255,255,255,0.03)',
                      border: badge.isUnlocked ? `1px solid ${badge.color || '#a855f7'}` : '1px solid rgba(255,255,255,0.05)'
                    }}
                  >
                    {badge.icon}
                    {!badge.isUnlocked && <div className="absolute inset-0 bg-black/60 rounded-full flex items-center justify-center text-sm">🔒</div>}
                  </div>
                  <h4 className="text-xs font-bold text-text-primary mb-1">{badge.name}</h4>
                  <p className="text-[10px] text-text-muted leading-tight line-clamp-2">{badge.desc}</p>

                  {/* Hover Tooltip (desktop) */}
                  <div className="hidden md:block absolute z-10 bottom-full left-1/2 -translate-x-1/2 mb-2 w-48 p-3 bg-slate-950 border border-border rounded-xl opacity-0 scale-95 group-hover:opacity-100 group-hover:scale-100 transition-all pointer-events-none text-left shadow-2xl">
                    <div className="text-xs font-bold text-text-primary mb-1">{badge.name}</div>
                    <div className="text-[10px] text-text-muted mb-2">{badge.desc}</div>
                    <div className="text-[10px] border-t border-border pt-1.5 flex flex-col gap-1">
                      <span className="text-purple-400 font-semibold uppercase tracking-wider text-[9px]">{badge.category}</span>
                      {badge.isUnlocked ? (
                        <span className="text-green-400">Unlocked: {badge.unlockedAt ? format(new Date(badge.unlockedAt), 'MMM d, h:mm a') : 'Legacy'}</span>
                      ) : (
                        <span className="text-text-muted">Requirements: {badge.desc}</span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* ─── TAB 3: ACHIEVEMENTS ─── */}
      {activeTab === 'achievements' && (
        <section role="tabpanel" aria-label="Achievements" className="glass-card p-5 sm:p-6 animate-fadeIn">
          <h2 className="text-2xl font-bold mb-6 flex items-center gap-2.5">
            <Trophy className="text-yellow-400" size={24} />
            Long-Term Achievements
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {achievements.map((ach) => (
              <div key={ach.id} className="p-5 bg-background-card rounded-2xl border border-border flex flex-col justify-between gap-4 relative overflow-hidden group hover:border-yellow-500/30 transition-all duration-300">
                {ach.isUnlocked && (
                  <div className="absolute top-0 right-0 bg-yellow-500 text-black text-[9px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-bl-lg">
                    Unlocked
                  </div>
                )}
                <div className="flex gap-4">
                  <div className="w-12 h-12 rounded-xl bg-slate-900 border border-border flex items-center justify-center text-2xl flex-shrink-0">
                    {ach.icon}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-text-primary">{ach.title}</h3>
                    <p className="text-xs text-text-muted mt-1">{ach.description}</p>
                  </div>
                </div>

                <div className="space-y-2 mt-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-text-muted">Progress</span>
                    <span className="font-semibold text-text-secondary">{ach.currentVal} / {ach.targetValue}</span>
                  </div>
                  <div className="w-full bg-slate-900 h-2 rounded-full overflow-hidden p-0.5">
                    <div className="bg-yellow-500 h-full rounded-full transition-all duration-500" style={{ width: `${ach.progressPercent}%` }} />
                  </div>
                </div>

                <div className="flex justify-between items-center pt-2 border-t border-border text-xs text-text-muted">
                  <span>Reward: <strong className="text-yellow-500">+{ach.xpReward} XP</strong></span>
                  {ach.isUnlocked && ach.unlockedAt && (
                    <span className="text-[10px] text-text-muted">{format(new Date(ach.unlockedAt), 'MMM d, yyyy')}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ─── TAB 4: HISTORY & LOGS ─── */}
      {activeTab === 'history' && (
        <div role="tabpanel" aria-label="History & Logs" className="space-y-6 animate-fadeIn">
          {/* Search & Filters Bar (placed directly above the activity log it filters) */}
          <section className="glass-card p-4 flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="relative w-full md:w-80">
              <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                placeholder="Search activity log..."
                className="input-glass w-full pl-10 pr-4 py-2"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              <div className="flex items-center gap-1.5 text-xs text-text-muted mr-1">
                <Filter size={14} /> Filters:
              </div>
              <select
                className="input-glass px-3 py-1.5 text-xs text-text-secondary"
                style={{ colorScheme: 'dark' }}
                value={categoryFilter}
                onChange={(e: any) => setCategoryFilter(e.target.value)}
              >
                <option value="all">All Categories</option>
                <option value="focus">Focus</option>
                <option value="finance">Finance</option>
                <option value="tasks">Tasks</option>
                <option value="xp">XP Logs</option>
                <option value="achievements">Achievements</option>
                <option value="reports">Reports</option>
              </select>
              <select
                className="input-glass px-3 py-1.5 text-xs text-text-secondary"
                style={{ colorScheme: 'dark' }}
                value={timeFilter}
                onChange={(e: any) => setTimeFilter(e.target.value)}
              >
                <option value="all">All Time</option>
                <option value="today">Today</option>
                <option value="week">This Week</option>
                <option value="month">This Month</option>
                <option value="year">This Year</option>
              </select>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Unified Log Panel with Sub-Switcher */}
            <div className="lg:col-span-2 glass-card p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-xl font-bold flex items-center gap-2 text-text-primary">
                  <Activity className="text-cyan-400" size={20} />
                  Activity & History
                </h2>

                <div
                  className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border border-border bg-white/[0.02] w-fit"
                  role="tablist"
                  aria-label="Log views"
                >
                  {[
                    { id: 'all' as const, label: 'All Activity' },
                    { id: 'xp' as const, label: 'XP Log' },
                    { id: 'levels' as const, label: 'Level History' },
                  ].map((lt) => (
                    <button
                      key={lt.id}
                      type="button"
                      role="tab"
                      aria-selected={activeLogTab === lt.id}
                      onClick={() => setActiveLogTab(lt.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        activeLogTab === lt.id
                          ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/35'
                          : 'text-text-muted hover:text-text-primary border border-transparent'
                      }`}
                    >
                      {lt.label}
                    </button>
                  ))}
                </div>
              </div>

              {activeLogTab === 'all' && (
                filteredEvents.length === 0 ? (
                  <div className="text-center py-8 text-text-muted text-sm">No activity events found matching criteria.</div>
                ) : (
                  <div className="space-y-3 max-h-[460px] overflow-y-auto custom-scrollbar pr-2">
                    {filteredEvents.slice(0, 30).map((e) => (
                      <div key={e.id} className="p-3 bg-background-card rounded-xl border border-border flex gap-3 hover:bg-background-card-hover transition-all text-xs">
                        <div className="text-lg">
                          {e.category === 'focus' ? '🧠' : e.category === 'finance' ? '💰' : e.category === 'tasks' ? '✅' : '⚡'}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between items-start mb-0.5">
                            <span className="font-semibold uppercase text-[10px] tracking-wider text-purple-400">{e.category}</span>
                            <span className="text-[9px] text-text-muted">{format(new Date(e.timestamp), 'h:mm a')}</span>
                          </div>
                          <p className="text-xs text-text-secondary">{e.metadata.description || e.type.replace(/_/g, ' ')}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              )}

              {activeLogTab === 'xp' && (
                xpEvents.length === 0 ? (
                  <div className="text-center py-8 text-text-muted text-sm">No XP earned logs yet.</div>
                ) : (
                  <div className="space-y-3 max-h-[460px] overflow-y-auto custom-scrollbar pr-2">
                    {xpEvents.slice(0, 15).map((e) => (
                      <div key={e.id} className="p-3 bg-background-card rounded-xl border border-border flex items-center justify-between text-xs hover:bg-background-card-hover transition-all">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-semibold text-text-primary">
                            {e.metadata?.description || XP_EVENT_MAP[e.type] || e.type.replace(/_/g, ' ')}
                          </span>
                          <span className="text-[10px] text-text-muted">
                            {format(new Date(e.timestamp), 'MMM d, h:mm a')}
                          </span>
                        </div>
                        <span className="font-extrabold text-purple-400">
                          +{e.metadata?.xp_earned || e.metadata?.xpEarned || e.metadata?.amount || 10} XP
                        </span>
                      </div>
                    ))}
                  </div>
                )
              )}

              {activeLogTab === 'levels' && (
                levelHistory.length === 0 ? (
                  <div className="text-center py-8 text-text-muted text-sm">Unlock Level up events to populate!</div>
                ) : (
                  <div className="space-y-3 max-h-[460px] overflow-y-auto custom-scrollbar pr-2">
                    {levelHistory.map((e, idx) => (
                      <div key={e.id || idx} className="p-3 bg-slate-900/40 rounded-xl border border-border relative overflow-hidden">
                        <div className="flex justify-between items-center mb-1">
                          <span className="text-xs font-bold text-yellow-500 uppercase">Level {e.metadata.level || 2}</span>
                          <span className="text-[9px] text-text-muted">{format(new Date(e.timestamp), 'MMM d, yyyy')}</span>
                        </div>
                        <p className="text-xs text-text-secondary">Reached Level {e.metadata.level || 2}</p>
                        <p className="text-[10px] text-text-muted mt-1">Crossed {(e.metadata.level || 2) * 100 - 100} XP milestones.</p>
                      </div>
                    ))}
                  </div>
                )
              )}
            </div>

            {/* Statistics Overview */}
            <div className="glass-card p-5 sm:p-6">
              <h2 className="text-xl font-bold mb-5 flex items-center gap-2 text-text-primary">
                <Star className="text-yellow-500" size={20} />
                Statistics Overview
              </h2>
              <div className="space-y-3">
                <div className="flex justify-between items-center py-2 border-b border-border">
                  <span className="text-xs text-text-muted">Total XP Accumulated</span>
                  <span className="text-xs font-bold text-text-primary">{profile.xp} XP</span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-border">
                  <span className="text-xs text-text-muted">Badges Unlocked</span>
                  <span className="text-xs font-bold text-text-primary">{unlockedBadgeCount} / {badgeCollection.length}</span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-border">
                  <span className="text-xs text-text-muted">Achievements Completed</span>
                  <span className="text-xs font-bold text-text-primary">{unlockedAchievementCount} / {achievements.length}</span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-border">
                  <span className="text-xs text-text-muted">Total Focus Time</span>
                  <span className="text-xs font-bold text-text-primary">{totalFocusHours} Hours</span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-border">
                  <span className="text-xs text-text-muted">Completed Tasks</span>
                  <span className="text-xs font-bold text-text-primary">{completedTasks}</span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-border">
                  <span className="text-xs text-text-muted">Expenses Logged</span>
                  <span className="text-xs font-bold text-text-primary">{totalExpensesCount}</span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-border">
                  <span className="text-xs text-text-muted">Current / Longest Streak</span>
                  <span className="text-xs font-bold text-text-primary">{profile.streak} / {Math.max(profile.streak, 1)} Days</span>
                </div>
                <div className="flex justify-between items-center py-2">
                  <span className="text-xs text-text-muted">Active Member</span>
                  <span className="text-xs font-bold text-text-primary">{daysActive} Days</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
