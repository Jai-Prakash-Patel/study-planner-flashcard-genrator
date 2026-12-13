'use client';

import React, { useState, useEffect } from 'react';
import {
  BookOpen, Plus, Trash2, Play, Sparkles, Eye, CheckCircle,
  HelpCircle, X, Printer, Shuffle, BarChart2, Target,
  AlertTriangle, RefreshCw, Clock, ArrowLeft, ChevronLeft, Search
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

type GradeLabel = 'Again' | 'Hard' | 'Good' | 'Easy';
type GradeTally = Record<GradeLabel, number>;

function parseRetrySeconds(msg: string): number | null {
  const match = msg.match(/retry in (\d+)/i);
  return match ? parseInt(match[1], 10) : null;
}
function isRateLimitError(msg: string) {
  return msg.toLowerCase().includes('rate limit') || msg.toLowerCase().includes('quota');
}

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
      <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl space-y-2">
        <div className="flex items-center gap-2 text-amber-700 font-extrabold text-xs">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Gemini Rate Limit Reached</span>
        </div>
        <p className="text-[11px] text-amber-600 font-medium leading-relaxed">
          Free tier quota hit across all available models. Wait a moment and try again, or use a fresh API key.
        </p>
        {!canRetry ? (
          <div className="flex items-center gap-1.5 text-amber-600 font-bold text-xs">
            <Clock className="w-3 h-3" />
            <span>Retry available in {countdown}s…</span>
          </div>
        ) : (
          onRetry && (
            <button onClick={onRetry}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-700 rounded-xl font-bold text-xs transition-all">
              <RefreshCw className="w-3 h-3" /> Retry Generation
            </button>
          )
        )}
      </div>
    );
  }
  return (
    <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-600 text-xs font-bold rounded-xl">
      {message}
    </div>
  );
}

// Deck color palettes — light theme
const DECK_COLORS = [
  { accent: 'text-indigo-600', border: 'border-indigo-200 hover:border-indigo-400', bg: 'bg-indigo-50', dot: 'bg-indigo-500', bar: '#6366f1' },
  { accent: 'text-emerald-600', border: 'border-emerald-200 hover:border-emerald-400', bg: 'bg-emerald-50', dot: 'bg-emerald-500', bar: '#10b981' },
  { accent: 'text-blue-600', border: 'border-blue-200 hover:border-blue-400', bg: 'bg-blue-50', dot: 'bg-blue-500', bar: '#3b82f6' },
  { accent: 'text-amber-600', border: 'border-amber-200 hover:border-amber-400', bg: 'bg-amber-50', dot: 'bg-amber-500', bar: '#f59e0b' },
];

export default function Flashcards({ generatePayload, clearGeneratePayload, selectedDeckId, setSelectedDeckId }: FlashcardsProps) {
  const [decks, setDecks] = useState<Deck[]>([]);
  const [topic, setTopic] = useState('');
  const [notes, setNotes] = useState('');
  const [cardCount, setCardCount] = useState(10);
  const [newDeckName, setNewDeckName] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [viewMode, setViewMode] = useState<'browse' | 'study' | 'generate' | 'deck-detail'>('browse');
  const [activeDeck, setActiveDeck] = useState<Deck | null>(null);
  const [studyCards, setStudyCards] = useState<Flashcard[]>([]);
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [studyComplete, setStudyComplete] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [gradeTally, setGradeTally] = useState<GradeTally>({ Again: 0, Hard: 0, Good: 0, Easy: 0 });
  const [isShuffleAll, setIsShuffleAll] = useState(false);
  const [deckSearch, setDeckSearch] = useState('');
  const [isAddingCard, setIsAddingCard] = useState(false);
  const [newCardQ, setNewCardQ] = useState('');
  const [newCardA, setNewCardA] = useState('');
  const [newCardHint, setNewCardHint] = useState('');

  const handleOpenDeckDetail = (deck: Deck) => {
    setActiveDeck(deck);
    setDeckSearch('');
    setIsAddingCard(false);
    setViewMode('deck-detail');
  };

  const handleBackToDecks = () => {
    setSelectedDeckId(null);
    loadDecks();
    setViewMode('browse');
    setIsShuffleAll(false);
    setIsAddingCard(false);
  };

  const handleAddNewCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDeck || !newCardQ.trim() || !newCardA.trim()) return;
    const newCard: Flashcard = {
      id: `card_${Date.now()}`,
      question: newCardQ.trim(),
      answer: newCardA.trim(),
      hint: newCardHint.trim(),
      interval: 1,
      repetitions: 0,
      easeFactor: 2.5,
      dueDate: new Date().toISOString()
    };
    const updatedCards = [newCard, ...activeDeck.cards];
    const updatedDeck = { ...activeDeck, cards: updatedCards };
    saveDeck(updatedDeck);
    setActiveDeck(updatedDeck);
    loadDecks();
    setNewCardQ('');
    setNewCardA('');
    setNewCardHint('');
    setIsAddingCard(false);
  };

  const handleDeleteCard = (cardId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!activeDeck) return;
    if (confirm('Delete this card?')) {
      const updatedCards = activeDeck.cards.filter(c => c.id !== cardId);
      const updatedDeck = { ...activeDeck, cards: updatedCards };
      saveDeck(updatedDeck);
      setActiveDeck(updatedDeck);
      loadDecks();
    }
  };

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
    setActiveDeck(deck); setStudyCards(cards); setCurrentCardIndex(0);
    setIsFlipped(false); setShowHint(false); setStudyComplete(false);
    setReviewedCount(0); setGradeTally({ Again: 0, Hard: 0, Good: 0, Easy: 0 });
    setIsShuffleAll(false); setViewMode('study');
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
    const timer = setTimeout(() => { loadDecks(); }, 0);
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

  const handleShuffleAllDue = () => {
    const now = new Date();
    const allDue: Flashcard[] = [];
    decks.forEach(deck => {
      deck.cards.filter(c => new Date(c.dueDate) <= now).forEach(c => {
        allDue.push({ ...c, id: `${deck.id}::${c.id}` });
      });
    });
    if (allDue.length === 0) {
      decks.forEach(deck => deck.cards.forEach(c => allDue.push({ ...c, id: `${deck.id}::${c.id}` })));
    }
    allDue.sort(() => Math.random() - 0.5);
    setActiveDeck({ id: '__shuffle__', name: 'Shuffle All Decks', description: 'Mixed review from all decks', createdAt: '', cards: allDue });
    setStudyCards(allDue); setCurrentCardIndex(0); setIsFlipped(false);
    setShowHint(false); setStudyComplete(false); setReviewedCount(0);
    setGradeTally({ Again: 0, Hard: 0, Good: 0, Easy: 0 });
    setIsShuffleAll(true); setViewMode('study');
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
    setLoading(true); setErrorMessage('');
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
      loadDecks(); setViewMode('browse');
    } catch (err) {
      setErrorMessage((err as Error).message || 'Generation failed. Check your API key.');
    } finally {
      setLoading(false);
    }
  };

  const handleGradeCard = (quality: number, label: GradeLabel) => {
    if (!activeDeck || studyCards.length === 0) return;
    const card = studyCards[currentCardIndex];
    if (!isShuffleAll) {
      const [deckIdRef, cardIdRef] = card.id.includes('::') ? card.id.split('::') : [activeDeck.id, card.id];
      const targetDeck = decks.find(d => d.id === deckIdRef) || activeDeck;
      const realCardId = cardIdRef || card.id;
      const updated = calculateSRS({ ...card, id: realCardId }, quality);
      const updatedCards = targetDeck.cards.map(c => c.id === realCardId ? updated : c);
      saveDeck({ ...targetDeck, cards: updatedCards });
    } else {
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
      setIsFlipped(false); setShowHint(false);
      setTimeout(() => setCurrentCardIndex(prev => prev + 1), 200);
    } else {
      recordReviewSession(reviewedCount + 1);
      setStudyComplete(true);
    }
  };

  const handleFinishStudy = () => {
    handleBackToDecks();
  };

  const grades: { label: GradeLabel; quality: number; bg: string; text: string; border: string; sub: string; barColor: string }[] = [
    { label: 'Again', quality: 0, bg: 'bg-rose-50 hover:bg-rose-100',    text: 'text-rose-600',    border: 'border-rose-200',    sub: '+1d',   barColor: '#f43f5e' },
    { label: 'Hard',  quality: 3, bg: 'bg-amber-50 hover:bg-amber-100',  text: 'text-amber-600',  border: 'border-amber-200',  sub: '+3d',   barColor: '#f59e0b' },
    { label: 'Good',  quality: 4, bg: 'bg-indigo-50 hover:bg-indigo-100', text: 'text-indigo-600', border: 'border-indigo-200', sub: '+6d',   barColor: '#6366f1' },
    { label: 'Easy',  quality: 5, bg: 'bg-emerald-50 hover:bg-emerald-100', text: 'text-emerald-600', border: 'border-emerald-200', sub: '+12d+', barColor: '#10b981' },
  ];

  const totalDueAcrossDecks = decks.reduce((acc, d) => acc + d.cards.filter(c => new Date(c.dueDate) <= new Date()).length, 0);
  const totalCards = decks.reduce((acc, d) => acc + d.cards.length, 0);

  return (
    <div className="space-y-6">

      {/* ── Top Bar / Back Navigation ── */}
      {viewMode !== 'browse' && (
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
          <button
            onClick={handleBackToDecks}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold text-slate-700 hover:text-indigo-600 bg-white border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 transition-all shadow-xs cursor-pointer group"
          >
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform text-indigo-600" />
            <span>← Back to All Decks</span>
          </button>

          <div className="flex items-center gap-2">
            {viewMode === 'deck-detail' && activeDeck && (
              <>
                <button
                  onClick={() => handleStartStudy(activeDeck)}
                  className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-200 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Study Deck ({activeDeck.cards.length})</span>
                </button>
                <button
                  onClick={e => handlePrintDeck(activeDeck, e)}
                  className="flex items-center gap-1.5 px-3 py-2 border border-indigo-200 text-indigo-600 bg-indigo-50 rounded-xl hover:bg-indigo-100 text-xs font-bold transition-all cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
              </>
            )}
            {viewMode === 'study' && activeDeck && !isShuffleAll && (
              <button
                onClick={() => window.print()}
                className="flex items-center gap-1.5 px-3.5 py-2 border border-indigo-200 text-indigo-600 bg-indigo-50 rounded-xl hover:bg-indigo-100 text-xs font-bold transition-all cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
            )}
            <button
              onClick={handleBackToDecks}
              className="flex items-center gap-1.5 px-3.5 py-2 border border-slate-200 hover:border-slate-300 bg-white text-slate-700 hover:text-indigo-600 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs"
            >
              <X className="w-3.5 h-3.5" /> Exit
            </button>
          </div>
        </div>
      )}

      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          {viewMode !== 'browse' && (
            <div className="flex items-center gap-2 mb-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-700 border border-indigo-200">
                {viewMode === 'study' ? 'Study Session' : viewMode === 'deck-detail' ? 'Deck Overview' : 'AI Synthesizer'}
              </span>
              <span className="text-slate-400 text-xs">/</span>
              <span className="text-xs font-semibold text-slate-500 truncate max-w-[280px]">
                {activeDeck?.name || (viewMode === 'generate' ? 'AI Generator' : 'Flashcards')}
              </span>
            </div>
          )}
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
            {viewMode === 'browse' && 'Flashcard Decks'}
            {viewMode === 'generate' && 'AI Flashcard Generator'}
            {viewMode === 'study' && (activeDeck?.name || 'Study Session')}
            {viewMode === 'deck-detail' && (activeDeck?.name || 'Deck Overview')}
          </h1>
          <p className="text-slate-500 text-xs md:text-sm font-medium mt-1">
            {viewMode === 'browse' && 'Spaced repetition-powered active recall library.'}
            {viewMode === 'generate' && 'Paste course notes or topics to synthesize study cards with Gemini AI.'}
            {viewMode === 'study' && `${studyCards.length} cards in this review session`}
            {viewMode === 'deck-detail' && (activeDeck?.description || `${activeDeck?.cards.length || 0} cards in this deck`)}
          </p>
        </div>
      </div>

      {/* ── BROWSE MODE ── */}
      {viewMode === 'browse' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-2 space-y-4">

            {/* Quick action bar */}
            {decks.length > 0 && (
              <div className="sm-card flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-600 border border-indigo-200">{totalCards} cards</span>
                    {totalDueAcrossDecks > 0 && (
                      <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-600 border border-amber-200">{totalDueAcrossDecks} due now</span>
                    )}
                  </div>
                </div>
                <button
                  onClick={handleShuffleAllDue}
                  className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl text-xs font-extrabold transition-all shadow-md shadow-indigo-200"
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
                  const cp = DECK_COLORS[idx % DECK_COLORS.length];
                  return (
                    <div
                      key={deck.id}
                      onClick={() => handleOpenDeckDetail(deck)}
                      className={`sm-card border ${cp.border} p-5 flex flex-col justify-between h-52 cursor-pointer group transition-all duration-200 hover:-translate-y-1`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 font-black text-xs ${cp.bg} ${cp.accent} border ${cp.border}`}>
                              {deck.name.substring(0, 2).toUpperCase()}
                            </div>
                            <h3 className={`font-extrabold text-sm text-slate-800 group-hover:${cp.accent} transition-colors truncate`}>
                              {deck.name}
                            </h3>
                          </div>
                          <div className="flex items-center gap-1 shrink-0 opacity-60 group-hover:opacity-100 transition-opacity">
                            <button onClick={e => handlePrintDeck(deck, e)}
                              className="p-1.5 rounded-xl text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-all cursor-pointer"
                              title="Print Deck"><Printer className="w-3.5 h-3.5" /></button>
                            <button onClick={e => handleDeleteDeck(deck.id, e)}
                              className="p-1.5 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-50 transition-all cursor-pointer"
                              title="Delete Deck"><Trash2 className="w-3.5 h-3.5" /></button>
                          </div>
                        </div>
                        <p className="text-xs text-slate-400 font-medium line-clamp-2 leading-relaxed">{deck.description}</p>
                      </div>

                      <div className="space-y-2.5">
                        <div className="space-y-1">
                          <div className="flex justify-between text-[9px] font-bold text-slate-400 uppercase">
                            <span>Mastery</span>
                            <span className={cp.accent}>{masteryPct}%</span>
                          </div>
                          <div className="sm-progress">
                            <div className="sm-progress-fill" style={{ width: `${masteryPct}%`, background: `linear-gradient(90deg, ${cp.bar}, ${cp.bar}99)` }} />
                          </div>
                        </div>
                        <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                          <div className="flex gap-1.5">
                            <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${cp.bg} ${cp.accent} border ${cp.border}`}>{deck.cards.length} cards</span>
                            {due > 0
                              ? <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-100 text-amber-600 border border-amber-200">{due} due</span>
                              : <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-600 border border-emerald-200">Mastered ✓</span>
                            }
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-slate-400 group-hover:text-indigo-600 font-bold transition-colors">View</span>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleStartStudy(deck);
                              }}
                              className={`flex items-center gap-1 text-xs font-extrabold ${cp.accent} hover:underline group-hover:translate-x-0.5 transition-transform cursor-pointer`}
                              title="Start studying now"
                            >
                              <span>Study</span>
                              <Play className="w-3.5 h-3.5 fill-current" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="sm-card p-14 text-center flex flex-col items-center space-y-5">
                <div className="w-20 h-20 bg-indigo-100 border border-indigo-200 rounded-3xl flex items-center justify-center">
                  <BookOpen className="w-9 h-9 text-indigo-400" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-800 text-base" style={{ fontFamily: 'var(--font-outfit)' }}>No Flashcard Decks</h3>
                  <p className="text-xs text-slate-400 max-w-sm mt-1.5 mx-auto leading-relaxed font-medium">
                    Generate highly personalized flashcards from textbook notes or custom topics.
                  </p>
                </div>
                <button
                  onClick={() => setViewMode('generate')}
                  className="flex items-center gap-1.5 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-md shadow-indigo-200 transition-all"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Synthesize with AI
                </button>
              </div>
            )}
          </div>

          {/* Right sidebar */}
          <div className="space-y-4">
            {/* AI Generator CTA */}
            <div className="sm-card p-5 space-y-4" style={{ background: 'linear-gradient(135deg, #eef2ff 0%, #e0f2fe 100%)', border: '1px solid #c7d2fe' }}>
              <div className="p-2.5 bg-indigo-100 border border-indigo-200 w-fit rounded-xl text-indigo-600">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-800 text-sm" style={{ fontFamily: 'var(--font-outfit)' }}>AI Card Synthesizer</h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed font-medium">
                  Paste lecture slides, study sheets or definitions. Gemini parses active-recall card decks automatically.
                </p>
              </div>
              <button
                onClick={() => setViewMode('generate')}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-md shadow-indigo-200"
              >
                <Sparkles className="w-3.5 h-3.5" /> Launch Generator
              </button>
            </div>

            {/* Manual Deck Creator */}
            <div className="sm-card p-5 space-y-4">
              <h3 className="font-extrabold text-slate-800 text-sm border-b border-slate-100 pb-2" style={{ fontFamily: 'var(--font-outfit)' }}>
                Create Custom Deck
              </h3>
              <form onSubmit={handleCreateDeckManually} className="space-y-3">
                <input
                  type="text"
                  placeholder="e.g. Physics Formulae, French Vocab"
                  value={newDeckName}
                  onChange={e => setNewDeckName(e.target.value)}
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 transition-all"
                  required
                />
                <button type="submit" className="w-full py-2.5 border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5">
                  <Plus className="w-4 h-4" /> Create Empty Deck
                </button>
              </form>
            </div>

            {/* Stats */}
            {decks.length > 0 && (
              <div className="sm-card p-5 space-y-3">
                <h3 className="font-extrabold text-slate-700 text-xs uppercase tracking-wider border-b border-slate-100 pb-2">
                  Collection Stats
                </h3>
                <div className="space-y-2">
                  {[
                    { label: 'Total Decks', value: decks.length, color: 'text-indigo-600' },
                    { label: 'Total Cards', value: totalCards, color: 'text-blue-600' },
                    { label: 'Cards Due', value: totalDueAcrossDecks, color: 'text-amber-600' },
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

      {/* ── DECK DETAIL MODE ── */}
      {viewMode === 'deck-detail' && activeDeck && (
        <div className="space-y-6">
          <div className="sm-card p-6 md:p-8 space-y-6 bg-white border border-slate-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center font-black text-base shrink-0 shadow-xs">
                  {activeDeck.name.substring(0, 2).toUpperCase()}
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
                    {activeDeck.name}
                  </h2>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">{activeDeck.description}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => handleStartStudy(activeDeck)}
                  className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-200 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Start Study ({activeDeck.cards.length} cards)</span>
                </button>
                <button
                  onClick={() => setIsAddingCard(!isAddingCard)}
                  className="flex items-center gap-1.5 px-3.5 py-2.5 border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isAddingCard ? 'Close Form' : 'Add Card'}</span>
                </button>
                <button
                  onClick={e => handlePrintDeck(activeDeck, e)}
                  className="p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 transition-all cursor-pointer"
                  title="Print Deck"
                >
                  <Printer className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={e => handleDeleteDeck(activeDeck.id, e)}
                  className="p-2.5 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer"
                  title="Delete Deck"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-center">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Total Cards</p>
                <p className="text-lg font-black text-indigo-600 mt-0.5">{activeDeck.cards.length}</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-center">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Due For Review</p>
                <p className="text-lg font-black text-amber-600 mt-0.5">
                  {activeDeck.cards.filter(c => new Date(c.dueDate) <= new Date()).length}
                </p>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-center">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Mastered</p>
                <p className="text-lg font-black text-emerald-600 mt-0.5">
                  {activeDeck.cards.filter(c => c.repetitions >= 3).length}
                </p>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-center">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Mastery %</p>
                <p className="text-lg font-black text-indigo-600 mt-0.5">
                  {activeDeck.cards.length > 0 ? Math.round((activeDeck.cards.filter(c => c.repetitions >= 3).length / activeDeck.cards.length) * 100) : 0}%
                </p>
              </div>
            </div>

            {/* Add Card Form */}
            {isAddingCard && (
              <form onSubmit={handleAddNewCard} className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-2xl space-y-3 animate-fade-in">
                <h4 className="text-xs font-black text-indigo-900 uppercase tracking-wide">Create New Flashcard</h4>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-indigo-700 uppercase">Question (Front)</label>
                  <input
                    type="text"
                    value={newCardQ}
                    onChange={e => setNewCardQ(e.target.value)}
                    placeholder="e.g. What is the derivative of sin(x)?"
                    className="w-full px-3 py-2 bg-white border border-indigo-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-indigo-700 uppercase">Answer (Back)</label>
                  <textarea
                    value={newCardA}
                    onChange={e => setNewCardA(e.target.value)}
                    placeholder="e.g. cos(x)"
                    className="w-full px-3 py-2 bg-white border border-indigo-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-indigo-500 min-h-[70px] resize-none"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-indigo-700 uppercase">Hint (Optional)</label>
                  <input
                    type="text"
                    value={newCardHint}
                    onChange={e => setNewCardHint(e.target.value)}
                    placeholder="e.g. Standard trig rule"
                    className="w-full px-3 py-2 bg-white border border-indigo-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsAddingCard(false)}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-xl bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 shadow-sm cursor-pointer"
                  >
                    Save Card
                  </button>
                </div>
              </form>
            )}

            {/* Cards List */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                <h3 className="font-extrabold text-sm text-slate-700 uppercase tracking-wider">
                  Cards in this Deck ({activeDeck.cards.length})
                </h3>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={deckSearch}
                    onChange={e => setDeckSearch(e.target.value)}
                    placeholder="Search cards in deck..."
                    className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-700 w-full sm:w-60 focus:outline-none focus:border-indigo-400"
                  />
                </div>
              </div>

              {activeDeck.cards.length === 0 ? (
                <div className="text-center py-12 text-slate-400 space-y-2">
                  <Target className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="text-xs font-bold">This deck has no flashcards yet.</p>
                  <button
                    onClick={() => setIsAddingCard(true)}
                    className="px-3.5 py-1.5 bg-indigo-600 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Add First Card
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {activeDeck.cards
                    .filter(c => {
                      if (!deckSearch.trim()) return true;
                      const q = deckSearch.toLowerCase();
                      return c.question.toLowerCase().includes(q) || c.answer.toLowerCase().includes(q);
                    })
                    .map((card, idx) => (
                      <div
                        key={card.id}
                        className="p-4 rounded-2xl border border-slate-100 hover:border-indigo-200 bg-slate-50/50 hover:bg-white transition-all space-y-2 group"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-black flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">Question</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] text-slate-400 font-medium">
                              Repetitions: {card.repetitions}
                            </span>
                            <button
                              onClick={(e) => handleDeleteCard(card.id, e)}
                              className="p-1 rounded-lg text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Delete Card"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="text-sm font-bold text-slate-800 pl-7">
                          {renderMarkdown(card.question, { theme: 'light' })}
                        </div>

                        <div className="pl-7 pt-2 border-t border-slate-100/80">
                          <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase text-emerald-600 mb-1">
                            <CheckCircle className="w-3 h-3" />
                            <span>Answer</span>
                          </div>
                          <div className="text-xs text-slate-600 leading-relaxed font-medium">
                            {renderMarkdown(card.answer, { theme: 'light' })}
                          </div>
                          {card.hint && (
                            <p className="text-[10px] text-amber-600 font-medium mt-1">💡 Hint: {card.hint}</p>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Bottom Back & Action Button */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <button
                onClick={handleBackToDecks}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold text-slate-600 hover:text-indigo-600 bg-white border border-slate-200 hover:border-indigo-300 transition-all cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>← Back to All Decks</span>
              </button>
              <button
                onClick={() => handleStartStudy(activeDeck)}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-extrabold text-white bg-indigo-600 hover:bg-indigo-700 shadow-md shadow-indigo-200 transition-all cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Start Study Session</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── GENERATE MODE ── */}
      {viewMode === 'generate' && (
        <div className="max-w-xl mx-auto space-y-4">
          <div className="sm-card p-6 md:p-8 space-y-6">
            <div className="flex items-center gap-3.5 border-b border-slate-100 pb-5">
              <div className="p-3 bg-indigo-100 border border-indigo-200 rounded-2xl text-indigo-600">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-lg text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>Synthesize Flashcards</h3>
                <p className="text-slate-400 text-xs mt-0.5 font-medium">Gemini turns your course contents into active recall flashcards.</p>
              </div>
            </div>

            {loading ? (
              <div className="py-14 flex flex-col items-center justify-center space-y-4">
                <div className="relative w-14 h-14">
                  <div className="absolute inset-0 rounded-full border-4 border-indigo-100 border-t-indigo-500 animate-spin" />
                  <Sparkles className="absolute inset-0 m-auto w-5 h-5 text-indigo-500 animate-pulse" />
                </div>
                <div className="text-center space-y-1">
                  <h4 className="font-extrabold text-slate-800 text-sm" style={{ fontFamily: 'var(--font-outfit)' }}>Processing Notes & Curriculum...</h4>
                  <p className="text-xs text-slate-400 font-medium">Drafting card prompts, explanations and hints.</p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleAISubmit} className="space-y-5">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-extrabold text-indigo-600 uppercase tracking-widest">Topic Title</label>
                  <input
                    type="text" value={topic} onChange={e => setTopic(e.target.value)}
                    placeholder="e.g. Organic Chemistry, Quantum Physics"
                    className="w-full px-4 py-3 bg-white border border-slate-200 rounded-2xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 transition-all"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-extrabold text-indigo-600 uppercase tracking-widest">Reference Materials / Slides (Optional)</label>
                  <textarea
                    value={notes} onChange={e => setNotes(e.target.value)}
                    placeholder="Paste definitions, textbook excerpts or summary lists..."
                    className="w-full px-4 py-3 bg-white border border-slate-200 rounded-2xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 transition-all min-h-[140px] resize-none"
                  />
                </div>
                <div className="space-y-3 bg-indigo-50/60 border border-indigo-100 p-4 rounded-2xl">
                  <div className="flex justify-between text-xs font-bold uppercase tracking-wide text-slate-500">
                    <span>Target Deck Size</span>
                    <span className="text-indigo-600 font-black">{cardCount} Cards</span>
                  </div>
                  <input
                    type="range" min="5" max="20" step="5" value={cardCount}
                    onChange={e => setCardCount(Number(e.target.value))}
                    className="w-full h-1.5 bg-indigo-100 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                  />
                  <div className="flex justify-between text-[9px] text-slate-400 font-bold uppercase">
                    <span>5 Cards</span><span>20 Cards</span>
                  </div>
                </div>
                {errorMessage && (
                  <ApiErrorBox message={errorMessage} onRetry={() => { setErrorMessage(''); handleAISubmit(); }} />
                )}
                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleBackToDecks}
                    className="px-5 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold text-sm transition-all cursor-pointer text-center"
                  >
                    Cancel & Back
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center gap-2 rounded-xl font-bold text-sm shadow-lg shadow-indigo-200 transition-all cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" /> Synthesize Flashcards
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ── STUDY MODE ── */}
      {viewMode === 'study' && (
        <div className="flex flex-col items-center max-w-lg mx-auto space-y-6">
          {studyComplete ? (
            <div className="sm-card p-8 md:p-10 text-center flex flex-col items-center space-y-6 w-full">
              <div className="p-5 bg-emerald-100 border border-emerald-200 rounded-full text-emerald-500">
                <CheckCircle className="w-12 h-12" />
              </div>
              <div>
                <h3 className="font-extrabold text-2xl text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>Session Complete! 🎉</h3>
                <p className="text-slate-500 text-sm max-w-sm mx-auto mt-2 leading-relaxed font-medium">
                  {isShuffleAll ? 'Great mixed review! ' : ''}Your retention score has been recorded. SM-2 spaced repetition has queued your next intervals.
                </p>
              </div>

              {/* Difficulty chart */}
              <div className="w-full bg-slate-50 border border-slate-100 rounded-3xl p-5 space-y-4">
                <div className="flex items-center gap-2 mb-4">
                  <BarChart2 className="w-4 h-4 text-indigo-500" />
                  <span className="text-xs font-extrabold text-slate-600 uppercase tracking-wider">Difficulty Breakdown</span>
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-600 border border-indigo-200 ml-auto">{reviewedCount} cards</span>
                </div>
                <div className="flex items-end justify-center gap-5 h-24">
                  {grades.map(g => {
                    const count = gradeTally[g.label];
                    const pct = reviewedCount > 0 ? (count / reviewedCount) : 0;
                    const barH = Math.round(pct * 80) + 4;
                    return (
                      <div key={g.label} className="flex flex-col items-center gap-1.5">
                        <span className="text-[10px] font-extrabold text-slate-500">{count}</span>
                        <div className="w-8 rounded-md" style={{ height: `${barH}px`, backgroundColor: g.barColor, opacity: count > 0 ? 1 : 0.2 }} />
                        <span className="text-[9px] font-bold uppercase tracking-wide" style={{ color: g.barColor }}>{g.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-indigo-50 border border-indigo-200 px-6 py-2.5 rounded-2xl text-xs text-indigo-600 font-bold">
                Cards Reviewed: <span className="font-black text-indigo-800">{reviewedCount}</span>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  onClick={handleFinishStudy}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white px-7 py-3 rounded-xl text-sm font-bold shadow-md shadow-indigo-200 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Return to Decks</span>
                </button>
                {activeDeck && !isShuffleAll && (
                  <button
                    onClick={() => handleStartStudy(activeDeck)}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-6 py-3 rounded-xl text-sm font-bold transition-all flex items-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Study Again</span>
                  </button>
                )}
              </div>
            </div>
          ) : studyCards.length > 0 ? (
            <div className="w-full space-y-5">
              {/* Progress & Quick Exit */}
              <div className="flex items-center justify-between text-xs text-slate-500 font-bold px-1 uppercase tracking-wider">
                <button
                  onClick={handleFinishStudy}
                  className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-indigo-600 font-bold transition-colors cursor-pointer group"
                >
                  <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform text-indigo-600" />
                  <span>Exit Session</span>
                </button>
                <span>Card {currentCardIndex + 1} / {studyCards.length}</span>
                <span className="text-indigo-500">{Math.round(((currentCardIndex + 1) / studyCards.length) * 100)}%</span>
              </div>
              <div className="sm-progress">
                <div className="sm-progress-fill" style={{ width: `${((currentCardIndex + 1) / studyCards.length) * 100}%` }} />
              </div>

              {/* 3D Flashcard */}
              <div className="flex justify-center py-2">
                <div className="flashcard-scene" onClick={() => setIsFlipped(!isFlipped)}>
                  <div className={`flashcard-inner ${isFlipped ? 'is-flipped' : ''}`}>
                    {/* Front */}
                    <div className="flashcard-front" style={{ background: '#ffffff', border: '2px solid #c7d2fe', color: '#0f172a' }}>
                      <div className="absolute top-4 left-4 text-[10px] uppercase font-black tracking-widest text-indigo-700 bg-indigo-50 border border-indigo-200 px-3.5 py-1 rounded-full flex items-center gap-1.5 shadow-xs">
                        <Sparkles className="w-3 h-3 text-indigo-500" />
                        <span>Question</span>
                      </div>
                      <div className="absolute top-4 right-4 text-[10px] font-semibold text-slate-400">
                        Click to flip
                      </div>
                      <div className="flex-grow flex items-center justify-center w-full px-4 pt-7 pb-2 text-slate-900">
                        {renderMarkdown(studyCards[currentCardIndex].question, { isQuestion: true, theme: 'light' })}
                      </div>
                      {studyCards[currentCardIndex].hint && (
                        <>
                          <button
                            className="flex items-center gap-1.5 text-[11px] text-slate-600 hover:text-indigo-600 font-bold transition-colors mb-2 shrink-0 border border-indigo-200 bg-indigo-50/80 px-3 py-1 rounded-xl shadow-xs"
                            onClick={e => { e.stopPropagation(); setShowHint(!showHint); }}
                          >
                            <HelpCircle className="w-3.5 h-3.5 text-indigo-500" />
                            {showHint ? 'Hide Hint' : 'Reveal Hint'}
                          </button>
                          {showHint && (
                            <div className="p-3.5 rounded-2xl bg-indigo-50/90 border border-indigo-200 text-xs text-indigo-800 leading-relaxed font-medium max-h-[76px] overflow-y-auto w-full shadow-inner">
                              {renderMarkdown(studyCards[currentCardIndex].hint || '', { theme: 'light' })}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                    {/* Back */}
                    <div className="flashcard-back" style={{ background: '#ffffff', border: '2px solid #a5b4fc', color: '#0f172a' }}>
                      <div className="absolute top-4 left-4 text-[10px] uppercase font-black tracking-widest text-indigo-700 bg-indigo-50 border border-indigo-200 px-3.5 py-1 rounded-full flex items-center gap-1.5 shadow-xs">
                        <CheckCircle className="w-3 h-3 text-indigo-600" />
                        <span>Answer</span>
                      </div>
                      <div className="absolute top-4 right-4 text-[10px] font-semibold text-slate-400">
                        Click to flip back
                      </div>
                      <div className="flex-grow flex items-center justify-center w-full px-4 pt-7 pb-2 overflow-y-auto max-h-[175px] text-slate-900">
                        {renderMarkdown(studyCards[currentCardIndex].answer, { theme: 'light' })}
                      </div>
                      <div className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mt-2 shrink-0">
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
                      className="inline-flex items-center gap-1.5 text-xs text-indigo-600 font-bold py-2.5 px-6 bg-indigo-50 border border-indigo-200 hover:border-indigo-400 rounded-full hover:bg-indigo-100 transition-all hover:scale-105"
                    >
                      <Eye className="w-4 h-4 text-indigo-500" /> Show Answer
                    </button>
                  </div>
                )}
                {isFlipped && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {grades.map(g => (
                      <button
                        key={g.label}
                        onClick={() => handleGradeCard(g.quality, g.label)}
                        className={`flex flex-col items-center justify-center py-3.5 px-2 border rounded-2xl text-center transition-all hover:-translate-y-0.5 ${g.bg} ${g.text} ${g.border} cursor-pointer`}
                      >
                        <span className="text-xs font-black block">{g.label}</span>
                        <span className="text-[9.5px] opacity-75 mt-0.5 block font-bold font-mono">{g.sub}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Sub-card exit & hint */}
                <div className="flex items-center justify-between pt-2 px-1 border-t border-slate-100">
                  <button
                    onClick={handleFinishStudy}
                    className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-indigo-600 font-bold transition-colors cursor-pointer group"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
                    <span>Back to Decks</span>
                  </button>
                  <span className="text-[11px] text-slate-400 font-medium">Click card to flip</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="sm-card p-10 text-center flex flex-col items-center space-y-4 w-full">
              <Target className="w-10 h-10 text-indigo-300" />
              <p className="text-slate-400 text-xs font-bold">No cards inside this deck.</p>
              <button onClick={() => setViewMode('generate')} className="bg-indigo-600 hover:bg-indigo-700 text-white py-2 px-5 text-xs font-bold rounded-xl shadow-md transition-all">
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
                  <span className="text-[10px] font-black uppercase text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded">Question {idx + 1}</span>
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
