'use client';

import React, { useState, useEffect } from 'react';
import {
  BookOpen, Plus, Trash2, Play, Sparkles, Eye, CheckCircle,
  HelpCircle, X, Printer, Shuffle, BarChart2, Target,
  AlertTriangle, RefreshCw, Clock
} from 'lucide-react';
import { getDecks, saveDeck, deleteDeck, recordReviewSession, Deck, Flashcard } from '@/lib/storage';
import { calculateSRS } from '@/lib/srs';
import { generateFlashcards } from '@/lib/gemini';
import { renderMarkdown } from '@/lib/markdown';

interface FlashcardsProps {
  generatePayload: { topic: string; notes: string } | null;
  clearGeneratePayload: () => void;
  selectedDeckId: string | null;
  setSelectedDeckId: (id: string | null) => void;
}

// Grade result tracker for difficulty distribution
type GradeLabel = 'Again' | 'Hard' | 'Good' | 'Easy';
type GradeTally = Record<GradeLabel, number>;

// Parse retry seconds from rate-limit error
function parseRetrySeconds(msg: string): number | null {
  const match = msg.match(/retry in (\d+)/i);
  return match ? parseInt(match[1], 10) : null;
}
function isRateLimitError(msg: string) {
  return msg.toLowerCase().includes('rate limit') || msg.toLowerCase().includes('quota');
}

// Smart error display
function ApiErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const rl = isRateLimitError(message);
  const seconds = rl ? parseRetrySeconds(message) : null;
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

  if (rl) {
    return (
      <div className="p-4 bg-amber-950/50 border border-amber-500/40 rounded-2xl space-y-2">
        <div className="flex items-center gap-2 text-amber-300 font-extrabold text-xs">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Gemini Rate Limit Reached</span>
        </div>
        <p className="text-[11px] text-amber-200/80 font-medium leading-relaxed">
          Free tier quota hit across all available models. Wait a moment and try again, or use a fresh API key.
        </p>
        {!canRetry ? (
          <div className="flex items-center gap-1.5 text-amber-400 font-bold text-xs">
            <Clock className="w-3 h-3" />
            <span>Retry available in {countdown}s…</span>
          </div>
        ) : (
          onRetry && (
            <button
              onClick={onRetry}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 rounded-xl font-bold text-xs transition-all"
            >
              <RefreshCw className="w-3 h-3" /> Retry Generation
            </button>
          )
        )}
      </div>
    );
  }

  return (
    <div className="p-3.5 bg-rose-950/40 border border-rose-500/35 text-rose-300 text-xs font-bold rounded-xl">
      {message}
    </div>
  );
}

export default function Flashcards({ generatePayload, clearGeneratePayload, selectedDeckId, setSelectedDeckId }: FlashcardsProps) {
  const [decks, setDecks] = useState<Deck[]>([]);
  const [topic, setTopic] = useState('');
  const [notes, setNotes] = useState('');
  const [cardCount, setCardCount] = useState(10);
  const [newDeckName, setNewDeckName] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [viewMode, setViewMode] = useState<'browse' | 'study' | 'generate'>('browse');
  const [activeDeck, setActiveDeck] = useState<Deck | null>(null);
  const [studyCards, setStudyCards] = useState<Flashcard[]>([]);
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [studyComplete, setStudyComplete] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [gradeTally, setGradeTally] = useState<GradeTally>({ Again: 0, Hard: 0, Good: 0, Easy: 0 });
  const [isShuffleAll, setIsShuffleAll] = useState(false);

  const handlePrintDeck = (deck: Deck, e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveDeck(deck);
    setTimeout(() => { window.print(); }, 150);
  };

  const handleStartStudy = (deck: Deck) => {
    const now = new Date();
    let cards = deck.cards.filter(c => new Date(c.dueDate) <= now);
    if (cards.length === 0) cards = [...deck.cards];
    cards.sort(() => Math.random() - 0.5);
    setActiveDeck(deck);
    setStudyCards(cards);
    setCurrentCardIndex(0);
    setIsFlipped(false);
    setShowHint(false);
    setStudyComplete(false);
    setReviewedCount(0);
    setGradeTally({ Again: 0, Hard: 0, Good: 0, Easy: 0 });
    setIsShuffleAll(false);
    setViewMode('study');
  };

  const loadDecks = () => {
    const list = getDecks();
    setDecks(list);
    if (selectedDeckId) {
      const target = list.find(d => d.id === selectedDeckId);
      if (target) handleStartStudy(target);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadDecks();
    }, 0);
    return () => clearTimeout(timer);
  }, [selectedDeckId]);

  useEffect(() => {
    if (generatePayload) {
      const timer = setTimeout(() => {
        setTopic(generatePayload.topic);
        setNotes(generatePayload.notes);
        setViewMode('generate');
        clearGeneratePayload();
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [generatePayload]);

  // Shuffle All Due cards across ALL decks
  const handleShuffleAllDue = () => {
    const now = new Date();
    const allDue: Flashcard[] = [];
    decks.forEach(deck => {
      deck.cards.filter(c => new Date(c.dueDate) <= now).forEach(c => {
        allDue.push({ ...c, id: `${deck.id}::${c.id}` }); // encode deck info
      });
    });
    if (allDue.length === 0) {
      // No due cards — pick random from all
      decks.forEach(deck => deck.cards.forEach(c => allDue.push({ ...c, id: `${deck.id}::${c.id}` })));
    }
    allDue.sort(() => Math.random() - 0.5);
    setActiveDeck({ id: '__shuffle__', name: 'Shuffle All Decks', description: 'Mixed review from all decks', createdAt: '', cards: allDue });
    setStudyCards(allDue);
    setCurrentCardIndex(0);
    setIsFlipped(false);
    setShowHint(false);
    setStudyComplete(false);
    setReviewedCount(0);
    setGradeTally({ Again: 0, Hard: 0, Good: 0, Easy: 0 });
    setIsShuffleAll(true);
    setViewMode('study');
  };

  const handleCreateDeckManually = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeckName.trim()) return;
    saveDeck({ id: `deck_${Date.now()}`, name: newDeckName.trim(), description: 'Custom deck.', createdAt: new Date().toISOString(), cards: [] });
    setNewDeckName('');
    loadDecks();
  };

  const handleDeleteDeck = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm('Delete this deck?')) {
      deleteDeck(id);
      if (selectedDeckId === id) setSelectedDeckId(null);
      loadDecks();
    }
  };

  const handleAISubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!topic.trim()) { setErrorMessage('Please provide a topic.'); return; }
    setLoading(true);
    setErrorMessage('');
    try {
      const generated = await generateFlashcards(notes, topic, cardCount);
      const newDeck: Deck = {
        id: `deck_${Date.now()}`,
        name: topic.trim(),
        description: `AI-generated deck for ${topic.trim()}`,
        createdAt: new Date().toISOString(),
        cards: generated.map((c: { question: string; answer: string; hint?: string }, i: number) => ({
          id: `card_${Date.now()}_${i}`,
          question: c.question, answer: c.answer, hint: c.hint || '',
          interval: 1, repetitions: 0, easeFactor: 2.5,
          dueDate: new Date().toISOString()
        }))
      };
      saveDeck(newDeck);
      setTopic(''); setNotes('');
      loadDecks();
      setViewMode('browse');
    } catch (err) {
      setErrorMessage((err as Error).message || 'Generation failed. Check your API key.');
    } finally {
      setLoading(false);
    }
  };

  const handleGradeCard = (quality: number, label: GradeLabel) => {
    if (!activeDeck || studyCards.length === 0) return;
    const card = studyCards[currentCardIndex];

    // For shuffle-all mode, just tally and skip saving (no deck reference)
    if (!isShuffleAll) {
      const [deckIdRef, cardIdRef] = card.id.includes('::')
        ? card.id.split('::')
        : [activeDeck.id, card.id];
      const targetDeck = decks.find(d => d.id === deckIdRef) || activeDeck;
      const realCardId = cardIdRef || card.id;
      const updated = calculateSRS({ ...card, id: realCardId }, quality);
      const updatedCards = targetDeck.cards.map(c => c.id === realCardId ? updated : c);
      saveDeck({ ...targetDeck, cards: updatedCards });
    } else {
      // For shuffle-all, parse deck id and save per-deck
      const [deckId, cardId] = card.id.split('::');
      const targetDeck = decks.find(d => d.id === deckId);
      if (targetDeck && cardId) {
        const updated = calculateSRS({ ...card, id: cardId }, quality);
        const updatedCards = targetDeck.cards.map(c => c.id === cardId ? updated : c);
        saveDeck({ ...targetDeck, cards: updatedCards });
      }
    }

    setGradeTally(prev => ({ ...prev, [label]: prev[label] + 1 }));
    setReviewedCount(prev => prev + 1);

    if (currentCardIndex + 1 < studyCards.length) {
      setIsFlipped(false);
      setShowHint(false);
      setTimeout(() => setCurrentCardIndex(prev => prev + 1), 200);
    } else {
      recordReviewSession(reviewedCount + 1);
      setStudyComplete(true);
    }
  };

  const handleFinishStudy = () => {
    setSelectedDeckId(null);
    loadDecks();
    setViewMode('browse');
    setIsShuffleAll(false);
  };

  const grades: { label: GradeLabel; quality: number; color: string; sub: string; barColor: string }[] = [
    { label: 'Again', quality: 0, color: 'bg-rose-950/60 border-rose-500/40 text-rose-300 hover:bg-rose-900/60',    sub: '+1d',  barColor: '#f43f5e' },
    { label: 'Hard',  quality: 3, color: 'bg-amber-950/60 border-amber-500/40 text-amber-300 hover:bg-amber-900/60', sub: '+3d',  barColor: '#f59e0b' },
    { label: 'Good',  quality: 4, color: 'bg-violet-950/60 border-violet-500/40 text-violet-300 hover:bg-violet-900/60', sub: '+6d', barColor: '#7c3aed' },
    { label: 'Easy',  quality: 5, color: 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/60', sub: '+12d+', barColor: '#10b981' },
  ];

  const totalDueAcrossDecks = decks.reduce((acc, d) => {
    return acc + d.cards.filter(c => new Date(c.dueDate) <= new Date()).length;
  }, 0);

  const totalCards = decks.reduce((acc, d) => acc + d.cards.length, 0);

  return (
    <div className="space-y-6 animate-fade-up text-slate-100">

      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white" style={{ fontFamily: 'var(--font-outfit)' }}>
            {viewMode === 'browse' && 'Flashcard Decks'}
            {viewMode === 'generate' && 'AI Flashcard Generator'}
            {viewMode === 'study' && (activeDeck?.name || 'Study Session')}
          </h1>
          <p className="text-slate-500 text-xs md:text-sm font-medium mt-1">
            {viewMode === 'browse' && 'Spaced repetition-powered active recall library.'}
            {viewMode === 'generate' && 'Paste course notes or topics to synthesize study cards with Gemini AI.'}
            {viewMode === 'study' && `${studyCards.length} cards in this review session`}
          </p>
        </div>
        {viewMode !== 'browse' && (
          <div className="self-start sm:self-auto flex items-center gap-2">
            {viewMode === 'study' && activeDeck && !isShuffleAll && (
              <button
                onClick={() => window.print()}
                className="flex items-center gap-1.5 px-3.5 py-2 border border-violet-500/35 text-violet-300 bg-violet-950/35 rounded-xl hover:bg-violet-900/50 text-xs font-bold transition-all"
              >
                <Printer className="w-3.5 h-3.5 text-violet-400" /> Print
              </button>
            )}
            <button
              onClick={handleFinishStudy}
              className="flex items-center gap-1.5 px-3.5 py-2 border border-white/10 hover:border-white/20 bg-[#0f1426]/70 text-slate-400 rounded-xl text-xs font-bold transition-all"
            >
              <X className="w-3.5 h-3.5" /> Back to Decks
            </button>
          </div>
        )}
      </div>

      {/* ── BROWSE MODE ── */}
      {viewMode === 'browse' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-2 space-y-4">

            {/* Quick action bar */}
            {decks.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 glowing-card border border-white/8 bg-[#0a0d1a]/60">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <span className="badge-violet">{totalCards} cards</span>
                    {totalDueAcrossDecks > 0 && (
                      <span className="badge-amber">{totalDueAcrossDecks} due now</span>
                    )}
                  </div>
                </div>
                <button
                  onClick={handleShuffleAllDue}
                  className="flex items-center gap-2 glow-button px-4 py-2 rounded-xl text-xs font-extrabold"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  {totalDueAcrossDecks > 0 ? `Shuffle ${totalDueAcrossDecks} Due` : 'Shuffle All Cards'}
                </button>
              </div>
            )}

            {/* Deck Grid */}
            {decks.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {decks.map((deck, idx) => {
                  const due = deck.cards.filter(c => new Date(c.dueDate) <= new Date()).length;
                  const mastered = deck.cards.filter(c => c.repetitions >= 3 && new Date(c.dueDate) > new Date()).length;
                  const masteryPct = deck.cards.length > 0 ? Math.round((mastered / deck.cards.length) * 100) : 0;
                  const colorPairs = [
                    { accent: 'text-violet-300', border: 'border-violet-500/25 hover:border-violet-400/50', dot: 'bg-violet-500' },
                    { accent: 'text-emerald-300', border: 'border-emerald-500/25 hover:border-emerald-400/50', dot: 'bg-emerald-500' },
                    { accent: 'text-cyan-300',    border: 'border-cyan-500/25 hover:border-cyan-400/50',    dot: 'bg-cyan-500' },
                    { accent: 'text-amber-300',   border: 'border-amber-500/25 hover:border-amber-400/50',   dot: 'bg-amber-500' },
                  ];
                  const cp = colorPairs[idx % colorPairs.length];
                  return (
                    <div
                      key={deck.id}
                      onClick={() => handleStartStudy(deck)}
                      className={`glowing-card border ${cp.border} p-5 flex flex-col justify-between h-52 cursor-pointer group bg-[#0d1020]/80 backdrop-blur-2xl rounded-3xl shadow-xl transition-all duration-300 hover:-translate-y-1.5`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 font-black text-xs border ${cp.border} ${cp.accent} bg-white/4`}>
                              {deck.name.substring(0, 2).toUpperCase()}
                            </div>
                            <h3 className={`font-extrabold text-sm text-white group-hover:${cp.accent} transition-colors truncate`}>
                              {deck.name}
                            </h3>
                          </div>
                          <div className="flex items-center gap-1 shrink-0 opacity-70 group-hover:opacity-100 transition-opacity">
                            <button onClick={e => handlePrintDeck(deck, e)}
                              className="p-1.5 rounded-xl text-slate-500 hover:text-violet-300 hover:bg-violet-950/50 transition-all border border-transparent hover:border-violet-500/30"
                              title="Print Deck"><Printer className="w-3.5 h-3.5" /></button>
                            <button onClick={e => handleDeleteDeck(deck.id, e)}
                              className="p-1.5 rounded-xl text-slate-500 hover:text-rose-400 hover:bg-rose-950/50 transition-all border border-transparent hover:border-rose-500/30"
                              title="Delete Deck"><Trash2 className="w-3.5 h-3.5" /></button>
                          </div>
                        </div>
                        <p className="text-xs text-slate-500 font-medium line-clamp-2 leading-relaxed">{deck.description}</p>
                      </div>

                      {/* Mastery bar + footer */}
                      <div className="space-y-2.5">
                        <div className="space-y-1">
                          <div className="flex justify-between text-[9px] font-bold text-slate-500 uppercase">
                            <span>Mastery</span>
                            <span className={cp.accent}>{masteryPct}%</span>
                          </div>
                          <div className="progress-bar-track-sm">
                            <div className="progress-bar-fill-sm" style={{ width: `${masteryPct}%`, background: 'linear-gradient(90deg, #7c3aed, #06b6d4)' }} />
                          </div>
                        </div>
                        <div className="flex items-center justify-between border-t border-white/6 pt-2">
                          <div className="flex gap-1.5">
                            <span className={`text-[10px] font-extrabold badge-violet`}>{deck.cards.length} cards</span>
                            {due > 0
                              ? <span className="badge-amber text-[10px]">{due} due</span>
                              : <span className="badge-emerald text-[10px]">Mastered ✓</span>
                            }
                          </div>
                          <div className={`flex items-center gap-1.5 text-xs font-extrabold ${cp.accent} group-hover:translate-x-1 transition-transform`}>
                            <span>Study</span>
                            <Play className="w-3.5 h-3.5 fill-current" />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="glowing-card border border-white/8 p-14 text-center flex flex-col items-center space-y-5">
                <div className="w-20 h-20 bg-violet-950/30 border border-violet-500/25 rounded-3xl flex items-center justify-center float-anim">
                  <BookOpen className="w-9 h-9 text-violet-400" />
                </div>
                <div>
                  <h3 className="font-extrabold text-white text-base" style={{ fontFamily: 'var(--font-outfit)' }}>No Flashcard Decks</h3>
                  <p className="text-xs text-slate-500 max-w-sm mt-1.5 mx-auto leading-relaxed font-medium">
                    Generate highly personalized flashcards from textbook notes or custom topics.
                  </p>
                </div>
                <button
                  onClick={() => setViewMode('generate')}
                  className="glow-button flex items-center gap-1.5 px-6 py-2.5 text-xs font-bold rounded-xl"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Synthesize with AI
                </button>
              </div>
            )}
          </div>

          {/* Sidebar */}
          <div className="space-y-4">
            {/* AI Generator CTA */}
            <div className="glowing-card border border-violet-500/25 bg-gradient-to-br from-violet-950/30 to-[#0a0d1a]/70 p-5 space-y-4">
              <div className="p-2.5 bg-violet-500/15 border border-violet-500/25 w-fit rounded-xl text-violet-400">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-extrabold text-white text-sm" style={{ fontFamily: 'var(--font-outfit)' }}>AI Card Synthesizer</h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed font-medium">
                  Paste lecture slides, study sheets or definitions. Gemini parses active-recall card decks automatically.
                </p>
              </div>
              <button
                onClick={() => setViewMode('generate')}
                className="w-full py-2.5 glow-button text-xs font-bold rounded-xl flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" /> Launch Generator
              </button>
            </div>

            {/* Manual Deck Creator */}
            <div className="glowing-card border border-white/8 p-5 space-y-4 bg-[#0d1020]/60">
              <h3 className="font-extrabold text-white text-sm border-b border-white/8 pb-2" style={{ fontFamily: 'var(--font-outfit)' }}>
                Create Custom Deck
              </h3>
              <form onSubmit={handleCreateDeckManually} className="space-y-3">
                <input
                  type="text"
                  placeholder="e.g. Physics Formulae, French Vocab"
                  value={newDeckName}
                  onChange={e => setNewDeckName(e.target.value)}
                  className="input-field text-xs"
                  required
                />
                <button type="submit" className="w-full py-2.5 border border-violet-500/35 bg-violet-950/35 hover:bg-violet-900/45 text-violet-300 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5">
                  <Plus className="w-4 h-4 text-violet-400" /> Create Empty Deck
                </button>
              </form>
            </div>

            {/* Stats summary */}
            {decks.length > 0 && (
              <div className="glowing-card border border-cyan-500/20 bg-[#061418]/60 p-5 space-y-3">
                <h3 className="font-extrabold text-cyan-300 text-xs uppercase tracking-wider border-b border-white/8 pb-2" style={{ fontFamily: 'var(--font-outfit)' }}>
                  Collection Stats
                </h3>
                <div className="space-y-2">
                  {[
                    { label: 'Total Decks', value: decks.length, color: 'text-violet-300' },
                    { label: 'Total Cards', value: totalCards, color: 'text-cyan-300' },
                    { label: 'Cards Due', value: totalDueAcrossDecks, color: 'text-amber-300' },
                  ].map(({ label, value, color }) => (
                    <div key={label} className="flex justify-between items-center text-xs">
                      <span className="text-slate-500 font-semibold">{label}</span>
                      <span className={`${color} font-extrabold`}>{value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── GENERATE MODE ── */}
      {viewMode === 'generate' && (
        <div className="max-w-xl mx-auto">
          <div className="glowing-card border border-violet-500/25 p-6 md:p-8 space-y-6">
            <div className="flex items-center gap-3.5 border-b border-white/8 pb-5">
              <div className="p-3 bg-violet-500/15 border border-violet-500/25 rounded-2xl text-violet-300">
                <Sparkles className="w-5 h-5 animate-pulse text-violet-400" />
              </div>
              <div>
                <h3 className="font-extrabold text-lg text-white" style={{ fontFamily: 'var(--font-outfit)' }}>Synthesize Flashcards</h3>
                <p className="text-slate-500 text-xs mt-0.5 font-medium">Gemini turns your course contents into active recall flashcards.</p>
              </div>
            </div>

            {loading ? (
              <div className="py-14 flex flex-col items-center justify-center space-y-4">
                <div className="relative w-14 h-14">
                  <div className="absolute inset-0 rounded-full border-4 border-violet-950 border-t-violet-500 animate-spin" />
                  <Sparkles className="absolute inset-0 m-auto w-5 h-5 text-violet-400 animate-pulse" />
                </div>
                <div className="text-center space-y-1">
                  <h4 className="font-extrabold text-white text-sm" style={{ fontFamily: 'var(--font-outfit)' }}>Processing Notes & Curriculum...</h4>
                  <p className="text-xs text-slate-500 font-medium">Drafting card prompts, explanations and hints.</p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleAISubmit} className="space-y-5">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-extrabold text-violet-400 uppercase tracking-widest">Topic Title</label>
                  <input
                    type="text" value={topic} onChange={e => setTopic(e.target.value)}
                    placeholder="e.g. Organic Chemistry, Quantum Physics"
                    className="input-field" required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-extrabold text-violet-400 uppercase tracking-widest">Reference Materials / Slides (Optional)</label>
                  <textarea
                    value={notes} onChange={e => setNotes(e.target.value)}
                    placeholder="Paste definitions, textbook excerpts or summary lists..."
                    className="input-field min-h-[140px] resize-none"
                  />
                </div>
                <div className="space-y-3 bg-[#070b14]/70 border border-white/8 p-4 rounded-2xl">
                  <div className="flex justify-between text-xs font-bold uppercase tracking-wide text-slate-400">
                    <span>Target Deck Size</span>
                    <span className="text-violet-300 font-black">{cardCount} Cards</span>
                  </div>
                  <input
                    type="range" min="5" max="20" step="5" value={cardCount}
                    onChange={e => setCardCount(Number(e.target.value))}
                    className="w-full h-1.5 bg-violet-950 rounded-lg appearance-none cursor-pointer accent-violet-500"
                  />
                  <div className="flex justify-between text-[9px] text-slate-600 font-bold uppercase">
                    <span>5 Cards</span><span>20 Cards</span>
                  </div>
                </div>
                {errorMessage && (
                  <ApiErrorBox message={errorMessage} onRetry={() => { setErrorMessage(''); handleAISubmit(); }} />
                )}
                <button type="submit" className="w-full py-3.5 glow-button flex items-center justify-center gap-2 rounded-xl font-bold text-sm">
                  <Sparkles className="w-4 h-4" /> Synthesize Flashcards
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ── STUDY MODE ── */}
      {viewMode === 'study' && (
        <div className="flex flex-col items-center max-w-lg mx-auto space-y-6">
          {studyComplete ? (
            // Study Complete Screen with Difficulty Distribution
            <div className="glowing-card border border-violet-500/25 p-8 md:p-10 text-center flex flex-col items-center space-y-6 w-full">
              <div className="p-5 bg-emerald-950/50 border border-emerald-500/35 rounded-full text-emerald-400 float-anim">
                <CheckCircle className="w-12 h-12" />
              </div>
              <div>
                <h3 className="font-extrabold text-2xl text-white" style={{ fontFamily: 'var(--font-outfit)' }}>Session Complete! 🎉</h3>
                <p className="text-slate-400 text-sm max-w-sm mx-auto mt-2 leading-relaxed font-medium">
                  {isShuffleAll ? 'Great mixed review! ' : ''}Your retention score has been recorded. SM-2 spaced repetition has queued your next intervals.
                </p>
              </div>

              {/* Difficulty Distribution Chart */}
              <div className="w-full bg-[#070b14]/70 border border-white/8 rounded-3xl p-5 space-y-4">
                <div className="flex items-center gap-2 mb-4">
                  <BarChart2 className="w-4 h-4 text-violet-400" />
                  <span className="text-xs font-extrabold text-slate-300 uppercase tracking-wider">Difficulty Breakdown</span>
                  <span className="badge-violet ml-auto">{reviewedCount} cards</span>
                </div>
                <div className="flex items-end justify-center gap-5 h-24">
                  {grades.map(g => {
                    const count = gradeTally[g.label];
                    const pct = reviewedCount > 0 ? (count / reviewedCount) : 0;
                    const barH = Math.round(pct * 80) + 4; // min 4px
                    return (
                      <div key={g.label} className="flex flex-col items-center gap-1.5">
                        <span className="text-[10px] font-extrabold text-slate-400">{count}</span>
                        <div
                          className="diff-bar w-8 rounded-md"
                          style={{ height: `${barH}px`, backgroundColor: g.barColor, opacity: count > 0 ? 1 : 0.2 }}
                        />
                        <span className="text-[9px] font-bold uppercase tracking-wide" style={{ color: g.barColor }}>{g.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-violet-950/40 border border-violet-500/30 px-6 py-2.5 rounded-2xl text-xs text-violet-300 font-bold">
                Cards Reviewed: <span className="font-black text-violet-200">{reviewedCount}</span>
              </div>
              <button onClick={handleFinishStudy} className="glow-button px-8 py-3 rounded-xl text-sm font-bold shadow-md">
                Return to Decks
              </button>
            </div>
          ) : studyCards.length > 0 ? (
            <div className="w-full space-y-5">
              {/* Progress bar */}
              <div className="flex items-center justify-between text-xs text-slate-500 font-bold px-1 uppercase tracking-wider">
                <span>Card {currentCardIndex + 1} / {studyCards.length}</span>
                <span className="text-violet-400">{Math.round(((currentCardIndex + 1) / studyCards.length) * 100)}%</span>
              </div>
              <div className="progress-bar-track">
                <div className="progress-bar-fill" style={{ width: `${((currentCardIndex + 1) / studyCards.length) * 100}%` }} />
              </div>

              {/* 3D Flashcard */}
              <div className="flex justify-center py-2">
                <div className="flashcard-scene" onClick={() => setIsFlipped(!isFlipped)}>
                  <div className={`flashcard-inner ${isFlipped ? 'is-flipped' : ''}`}>
                    {/* Front */}
                    <div className="flashcard-front">
                      <div className="absolute top-4 left-4 text-[9px] uppercase font-black tracking-widest text-violet-300 bg-violet-950/90 border border-violet-500/50 px-3 py-1 rounded-full">
                        Question
                      </div>
                      <div className="flex-grow flex items-center justify-center w-full px-2 pt-6 text-slate-100">
                        {renderMarkdown(studyCards[currentCardIndex].question, true)}
                      </div>
                      {studyCards[currentCardIndex].hint && (
                        <>
                          <button
                            className="flex items-center gap-1.5 text-[10px] text-slate-400 hover:text-violet-300 font-bold transition-colors mb-2 shrink-0 border border-violet-500/25 bg-[#070b14]/60 px-2.5 py-1 rounded-lg"
                            onClick={e => { e.stopPropagation(); setShowHint(!showHint); }}
                          >
                            <HelpCircle className="w-3 h-3 text-violet-400" />
                            {showHint ? 'Hide Hint' : 'Reveal Hint'}
                          </button>
                          {showHint && (
                            <div className="p-3.5 rounded-2xl bg-violet-950/50 border border-violet-500/30 text-xs text-violet-200 leading-relaxed font-semibold max-h-[76px] overflow-y-auto w-full animate-slide-up">
                              {renderMarkdown(studyCards[currentCardIndex].hint || '')}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                    {/* Back */}
                    <div className="flashcard-back">
                      <div className="absolute top-4 left-4 text-[9px] uppercase font-black tracking-widest text-emerald-300 bg-emerald-950/90 border border-emerald-500/50 px-3 py-1 rounded-full">
                        Answer
                      </div>
                      <div className="flex-grow flex items-center justify-center w-full px-2 pt-6 overflow-y-auto max-h-[175px] text-slate-100">
                        {renderMarkdown(studyCards[currentCardIndex].answer)}
                      </div>
                      <div className="text-[9px] text-emerald-400 font-bold uppercase tracking-widest mt-2 shrink-0">
                        Rate difficulty to schedule next review
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="space-y-4">
                {!isFlipped && (
                  <div className="text-center">
                    <button
                      onClick={() => setIsFlipped(true)}
                      className="inline-flex items-center gap-1.5 text-xs text-violet-300 font-bold py-2.5 px-6 bg-violet-950/50 border border-violet-500/40 hover:border-violet-400 rounded-full hover:bg-violet-900/60 transition-all hover:scale-105 hover:shadow-[0_0_14px_rgba(124,58,237,0.3)]"
                    >
                      <Eye className="w-4 h-4 text-violet-400" /> Show Answer
                    </button>
                  </div>
                )}
                {isFlipped && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 animate-slide-up">
                    {grades.map(g => (
                      <button
                        key={g.label}
                        onClick={() => handleGradeCard(g.quality, g.label)}
                        className={`flex flex-col items-center justify-center py-3.5 px-2 border rounded-2xl text-center transition-all hover:-translate-y-0.5 hover:shadow-lg ${g.color}`}
                      >
                        <span className="text-xs font-black block">{g.label}</span>
                        <span className="text-[9.5px] opacity-75 mt-0.5 block font-bold font-mono">{g.sub}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="glowing-card border border-violet-500/25 p-10 text-center flex flex-col items-center space-y-4 w-full bg-[#0d1020]/60">
              <Target className="w-10 h-10 text-violet-400 opacity-40" />
              <p className="text-slate-500 text-xs font-bold">No cards inside this deck.</p>
              <button onClick={() => setViewMode('generate')} className="glow-button py-2 px-5 text-xs font-bold rounded-xl">
                Synthesize Cards with AI
              </button>
            </div>
          )}
        </div>
      )}

      {/* Print-only template */}
      {activeDeck && !isShuffleAll && (
        <div className="print-only-section">
          <div className="border-b border-slate-300 pb-4 mb-6">
            <h1 className="text-2xl font-black text-slate-800">{activeDeck.name}</h1>
            <p className="text-xs text-slate-500 mt-1">{activeDeck.description}</p>
          </div>
          <div className="space-y-4">
            {activeDeck.cards.map((card, idx) => (
              <div key={card.id} className="page-break-inside-avoid border border-slate-200 p-4 rounded-xl space-y-2 bg-white text-slate-800">
                <div>
                  <span className="text-[10px] font-black uppercase text-violet-700 bg-violet-50 border border-violet-200 px-2 py-0.5 rounded">Question {idx + 1}</span>
                  <p className="text-sm font-bold text-slate-800 mt-1.5">{card.question}</p>
                </div>
                <div className="pt-2 border-t border-slate-100">
                  <span className="text-[10px] font-black uppercase text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">Answer</span>
                  <p className="text-xs font-semibold text-slate-600 mt-1.5">{card.answer}</p>
                </div>
                {card.hint && (
                  <div className="text-[10px] text-slate-500 font-medium pt-1">💡 Hint: {card.hint}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
