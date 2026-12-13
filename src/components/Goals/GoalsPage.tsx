'use client';

import React, { useState, useEffect } from 'react';
import {
  Target, Plus, CheckCircle, Circle, Trash2, Calendar, Trophy,
  Flame, Clock, BookOpen, Sparkles, Filter, ChevronRight, Check
} from 'lucide-react';
import { Goal, getGoals, saveGoals, addGoal, toggleGoal, updateGoalProgress, deleteGoal } from '@/lib/storage';

interface GoalsPageProps {
  setActiveTab: (tab: string) => void;
}

export default function GoalsPage({ setActiveTab }: GoalsPageProps) {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [filter, setFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);

  // New goal form state
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<'hours' | 'cards' | 'streak' | 'custom'>('hours');
  const [newTarget, setNewTarget] = useState(2);
  const [newUnit, setNewUnit] = useState('hours');
  const [newDeadline, setNewDeadline] = useState('');

  useEffect(() => {
    setGoals(getGoals());
  }, []);

  const handleToggle = (id: string) => {
    toggleGoal(id);
    setGoals(getGoals());
  };

  const handleDelete = (id: string) => {
    deleteGoal(id);
    setGoals(getGoals());
  };

  const handleIncrement = (id: string, delta: number) => {
    const targetGoal = goals.find(g => g.id === id);
    if (!targetGoal) return;
    const nextVal = Math.max(0, Math.min(targetGoal.target * 1.5, Number((targetGoal.current + delta).toFixed(1))));
    updateGoalProgress(id, nextVal);
    setGoals(getGoals());
  };

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    addGoal({
      title: newTitle.trim(),
      category: newCategory,
      target: Number(newTarget),
      current: 0,
      unit: newUnit,
      deadline: newDeadline || undefined,
      completed: false,
    });

    setGoals(getGoals());
    setIsModalOpen(false);
    setNewTitle('');
    setNewTarget(2);
  };

  const handleCategorySelect = (cat: 'hours' | 'cards' | 'streak' | 'custom') => {
    setNewCategory(cat);
    if (cat === 'hours') { setNewUnit('hours'); setNewTarget(2); }
    else if (cat === 'cards') { setNewUnit('cards'); setNewTarget(30); }
    else if (cat === 'streak') { setNewUnit('days'); setNewTarget(7); }
    else { setNewUnit('%'); setNewTarget(100); }
  };

  const filteredGoals = goals.filter(g => {
    if (filter === 'active') return !g.completed;
    if (filter === 'completed') return g.completed;
    return true;
  });

  const totalCount = goals.length;
  const completedCount = goals.filter(g => g.completed).length;
  const completionRate = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const getCategoryMeta = (cat: Goal['category']) => {
    switch (cat) {
      case 'hours': return { color: '#6366f1', bg: '#eef2ff', icon: Clock, label: 'Study Time' };
      case 'cards': return { color: '#3b82f6', bg: '#eff6ff', icon: BookOpen, label: 'Flashcards' };
      case 'streak': return { color: '#f97316', bg: '#fff7ed', icon: Flame, label: 'Streak' };
      default: return { color: '#10b981', bg: '#f0fdf4', icon: Target, label: 'Custom' };
    }
  };

  return (
    <div className="space-y-8 max-w-5xl mx-auto min-w-0 pb-12">
      {/* ── Hero Banner ── */}
      <div
        className="relative overflow-hidden rounded-3xl p-6 md:p-8 text-white shadow-xl"
        style={{
          background: 'linear-gradient(135deg, #d97706 0%, #f59e0b 50%, #f97316 100%)',
          boxShadow: '0 8px 32px rgba(245, 158, 11, 0.25)',
        }}
      >
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-bold mb-3 backdrop-blur-sm">
            <Target className="w-4 h-4 text-amber-200" />
            <span>Target &amp; Milestone Tracking</span>
          </div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-black leading-tight" style={{ fontFamily: 'var(--font-outfit)' }}>
            Study Goals &amp; Milestones
          </h1>
          <p className="text-amber-100 text-sm md:text-base mt-2 leading-relaxed">
            Set deliberate learning objectives, monitor continuous progression, and build lasting study habits.
          </p>
        </div>
      </div>

      {/* ── Summary Stats ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="sm-card p-5 space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-400 uppercase">
            <span>Active Goals</span>
            <Target className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-3xl font-black text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
            {goals.filter(g => !g.completed).length}
          </p>
          <p className="text-[11px] text-slate-400">Goals in progress right now</p>
        </div>

        <div className="sm-card p-5 space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-400 uppercase">
            <span>Completed</span>
            <CheckCircle className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-3xl font-black text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
            {completedCount}
          </p>
          <p className="text-[11px] text-slate-400">Milestones achieved</p>
        </div>

        <div className="sm-card p-5 space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-400 uppercase">
            <span>Achievement Rate</span>
            <Trophy className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-3xl font-black text-indigo-600" style={{ fontFamily: 'var(--font-outfit)' }}>
            {completionRate}%
          </p>
          <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden mt-2">
            <div className="h-full bg-indigo-600 rounded-full transition-all duration-500" style={{ width: `${completionRate}%` }} />
          </div>
        </div>
      </div>

      {/* ── Filter Bar & Add Button ── */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-100 border border-slate-200">
          <button
            onClick={() => setFilter('all')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              filter === 'all' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            All Goals ({totalCount})
          </button>
          <button
            onClick={() => setFilter('active')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              filter === 'active' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            In Progress ({goals.filter(g => !g.completed).length})
          </button>
          <button
            onClick={() => setFilter('completed')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              filter === 'completed' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Done ({completedCount})
          </button>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 active:scale-95 text-white text-xs font-bold transition-all shadow-md shadow-amber-300 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Goal</span>
        </button>
      </div>

      {/* ── Goals Grid ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredGoals.map(goal => {
          const meta = getCategoryMeta(goal.category);
          const Icon = meta.icon;
          const pct = Math.min(100, Math.round((goal.current / goal.target) * 100));

          return (
            <div
              key={goal.id}
              className={`sm-card p-5 space-y-4 transition-all relative ${goal.completed ? 'opacity-80 bg-slate-50/60' : 'hover:shadow-md'}`}
              style={{ borderLeft: `4px solid ${goal.completed ? '#10b981' : meta.color}` }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    onClick={() => handleToggle(goal.id)}
                    className="shrink-0 transition-transform active:scale-90 cursor-pointer"
                    title={goal.completed ? 'Mark as incomplete' : 'Mark as completed'}
                  >
                    {goal.completed ? (
                      <CheckCircle className="w-5 h-5 text-emerald-500" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-300 hover:text-amber-500" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <h4 className={`text-sm font-bold leading-snug truncate ${goal.completed ? 'line-through text-slate-400' : 'text-slate-800'}`} title={goal.title}>
                      {goal.title}
                    </h4>
                    <span className="text-[10px] font-semibold text-slate-400 mt-0.5 inline-block">
                      {meta.label} {goal.deadline ? `· Due ${goal.deadline}` : ''}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => handleDelete(goal.id)}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                  title="Delete Goal"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* Progress bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-600">
                    <strong className="text-slate-900">{goal.current}</strong> / {goal.target} {goal.unit}
                  </span>
                  <span className="font-bold" style={{ color: goal.completed ? '#10b981' : meta.color }}>
                    {pct}%
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${pct}%`,
                      background: goal.completed ? '#10b981' : meta.color,
                    }}
                  />
                </div>
              </div>

              {/* Quick Increment Controls */}
              {!goal.completed && (
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px]">
                  <span className="text-slate-400 font-medium">Quick Log:</span>
                  <div className="flex items-center gap-1.5">
                    {goal.category === 'hours' && (
                      <>
                        <button onClick={() => handleIncrement(goal.id, 0.5)} className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 cursor-pointer">+0.5h</button>
                        <button onClick={() => handleIncrement(goal.id, 1)} className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 cursor-pointer">+1.0h</button>
                      </>
                    )}
                    {goal.category === 'cards' && (
                      <>
                        <button onClick={() => handleIncrement(goal.id, 5)} className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 cursor-pointer">+5</button>
                        <button onClick={() => handleIncrement(goal.id, 10)} className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 cursor-pointer">+10</button>
                      </>
                    )}
                    {goal.category === 'streak' && (
                      <button onClick={() => handleIncrement(goal.id, 1)} className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 cursor-pointer">+1 Day</button>
                    )}
                    {goal.category === 'custom' && (
                      <>
                        <button onClick={() => handleIncrement(goal.id, 10)} className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 cursor-pointer">+10%</button>
                        <button onClick={() => handleIncrement(goal.id, 25)} className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 cursor-pointer">+25%</button>
                      </>
                    )}
                    <button
                      onClick={() => handleToggle(goal.id)}
                      className="px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-bold cursor-pointer"
                    >
                      Done ✓
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {filteredGoals.length === 0 && (
          <div className="col-span-full sm-card p-12 text-center space-y-3 text-slate-400">
            <Target className="w-10 h-10 mx-auto opacity-40 text-amber-500" />
            <h4 className="text-sm font-bold text-slate-700">No goals found</h4>
            <p className="text-xs">Create your first goal to kickstart your daily study consistency!</p>
            <button
              onClick={() => setIsModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-md transition-all cursor-pointer"
            >
              + Create Goal
            </button>
          </div>
        )}
      </div>

      {/* ── Create Goal Modal ── */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-5 animate-pop-in">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <Target className="w-5 h-5 text-amber-500" />
                <h3 className="font-bold text-slate-800 text-base">Create Study Goal</h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateGoal} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">Category</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'hours', label: 'Study Hours', icon: Clock },
                    { id: 'cards', label: 'Flashcards', icon: BookOpen },
                    { id: 'streak', label: 'Study Streak', icon: Flame },
                    { id: 'custom', label: 'Custom Milestone', icon: Target },
                  ].map(c => {
                    const active = newCategory === c.id;
                    const Icon = c.icon;
                    return (
                      <button
                        type="button"
                        key={c.id}
                        onClick={() => handleCategorySelect(c.id as any)}
                        className={`p-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                          active
                            ? 'bg-amber-50 border-amber-400 text-amber-900 shadow-xs'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <Icon className="w-4 h-4 text-amber-500" />
                        <span>{c.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">Goal Description</label>
                <input
                  type="text"
                  placeholder="e.g. Study Operating Systems for 2 hours"
                  value={newTitle}
                  onChange={e => setNewTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-300"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">Target Value</label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={newTarget}
                    onChange={e => setNewTarget(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-300"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">Unit</label>
                  <input
                    type="text"
                    value={newUnit}
                    onChange={e => setNewUnit(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">Target Deadline (Optional)</label>
                <input
                  type="date"
                  value={newDeadline}
                  onChange={e => setNewDeadline(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-300"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-md shadow-amber-300 transition-all cursor-pointer"
                >
                  Save Goal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
