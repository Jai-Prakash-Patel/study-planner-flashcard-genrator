'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Search, Bell, Sun, Moon, Menu, Plus, Play, Pause, RotateCcw, Settings2,
  ChevronLeft, ChevronRight, CheckCircle, Circle, MoreVertical,
  Zap, Flame, Target, BookOpen, Clock, Calendar, Star, TrendingUp,
  BarChart2, Brain, Award, Layers, ChevronRight as ArrowRight
} from 'lucide-react';
import {
  getDecks, getActiveSchedule, getProgressStats, saveSchedule, recordReviewSession,
  getClerkUserDisplayName, getUserSettings, saveUserSettings,
  StudySchedule, Deck, ProgressStats
} from '@/lib/storage';
import { SignInButton, SignUpButton, Show, UserButton, useUser } from '@clerk/nextjs';

interface DashboardProps {
  setActiveTab: (tab: string) => void;
  setSelectedDeckId?: (id: string) => void;
  openDevModal?: () => void;
  sidebarCollapsed?: boolean;
  toggleSidebar?: () => void;
}

// ── Motivational Quotes ─────────────────────────────────
const QUOTES = [
  "Discipline today creates freedom tomorrow.",
  "Small steps every day lead to big results.",
  "Consistency is the key to mastery.",
  "Your future self will thank you for studying today.",
  "The more you learn, the more you earn.",
  "Study hard, dream big, achieve more.",
];

// ── Subject colors/icons ────────────────────────────────
const SUBJECT_META: Record<string, { color: string; bg: string; icon: string; progress: number; tasks: number; cards: number }> = {
  'Data Structures': { color: '#ef4444', bg: '#fef2f2', icon: '🏗️', progress: 60, tasks: 15, cards: 45 },
  'Machine Learning': { color: '#3b82f6', bg: '#eff6ff', icon: '🤖', progress: 45, tasks: 10, cards: 62 },
  'DBMS': { color: '#10b981', bg: '#f0fdf4', icon: '🗄️', progress: 30, tasks: 10, cards: 35 },
  'Operating System': { color: '#f59e0b', bg: '#fffbeb', icon: '⚙️', progress: 75, tasks: 8, cards: 28 },
  'Computer Networks': { color: '#8b5cf6', bg: '#f5f3ff', icon: '🌐', progress: 40, tasks: 6, cards: 20 },
  'Aptitude': { color: '#ec4899', bg: '#fdf2f8', icon: '📊', progress: 55, tasks: 5, cards: 18 },
};

function getSubjectMeta(name: string) {
  // Try direct match first
  if (SUBJECT_META[name]) return SUBJECT_META[name];
  // Try partial match
  const key = Object.keys(SUBJECT_META).find(k => name.toLowerCase().includes(k.toLowerCase()));
  if (key) return SUBJECT_META[key];
  // Default
  return { color: '#6366f1', bg: '#eef2ff', icon: '📚', progress: 50, tasks: 5, cards: 10 };
}

// ── Color palette for deck cards ────────────────────────
const DECK_COLORS = [
  { color: '#ef4444', bg: '#fef2f2', light: '#fca5a5' },
  { color: '#3b82f6', bg: '#eff6ff', light: '#93c5fd' },
  { color: '#10b981', bg: '#f0fdf4', light: '#6ee7b7' },
  { color: '#f59e0b', bg: '#fffbeb', light: '#fcd34d' },
  { color: '#8b5cf6', bg: '#f5f3ff', light: '#c4b5fd' },
  { color: '#ec4899', bg: '#fdf2f8', light: '#f9a8d4' },
];

// ── Pomodoro Timer ───────────────────────────────────────
function PomodoroTimer() {
  const MODES = [
    { label: 'Pomodoro', mins: 25 },
    { label: 'Short Break', mins: 5 },
    { label: 'Long Break', mins: 15 },
  ];
  const [modeIdx, setModeIdx] = useState(0);
  const [seconds, setSeconds] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const total = MODES[modeIdx].mins * 60;
  const progress = ((total - seconds) / total) * 100;
  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');

  useEffect(() => {
    if (running) {
      intervalRef.current = setInterval(() => {
        setSeconds(s => {
          if (s <= 1) {
            setRunning(false);
            clearInterval(intervalRef.current!);
            return 0;
          }
          return s - 1;
        });
      }, 1000);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [running]);

  const reset = () => {
    setRunning(false);
    setSeconds(MODES[modeIdx].mins * 60);
  };

  const changeMode = (idx: number) => {
    setModeIdx(idx);
    setRunning(false);
    setSeconds(MODES[idx].mins * 60);
  };

  // SVG circle
  const r = 48;
  const circ = 2 * Math.PI * r;
  const dash = (progress / 100) * circ;

  return (
    <div id="pomodoro-timer" className="sm-card p-5 space-y-4 transition-all duration-300">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="sm-card-title flex items-center gap-2">
          <Timer className="w-4 h-4 text-indigo-500" />
          Focus Timer
        </h3>
        <select
          value={modeIdx}
          onChange={e => changeMode(Number(e.target.value))}
          className="text-xs font-semibold text-indigo-600 bg-indigo-50 border border-indigo-200 rounded-lg px-2 py-1 cursor-pointer focus:outline-none"
        >
          {MODES.map((m, i) => <option key={i} value={i}>{m.label}</option>)}
        </select>
      </div>

      {/* Circle */}
      <div className="flex flex-col items-center gap-4">
        <div className="relative w-36 h-36">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
            {/* Background track */}
            <circle cx="60" cy="60" r={r} fill="none" stroke="#e0e7ff" strokeWidth="7" />
            {/* Progress arc */}
            <circle
              cx="60" cy="60" r={r} fill="none"
              stroke="url(#timerGrad)" strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={`${dash} ${circ}`}
              style={{ transition: 'stroke-dasharray 0.5s ease', filter: 'drop-shadow(0 0 6px rgba(99,102,241,0.5))' }}
            />
            <defs>
              <linearGradient id="timerGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#818cf8" />
                <stop offset="100%" stopColor="#3b82f6" />
              </linearGradient>
            </defs>
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-4xl font-black tabular-nums" style={{ fontFamily: 'var(--font-outfit)', color: '#1e293b' }}>
              {mins}:{secs}
            </span>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">
              {running ? 'Focus Time' : MODES[modeIdx].label}
            </span>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-3">
          <button
            onClick={reset}
            className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            onClick={() => setRunning(r => !r)}
            className="w-12 h-12 rounded-full flex items-center justify-center text-white shadow-lg transition-all hover:scale-105 active:scale-95"
            style={{ background: 'linear-gradient(135deg, #6366f1, #3b82f6)', boxShadow: '0 4px 20px rgba(99,102,241,0.4)' }}
          >
            {running ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
          </button>
          <button className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 transition-colors">
            <Settings2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Flashcard of the Day ────────────────────────────────
function FlashcardOfDay({ decks, onStatsUpdate }: { decks: Deck[]; onStatsUpdate?: () => void }) {
  const [cardIdx, setCardIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState<string | null>(null);

  const allCards = useMemo(() => {
    const cards: Array<{ q: string; a: string; deck: string }> = [];
    decks.forEach(d => d.cards.forEach(c => cards.push({ q: c.question, a: c.answer, deck: d.name })));
    return cards;
  }, [decks]);

  const total = allCards.length;
  const card = allCards[cardIdx % Math.max(total, 1)];

  const next = () => { setCardIdx(i => i + 1); setRevealed(false); };
  const prev = () => { setCardIdx(i => Math.max(0, i - 1)); setRevealed(false); };

  const handleRate = (rating: string) => {
    recordReviewSession(1);
    onStatsUpdate?.();
    setReviewFeedback(`Recorded: ${rating}!`);
    setTimeout(() => {
      setReviewFeedback(null);
      next();
    }, 450);
  };

  return (
    <div className="sm-card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="sm-card-title flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-indigo-500" />
          Flashcard of the Day
        </h3>
        <span className="text-xs font-bold text-slate-400">{total > 0 ? `${(cardIdx % total) + 1} / ${total}` : '0 / 0'}</span>
      </div>

      {total > 0 ? (
        <>
          {/* Card */}
          <div
            className="relative rounded-2xl p-4 cursor-pointer select-none min-h-[95px] flex items-center justify-center text-center transition-all hover:scale-[1.01]"
            style={{ background: 'linear-gradient(135deg, #eef2ff 0%, #e0e7ff 100%)', border: '1px solid #c7d2fe' }}
            onClick={() => setRevealed(r => !r)}
          >
            <div>
              {!revealed ? (
                <>
                  <p className="text-sm font-semibold text-slate-700 leading-relaxed">{card.q}</p>
                  <p className="text-[10px] text-indigo-500 font-bold mt-2 flex items-center justify-center gap-1">
                    <span>🔁</span> Click to reveal answer
                  </p>
                </>
              ) : (
                <div>
                  <p className="text-sm font-semibold text-emerald-700 leading-relaxed">{card.a}</p>
                  {reviewFeedback && (
                    <span className="inline-block mt-2 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 animate-pulse">
                      ✓ {reviewFeedback}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Nav + Rating */}
          <div className="flex items-center justify-between gap-2">
            <button onClick={prev} className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 transition-colors">
              <ChevronLeft className="w-4 h-4" />
            </button>
            {revealed ? (
              <div className="flex gap-2 flex-1 justify-center">
                <button
                  onClick={() => handleRate('Again')}
                  className="flex-1 py-1.5 rounded-xl text-[11px] font-bold text-white transition-all hover:opacity-90 active:scale-95 cursor-pointer shadow-sm"
                  style={{ background: '#ef4444' }}
                >
                  Again
                </button>
                <button
                  onClick={() => handleRate('Hard')}
                  className="flex-1 py-1.5 rounded-xl text-[11px] font-bold text-white transition-all hover:opacity-90 active:scale-95 cursor-pointer shadow-sm"
                  style={{ background: '#f59e0b' }}
                >
                  Hard
                </button>
                <button
                  onClick={() => handleRate('Easy')}
                  className="flex-1 py-1.5 rounded-xl text-[11px] font-bold text-white transition-all hover:opacity-90 active:scale-95 cursor-pointer shadow-sm"
                  style={{ background: '#10b981' }}
                >
                  Easy
                </button>
              </div>
            ) : (
              <div className="flex-1 text-center">
                <span className="text-[11px] text-indigo-500 font-semibold">{card.deck}</span>
              </div>
            )}
            <button onClick={next} className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 transition-colors">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </>
      ) : (
        <div className="text-center py-6 text-slate-400">
          <BookOpen className="w-10 h-10 mx-auto mb-2 opacity-30" />
          <p className="text-sm font-semibold">No flashcards yet</p>
          <p className="text-xs mt-1">Generate cards from the Flashcards tab</p>
        </div>
      )}
    </div>
  );
}

// ── Daily Motivation Card ────────────────────────────────
function DailyMotivationCard({ setActiveTab }: { setActiveTab: (tab: string) => void }) {
  return (
    <div
      className="relative rounded-2xl overflow-hidden p-5 text-center text-white shadow-xl shadow-indigo-500/20"
      style={{
        background: 'linear-gradient(135deg, #4338ca 0%, #6366f1 50%, #7c3aed 100%)',
      }}
    >
      {/* Background glow blobs */}
      <div className="absolute -top-6 -right-6 w-24 h-24 rounded-full bg-white/10 blur-xl pointer-events-none" />
      <div className="absolute -bottom-6 -left-6 w-20 h-20 rounded-full bg-violet-300/20 blur-xl pointer-events-none" />

      {/* Header Badge */}
      <div className="flex items-center justify-between mb-3 relative z-10">
        <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-indigo-100 backdrop-blur-sm">
          Daily Motivation
        </span>
        <span className="text-xs">✨</span>
      </div>

      {/* Icon & Content */}
      <div className="relative z-10 flex flex-col items-center">
        <div
          className="w-11 h-11 mb-2.5 rounded-2xl flex items-center justify-center text-xl shadow-inner"
          style={{ background: 'rgba(255,255,255,0.18)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.3)' }}
        >
          🚀
        </div>

        <p className="text-white/80 text-[11px] font-bold uppercase tracking-wider">
          Every Day Leads To
        </p>
        <h4 className="text-lg font-black text-white leading-tight mt-0.5" style={{ fontFamily: 'var(--font-outfit)' }}>
          Small Progress
        </h4>
        <p className="text-xl font-black text-amber-300 leading-tight mb-2.5" style={{ fontFamily: 'var(--font-outfit)' }}>
          Big Results 🏆
        </p>

        {/* Progress dots — 5/7 days streak */}
        <div className="flex items-center justify-center gap-1.5 mb-3.5">
          {[...Array(7)].map((_, i) => (
            <div
              key={i}
              className="h-1.5 rounded-full transition-all"
              style={{
                width: i < 5 ? '16px' : '6px',
                background: i < 5 ? '#fde047' : 'rgba(255,255,255,0.25)',
              }}
            />
          ))}
        </div>

        <button
          onClick={() => setActiveTab('planner')}
          className="w-full py-2 px-3 rounded-xl text-xs font-extrabold transition-all hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
          style={{
            background: 'rgba(255,255,255,0.2)',
            backdropFilter: 'blur(10px)',
            border: '1px solid rgba(255,255,255,0.35)',
            color: '#fff',
          }}
        >
          <span>Keep Going</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

// ── Upcoming Events ─────────────────────────────────────
const EVENTS = [
  { month: 'OCT', day: '08', title: 'DBMS Internal Exam', time: '10:00 AM – 12:00 PM', color: '#ef4444' },
  { month: 'OCT', day: '12', title: 'Operating System Assignment', time: '11:59 PM', color: '#f59e0b' },
  { month: 'OCT', day: '15', title: 'Machine Learning Quiz', time: '02:00 PM – 03:00 PM', color: '#3b82f6' },
  { month: 'OCT', day: '20', title: 'End Sem Preparation', time: 'All Day', color: '#8b5cf6' },
];

// ── Today's Study Tasks ──────────────────────────────────
function TodayPlan({ activePlan, stats, onComplete, setActiveTab, onStatsUpdate, searchVal = '' }: {
  activePlan: StudySchedule | null;
  stats: ProgressStats | null;
  onComplete: () => void;
  setActiveTab: (tab: string) => void;
  onStatsUpdate?: () => void;
  searchVal?: string;
}) {
  const [dateStr, setDateStr] = useState('');

  useEffect(() => {
    const today = new Date();
    setDateStr(today.toLocaleDateString('en-US', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }));
  }, []);

  // Build a list of "tasks" from the active plan's current day
  const tasks = useMemo(() => {
    if (!activePlan) return [];
    for (const week of activePlan.weeks) {
      for (const day of week.days) {
        const dayId = `${week.week}-${day.day}`;
        if (!activePlan.completedDays.includes(dayId)) {
          // Build time slots
          return day.topics.map((t, i) => ({
            id: `${dayId}-${i}`,
            title: t,
            subtitle: day.actions[i] || 'Study Session',
            time: `${(8 + i * 2).toString().padStart(2, '0')}:00 – ${(9 + i * 2).toString().padStart(2, '0')}:00 AM`,
            done: false,
            color: Object.values(DECK_COLORS)[i % DECK_COLORS.length].color,
          }));
        }
      }
    }
    return [];
  }, [activePlan]);

  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setCheckedIds(prev => {
    const next = new Set(prev);
    const isNowDone = !next.has(id);
    if (isNowDone) {
      next.add(id);
      recordReviewSession(1);
      onStatsUpdate?.();
    } else {
      next.delete(id);
    }
    return next;
  });

  const handleStartTaskTimer = () => {
    const el = document.getElementById('pomodoro-timer');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
      el.classList.add('ring-2', 'ring-indigo-500');
      setTimeout(() => el.classList.remove('ring-2', 'ring-indigo-500'), 1500);
    }
  };

  const demoList = [
    { title: 'Data Structures', subtitle: 'Arrays and Linked List (Lecture + Notes)', time: '08:00 – 09:00 AM', color: '#ef4444' },
    { title: 'Machine Learning', subtitle: 'Neurons and Training', time: '10:00 – 11:00 AM', color: '#3b82f6' },
    { title: 'DBMS', subtitle: 'SQL Queries Practice', time: '12:00 – 01:00 PM', color: '#10b981' },
    { title: 'Operating System', subtitle: 'Process & Scheduling', time: '02:00 – 03:00 PM', color: '#f59e0b' },
    { title: 'Flashcards Revision', subtitle: 'Revise Important Concepts', time: '04:00 – 05:00 PM', color: '#8b5cf6' },
  ];

  const visibleTasks = useMemo(() => {
    const source = tasks.length > 0 ? tasks : demoList.map((d, i) => ({ ...d, id: `demo-${i}` }));
    if (!searchVal.trim()) return source;
    const q = searchVal.toLowerCase();
    return source.filter(t => t.title.toLowerCase().includes(q) || t.subtitle.toLowerCase().includes(q));
  }, [tasks, searchVal]);

  return (
    <div className="sm-card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="sm-card-title flex items-center gap-2">
          <Calendar className="w-4 h-4 text-indigo-500" />
          Today&apos;s Study Plan
        </h3>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-slate-400 font-medium" suppressHydrationWarning>{dateStr}</span>
          <button
            onClick={() => setActiveTab('planner')}
            className="flex items-center gap-1 text-[11px] font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-3 h-3" /> Add Task
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {visibleTasks.length > 0 ? visibleTasks.map((task) => {
          const done = checkedIds.has(task.id);
          return (
            <div
              key={task.id}
              className={`flex items-center gap-3 p-3 rounded-xl transition-all cursor-pointer hover:bg-slate-50 ${done ? 'opacity-60 bg-slate-50/50' : ''}`}
              style={{ border: '1px solid #f1f5f9' }}
            >
              <button
                onClick={() => toggle(task.id)}
                className="shrink-0 transition-all cursor-pointer"
              >
                {done
                  ? <CheckCircle className="w-5 h-5 text-emerald-500" />
                  : <Circle className="w-5 h-5 text-slate-300 hover:text-indigo-400" />
                }
              </button>
              {/* Color dot */}
              <div className="w-1 h-8 rounded-full shrink-0" style={{ background: task.color }} />
              <div className="flex-1 min-w-0" onClick={() => toggle(task.id)}>
                <p className={`text-sm font-semibold text-slate-700 truncate ${done ? 'line-through text-slate-400' : ''}`}>{task.title}</p>
                <p className="text-[11px] text-slate-400 truncate">{task.subtitle}</p>
              </div>
              <span className="text-[10px] text-slate-400 font-medium shrink-0 hidden sm:block">{task.time}</span>
              <div className="flex items-center gap-1">
                <button
                  onClick={handleStartTaskTimer}
                  className="p-1 rounded-lg hover:bg-indigo-50 text-slate-300 hover:text-indigo-600 transition-colors"
                  title="Start Focus Timer"
                >
                  <Play className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        }) : (
          <div className="text-center py-6 text-slate-400">
            <p className="text-xs font-semibold">No tasks matching &quot;{searchVal}&quot;</p>
          </div>
        )}
      </div>

      {activePlan && (
        <button
          onClick={() => {
            onComplete();
            recordReviewSession(tasks.length || 2);
            onStatsUpdate?.();
          }}
          className="w-full py-2 rounded-xl text-xs font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 transition-colors border border-indigo-100 cursor-pointer"
        >
          Mark All Complete ✓
        </button>
      )}
    </div>
  );
}

// ── Weekly Schedule Mini Calendar ────────────────────────
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SCHEDULE_DATA = [
  // Mon
  [{ time: '8AM', label: 'DSA\nArrays', color: '#ef4444' }, { time: '10AM', label: 'ML\nNeurons', color: '#3b82f6' }, { time: '12PM', label: 'DBMS\nSQL', color: '#10b981' }],
  // Tue
  [{ time: '8AM', label: 'OS\nProcess', color: '#f59e0b' }, { time: '10AM', label: 'Flashcards\nRevision', color: '#8b5cf6' }, { time: '2PM', label: 'Free Time', color: '#94a3b8' }],
  // Wed
  [{ time: '8AM', label: 'DSA\nTrees', color: '#ef4444' }, { time: '10AM', label: 'ML\nTraining', color: '#3b82f6' }, { time: '2PM', label: 'Aptitude\nPractice', color: '#ec4899' }],
  // Thu (today)
  [{ time: '8AM', label: 'DSA', color: '#ef4444' }, { time: '10AM', label: 'DBMS\nJoins', color: '#10b981' }],
  // Fri
  [{ time: '10AM', label: 'Revision\nAll Subjects', color: '#8b5cf6' }],
  // Sat
  [{ time: '10AM', label: 'Mock Test', color: '#f59e0b' }],
  // Sun
  [{ time: '10AM', label: 'Notes\nUpdate', color: '#3b82f6' }],
];

function WeeklySchedule() {
  const [weekOffset, setWeekOffset] = useState(0);

  const today = new Date();
  today.setDate(today.getDate() + weekOffset * 7);
  const actualTodayDow = (new Date().getDay() + 6) % 7; // 0=Mon
  const weekStart = new Date(today);
  const currentDow = (today.getDay() + 6) % 7;
  weekStart.setDate(today.getDate() - currentDow);

  const dates = DAYS.map((_, i) => {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    return d.getDate();
  });

  const startDateStr = `${weekStart.getDate()} ${weekStart.toLocaleDateString('en-US', { month: 'short' })}`;
  const endDate = new Date(weekStart); endDate.setDate(weekStart.getDate() + 6);
  const endDateStr = `${endDate.getDate()} ${endDate.toLocaleDateString('en-US', { month: 'short' })}`;

  return (
    <div className="sm-card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="sm-card-title flex items-center gap-2">
          <CalendarDays className="w-4 h-4 text-indigo-500" />
          Weekly Study Schedule
        </h3>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setWeekOffset(w => w - 1)}
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
            title="Previous Week"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-[11px] text-slate-500 font-medium whitespace-nowrap" suppressHydrationWarning>
            {startDateStr} – {endDateStr}
          </span>
          <button
            onClick={() => setWeekOffset(w => w + 1)}
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
            title="Next Week"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          {weekOffset !== 0 && (
            <button
              onClick={() => setWeekOffset(0)}
              className="text-[10px] font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-2 py-0.5 rounded-md transition-colors cursor-pointer"
            >
              Today
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto -mx-1">
        <div className="min-w-[580px] px-1">
          {/* Day headers */}
          <div className="grid grid-cols-7 gap-1 mb-2">
            {DAYS.map((day, i) => (
              <div key={day} className="text-center">
                <p className="text-[10px] font-bold text-slate-400 uppercase">{day}</p>
                <div suppressHydrationWarning className={`mx-auto mt-1 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${i === actualTodayDow && weekOffset === 0
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-300 scale-105'
                    : 'text-slate-600'
                  }`}>
                  {dates[i]}
                </div>
              </div>
            ))}
          </div>

          {/* Schedule grid */}
          <div className="grid grid-cols-7 gap-1 min-h-[140px]">
            {SCHEDULE_DATA.map((daySlots, di) => (
              <div key={di} className={`rounded-xl p-1.5 space-y-1 ${di === actualTodayDow && weekOffset === 0 ? 'bg-indigo-50/80 ring-1 ring-indigo-200' : 'bg-slate-50/50'}`}>
                {daySlots.map((slot, si) => (
                  <div
                    key={si}
                    className="rounded-lg px-1.5 py-1 text-center"
                    style={{ background: slot.color + '20', border: `1px solid ${slot.color}30` }}
                  >
                    <p className="text-[9px] font-black leading-tight whitespace-pre-wrap" style={{ color: slot.color }}>
                      {slot.label}
                    </p>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Quick Actions ─────────────────────────────────────────
function QuickActions({ setActiveTab }: { setActiveTab: (t: string) => void }) {
  const handleScrollToTimer = () => {
    const el = document.getElementById('pomodoro-timer');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
      el.classList.add('ring-2', 'ring-emerald-400');
      setTimeout(() => el.classList.remove('ring-2', 'ring-emerald-400'), 1500);
    }
  };

  const actions = [
    { icon: '🏆', label: 'AI Mock Exam', color: '#f59e0b', bg: '#fffbeb', onClick: () => setActiveTab('mock-exam') },
    { icon: '🃏', label: 'Flashcards', color: '#3b82f6', bg: '#eff6ff', onClick: () => setActiveTab('flashcards') },
    { icon: '📋', label: 'Create Plan', color: '#6366f1', bg: '#eef2ff', onClick: () => setActiveTab('planner') },
    { icon: '🎥', label: 'YouTube AI', color: '#ef4444', bg: '#fef2f2', onClick: () => setActiveTab('youtube') },
    { icon: '⏱️', label: 'Focus Timer', color: '#10b981', bg: '#f0fdf4', onClick: () => setActiveTab('focus-timer') },
    { icon: '📝', label: 'Study Notes', color: '#8b5cf6', bg: '#f5f3ff', onClick: () => setActiveTab('notes') },
  ];
  return (
    <div className="sm-card p-5 space-y-3 flex flex-col justify-between min-w-0">
      <div className="flex items-center justify-between">
        <h3 className="sm-card-title">Quick Actions</h3>
        <button onClick={() => setActiveTab('planner')} className="text-[11px] font-bold text-indigo-500 hover:text-indigo-700 transition-colors cursor-pointer">View Planner</button>
      </div>
      <div className="grid grid-cols-2 gap-3 flex-1">
        {actions.map((a, i) => (
          <button
            key={i}
            onClick={a.onClick}
            className="flex flex-col items-center justify-center gap-2 p-3.5 rounded-xl transition-all hover:scale-105 hover:shadow-md active:scale-95 cursor-pointer"
            style={{ background: a.bg, border: `1px solid ${a.color}20` }}
          >
            <span className="text-2xl">{a.icon}</span>
            <span className="text-[11px] font-bold text-center leading-tight" style={{ color: a.color }}>{a.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Subjects Grid ─────────────────────────────────────────
function SubjectsGrid({ decks, setActiveTab, setSelectedDeckId, searchVal = '' }: {
  decks: Deck[];
  setActiveTab: (t: string) => void;
  setSelectedDeckId?: (id: string) => void;
  searchVal?: string;
}) {
  const allSubjects = decks.length > 0
    ? decks.map((d, i) => {
      const meta = getSubjectMeta(d.name);
      const due = d.cards.filter(c => new Date(c.dueDate) <= new Date()).length;
      const color = DECK_COLORS[i % DECK_COLORS.length];
      return {
        id: d.id,
        name: d.name,
        tasks: d.cards.length,
        cards: d.cards.length,
        progress: meta.progress,
        color: color.color,
        bg: color.bg,
        icon: meta.icon,
        due,
      };
    })
    : [
      { id: '1', name: 'Data Structures', tasks: 15, cards: 45, progress: 60, color: '#ef4444', bg: '#fef2f2', icon: '🏗️', due: 3 },
      { id: '2', name: 'Machine Learning', tasks: 10, cards: 62, progress: 45, color: '#3b82f6', bg: '#eff6ff', icon: '🤖', due: 5 },
      { id: '3', name: 'DBMS', tasks: 10, cards: 35, progress: 30, color: '#10b981', bg: '#f0fdf4', icon: '🗄️', due: 1 },
      { id: '4', name: 'Operating System', tasks: 8, cards: 28, progress: 75, color: '#f59e0b', bg: '#fffbeb', icon: '⚙️', due: 0 },
      { id: '5', name: 'Computer Networks', tasks: 6, cards: 20, progress: 40, color: '#8b5cf6', bg: '#f5f3ff', icon: '🌐', due: 2 },
      { id: '6', name: 'Aptitude', tasks: 5, cards: 18, progress: 55, color: '#ec4899', bg: '#fdf2f8', icon: '📊', due: 0 },
    ];

  const subjects = useMemo(() => {
    if (!searchVal.trim()) return allSubjects;
    const q = searchVal.toLowerCase();
    return allSubjects.filter(s => s.name.toLowerCase().includes(q));
  }, [allSubjects, searchVal]);

  return (
    <div className="sm-card p-5 space-y-3.5 min-w-0">
      <div className="flex items-center justify-between">
        <h3 className="sm-card-title flex items-center gap-2">
          <Layers className="w-4 h-4 text-indigo-500" />
          Subjects &amp; Decks
        </h3>
        <button onClick={() => setActiveTab('flashcards')} className="text-[11px] font-bold text-indigo-500 hover:text-indigo-700 transition-colors cursor-pointer">View All</button>
      </div>
      {subjects.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 min-w-0">
          {subjects.slice(0, 6).map(s => (
            <button
              key={s.id}
              onClick={() => {
                if (setSelectedDeckId && decks.length > 0) setSelectedDeckId(s.id);
                setActiveTab('flashcards');
              }}
              className="text-left p-3.5 rounded-2xl transition-all hover:scale-[1.02] hover:shadow-md active:scale-[0.98] cursor-pointer min-w-0"
              style={{ background: s.bg, border: `1px solid ${s.color}25` }}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xl">{s.icon}</span>
                {s.due > 0 ? (
                  <span className="text-[9px] font-black px-2 py-0.5 rounded-full text-white shrink-0 shadow-sm" style={{ background: s.color }}>
                    {s.due} due
                  </span>
                ) : (
                  <span className="text-[9px] font-bold px-2 py-0.5 rounded-full text-emerald-700 bg-emerald-100/80 shrink-0">
                    Up to date
                  </span>
                )}
              </div>
              <p className="text-xs font-bold text-slate-800 leading-tight mb-1 truncate" title={s.name}>{s.name}</p>
              <p className="text-[10px] text-slate-400 font-medium mb-2.5 truncate">{s.tasks} tasks · {s.cards} cards</p>
              <div className="h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                <div className="h-full rounded-full transition-all duration-500" style={{ width: `${s.progress}%`, background: s.color }} />
              </div>
              <div className="flex items-center justify-between mt-1.5">
                <span className="text-[10px] text-slate-400 font-medium">Mastery</span>
                <span className="text-[10px] font-extrabold" style={{ color: s.color }}>{s.progress}%</span>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="text-center py-6 text-slate-400">
          <p className="text-xs font-semibold">No subjects matching &quot;{searchVal}&quot;</p>
        </div>
      )}
    </div>
  );
}

// ── Clean LaTeX and raw code in flashcards ────────────────
function cleanCardPreview(text: string): string {
  if (!text) return '';
  return text
    .replace(/\\begin\{[a-z]*matrix\}([\s\S]*?)\\end\{[a-z]*matrix\}/g, (_, inner) => {
      const rows = inner.trim().split('\\\\').map((r: string) => r.replace(/&/g, ' ').trim()).filter(Boolean);
      return `[${rows.join('; ')}]`;
    })
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1/$2')
    .replace(/\\times/g, '×')
    .replace(/\\pm/g, '±')
    .replace(/\\sqrt\{([^}]+)\}/g, '√$1')
    .replace(/\\sqrt/g, '√')
    .replace(/\\left|\\right/g, '')
    .replace(/\\in/g, '∈')
    .replace(/\\cdot/g, '·')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\neq/g, '≠')
    .replace(/\\approx/g, '≈')
    .replace(/\\{1,2}[a-zA-Z]+/g, '')
    .replace(/\$+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// ── Recent Flashcards ─────────────────────────────────────
function RecentFlashcards({ decks, setActiveTab, setSelectedDeckId, searchVal = '' }: {
  decks: Deck[];
  setActiveTab: (t: string) => void;
  setSelectedDeckId?: (id: string) => void;
  searchVal?: string;
}) {
  const recentCards = useMemo(() => {
    const all: Array<{ q: string; deckId?: string; deckName: string; due: boolean; color: string }> = [];
    decks.forEach((d, di) => {
      const color = DECK_COLORS[di % DECK_COLORS.length].color;
      const now = new Date();
      d.cards.slice(0, 3).forEach(c => {
        all.push({
          q: c.question,
          deckId: d.id,
          deckName: d.name,
          due: new Date(c.dueDate) <= now,
          color,
        });
      });
    });
    return all.slice(0, 5);
  }, [decks]);

  const demoCards: Array<{ q: string; deckId?: string; deckName: string; due: boolean; color: string; status: string }> = [
    { q: 'What is a Stack in Data Structures?', deckId: undefined, deckName: 'Data Structures', due: false, color: '#ef4444', status: 'Known' },
    { q: 'Explain Gradient Descent.', deckId: undefined, deckName: 'Machine Learning', due: true, color: '#3b82f6', status: 'Review' },
    { q: 'What is a Primary Key in DBMS?', deckId: undefined, deckName: 'DBMS', due: false, color: '#10b981', status: 'Known' },
    { q: 'Define Deadlock conditions.', deckId: undefined, deckName: 'Operating System', due: true, color: '#f59e0b', status: 'Review' },
  ];

  const allCards = recentCards.length > 0
    ? recentCards.map(c => ({ ...c, status: c.due ? 'Review' : 'Known' }))
    : demoCards;

  const cards = useMemo(() => {
    if (!searchVal.trim()) return allCards;
    const q = searchVal.toLowerCase();
    return allCards.filter(c =>
      c.q.toLowerCase().includes(q) ||
      cleanCardPreview(c.q).toLowerCase().includes(q) ||
      c.deckName.toLowerCase().includes(q)
    );
  }, [allCards, searchVal]);

  const handleReviewCard = (deckId?: string) => {
    if (deckId && setSelectedDeckId) setSelectedDeckId(deckId);
    setActiveTab('flashcards');
  };

  return (
    <div className="sm-card p-5 space-y-3 min-w-0">
      <div className="flex items-center justify-between">
        <h3 className="sm-card-title flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-indigo-500" />
          Recent Flashcards
        </h3>
        <button
          onClick={() => setActiveTab('flashcards')}
          className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 transition-colors cursor-pointer"
        >
          Practice All
        </button>
      </div>

      <div className="space-y-2.5">
        {cards.length > 0 ? (
          cards.map((c, i) => {
            const cleanQ = cleanCardPreview(c.q);
            return (
              <div
                key={i}
                onClick={() => handleReviewCard(c.deckId)}
                className="flex items-center gap-3 p-3 rounded-xl hover:bg-slate-50 transition-all cursor-pointer group"
                style={{ border: '1px solid #f1f5f9' }}
                title={cleanQ}
              >
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105"
                  style={{ background: c.color + '15', border: `1px solid ${c.color}25` }}
                >
                  <BookOpen className="w-3.5 h-3.5" style={{ color: c.color }} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-700 truncate leading-snug group-hover:text-indigo-600 transition-colors">
                    {cleanQ}
                  </p>
                  <p className="text-[10px] text-slate-400 font-medium mt-0.5 truncate">{c.deckName}</p>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleReviewCard(c.deckId);
                  }}
                  className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg transition-all shrink-0 cursor-pointer shadow-xs"
                  style={
                    c.status === 'Known'
                      ? { background: '#f0fdf4', color: '#16a34a', border: '1px solid #bbf7d0' }
                      : { background: '#fffbeb', color: '#d97706', border: '1px solid #fde68a' }
                  }
                >
                  <RotateCcw className="w-3 h-3" />
                  {c.status === 'Known' ? 'Review' : 'Review'}
                </button>
              </div>
            );
          })
        ) : (
          <div className="text-center py-6 text-slate-400">
            <p className="text-xs font-semibold">No flashcards matching &quot;{searchVal}&quot;</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Upcoming Events ───────────────────────────────────────
function UpcomingEvents({ activePlan }: { activePlan: StudySchedule | null }) {
  const events = useMemo(() => {
    const now = new Date();
    const curMonth = now.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();

    if (activePlan && activePlan.weeks.length > 0) {
      return activePlan.weeks.slice(0, 4).map((w, idx) => {
        const targetDate = new Date(now);
        targetDate.setDate(now.getDate() + (idx + 1) * 7);
        const m = targetDate.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
        const d = String(targetDate.getDate()).padStart(2, '0');
        const colors = ['#ef4444', '#3b82f6', '#10b981', '#8b5cf6'];
        return {
          month: m,
          day: d,
          title: `Week ${w.week}: ${w.goal}`,
          time: `${w.days.length} Daily Sessions`,
          color: colors[idx % colors.length]
        };
      });
    }

    return [
      { month: curMonth, day: String(Math.min(28, now.getDate() + 2)).padStart(2, '0'), title: 'Core Concepts Quiz', time: '10:00 AM – 11:00 AM', color: '#ef4444' },
      { month: curMonth, day: String(Math.min(28, now.getDate() + 5)).padStart(2, '0'), title: 'Weekly Revision Session', time: '04:00 PM – 05:30 PM', color: '#3b82f6' },
      { month: curMonth, day: String(Math.min(28, now.getDate() + 9)).padStart(2, '0'), title: 'Spaced Repetition Review', time: '02:00 PM – 03:00 PM', color: '#10b981' },
      { month: curMonth, day: String(Math.min(28, now.getDate() + 14)).padStart(2, '0'), title: 'End Module Assessment', time: '11:00 AM – 01:00 PM', color: '#8b5cf6' },
    ];
  }, [activePlan]);

  return (
    <div className="sm-card p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="sm-card-title flex items-center gap-2">
          <Calendar className="w-4 h-4 text-indigo-500" />
          Upcoming Milestones
        </h3>
        <span className="text-[11px] font-bold text-slate-400">Scheduled</span>
      </div>
      <div className="space-y-2">
        {events.map((e, i) => (
          <div key={i} className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-50 transition-colors" style={{ border: '1px solid #f1f5f9' }}>
            <div className="shrink-0 w-10 text-center rounded-xl py-1" style={{ background: e.color + '15', border: `1px solid ${e.color}20` }}>
              <p className="text-[9px] font-black uppercase" style={{ color: e.color }}>{e.month}</p>
              <p className="text-sm font-black" style={{ color: e.color }}>{e.day}</p>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-slate-700 truncate">{e.title}</p>
              <p className="text-[10px] text-slate-400">{e.time}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Stat Card ─────────────────────────────────────────────
function StatCard({ icon, value, label, sublabel, trend, color, bg }: {
  icon: React.ReactNode; value: string; label: string; sublabel?: string; trend?: string; color: string; bg: string;
}) {
  return (
    <div className="sm-card p-4 flex items-center gap-3.5 hover:shadow-lg transition-all hover:-translate-y-0.5 min-w-0">
      <div className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0" style={{ background: bg }}>
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xl sm:text-2xl font-black text-slate-800 leading-none truncate" style={{ fontFamily: 'var(--font-outfit)' }}>{value}</p>
        <p className="text-xs font-semibold text-slate-500 mt-1 truncate">{label}</p>
        {sublabel && <p className="text-[10px] text-slate-400 font-medium truncate mt-0.5" title={sublabel}>{sublabel}</p>}
      </div>
      {trend && (
        <span className="text-[10px] font-black text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100 shrink-0 hidden sm:inline-block">
          {trend}
        </span>
      )}
    </div>
  );
}

// ── Main Dashboard ────────────────────────────────────────
export default function Dashboard({ setActiveTab, setSelectedDeckId, openDevModal, sidebarCollapsed, toggleSidebar }: DashboardProps) {
  const { user, isLoaded } = useUser();
  const [stats, setStats] = useState<ProgressStats | null>(null);
  const [decks, setDecks] = useState<Deck[]>([]);
  const [activePlan, setActivePlan] = useState<StudySchedule | null>(null);
  const [isDark, setIsDark] = useState(false);
  const [searchVal, setSearchVal] = useState('');
  const [greeting, setGreeting] = useState('Welcome');
  const [todayQuote, setTodayQuote] = useState(QUOTES[0]);
  const [showNotifications, setShowNotifications] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const refreshDashboardData = useCallback(() => {
    setStats(getProgressStats());
    setDecks(getDecks());
    setActivePlan(getActiveSchedule());
  }, []);

  useEffect(() => {
    refreshDashboardData();

    const now = new Date();
    const hour = now.getHours();
    setGreeting(hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening');
    setTodayQuote(QUOTES[now.getDate() % QUOTES.length]);
  }, [refreshDashboardData]);

  // Close notifications on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Track window scroll to smoothly compact banner when scrolling down
  const [isScrolled, setIsScrolled] = useState(false);
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 30);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const totalCards = decks.reduce((acc, d) => acc + d.cards.length, 0);
  const dueCount = decks.reduce((acc, d) => acc + d.cards.filter(c => new Date(c.dueDate) <= new Date()).length, 0);

  // Live calculated stats
  const studyHours = stats?.totalReviewed ? ((stats.totalReviewed * 2.5) / 60).toFixed(1) : '0.0';
  const completedToday = stats?.totalReviewed || 0;
  const streak = stats?.streak ?? 0;
  const weeklyGoal = activePlan ? activePlan.progress : (decks.length > 0 ? Math.min(100, decks.length * 20) : 0);
  // Derive student name: Clerk user (fullName, firstName, username, or email), else settings
  const studentName = useMemo(() => {
    if (!isLoaded) return '...';
    if (user) {
      const clerkName = getClerkUserDisplayName(user);
      if (clerkName) return clerkName;
    }
    const settings = getUserSettings();
    if (settings.studentName && settings.studentName !== 'Jai Prakash') {
      return settings.studentName;
    }
    return 'Student';
  }, [isLoaded, user]);

  // Synchronize display name with local storage settings whenever user is signed in
  useEffect(() => {
    if (isLoaded && user) {
      const clerkName = getClerkUserDisplayName(user);
      if (clerkName) {
        const current = getUserSettings();
        if (!current.studentName || current.studentName === 'Jai Prakash' || current.studentName === 'Student') {
          saveUserSettings({ ...current, studentName: clerkName });
        }
      }
    }
  }, [isLoaded, user]);

  const handleCompleteToday = () => {
    if (!activePlan) return;
    for (const week of activePlan.weeks) {
      for (const day of week.days) {
        const dayId = `${week.week}-${day.day}`;
        if (!activePlan.completedDays.includes(dayId)) {
          const completedDays = [...activePlan.completedDays, dayId];
          const totalDays = activePlan.weeks.reduce((acc, w) => acc + w.days.length, 0);
          const progress = Math.round((completedDays.length / totalDays) * 100);
          const updated = { ...activePlan, completedDays, progress };
          saveSchedule(updated);
          setActivePlan(updated);
          recordReviewSession(day.topics.length || 3);
          setStats(getProgressStats());
          return;
        }
      }
    }
  };

  return (
    <div className={`min-h-screen w-full max-w-full min-w-0 transition-colors duration-300 ${isDark ? 'dark-mode bg-slate-900 text-slate-100' : ''}`}>
      {/* ── Fixed / Sticky Top Region: Header + Hero Banner ── */}
      <div
        className="sticky top-0 z-20 w-full max-w-full min-w-0 transition-all duration-300"
        style={{
          background: isDark ? 'rgba(17, 24, 39, 0.96)' : 'rgba(240, 244, 255, 0.96)',
          backdropFilter: 'blur(20px)',
          boxShadow: isScrolled
            ? (isDark ? '0 12px 30px -10px rgba(0, 0, 0, 0.6)' : '0 12px 30px -10px rgba(37, 99, 235, 0.12)')
            : 'none',
        }}
      >
        {/* Top Header */}
        <header
          className="px-4 sm:px-6 py-3.5 flex items-center gap-4 border-b transition-colors duration-300 w-full max-w-full min-w-0"
          style={{
            borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(226, 232, 240, 0.8)',
          }}
        >
          {/* Hamburger (mobile) */}
          <button
            onClick={toggleSidebar}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-700 hover:bg-white transition-colors md:hidden cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Toggle (desktop) */}
          {sidebarCollapsed && (
            <button
              onClick={toggleSidebar}
              className="hidden md:flex p-2 rounded-xl text-slate-500 hover:text-slate-700 hover:bg-white transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}

          {/* Search */}
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search subjects, tasks, flashcards..."
              value={searchVal}
              onChange={e => setSearchVal(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-400 transition-all shadow-sm"
            />
            {searchVal && (
              <button
                onClick={() => setSearchVal('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 hover:text-slate-600 p-1"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {/* Dark mode button */}
            <button
              onClick={() => setIsDark(d => !d)}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-700 hover:bg-white transition-colors cursor-pointer"
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {isDark ? <Sun className="w-4.5 h-4.5 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notifications Dropdown */}
            <div className="relative" ref={notifRef}>
              <button
                onClick={() => setShowNotifications(s => !s)}
                className="relative p-2 rounded-xl text-slate-500 hover:text-slate-700 hover:bg-white transition-colors cursor-pointer"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {dueCount > 0 && (
                  <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                )}
              </button>

              {showNotifications && (
                <div
                  className="absolute right-0 mt-2 w-80 rounded-2xl shadow-2xl border p-4 z-50 animate-pop-in space-y-3"
                  style={{
                    background: isDark ? '#1e293b' : '#ffffff',
                    borderColor: isDark ? 'rgba(255,255,255,0.1)' : '#e2e8f0',
                  }}
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-700'}`}>Notifications</span>
                    <span className="text-[10px] font-bold text-indigo-500 bg-indigo-50 px-2 py-0.5 rounded-full">
                      {dueCount > 0 ? `${dueCount} Due` : 'All Caught Up'}
                    </span>
                  </div>
                  <div className="space-y-2 text-xs">
                    {dueCount > 0 ? (
                      <div
                        onClick={() => { setActiveTab('flashcards'); setShowNotifications(false); }}
                        className="p-2.5 rounded-xl bg-amber-50 border border-amber-200/80 hover:bg-amber-100/70 transition-colors cursor-pointer"
                      >
                        <p className="font-bold text-amber-900">⚡ {dueCount} Flashcards Due for Review</p>
                        <p className="text-[10px] text-amber-700 mt-0.5">Spaced repetition interval is ready. Click to review!</p>
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200/80">
                        <p className="font-bold text-emerald-900">✨ Flashcard Deck Up-to-Date</p>
                        <p className="text-[10px] text-emerald-700 mt-0.5">Great job keeping up with your study streak!</p>
                      </div>
                    )}

                    {activePlan ? (
                      <div
                        onClick={() => { setActiveTab('planner'); setShowNotifications(false); }}
                        className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200/80 hover:bg-indigo-100/70 transition-colors cursor-pointer"
                      >
                        <p className="font-bold text-indigo-900">📅 {activePlan.subject} Study Plan</p>
                        <p className="text-[10px] text-indigo-700 mt-0.5">{activePlan.progress}% completed. Click to resume tasks.</p>
                      </div>
                    ) : (
                      <div
                        onClick={() => { setActiveTab('planner'); setShowNotifications(false); }}
                        className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        <p className="font-bold text-slate-800">💡 No Active Study Plan</p>
                        <p className="text-[10px] text-slate-500 mt-0.5">Generate a personalized curriculum in the Study Planner.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <Show when="signed-out">
              <div className="flex items-center gap-2">
                <SignInButton mode="modal">
                  <button className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all shadow-sm cursor-pointer">
                    Sign In
                  </button>
                </SignInButton>
                <SignUpButton mode="modal">
                  <button className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-sm shadow-indigo-200 cursor-pointer">
                    Sign Up
                  </button>
                </SignUpButton>
              </div>
            </Show>

            <Show when="signed-in">
              <div className="flex items-center gap-2 pl-1">
                <UserButton
                  appearance={{
                    elements: {
                      userButtonAvatarBox: 'w-8 h-8 rounded-full shadow-md shadow-indigo-200',
                    },
                  }}
                />
              </div>
            </Show>
          </div>
        </header>

        {/* Hero Banner (Always Stays Fixed at Top) */}
        <div className={`px-4 sm:px-6 transition-all duration-300 ${isScrolled ? 'pt-2 pb-3' : 'pt-4 pb-4'}`}>
          <div
            className={`relative overflow-hidden rounded-3xl flex flex-col md:flex-row items-start md:items-center gap-4 md:gap-6 shadow-xl transition-all duration-300 ${isScrolled
                ? 'p-3.5 sm:p-4 md:py-4 md:px-7'
                : 'p-5 sm:p-6 md:py-6 md:px-8'
              }`}
            style={{
              background: 'linear-gradient(135deg, #1e2a78 0%, #2563eb 50%, #1d4ed8 100%)',
              boxShadow: '0 8px 32px rgba(37,99,235,0.28)',
            }}
          >
            {/* Decorative circles */}
            <div className="absolute -top-10 -right-10 w-48 h-48 rounded-full bg-white/5 pointer-events-none" />
            <div className="absolute -bottom-8 right-24 w-32 h-32 rounded-full bg-white/5 pointer-events-none" />
            <div className="absolute top-4 right-64 w-20 h-20 rounded-full bg-white/5 pointer-events-none" />

            {/* Text */}
            <div className="relative z-10 flex-1 min-w-0">
              <p className="text-blue-200 text-xs sm:text-sm font-semibold mb-0.5" suppressHydrationWarning>{greeting}, 👋</p>
              <h1
                className={`font-black text-white leading-tight transition-all duration-300 ${isScrolled ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
                  }`}
                style={{ fontFamily: 'var(--font-outfit)' }}
                suppressHydrationWarning
              >
                {studentName}!
              </h1>
              <p className={`text-blue-200 text-xs sm:text-sm mt-1 transition-all duration-300 ${isScrolled ? 'hidden sm:block' : 'block'}`}>
                Plan Smart · Study Better · Achieve More
              </p>
              <div className="flex flex-wrap items-center gap-2 mt-3">
                <button
                  onClick={() => setActiveTab('planner')}
                  className="px-3.5 py-1.5 rounded-xl bg-white text-indigo-700 font-extrabold text-xs shadow-md hover:bg-blue-50 transition-all cursor-pointer"
                >
                  {activePlan ? `Resume ${activePlan.subject}` : 'Create Study Plan →'}
                </button>
                {dueCount > 0 && (
                  <button
                    onClick={() => setActiveTab('flashcards')}
                    className="px-3 py-1.5 rounded-xl bg-indigo-500/40 border border-white/20 text-white font-bold text-xs hover:bg-indigo-500/60 transition-all cursor-pointer"
                  >
                    ⚡ Review {dueCount} Due Cards
                  </button>
                )}
                <button
                  onClick={() => setActiveTab('chill-zone')}
                  className="px-3 py-1.5 rounded-xl bg-purple-400/25 border border-purple-200/30 text-purple-100 hover:text-white font-bold text-xs hover:bg-purple-400/40 transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <span>🎧 Chill & Arcade Lounge</span>
                </button>
              </div>
            </div>

            {/* Illustration-style decorative element */}
            <div className={`hidden md:flex items-center justify-center transition-all duration-300 ${isScrolled ? 'scale-90' : 'scale-100'}`}>
              <div className="relative w-20 h-20 md:w-24 md:h-24">
                <div className="absolute inset-0 rounded-full bg-white/10 animate-ping" style={{ animationDuration: '3s' }} />
                <div className="absolute inset-2 rounded-full bg-white/10" />
                <div className="absolute inset-4 rounded-full bg-white/15 flex items-center justify-center">
                  <Brain className="w-8 h-8 md:w-10 md:h-10 text-white/80" />
                </div>
              </div>
            </div>

            {/* Quote card */}
            <div
              className={`relative z-10 bg-yellow-50/90 backdrop-blur-sm rounded-2xl p-3.5 max-w-[200px] shadow-lg shadow-yellow-500/10 shrink-0 transition-all duration-300 ${isScrolled ? 'hidden lg:block' : 'hidden md:block'
                }`}
            >
              <p className="text-xs font-bold text-slate-700 italic leading-relaxed" suppressHydrationWarning>&ldquo;{todayQuote}&rdquo;</p>
            </div>
          </div>
        </div>
      </div>

      {/* ── Scrollable Content Area Below (sirf ye scroll hoga) ── */}
      <div className="p-4 sm:p-6 space-y-6 w-full max-w-full min-w-0">

        {/* ── Stats Row ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            icon={<Clock className="w-6 h-6 text-indigo-600" />}
            value={`${studyHours}h`}
            label="Study Hours"
            trend={Number(studyHours) > 0 ? `▲ ${studyHours}h` : undefined}
            color="#6366f1"
            bg="#eef2ff"
          />
          <StatCard
            icon={<CheckCircle className="w-6 h-6 text-emerald-600" />}
            value={`${completedToday}`}
            label="Cards Reviewed"
            sublabel={dueCount > 0 ? `${dueCount} cards due` : 'All up to date'}
            color="#10b981"
            bg="#f0fdf4"
          />
          <StatCard
            icon={<Flame className="w-6 h-6 text-orange-500" />}
            value={`${streak} ${streak === 1 ? 'Day' : 'Days'}`}
            label="Study Streak"
            trend={streak > 0 ? '🔥 Active' : 'Start today'}
            color="#f97316"
            bg="#fff7ed"
          />
          <StatCard
            icon={<Target className="w-6 h-6 text-rose-500" />}
            value={`${weeklyGoal}%`}
            label="Study Progress"
            sublabel={activePlan ? activePlan.subject : `${totalCards} cards in ${decks.length} decks`}
            color="#f43f5e"
            bg="#fff1f2"
          />
        </div>

        {/* ── Main Layout ── */}
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_300px] 2xl:grid-cols-[minmax(0,1fr)_320px] gap-6 min-w-0">

          {/* ── Left/Center Column (Spacious) ── */}
          <div className="space-y-6 min-w-0">

            {/* Row 1: Today's Plan + Quick Actions */}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_260px] gap-6 min-w-0">
              <TodayPlan
                activePlan={activePlan}
                stats={stats}
                onComplete={handleCompleteToday}
                setActiveTab={setActiveTab}
                onStatsUpdate={refreshDashboardData}
                searchVal={searchVal}
              />
              <QuickActions setActiveTab={setActiveTab} />
            </div>

            {/* Row 2: Subjects & Decks (Full Width in Main Column) */}
            <SubjectsGrid
              decks={decks}
              setActiveTab={setActiveTab}
              setSelectedDeckId={setSelectedDeckId}
              searchVal={searchVal}
            />

            {/* Row 3: Recent Flashcards (Full Width with Clean LaTeX) */}
            <RecentFlashcards
              decks={decks}
              setActiveTab={setActiveTab}
              setSelectedDeckId={setSelectedDeckId}
              searchVal={searchVal}
            />

            {/* Row 4: Weekly Schedule */}
            <WeeklySchedule />
          </div>

          {/* ── Right Column (Sidebar Tools) ── */}
          <div className="space-y-6 min-w-0 shrink-0">
            <DailyMotivationCard setActiveTab={setActiveTab} />
            <PomodoroTimer />
            <FlashcardOfDay decks={decks} onStatsUpdate={refreshDashboardData} />
            <UpcomingEvents activePlan={activePlan} />
          </div>
        </div>
      </div>
    </div>
  );
}

// Add missing import
function Timer({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  );
}

function CalendarDays({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}
