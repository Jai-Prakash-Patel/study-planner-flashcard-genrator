'use client';

import React, { useState, useEffect } from 'react';
import {
  Calendar, BookOpen, Brain, CheckCircle, Clock, Trash2,
  Sparkles, Printer, ChevronRight,
  AlertTriangle, RefreshCw
} from 'lucide-react';
import {
  getActiveSchedule, saveSchedule, deleteSchedule,
  StudySchedule, DayPlan
} from '@/lib/storage';
import { generateStudyPlan } from '@/lib/gemini';

interface PlannerProps {
  setActiveTab: (tab: 'dashboard' | 'planner' | 'flashcards') => void;
  setGenerateFlashcardPayload?: (payload: { topic: string; notes: string }) => void;
}

// Loading Steps
const LOADING_STEPS = [
  'Synthesizing curriculum requirements...',
  'Distributing core concepts into weekly blocks...',
  'Generating optimal daily study durations...',
  'Writing specific, actionable tasks...',
  'Finalizing schedule structure...',
];

// Rate-limit aware error box
function parseRetrySeconds(msg: string): number | null {
  const match = msg.match(/retry in (\d+)/i);
  return match ? parseInt(match[1], 10) : null;
}
function ApiErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const isRL = message.toLowerCase().includes('rate limit') || message.toLowerCase().includes('quota');
  const seconds = isRL ? parseRetrySeconds(message) : null;
  const [countdown, setCountdown] = useState(seconds ?? 0);
  const [canRetry, setCanRetry] = useState(!seconds || seconds === 0);

  useEffect(() => {
    if (!seconds || canRetry) return;
    const t = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) { setCanRetry(true); clearInterval(t); return 0; }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [canRetry, seconds]);

  if (isRL) {
    return (
      <div className="p-4 bg-amber-950/50 border border-amber-500/40 rounded-2xl space-y-2">
        <div className="flex items-center gap-2 text-amber-300 font-extrabold text-xs">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Gemini Rate Limit Reached</span>
        </div>
        <p className="text-[11px] text-amber-200/80 font-medium leading-relaxed">
          Free tier quota hit. Wait a moment and retry, or update your API key.
        </p>
        {!canRetry ? (
          <div className="flex items-center gap-1.5 text-amber-400 font-bold text-xs">
            <Clock className="w-3 h-3" />
            <span>Retry available in {countdown}s…</span>
          </div>
        ) : (
          onRetry && (
            <button onClick={onRetry}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 rounded-xl font-bold text-xs transition-all">
              <RefreshCw className="w-3 h-3" /> Retry
            </button>
          )
        )}
      </div>
    );
  }
  return (
    <div className="p-3.5 bg-rose-950/50 border border-rose-500/35 text-rose-300 text-xs font-bold rounded-xl shadow-[0_0_12px_rgba(244,63,94,0.15)]">
      {message}
    </div>
  );
}

export default function Planner({ setActiveTab, setGenerateFlashcardPayload }: PlannerProps) {
  const [schedule, setSchedule] = useState<StudySchedule | null>(() => getActiveSchedule());
  const [subject, setSubject] = useState('');
  const [difficulty, setDifficulty] = useState('Intermediate');
  const [durationWeeks, setDurationWeeks] = useState(4);
  const [dailyHours, setDailyHours] = useState(2);
  const [focusTopics, setFocusTopics] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const [expandedWeek, setExpandedWeek] = useState<number | null>(1);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (loading) {
      interval = setInterval(() => {
        setLoadingStep(prev => (prev + 1) % LOADING_STEPS.length);
      }, 3000);
    }
    return () => clearInterval(interval);
  }, [loading]);

  const handleCreatePlan = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!subject.trim()) { setErrorMessage('Please specify a subject/topic.'); return; }
    setLoading(true);
    setLoadingStep(0);
    setErrorMessage('');
    try {
      const rawWeeks = await generateStudyPlan(subject, difficulty, durationWeeks, dailyHours, focusTopics);
      const newSchedule: StudySchedule = {
        id: `schedule_${Date.now()}`,
        subject: subject.trim(),
        difficulty, dailyHours, durationWeeks,
        startDate: new Date().toISOString().split('T')[0],
        endDate: new Date(Date.now() + durationWeeks * 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        weeks: rawWeeks.map((w: { week: number; goal: string; days: { day: number; topics: string[]; durationMin: number; actions: string[] }[] }, wi: number) => ({
          week: w.week || (wi + 1),
          goal: w.goal || `Core study for week ${wi + 1}`,
          days: (w.days || []).map((d: { day: number; topics: string[]; durationMin: number; actions: string[] }, di: number) => ({
            day: d.day || (di + 1),
            topics: d.topics || [],
            durationMin: d.durationMin || (dailyHours * 60),
            actions: d.actions || [],
            id: `week-${w.week || (wi + 1)}-day-${d.day || (di + 1)}`
          }))
        })),
        completedDays: [],
        progress: 0,
        createdAt: new Date().toISOString()
      };
      saveSchedule(newSchedule);
      setSchedule(newSchedule);
    } catch (err) {
      setErrorMessage((err as Error).message || 'Failed to generate study plan. Check your API Key.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleDay = (dayId: string) => {
    if (!schedule) return;
    const completedDays = [...schedule.completedDays];
    const idx = completedDays.indexOf(dayId);
    if (idx >= 0) completedDays.splice(idx, 1);
    else completedDays.push(dayId);
    const totalDays = schedule.weeks.reduce((acc, w) => acc + w.days.length, 0);
    const progress = Math.round((completedDays.length / totalDays) * 100);
    const updated = { ...schedule, completedDays, progress };
    saveSchedule(updated);
    setSchedule(updated);
  };

  const handleDeletePlan = () => {
    if (!schedule) return;
    if (confirm('Delete this study plan? All progress will be lost.')) {
      deleteSchedule(schedule.id);
      setSchedule(null);
    }
  };

  const handleGenerateFlashcardsForDay = (day: DayPlan) => {
    if (setGenerateFlashcardPayload) {
      setGenerateFlashcardPayload({
        topic: `${schedule?.subject} - Day ${day.day}: ${day.topics[0] || 'Core'}`,
        notes: `Generate flashcards for these focus subtopics:\n${day.topics.join('\n')}\nTasks:\n${day.actions.join('\n')}`
      });
      setActiveTab('flashcards');
    }
  };

  const totalDays = schedule ? schedule.weeks.reduce((acc, w) => acc + w.days.length, 0) : 0;
  const completedCount = schedule ? schedule.completedDays.length : 0;

  return (
    <div className="space-y-6 animate-fade-up text-slate-100">

      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white" style={{ fontFamily: 'var(--font-outfit)' }}>
            AI Study Planner
          </h1>
          <p className="text-slate-500 text-xs md:text-sm font-medium mt-1">
            Design an intelligent weekly curriculum powered by Gemini AI.
          </p>
        </div>
        {schedule && (
          <div className="self-start sm:self-auto flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-3.5 py-2 border border-violet-500/30 hover:border-violet-500/50 bg-violet-950/30 text-violet-300 rounded-xl text-xs font-bold transition-all shadow-sm"
            >
              <Printer className="w-3.5 h-3.5 text-violet-400" /> Print Plan
            </button>
            <button
              onClick={handleDeletePlan}
              className="flex items-center gap-1.5 px-3.5 py-2 border border-rose-500/30 text-rose-300 bg-rose-950/30 rounded-xl hover:bg-rose-900/50 text-xs font-bold transition-all"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete Plan
            </button>
          </div>
        )}
      </div>

      {loading ? (
        /* ── Loading ── */
        <div className="glowing-card border border-violet-500/25 p-12 md:p-16 flex flex-col items-center justify-center text-center space-y-7">
          <div className="relative flex items-center justify-center">
            <div className="w-20 h-20 rounded-full border-4 border-violet-950 border-t-violet-500 animate-spin" />
            <Brain className="w-7 h-7 text-violet-400 absolute animate-pulse" />
          </div>
          <div className="space-y-2">
            <h3 className="font-extrabold text-xl text-white" style={{ fontFamily: 'var(--font-outfit)' }}>Designing Your Curriculum...</h3>
            <p className="text-violet-400 text-sm font-semibold animate-pulse">{LOADING_STEPS[loadingStep]}</p>
            <p className="text-xs text-slate-500 max-w-xs mx-auto pt-1 font-medium">Synthesizing milestones and daily tasks with Gemini.</p>
          </div>
          {/* Animated progress dots */}
          <div className="flex gap-2">
            {LOADING_STEPS.map((_, i) => (
              <div
                key={i}
                className={`w-2 h-2 rounded-full transition-all duration-300 ${i === loadingStep ? 'bg-violet-400 scale-125' : 'bg-violet-900'}`}
              />
            ))}
          </div>
        </div>

      ) : schedule ? (
        /* ── Schedule View ── */
        <div className="space-y-5">

          {/* Plan overview card */}
          <div className="glowing-card border border-violet-500/20 p-5 flex flex-col sm:flex-row sm:items-center gap-5 bg-gradient-to-r from-violet-950/20 to-[#0a0d1a]/60">
            <div className="flex-1 space-y-1">
              <div className="flex items-center gap-2">
                <span className="badge-violet text-[9px] uppercase tracking-widest">Active Plan</span>
                <span className="badge-emerald text-[9px]">{schedule.difficulty}</span>
              </div>
              <h2 className="text-lg font-black text-white" style={{ fontFamily: 'var(--font-outfit)' }}>{schedule.subject}</h2>
              <p className="text-xs text-slate-500 font-medium">{schedule.durationWeeks} weeks · {schedule.dailyHours}h / day · {completedCount}/{totalDays} days done</p>
            </div>
            <div className="flex flex-col gap-2 sm:items-end min-w-[180px]">
              <div className="flex justify-between text-[10px] text-slate-500 font-bold w-full">
                <span>Overall Progress</span>
                <span className="text-violet-300 font-extrabold">{schedule.progress}%</span>
              </div>
              <div className="progress-bar-track w-full">
                <div className="progress-bar-fill" style={{ width: `${schedule.progress}%` }} />
              </div>
            </div>
          </div>

          {/* Horizontal Timeline Week Selector */}
          <div className="glowing-card border border-white/8 p-5">
            <h3 className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider mb-4">Syllabus Timeline</h3>
            <div className="timeline-track">
              {schedule.weeks.map(week => {
                const total = week.days.length;
                const done  = week.days.filter(d => schedule.completedDays.includes(d.id)).length;
                const isCompleted = done === total;
                const isActive    = expandedWeek === week.week;

                return (
                  <div
                    key={week.week}
                    className={`timeline-week-node ${isActive ? 'active' : ''} ${isCompleted ? 'completed' : ''}`}
                    onClick={() => setExpandedWeek(isActive ? null : week.week)}
                  >
                    <div className="timeline-week-dot text-slate-400">
                      {isCompleted
                        ? <CheckCircle className="w-4 h-4 text-white" />
                        : <span>{week.week}</span>
                      }
                    </div>
                    <div className="mt-2 text-center px-1">
                      <div className="text-[9px] font-extrabold uppercase tracking-wider text-slate-500 whitespace-nowrap">
                        Wk {week.week}
                      </div>
                      <div className="text-[8px] text-slate-600 font-semibold whitespace-nowrap">{done}/{total}</div>
                    </div>
                    {/* Connector line */}
                    {week.week < schedule.weeks.length && (
                      <div className="absolute top-[18px] left-[50%] w-full h-[2px] bg-gradient-to-r from-violet-500/30 to-transparent pointer-events-none" style={{ zIndex: 0 }} />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Selected week goal */}
            {expandedWeek !== null && (() => {
              const wk = schedule.weeks.find(w => w.week === expandedWeek);
              return wk ? (
                <div className="mt-4 pt-4 border-t border-white/8 flex items-center gap-3">
                  <span className="badge-violet">Week {wk.week}</span>
                  <p className="text-sm font-bold text-white">{wk.goal}</p>
                  <div className="ml-auto flex items-center gap-1 text-[10px] text-slate-500 font-bold">
                    <ChevronRight className="w-3 h-3" />
                    {wk.days.filter(d => schedule.completedDays.includes(d.id)).length}/{wk.days.length} days done
                  </div>
                </div>
              ) : null;
            })()}
          </div>

          {/* Day cards for selected week */}
          <div className="space-y-3">
            {schedule.weeks
              .filter(w => w.week === expandedWeek)
              .flatMap(week => week.days.map(day => {
                const isCompleted = schedule.completedDays.includes(day.id);
                return (
                  <div
                    key={day.id}
                    className={`glowing-card p-5 border flex flex-col sm:flex-row sm:items-start justify-between gap-4 transition-all duration-200 ${
                      isCompleted ? 'border-emerald-500/30 bg-emerald-950/10' : 'border-white/8 bg-[#0d1020]/60'
                    }`}
                  >
                    <div className="space-y-4 flex-1 min-w-0">
                      {/* Day header */}
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className={`text-[10px] font-extrabold px-3 py-1 rounded-full border ${
                          isCompleted
                            ? 'bg-emerald-950/60 border-emerald-500/35 text-emerald-300'
                            : 'bg-violet-950/60 border-violet-500/35 text-violet-300'
                        }`}>
                          Day {day.day}
                        </span>
                        <span className="flex items-center gap-1 text-[11px] text-slate-500 font-semibold">
                          <Clock className="w-3.5 h-3.5 text-violet-400/60" />
                          {day.durationMin} min
                        </span>
                        {isCompleted && (
                          <span className="flex items-center gap-1 text-[10px] text-emerald-400 font-extrabold">
                            <CheckCircle className="w-3 h-3" /> Done
                          </span>
                        )}
                      </div>

                      {/* Topics */}
                      <div>
                        <h4 className="text-[10px] font-bold text-violet-400/70 uppercase tracking-wider mb-1.5">Concept Focus</h4>
                        <p className="text-sm font-semibold text-slate-200">{day.topics.join('  ·  ')}</p>
                      </div>

                      {/* Actions */}
                      <div>
                        <h4 className="text-[10px] font-bold text-violet-400/70 uppercase tracking-wider mb-1.5">Practice Goals</h4>
                        <ul className="space-y-1.5">
                          {day.actions.map((act, i) => (
                            <li key={i} className="flex items-start gap-2 text-xs text-slate-400 font-medium">
                              <span className="w-1.5 h-1.5 rounded-full bg-violet-500 shrink-0 mt-1.5 shadow-[0_0_5px_rgba(124,58,237,0.7)]"></span>
                              <span>{act}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex sm:flex-col items-stretch gap-2 shrink-0">
                      <button
                        onClick={() => handleToggleDay(day.id)}
                        className={`flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all border ${
                          isCompleted
                            ? 'bg-emerald-950/60 border-emerald-500/35 text-emerald-300 hover:bg-emerald-900/60'
                            : 'bg-[#070b14] border-white/10 text-violet-300 hover:border-violet-500/40 hover:text-white hover:bg-violet-950/30'
                        }`}
                      >
                        <CheckCircle className="w-4 h-4 text-emerald-400" />
                        <span className="whitespace-nowrap">{isCompleted ? 'Done ✓' : 'Complete'}</span>
                      </button>
                      <button
                        onClick={() => handleGenerateFlashcardsForDay(day)}
                        className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 glow-button text-white rounded-xl text-xs font-bold transition-all shadow-md"
                      >
                        <BookOpen className="w-4 h-4" />
                        <span className="whitespace-nowrap">Make Cards</span>
                      </button>
                    </div>
                  </div>
                );
              }))
            }
            {expandedWeek === null && (
              <div className="glowing-card border border-white/8 p-12 flex flex-col items-center justify-center text-center text-slate-500 space-y-3 bg-[#0d1020]/50">
                <Calendar className="w-8 h-8 opacity-30 text-violet-400" />
                <p className="text-sm font-medium">Select a week from the timeline above to view daily study blocks.</p>
              </div>
            )}
          </div>
        </div>

      ) : (
        /* ── Setup Form ── */
        <div className="max-w-xl mx-auto">
          <div className="glowing-card border border-violet-500/30 p-6 md:p-9 space-y-6">
            <div className="flex items-center gap-4 border-b border-white/8 pb-6">
              <div className="p-3 bg-gradient-to-br from-violet-500/20 to-cyan-500/15 border border-violet-500/30 rounded-2xl shadow-[0_0_14px_rgba(124,58,237,0.2)]">
                <Brain className="w-6 h-6 text-violet-400" />
              </div>
              <div>
                <h3 className="font-extrabold text-lg text-white" style={{ fontFamily: 'var(--font-outfit)' }}>Generate AI Study Plan</h3>
                <p className="text-slate-500 text-xs mt-0.5 font-medium">Gemini will design your personalized weekly curriculum.</p>
              </div>
            </div>

            <form onSubmit={handleCreatePlan} className="space-y-5">
              {/* Subject */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-extrabold text-violet-400 uppercase tracking-widest">Subject / Learning Goal</label>
                <input
                  type="text" value={subject} onChange={e => setSubject(e.target.value)}
                  placeholder="e.g. Next.js App Router, Organic Chemistry, Linear Algebra"
                  className="input-field" required
                />
              </div>

              {/* Difficulty + Daily Hours */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-extrabold text-violet-400 uppercase tracking-widest">Current Level</label>
                  <select
                    value={difficulty} onChange={e => setDifficulty(e.target.value)}
                    className="input-field cursor-pointer"
                  >
                    <option value="Beginner" className="bg-[#070b14]">Beginner</option>
                    <option value="Intermediate" className="bg-[#070b14]">Intermediate</option>
                    <option value="Advanced" className="bg-[#070b14]">Advanced</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-extrabold text-violet-400 uppercase tracking-widest">Daily Hours</label>
                  <select
                    value={dailyHours} onChange={e => setDailyHours(Number(e.target.value))}
                    className="input-field cursor-pointer"
                  >
                    <option value="1" className="bg-[#070b14]">1 hour / day</option>
                    <option value="2" className="bg-[#070b14]">2 hours / day</option>
                    <option value="3" className="bg-[#070b14]">3 hours / day</option>
                    <option value="4" className="bg-[#070b14]">4+ hours / day</option>
                  </select>
                </div>
              </div>

              {/* Duration Slider */}
              <div className="space-y-3 bg-[#070b14]/70 border border-white/8 p-4 rounded-2xl">
                <div className="flex justify-between text-xs font-bold text-slate-400 uppercase tracking-wide">
                  <span>Duration</span>
                  <span className="text-violet-300 font-black">{durationWeeks} Weeks</span>
                </div>
                <input
                  type="range" min="1" max="8" value={durationWeeks}
                  onChange={e => setDurationWeeks(Number(e.target.value))}
                  className="w-full h-1.5 bg-violet-950 rounded-lg appearance-none cursor-pointer accent-violet-500"
                />
                <div className="flex justify-between text-[9px] text-slate-600 font-bold tracking-wide uppercase">
                  <span>1 week</span><span>8 weeks</span>
                </div>
              </div>

              {/* Focus Areas */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-extrabold text-violet-400 uppercase tracking-widest">Focus Areas (Optional)</label>
                <textarea
                  value={focusTopics} onChange={e => setFocusTopics(e.target.value)}
                  placeholder="e.g. Focus on middleware patterns. Skip setup basics. Use code examples."
                  className="input-field min-h-[80px] resize-none"
                />
              </div>

              {errorMessage && (
                <ApiErrorBox
                  message={errorMessage}
                  onRetry={() => { setErrorMessage(''); handleCreatePlan(); }}
                />
              )}

              <button
                type="submit"
                className="w-full py-3.5 glow-button flex items-center justify-center gap-2 rounded-xl font-bold text-sm shadow-lg shadow-violet-500/25 hover:scale-[1.01] transition-transform"
              >
                <Sparkles className="w-4 h-4" />
                Generate Study Schedule
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Print-only schedule */}
      {schedule && (
        <div className="print-only-section">
          <div className="border-b border-slate-300 pb-4 mb-6">
            <h1 className="text-2xl font-black text-slate-800">{schedule.subject} — Study Plan</h1>
            <p className="text-xs text-slate-500 mt-1">
              Level: <span className="font-bold text-violet-700">{schedule.difficulty}</span> · {schedule.durationWeeks} Weeks · {schedule.dailyHours}h daily
            </p>
          </div>
          <div className="space-y-6">
            {schedule.weeks.map(week => (
              <div key={week.week} className="page-break-inside-avoid border border-slate-200 p-5 rounded-2xl space-y-3 bg-white text-slate-800">
                <h3 className="text-base font-black text-violet-700 border-b border-slate-100 pb-2">Week {week.week}: {week.goal}</h3>
                <div className="space-y-4">
                  {week.days.map(day => (
                    <div key={day.id} className="pl-4 border-l-2 border-violet-200 space-y-1">
                      <div className="font-extrabold text-xs text-slate-700">Day {day.day} · {day.durationMin} min</div>
                      <div className="text-xs text-slate-600"><span className="font-bold">Topics:</span> {day.topics.join('  ·  ')}</div>
                      <div className="text-xs text-slate-600">
                        <span className="font-bold">Tasks:</span>
                        <ul className="list-disc list-inside mt-1 ml-1 space-y-0.5">
                          {day.actions.map((act, i) => <li key={i}>{act}</li>)}
                        </ul>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
