'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Flame, BookOpen, Calendar, ArrowRight, CheckCircle,
  Brain, Plus, Play, Sparkles, Target, Zap, Activity, Code, Quote
} from 'lucide-react';
import {
  getDecks, getActiveSchedule, getProgressStats, saveSchedule,
  StudySchedule, Deck, ProgressStats
} from '@/lib/storage';

interface DashboardProps {
  setActiveTab: (tab: 'dashboard' | 'planner' | 'flashcards') => void;
  setSelectedDeckId?: (id: string) => void;
  openDevModal?: () => void;
}

const QUOTES = [
  { text: "The secret of getting ahead is getting started.", author: "Mark Twain" },
  { text: "Learning is not attained by chance; it must be sought with ardor and attended with diligence.", author: "Abigail Adams" },
  { text: "Education is not the filling of a pail, but the lighting of a fire.", author: "W.B. Yeats" },
  { text: "An investment in knowledge pays the best interest.", author: "Benjamin Franklin" },
  { text: "The more that you read, the more things you will know.", author: "Dr. Seuss" },
  { text: "Success is the sum of small efforts, repeated day in and day out.", author: "Robert Collier" },
  { text: "Genius is one percent inspiration, ninety-nine percent perspiration.", author: "Thomas Edison" },
  { text: "The beautiful thing about learning is that no one can take it away from you.", author: "B.B. King" },
  { text: "Spaced repetition is the most powerful tool for remembering anything.", author: "Piotr Woźniak" },
  { text: "Consistency is the hallmark of the unimaginative.", author: "Oscar Wilde" },
];

// --- Heatmap Component ---
function StudyHeatmap({ dailyLog }: { dailyLog: Record<string, number> }) {
  const weeks = useMemo(() => {
    const cells: { date: string; count: number }[][] = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    // We show 15 weeks (105 days) of data, aligned to Sunday
    const startDay = new Date(today);
    startDay.setDate(today.getDate() - 104);
    // Move back to Sunday
    const dow = startDay.getDay();
    if (dow !== 0) startDay.setDate(startDay.getDate() - dow);

    const current = new Date(startDay);
    while (current <= today) {
      const week: { date: string; count: number }[] = [];
      for (let d = 0; d < 7; d++) {
        if (current <= today) {
          const key = current.toISOString().split('T')[0];
          week.push({ date: key, count: dailyLog[key] || 0 });
        }
        current.setDate(current.getDate() + 1);
      }
      if (week.length > 0) cells.push(week);
    }
    return cells;
  }, [dailyLog]);

  const getLevel = (count: number) => {
    if (count === 0) return 'heatmap-empty';
    if (count < 5)  return 'heatmap-level-1';
    if (count < 10) return 'heatmap-level-2';
    if (count < 20) return 'heatmap-level-3';
    return 'heatmap-level-4';
  };

  const totalDays = Object.keys(dailyLog).length;
  const totalCards = Object.values(dailyLog).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs font-extrabold text-slate-300 uppercase tracking-wider">Study Activity</span>
          <span className="badge-violet">{totalDays} active days</span>
        </div>
        <span className="text-[10px] text-slate-500 font-bold">{totalCards} total cards reviewed</span>
      </div>

      {/* Calendar Grid */}
      <div className="overflow-x-auto">
        <div className="flex gap-1 min-w-max">
          {weeks.map((week, wi) => (
            <div key={wi} className="flex flex-col gap-1">
              {week.map((cell) => (
                <div
                  key={cell.date}
                  className={`heatmap-cell tooltip-container ${getLevel(cell.count)}`}
                  title={`${cell.date}: ${cell.count} cards`}
                >
                  <span className="tooltip-text">{cell.date}<br />{cell.count} cards</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-2">
        <span className="text-[9px] text-slate-500 font-bold uppercase">Less</span>
        {['heatmap-empty','heatmap-level-1','heatmap-level-2','heatmap-level-3','heatmap-level-4'].map(cls => (
          <div key={cls} className={`heatmap-cell ${cls}`} style={{ flexShrink: 0 }} />
        ))}
        <span className="text-[9px] text-slate-500 font-bold uppercase">More</span>
      </div>
    </div>
  );
}

// --- Deck Donut Chart Component ---
function DeckDonut({ deck }: { deck: Deck }) {
  const now = new Date();
  const total = deck.cards.length;
  const due = deck.cards.filter(c => new Date(c.dueDate) <= now).length;
  const mastered = deck.cards.filter(c => c.repetitions >= 3 && new Date(c.dueDate) > now).length;
  const learning = total - due - mastered;

  if (total === 0) return null;

  const masteredPct = mastered / total;
  const learningPct = learning / total;
  const duePct     = due / total;

  // SVG circle: circumference ≈ 100 for viewBox convenience
  const r = 14;
  const circ = 2 * Math.PI * r; // ≈ 87.96

  const masteredArc = masteredPct * circ;
  const learningArc = learningPct * circ;
  const dueArc      = duePct * circ;

  return (
    <div className="flex items-center gap-2 shrink-0">
      <svg viewBox="0 0 36 36" width="32" height="32" className="-rotate-90">
        {/* Track */}
        <circle cx="18" cy="18" r={r} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="4" />
        {/* Mastered — emerald */}
        <circle
          cx="18" cy="18" r={r} fill="none"
          stroke="#10b981" strokeWidth="4" strokeLinecap="butt"
          strokeDasharray={`${masteredArc} ${circ}`}
          strokeDashoffset={0}
        />
        {/* Learning — violet */}
        <circle
          cx="18" cy="18" r={r} fill="none"
          stroke="#7c3aed" strokeWidth="4" strokeLinecap="butt"
          strokeDasharray={`${learningArc} ${circ}`}
          strokeDashoffset={-masteredArc}
        />
        {/* Due — amber */}
        <circle
          cx="18" cy="18" r={r} fill="none"
          stroke="#f59e0b" strokeWidth="4" strokeLinecap="butt"
          strokeDasharray={`${dueArc} ${circ}`}
          strokeDashoffset={-(masteredArc + learningArc)}
        />
      </svg>
      <div className="text-[9px] space-y-0.5">
        <div className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" /><span className="text-slate-400 font-semibold">{mastered} mastered</span></div>
        <div className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" /><span className="text-slate-400 font-semibold">{due} due</span></div>
      </div>
    </div>
  );
}

export default function Dashboard({ setActiveTab, setSelectedDeckId, openDevModal }: DashboardProps) {
  const [stats, setStats] = useState<ProgressStats | null>(() => getProgressStats());
  const [decks, setDecks] = useState<Deck[]>(() => getDecks());
  const [activePlan, setActivePlan] = useState<StudySchedule | null>(() => getActiveSchedule());
  const [todaySession, setTodaySession] = useState<{ dayId: string; topics: string[]; duration: number; completed: boolean } | null>(() => {
    const plan = getActiveSchedule();
    if (!plan) return null;
    let foundToday = false;
    for (const week of plan.weeks) {
      for (const day of week.days) {
        const dayId = `${week.week}-${day.day}`;
        const isCompleted = plan.completedDays.includes(dayId);
        if (!isCompleted && !foundToday) {
          foundToday = true;
          return { dayId, topics: day.topics, duration: day.durationMin, completed: false };
        }
      }
    }
    if (!foundToday && plan.weeks.length > 0) {
      const lastWeek = plan.weeks[plan.weeks.length - 1];
      const lastDay = lastWeek.days[lastWeek.days.length - 1];
      return { dayId: `${lastWeek.week}-${lastDay.day}`, topics: lastDay.topics, duration: lastDay.durationMin, completed: true };
    }
    return null;
  });

  const todayQuote = useMemo(() => {
    const idx = new Date().getDate() % QUOTES.length;
    return QUOTES[idx];
  }, []);

  const handleCompleteToday = () => {
    if (!activePlan || !todaySession) return;
    const completedDays = [...activePlan.completedDays];
    if (!completedDays.includes(todaySession.dayId)) completedDays.push(todaySession.dayId);
    const totalDays = activePlan.weeks.reduce((acc, w) => acc + w.days.length, 0);
    const progress = Math.round((completedDays.length / totalDays) * 100);
    const updatedPlan: StudySchedule = { ...activePlan, completedDays, progress };
    saveSchedule(updatedPlan);
    setActivePlan(updatedPlan);
    setTodaySession(prev => prev ? { ...prev, completed: true } : null);
  };

  const getDueCardsCount = () => {
    const now = new Date();
    return decks.reduce((total, deck) => {
      return total + deck.cards.filter(card => new Date(card.dueDate) <= now).length;
    }, 0);
  };

  const dueCount = getDueCardsCount();
  const totalCards = decks.reduce((acc, d) => acc + d.cards.length, 0);
  const retentionScore = stats?.totalReviewed ? Math.min(98, 70 + Math.floor(stats.totalReviewed / 3)) : 85;

  const statItems = [
    {
      icon: <Flame className="w-5 h-5" />,
      value: `${stats?.streak || 0}`,
      label: 'Day Streak',
      unit: 'days',
      bg: 'bg-violet-950/40 border-violet-500/25',
      iconBg: 'bg-violet-500/15 border-violet-500/25',
      iconColor: 'text-violet-400',
      valueColor: 'text-violet-300',
      glow: '0 0 20px rgba(124,58,237,0.15)',
    },
    {
      icon: <BookOpen className="w-5 h-5" />,
      value: `${totalCards}`,
      label: 'Active Cards',
      unit: 'total',
      bg: 'bg-cyan-950/40 border-cyan-500/25',
      iconBg: 'bg-cyan-500/15 border-cyan-500/25',
      iconColor: 'text-cyan-400',
      valueColor: 'text-cyan-300',
      glow: '0 0 20px rgba(6,182,212,0.12)',
    },
    {
      icon: <Brain className="w-5 h-5" />,
      value: `${stats?.totalReviewed || 0}`,
      label: 'Reviews Done',
      unit: 'total',
      bg: 'bg-violet-950/30 border-violet-500/20',
      iconBg: 'bg-violet-500/10 border-violet-500/20',
      iconColor: 'text-violet-300',
      valueColor: 'text-violet-200',
      glow: '0 0 20px rgba(124,58,237,0.10)',
    },
    {
      icon: <Target className="w-5 h-5" />,
      value: `${decks.length}`,
      label: 'Decks Created',
      unit: 'decks',
      bg: 'bg-emerald-950/40 border-emerald-500/25',
      iconBg: 'bg-emerald-500/15 border-emerald-500/25',
      iconColor: 'text-emerald-400',
      valueColor: 'text-emerald-300',
      glow: '0 0 20px rgba(16,185,129,0.12)',
    },
  ];

  return (
    <div className="space-y-7 animate-fade-up text-slate-100">

      {/* ── Hero Banner ──────────────────────────────── */}
      <div
        className="relative overflow-hidden rounded-3xl border border-white/10"
        style={{ background: 'linear-gradient(135deg, #0a0c18 0%, #0f1228 40%, #0b0e1e 100%)' }}
      >
        {/* Grid overlay */}
        <div className="absolute inset-0 tech-grid-pattern opacity-30 pointer-events-none" />

        {/* Orbs */}
        <div className="absolute -top-20 -right-20 w-80 h-80 rounded-full bg-violet-600/10 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-10 -left-10 w-60 h-60 rounded-full bg-cyan-500/8 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row gap-8 p-7 md:p-10">
          {/* Left: Welcome text */}
          <div className="flex-1 space-y-5">
            <div className="inline-flex items-center gap-2 badge-violet px-3.5 py-1.5 rounded-full">
              <Activity className="w-3 h-3 animate-pulse" />
              <span className="text-[10px] tracking-widest uppercase font-black">AI Active Recall Engine</span>
            </div>

            <div>
              <h1 className="text-3xl md:text-4xl font-black tracking-tight leading-tight" style={{ fontFamily: 'var(--font-outfit)' }}>
                Welcome back,{' '}
                <span className="text-gradient-violet-cyan">Scholar!</span>{' '}⚡
              </h1>
              <p className="text-slate-400 text-sm leading-relaxed mt-2 max-w-md">
                Your personalized active recall system is synchronized. SM-2 spaced repetition indexes are ready for peak retention.
              </p>
            </div>

            {/* Quote of the Day */}
            <div className="bg-violet-950/30 border border-violet-500/20 rounded-2xl p-4 max-w-md">
              <div className="flex items-start gap-2">
                <Quote className="w-3.5 h-3.5 text-violet-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs text-slate-300 font-medium italic leading-relaxed">&ldquo;{todayQuote.text}&rdquo;</p>
                  <p className="text-[10px] text-violet-400 font-bold mt-1 tracking-wide">— {todayQuote.author}</p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => setActiveTab('flashcards')}
                className="flex items-center gap-2 glow-button px-5 py-2.5 rounded-xl text-xs font-extrabold shadow-lg"
              >
                <BookOpen className="w-4 h-4" /> Study Flashcards
              </button>
              <button
                onClick={() => setActiveTab('planner')}
                className="flex items-center gap-2 bg-white/8 backdrop-blur-md border border-cyan-500/30 hover:border-cyan-400/50 text-cyan-300 px-5 py-2.5 rounded-xl text-xs font-extrabold hover:bg-cyan-950/40 transition-all"
              >
                <Calendar className="w-4 h-4 text-cyan-400" /> Open AI Planner
              </button>
            </div>
          </div>

          {/* Right: Retention Gauge */}
          <div className="flex flex-col sm:flex-row lg:flex-col items-center gap-5 bg-[#0a0d1a]/80 backdrop-blur-2xl border border-violet-500/25 rounded-3xl p-5 shadow-2xl shrink-0 self-start hover:border-violet-400/40 transition-all">
            <div className="relative flex items-center justify-center w-24 h-24">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                <path className="text-slate-800" strokeWidth="3" stroke="currentColor" fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
                <path
                  strokeDasharray={`${retentionScore}, 100`}
                  strokeWidth="3" strokeLinecap="round" fill="none"
                  stroke="url(#retentionGrad)"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  style={{ filter: 'drop-shadow(0 0 6px rgba(124, 58, 237, 0.8))' }}
                />
                <defs>
                  <linearGradient id="retentionGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#7c3aed" />
                    <stop offset="100%" stopColor="#06b6d4" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute text-center">
                <span className="text-xl font-black text-white block leading-none" style={{ fontFamily: 'var(--font-outfit)' }}>{retentionScore}%</span>
                <span className="text-[8px] font-extrabold uppercase text-violet-300 tracking-wider">Memory</span>
              </div>
            </div>

            <div className="space-y-2 text-center lg:text-left min-w-[140px]">
              <div className="flex items-center gap-1.5 text-violet-300 text-xs font-bold justify-center lg:justify-start">
                <Zap className="w-4 h-4 text-cyan-400" />
                <span>Recall Mastery</span>
              </div>
              <p className="text-[11px] text-slate-400 font-medium leading-snug">
                SM-2 Scheduler: <span className="text-emerald-400 font-bold">Optimal</span>
              </p>
              {dueCount > 0 ? (
                <button
                  onClick={() => setActiveTab('flashcards')}
                  className="w-full mt-1 flex items-center justify-center gap-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition-all hover:scale-105 shadow-md shadow-amber-500/30"
                >
                  {dueCount} Due <ArrowRight className="w-3 h-3" />
                </button>
              ) : (
                <span className="inline-block text-[10px] text-emerald-300 font-extrabold bg-emerald-950/60 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
                  All up to date ✓
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Stats Grid ──────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 stagger-children">
        {statItems.map((item, idx) => (
          <div
            key={idx}
            className={`glowing-card p-5 flex flex-col gap-3 border ${item.bg} animate-fade-up`}
            style={{ animationDelay: `${idx * 70}ms`, boxShadow: item.glow }}
          >
            <div className={`p-2.5 rounded-xl border w-fit ${item.iconBg} ${item.iconColor}`}>
              {item.icon}
            </div>
            <div>
              <span className={`block text-2xl md:text-3xl font-black tracking-tight ${item.valueColor}`}
                style={{ fontFamily: 'var(--font-outfit)' }}
              >{item.value}</span>
              <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mt-0.5 block">{item.label}</span>
            </div>
          </div>
        ))}
      </div>

      {/* ── Main 3-column grid ──────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* Left 2/3: Active Plan + Heatmap */}
        <div className="lg:col-span-2 space-y-5">

          {/* Active Study Plan */}
          <div className="glowing-card p-5 md:p-6 space-y-5 border border-white/8">
            <div className="flex items-center justify-between border-b border-white/8 pb-4">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2.5" style={{ fontFamily: 'var(--font-outfit)' }}>
                <div className="p-1.5 rounded-lg bg-violet-500/12 border border-violet-500/25 text-violet-400">
                  <Calendar className="w-4 h-4" />
                </div>
                Active Study Plan
              </h3>
              {activePlan && (
                <span className="badge-violet">{activePlan.progress}% complete</span>
              )}
            </div>

            {activePlan ? (
              <div className="space-y-4">
                {/* Plan summary */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0f1426]/70 border border-white/8 p-4 rounded-2xl">
                  <div>
                    <h4 className="font-extrabold text-white text-sm">{activePlan.subject}</h4>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      Level: <span className="text-violet-400 font-bold capitalize">{activePlan.difficulty}</span> · {activePlan.durationWeeks} weeks
                    </p>
                  </div>
                  <div className="w-full sm:w-52 space-y-1.5">
                    <div className="flex justify-between text-[10px] text-slate-500 font-bold uppercase">
                      <span>Progress</span>
                      <span className="text-violet-300 font-extrabold">{activePlan.progress}%</span>
                    </div>
                    <div className="progress-bar-track">
                      <div className="progress-bar-fill" style={{ width: `${activePlan.progress}%` }} />
                    </div>
                  </div>
                </div>

                {todaySession ? (
                  <div className="border border-violet-500/25 bg-violet-950/15 p-5 rounded-2xl space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="badge-violet px-3.5 py-1.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider">
                        🗓️ Today&apos;s Focus Block
                      </span>
                      <span className="text-xs text-slate-500 font-semibold">{todaySession.duration} min session</span>
                    </div>
                    <div>
                      <h5 className="font-bold text-slate-500 text-[10px] uppercase tracking-wider mb-2">Subtopics</h5>
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {todaySession.topics.map((t, i) => (
                          <li key={i} className="flex items-center gap-2 text-xs text-slate-300 font-medium bg-[#0f1426] p-2.5 rounded-xl border border-white/6">
                            <span className="w-1.5 h-1.5 rounded-full bg-violet-500 shrink-0 shadow-[0_0_6px_rgba(124,58,237,0.8)]"></span>
                            {t}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/6">
                      {todaySession.completed ? (
                        <div className="flex items-center gap-2 text-emerald-400 text-xs font-extrabold">
                          <CheckCircle className="w-4 h-4" />
                          <span>Completed for today!</span>
                        </div>
                      ) : (
                        <button
                          onClick={handleCompleteToday}
                          className="flex items-center gap-2 bg-violet-600 hover:bg-violet-700 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-md shadow-violet-500/20 transition-all active:scale-95"
                        >
                          <CheckCircle className="w-4 h-4" />
                          Mark Session Complete
                        </button>
                      )}
                      <button
                        onClick={() => setActiveTab('planner')}
                        className="text-xs text-violet-400 hover:text-violet-300 flex items-center gap-1 font-bold transition-colors"
                      >
                        Open Full Planner <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-6 text-slate-500 text-sm font-semibold">All sessions completed! 🎉</div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-10 text-center space-y-4">
                <div className="w-20 h-20 bg-violet-950/30 border border-violet-500/25 rounded-3xl flex items-center justify-center float-anim">
                  <Calendar className="w-9 h-9 text-violet-400" />
                </div>
                <div>
                  <h4 className="font-extrabold text-white text-sm" style={{ fontFamily: 'var(--font-outfit)' }}>No Active Study Plan</h4>
                  <p className="text-xs text-slate-500 max-w-sm mt-1 mx-auto font-medium">
                    Create a personalized AI study schedule to structure your daily goals.
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab('planner')}
                  className="glow-button flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold rounded-xl"
                >
                  <Plus className="w-4 h-4" /> Generate AI Plan
                </button>
              </div>
            )}
          </div>

          {/* Study Heatmap */}
          <div className="glowing-card p-5 md:p-6 border border-white/8">
            <StudyHeatmap dailyLog={stats?.dailyStudyLog || {}} />
          </div>

          {/* Developer Spotlight */}
          <div className="glowing-card p-5 border border-violet-500/20 bg-gradient-to-r from-violet-950/25 via-[#0d1120] to-violet-950/20 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4 text-center sm:text-left">
              <img src="/developer_avatar.png" alt="Jai Prakash Patel"
                className="w-12 h-12 rounded-full object-cover border-2 border-violet-400 shadow-[0_0_12px_rgba(124,58,237,0.4)] shrink-0" />
              <div>
                <span className="text-[9px] font-extrabold uppercase tracking-widest text-violet-400">Developer Spotlight</span>
                <h4 className="font-extrabold text-white text-sm" style={{ fontFamily: 'var(--font-outfit)' }}>Jai Prakash Patel</h4>
                <p className="text-xs text-slate-500 font-medium">Lead Developer & Creator</p>
              </div>
            </div>
            <button
              onClick={openDevModal}
              className="flex items-center gap-2 px-4 py-2 border border-violet-500/30 bg-violet-950/50 hover:bg-violet-900/60 text-violet-300 text-xs font-bold rounded-xl transition-all shrink-0 hover:scale-105"
            >
              <Code className="w-4 h-4 text-violet-400" /> View Profile
            </button>
          </div>
        </div>

        {/* Right 1/3: Flashcard Decks with Donut Charts */}
        <div>
          <div className="glowing-card p-5 flex flex-col gap-4 border border-white/8 h-full">
            <div className="flex items-center justify-between border-b border-white/8 pb-4">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2.5" style={{ fontFamily: 'var(--font-outfit)' }}>
                <div className="p-1.5 rounded-lg bg-cyan-500/12 border border-cyan-500/25 text-cyan-400">
                  <BookOpen className="w-4 h-4" />
                </div>
                Flashcard Decks
              </h3>
              <span className="badge-cyan">{decks.length} DECKS</span>
            </div>

            {decks.length > 0 ? (
              <div className="space-y-2.5 flex-1 max-h-[360px] overflow-y-auto pr-0.5">
                {decks.map((deck, deckIdx) => {
                  const due = deck.cards.filter(c => new Date(c.dueDate) <= new Date()).length;
                  const colorPairs = [
                    { ring: 'border-violet-500/30', dot: 'bg-violet-500' },
                    { ring: 'border-emerald-500/30', dot: 'bg-emerald-500' },
                    { ring: 'border-cyan-500/30', dot: 'bg-cyan-500' },
                    { ring: 'border-amber-500/30', dot: 'bg-amber-500' },
                  ];
                  const cp = colorPairs[deckIdx % colorPairs.length];
                  return (
                    <div
                      key={deck.id}
                      onClick={() => {
                        if (setSelectedDeckId) setSelectedDeckId(deck.id);
                        setActiveTab('flashcards');
                      }}
                      className={`group flex items-center gap-3 p-3.5 bg-[#0f1426]/60 border ${cp.ring} hover:border-violet-400/40 hover:bg-[#141832]/80 rounded-2xl cursor-pointer transition-all duration-200`}
                    >
                      <div className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 font-extrabold text-xs ${cp.ring} text-slate-300`}>
                        {deck.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="font-bold text-white text-xs group-hover:text-violet-300 transition-colors truncate">{deck.name}</h4>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-[10px] text-slate-500 font-semibold">{deck.cards.length} cards</span>
                          {due > 0 && <span className="badge-amber text-[9px] px-1.5 py-0.5">{due} due</span>}
                        </div>
                      </div>
                      <DeckDonut deck={deck} />
                      <div className="p-1.5 rounded-lg bg-violet-500/8 border border-violet-500/20 group-hover:bg-violet-500/15 text-violet-400 transition-all shrink-0">
                        <Play className="w-3 h-3 fill-current" />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8 space-y-3">
                <div className="w-14 h-14 bg-violet-950/25 border border-violet-500/20 rounded-2xl flex items-center justify-center">
                  <BookOpen className="w-6 h-6 text-violet-400" />
                </div>
                <p className="text-xs text-slate-500 font-medium">No decks yet. Generate cards to start studying.</p>
              </div>
            )}

            <button
              onClick={() => setActiveTab('flashcards')}
              className="w-full flex items-center justify-center gap-2 py-2.5 border border-violet-500/25 bg-violet-950/30 hover:bg-violet-900/40 text-violet-300 text-xs font-bold rounded-2xl transition-all hover:-translate-y-0.5 hover:shadow-md hover:shadow-violet-500/10"
            >
              <Sparkles className="w-4 h-4 text-violet-400" /> Synthesize New Deck
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
