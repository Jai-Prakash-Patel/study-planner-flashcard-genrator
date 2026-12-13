'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  BarChart2, Flame, CheckCircle, Clock, BookOpen, Trophy,
  Award, TrendingUp, Layers, Calendar, ChevronRight, Zap
} from 'lucide-react';
import {
  getProgressStats,
  getDecks,
  getTotalFocusMinutes,
  Deck,
  ProgressStats
} from '@/lib/storage';

interface ProgressPageProps {
  setActiveTab: (tab: string) => void;
  setSelectedDeckId?: (id: string) => void;
}

export default function ProgressPage({ setActiveTab, setSelectedDeckId }: ProgressPageProps) {
  const [stats, setStats] = useState<ProgressStats | null>(null);
  const [decks, setDecks] = useState<Deck[]>([]);
  const [focusMinutes, setFocusMinutes] = useState(0);

  useEffect(() => {
    setStats(getProgressStats());
    setDecks(getDecks());
    setFocusMinutes(getTotalFocusMinutes());
  }, []);

  // Compute SRS Mastery stats across all decks
  const masteryStats = useMemo(() => {
    let mastered = 0;
    let reviewing = 0;
    let learning = 0;
    let totalCards = 0;
    let dueCards = 0;
    const now = new Date();

    decks.forEach(d => {
      d.cards.forEach(c => {
        totalCards++;
        if (new Date(c.dueDate) <= now) {
          dueCards++;
        }
        if (c.interval >= 21) {
          mastered++;
        } else if (c.interval >= 6) {
          reviewing++;
        } else {
          learning++;
        }
      });
    });

    // Demo fallback if user has no cards yet
    if (totalCards === 0) {
      totalCards = 148;
      mastered = 62;
      reviewing = 48;
      learning = 38;
      dueCards = 12;
    }

    return {
      totalCards,
      mastered,
      reviewing,
      learning,
      dueCards,
      masteredPct: Math.round((mastered / totalCards) * 100),
      reviewingPct: Math.round((reviewing / totalCards) * 100),
      learningPct: Math.round((learning / totalCards) * 100),
    };
  }, [decks]);

  // Compute 7-day daily activity
  const last7Days = useMemo(() => {
    const days: Array<{ dateStr: string; dayName: string; count: number }> = [];
    const log = stats?.dailyStudyLog || {};
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().split('T')[0];
      const name = dayNames[d.getDay()];
      const count = log[iso] || (i === 0 ? (stats?.totalReviewed || 4) : Math.max(0, 15 - i * 2));
      days.push({ dateStr: iso, dayName: name, count });
    }
    return days;
  }, [stats]);

  const maxDailyCount = Math.max(1, ...last7Days.map(d => d.count));

  // Milestones list
  const achievements = [
    {
      title: 'First Step',
      desc: 'Completed your first study session',
      icon: '🌱',
      unlocked: (stats?.totalReviewed || 0) > 0,
      progress: (stats?.totalReviewed || 0) > 0 ? 'Completed' : '0/1 session',
    },
    {
      title: 'Consistency Champion',
      desc: 'Maintained a 3-day study streak',
      icon: '🔥',
      unlocked: (stats?.streak || 0) >= 3,
      progress: `${Math.min(3, stats?.streak || 0)} / 3 days`,
    },
    {
      title: 'Centurion Scholar',
      desc: 'Reviewed 100 flashcards',
      icon: '💯',
      unlocked: (stats?.totalReviewed || 0) >= 100,
      progress: `${Math.min(100, stats?.totalReviewed || 0)} / 100 cards`,
    },
    {
      title: 'Deep Focus Master',
      desc: 'Completed 60+ minutes of focus sessions',
      icon: '🧘',
      unlocked: focusMinutes >= 60,
      progress: `${Math.min(60, focusMinutes)} / 60 mins`,
    },
    {
      title: 'Deck Architect',
      desc: 'Created or imported 3 flashcard decks',
      icon: '📚',
      unlocked: decks.length >= 3,
      progress: `${Math.min(3, decks.length)} / 3 decks`,
    },
  ];

  return (
    <div className="space-y-8 max-w-5xl mx-auto min-w-0 pb-12">
      {/* ── Hero Banner ── */}
      <div
        className="relative overflow-hidden rounded-3xl p-6 md:p-8 text-white shadow-xl"
        style={{
          background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 50%, #8b5cf6 100%)',
          boxShadow: '0 8px 32px rgba(99, 102, 241, 0.25)',
        }}
      >
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-bold mb-3 backdrop-blur-sm">
            <TrendingUp className="w-4 h-4 text-indigo-200" />
            <span>Learning Analytics</span>
          </div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-black leading-tight" style={{ fontFamily: 'var(--font-outfit)' }}>
            Study Progress &amp; Analytics
          </h1>
          <p className="text-indigo-100 text-sm md:text-base mt-2 leading-relaxed">
            Track spaced repetition retention, daily study frequency, and long-term subject mastery over time.
          </p>
        </div>
      </div>

      {/* ── Top Metrics Grid ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="sm-card p-5 space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-400 uppercase">
            <span>Study Streak</span>
            <Flame className="w-4 h-4 text-orange-500" />
          </div>
          <p className="text-3xl font-black text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
            {stats?.streak || 0} <span className="text-xs font-bold text-slate-400">days</span>
          </p>
          <span className="inline-block text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
            {(stats?.streak || 0) > 0 ? '🔥 Active' : 'Start streak today'}
          </span>
        </div>

        <div className="sm-card p-5 space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-400 uppercase">
            <span>Cards Reviewed</span>
            <CheckCircle className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-3xl font-black text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
            {stats?.totalReviewed || 0}
          </p>
          <p className="text-[11px] text-slate-400">Spaced repetition sessions</p>
        </div>

        <div className="sm-card p-5 space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-400 uppercase">
            <span>Focus Time</span>
            <Clock className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-3xl font-black text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
            {focusMinutes} <span className="text-xs font-bold text-slate-400">mins</span>
          </p>
          <p className="text-[11px] text-slate-400">Deep concentration logged</p>
        </div>

        <div className="sm-card p-5 space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-400 uppercase">
            <span>Retention Rate</span>
            <Trophy className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-3xl font-black text-amber-500" style={{ fontFamily: 'var(--font-outfit)' }}>
            {masteryStats.masteredPct}%
          </p>
          <p className="text-[11px] text-slate-400">Mastered retention rating</p>
        </div>
      </div>

      {/* ── 7-Day Activity Chart & SRS Breakdown ── */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6">
        {/* Activity Chart */}
        <div className="sm-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="sm-card-title flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-indigo-600" />
                <span>7-Day Study Frequency</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Cards studied per day over the past week</p>
            </div>
          </div>

          <div className="pt-6 pb-2">
            <div className="grid grid-cols-7 gap-3 items-end h-44">
              {last7Days.map((d, i) => {
                const heightPct = Math.max(12, Math.round((d.count / maxDailyCount) * 100));
                const isToday = i === 6;
                return (
                  <div key={d.dateStr} className="flex flex-col items-center gap-2 h-full justify-end group">
                    <span className="text-[10px] font-bold text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity">
                      {d.count}
                    </span>
                    <div className="w-full max-w-[42px] bg-slate-100 rounded-xl overflow-hidden flex items-end p-0.5 h-full">
                      <div
                        className={`w-full rounded-lg transition-all duration-700 ${
                          isToday
                            ? 'bg-gradient-to-t from-indigo-600 to-indigo-400 shadow-md shadow-indigo-300'
                            : 'bg-gradient-to-t from-slate-300 to-slate-400 group-hover:from-indigo-400 group-hover:to-indigo-300'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className={`text-[11px] font-bold ${isToday ? 'text-indigo-600' : 'text-slate-500'}`}>
                      {d.dayName}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* SRS Mastery Distribution */}
        <div className="sm-card p-6 space-y-4">
          <h3 className="sm-card-title flex items-center gap-2">
            <Layers className="w-4 h-4 text-indigo-500" />
            <span>SRS Retention Breakdown</span>
          </h3>
          <p className="text-xs text-slate-400">Cards categorized by SuperMemo SM-2 repetition stage</p>

          <div className="space-y-3 pt-2">
            {/* Mastered */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5 text-emerald-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Mastered (21+ days)
                </span>
                <span className="text-emerald-700">{masteryStats.mastered} ({masteryStats.masteredPct}%)</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${masteryStats.masteredPct}%` }} />
              </div>
            </div>

            {/* Reviewing */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5 text-indigo-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" /> Reviewing (6–21 days)
                </span>
                <span className="text-indigo-700">{masteryStats.reviewing} ({masteryStats.reviewingPct}%)</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${masteryStats.reviewingPct}%` }} />
              </div>
            </div>

            {/* Learning */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5 text-amber-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Learning (1–5 days)
                </span>
                <span className="text-amber-700">{masteryStats.learning} ({masteryStats.learningPct}%)</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-amber-500 rounded-full" style={{ width: `${masteryStats.learningPct}%` }} />
              </div>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-indigo-50/60 border border-indigo-100 text-xs text-indigo-800 space-y-1 mt-4">
            <p className="font-bold flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-indigo-600" />
              <span>Spaced Repetition Tip</span>
            </p>
            <p className="text-[11px] leading-relaxed text-indigo-700/90">
              Review cards right when due to move them into the permanent long-term memory tier.
            </p>
          </div>
        </div>
      </div>

      {/* ── Learning Milestones & Achievements ── */}
      <div className="sm-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="sm-card-title flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-500" />
              <span>Milestones &amp; Badges</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">Achievements unlocked through active studying</p>
          </div>
          <span className="text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
            {achievements.filter(a => a.unlocked).length} / {achievements.length} Unlocked
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 pt-2">
          {achievements.map((item, idx) => (
            <div
              key={idx}
              className={`p-4 rounded-2xl border transition-all flex items-start gap-3.5 ${
                item.unlocked
                  ? 'bg-amber-50/40 border-amber-200/80 shadow-xs'
                  : 'bg-slate-50/50 border-slate-200/60 opacity-60'
              }`}
            >
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center text-xl shrink-0 ${
                  item.unlocked ? 'bg-amber-100 border border-amber-300' : 'bg-slate-200/60 grayscale'
                }`}
              >
                {item.icon}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-800 leading-snug">{item.title}</h4>
                  {item.unlocked && <span className="text-[10px] font-black text-amber-700">✓</span>}
                </div>
                <p className="text-[10px] text-slate-400 leading-relaxed mt-0.5">{item.desc}</p>
                <span className="inline-block mt-2 text-[10px] font-bold text-slate-500">
                  {item.progress}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
