'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, Calendar, BookOpen, Key, Brain, Menu, X, Zap, Code, MessageSquare, Send, Loader2, AlertTriangle, RefreshCw, Clock } from 'lucide-react';
import ApiKeyModal from './ApiKeyModal';
import DeveloperModal from './DeveloperModal';
import { getApiKey, getActiveSchedule, getDecks } from '@/lib/storage';
import { askStudyBuddy } from '@/lib/gemini';
import { renderMarkdown } from '@/lib/markdown';

interface NavbarProps {
  activeTab: 'dashboard' | 'planner' | 'flashcards';
  setActiveTab: (tab: 'dashboard' | 'planner' | 'flashcards') => void;
  openDevModal?: () => void;
}

const NAV_TABS = [
  { id: 'dashboard',  label: 'Dashboard',    icon: Sparkles  },
  { id: 'planner',    label: 'Planner',       icon: Calendar  },
  { id: 'flashcards', label: 'Flashcards',    icon: BookOpen  },
] as const;

// ── Chat helpers ──────────────────────────────
function parseRetrySeconds(msg: string): number | null {
  const match = msg.match(/retry in (\d+)/i);
  return match ? parseInt(match[1], 10) : null;
}
function isRateLimit(msg: string) {
  return msg.toLowerCase().includes('rate limit') || msg.toLowerCase().includes('quota');
}

function RateLimitBubble({ message, onRetry }: { message: string; onRetry: () => void }) {
  const secs = parseRetrySeconds(message) ?? 30;
  const [countdown, setCountdown] = useState(secs);
  const [canRetry, setCanRetry] = useState(secs === 0);

  useEffect(() => {
    if (canRetry) return;
    const t = setInterval(() => {
      setCountdown(p => {
        if (p <= 1) { setCanRetry(true); clearInterval(t); return 0; }
        return p - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [canRetry]);

  return (
    <div className="p-3 bg-amber-950/70 border border-amber-500/40 rounded-2xl rounded-tl-none space-y-2 text-xs shadow-sm">
      <div className="flex items-center gap-1.5 text-amber-300 font-extrabold">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        Rate Limit Reached
      </div>
      <p className="text-amber-200/70 font-medium leading-relaxed">Free tier quota hit. Wait a moment or update your API key.</p>
      {!canRetry
        ? <div className="flex items-center gap-1 text-amber-400 font-bold"><Clock className="w-3 h-3" /> Retry in {countdown}s…</div>
        : <button onClick={onRetry} className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 rounded-lg font-bold transition-all"><RefreshCw className="w-3 h-3" /> Retry</button>
      }
    </div>
  );
}

// ── Inline Chat Panel ─────────────────────────
function ZenChat({ onClose: _onClose }: { onClose: () => void }) {
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'model'; text: string; isRL?: boolean }>>([
    { role: 'model', text: "Hi! I'm **Zen** ⚡ Ask me anything — concepts, quizzes, or study tips!" }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [lastMsg, setLastMsg] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const send = async (text: string) => {
    if (!text.trim() || loading) return;
    if (!getApiKey()) { alert('Set your Gemini API Key first (Setup Key button).'); return; }
    setLastMsg(text);
    setMessages(p => [...p, { role: 'user', text }]);
    setInput('');
    setLoading(true);

    let ctx = '';
    const plan = getActiveSchedule();
    if (plan) ctx += `Subject: ${plan.subject}, Level: ${plan.difficulty}, Progress: ${plan.progress}%.\n`;
    const decks = getDecks();
    if (decks.length) ctx += `Decks: ${decks.map(d => `${d.name}(${d.cards.length})`).join(', ')}.\n`;

    try {
      const history = messages.map(m => ({ role: m.role, parts: m.text }));
      const reply = await askStudyBuddy(text, history, ctx);
      setMessages(p => [...p, { role: 'model', text: reply }]);
    } catch (err) {
      const msg = (err as Error).message || 'Connection error. Check your API key.';
      setMessages(p => [...p, { role: 'model', text: msg, isRL: isRateLimit(msg) }]);
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = () => {
    setMessages(p => p.slice(0, -1));
    send(lastMsg);
  };

  const quickActions = [
    { label: '✍️ Quiz me', msg: 'Give me a 3-question quiz on my current study subject.' },
    { label: '🔬 Explain', msg: 'Explain a key concept from my active study subject simply.' },
    { label: '🔥 Motivate', msg: 'Give me a quick motivational tip to keep studying!' },
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Chat Messages */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#050810]/95">
        {messages.map((m, i) => (
          <div key={i} className={`flex flex-col max-w-[90%] ${m.role === 'user' ? 'ml-auto items-end' : 'mr-auto items-start'}`}>
            <span className="text-[9px] font-extrabold uppercase tracking-wider mb-1 text-violet-400">
              {m.role === 'user' ? 'You' : 'Zen'}
            </span>
            {m.isRL
              ? <RateLimitBubble message={m.text} onRetry={handleRetry} />
              : (
                <div className={`p-2.5 text-xs leading-relaxed rounded-2xl border ${
                  m.role === 'user'
                    ? 'bg-gradient-to-br from-violet-600 to-purple-700 border-violet-500/50 text-white rounded-tr-none shadow-md shadow-violet-500/20'
                    : 'bg-[#0f1426]/90 border-white/8 text-slate-200 rounded-tl-none font-medium'
                }`}>
                  {renderMarkdown(m.text, { theme: 'dark' })}
                </div>
              )
            }
          </div>
        ))}
        {loading && (
          <div className="flex flex-col items-start max-w-[80%]">
            <span className="text-[9px] font-extrabold text-violet-400 mb-1 uppercase">Zen</span>
            <div className="p-2.5 bg-[#0f1426]/90 border border-white/8 rounded-2xl rounded-tl-none flex items-center gap-2 text-xs text-slate-400 font-medium">
              <Loader2 className="w-3 h-3 animate-spin text-violet-400" />
              Thinking…
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick actions */}
      {messages.length === 1 && (
        <div className="flex flex-wrap gap-1.5 px-3 pt-2 pb-1 bg-[#070b14]/90 border-t border-white/6">
          {quickActions.map((a, i) => (
            <button key={i} onClick={() => send(a.msg)}
              className="text-[10px] px-2.5 py-1 bg-violet-950/70 hover:bg-violet-900/80 border border-violet-500/25 text-violet-200 font-bold rounded-full transition-all hover:scale-105">
              {a.label}
            </button>
          ))}
        </div>
      )}

      {/* Input */}
      <div className="p-3 border-t border-white/8 bg-[#070b14] flex gap-2">
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send(input)}
          placeholder="Ask Zen anything…"
          disabled={loading}
          className="flex-1 bg-[#0a0d1a] border border-violet-500/20 rounded-xl px-3.5 py-2 text-[11px] text-white placeholder-slate-600 focus:outline-none focus:border-violet-400/50 focus:ring-1 focus:ring-violet-500/20 transition-all font-semibold"
        />
        <button
          onClick={() => send(input)}
          disabled={loading || !input.trim()}
          className="p-2 bg-gradient-to-br from-violet-600 to-purple-700 hover:opacity-90 disabled:opacity-40 text-white rounded-xl transition-all active:scale-95 shadow-md shadow-violet-500/20"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

// ── Main Navbar ───────────────────────────────
export default function Navbar({ activeTab, setActiveTab, openDevModal }: NavbarProps) {
  const [isKeyModalOpen, setIsKeyModalOpen] = useState(false);
  const [isDevModalOpen, setIsDevModalOpen] = useState(false);
  const [hasApiKey, setHasApiKey] = useState(() => !!getApiKey());
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const checkApiKey = () => setHasApiKey(!!getApiKey());

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleTabClick = (tab: 'dashboard' | 'planner' | 'flashcards') => {
    setActiveTab(tab);
    setIsMobileMenuOpen(false);
  };

  const handleOpenDeveloper = () => {
    if (openDevModal) openDevModal();
    else setIsDevModalOpen(true);
    setIsMobileMenuOpen(false);
  };

  return (
    <>
      <header className="fixed top-3 sm:top-4 left-1/2 -translate-x-1/2 z-50 w-[95%] max-w-5xl">

        {/* Main Capsule */}
        <div className={`relative rounded-full px-4 sm:px-5 py-2.5 transition-all duration-300 ${
          scrolled
            ? 'bg-[#07090f]/95 backdrop-blur-3xl border border-white/12 shadow-[0_20px_60px_rgba(0,0,0,0.8),0_0_0_1px_rgba(124,58,237,0.12)]'
            : 'bg-[#07090f]/80 backdrop-blur-2xl border border-white/10 shadow-[0_12px_40px_rgba(0,0,0,0.6)]'
        }`}>
          {/* Top gradient line */}
          <div className="absolute inset-x-10 -top-[1px] h-[1.5px] bg-gradient-to-r from-transparent via-violet-400/80 to-transparent rounded-full shadow-[0_0_12px_rgba(124,58,237,0.7)] pointer-events-none" />

          <div className="flex items-center justify-between gap-3">

            {/* ── Logo ── */}
            <button
              onClick={() => handleTabClick('dashboard')}
              className="flex items-center gap-2.5 group text-left transition-transform hover:scale-[1.02] active:scale-95 shrink-0"
            >
              <div className="relative p-2 rounded-full bg-gradient-to-br from-violet-600 via-purple-600 to-cyan-500 shadow-lg shadow-violet-500/25 group-hover:shadow-violet-500/45 transition-all duration-300">
                <Brain className="w-4 h-4 text-white" />
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-cyan-400 border-2 border-[#07090f] animate-pulse shadow-[0_0_8px_rgba(6,182,212,0.9)]" />
              </div>
              <div className="leading-none">
                <span className="block font-black text-[17px] tracking-tight bg-gradient-to-r from-violet-300 via-purple-200 to-cyan-300 bg-clip-text text-transparent" style={{ fontFamily: 'var(--font-outfit)' }}>
                  AetherStudy
                </span>
                <span className="block text-[8px] text-violet-400/70 font-bold tracking-[0.18em] uppercase mt-0.5">
                  AI Study Engine
                </span>
              </div>
            </button>

            {/* ── Desktop Nav ── */}
            <nav className="hidden md:flex items-center gap-1 bg-white/4 backdrop-blur-xl p-1 rounded-full border border-white/8 shadow-inner">
              {NAV_TABS.map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    onClick={() => handleTabClick(id)}
                    className={`
                      relative flex items-center gap-2 px-4 py-2 rounded-full text-[11px] font-extrabold tracking-wide transition-all duration-250
                      ${active
                        ? 'bg-gradient-to-r from-violet-600/35 via-purple-600/25 to-violet-600/35 border border-violet-500/40 text-violet-200 nav-tab-active shadow-[0_0_18px_rgba(124,58,237,0.25)]'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-white/6 border border-transparent'
                      }
                    `}
                  >
                    <Icon className={`w-3.5 h-3.5 transition-all duration-250 ${active ? 'text-violet-300 scale-110 drop-shadow-[0_0_6px_rgba(124,58,237,0.9)]' : ''}`} />
                    {label}
                    {active && <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.9)] animate-pulse shrink-0" />}
                  </button>
                );
              })}
            </nav>

            {/* ── Desktop Right Controls ── */}
            <div className="hidden md:flex items-center gap-2 shrink-0">

              {/* Zen Study Buddy button — always visible in navbar */}
              <button
                onClick={() => setIsChatOpen(p => !p)}
                className={`
                  relative flex items-center gap-2 px-3.5 py-2 rounded-full border text-[10px] font-extrabold
                  transition-all duration-250 hover:scale-105 active:scale-95
                  ${isChatOpen
                    ? 'bg-violet-600/30 border-violet-400/60 text-violet-200 shadow-[0_0_18px_rgba(124,58,237,0.35)]'
                    : 'bg-violet-950/50 border-violet-500/30 text-violet-300 hover:bg-violet-900/60 shadow-[0_0_12px_rgba(124,58,237,0.15)]'
                  }
                `}
              >
                <MessageSquare className={`w-3 h-3 ${isChatOpen ? 'text-violet-300' : 'text-violet-400'}`} />
                <span>Zen AI</span>
                {/* Pulsing dot when closed */}
                {!isChatOpen && (
                  <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse shadow-[0_0_6px_rgba(124,58,237,0.9)]" />
                )}
                {isChatOpen && (
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(6,182,212,0.9)]" />
                )}
              </button>

              {/* Team button */}
              <button
                onClick={handleOpenDeveloper}
                className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-violet-500/30 bg-violet-950/40 hover:bg-violet-900/60 text-violet-300 text-[10px] font-extrabold transition-all hover:scale-105 shadow-[0_0_12px_rgba(124,58,237,0.15)]"
                title="View Team Spotlight"
              >
                <img src="/developer_avatar.png" alt="Jai Prakash Patel"
                  className="w-5 h-5 rounded-full object-cover border border-violet-400 shadow-sm" />
                <span className="bg-gradient-to-r from-violet-300 to-cyan-300 bg-clip-text text-transparent">Team</span>
              </button>

              {/* API Key button */}
              <button
                onClick={() => setIsKeyModalOpen(true)}
                className={`
                  flex items-center gap-2 px-3.5 py-2 rounded-full border text-[10px] font-extrabold
                  transition-all duration-300 hover:scale-105 active:scale-95
                  ${hasApiKey
                    ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/60 shadow-[0_0_12px_rgba(16,185,129,0.20)]'
                    : 'bg-amber-950/50 border-amber-500/40 text-amber-300 hover:bg-amber-900/60 animate-pulse shadow-[0_0_12px_rgba(245,158,11,0.20)]'
                  }
                `}
              >
                {hasApiKey ? <Zap className="w-3 h-3 text-emerald-400" /> : <Key className="w-3 h-3 text-amber-400" />}
                <span>{hasApiKey ? 'AI Ready' : 'Setup Key'}</span>
                <span className={`w-1.5 h-1.5 rounded-full ${hasApiKey ? 'bg-emerald-400 shadow-[0_0_6px_rgba(16,185,129,0.9)]' : 'bg-amber-400'}`} />
              </button>
            </div>

            {/* ── Mobile Controls ── */}
            <div className="flex md:hidden items-center gap-2">
              {/* Zen mobile button */}
              <button
                onClick={() => setIsChatOpen(p => !p)}
                className={`p-2 rounded-full border transition-all ${
                  isChatOpen
                    ? 'bg-violet-600/25 border-violet-400/50 text-violet-300'
                    : 'bg-violet-950/50 border-violet-500/30 text-violet-400'
                }`}
              >
                <MessageSquare className="w-4 h-4" />
              </button>
              <button
                onClick={() => setIsKeyModalOpen(true)}
                className={`p-2 rounded-full border transition-all ${
                  hasApiKey
                    ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                    : 'bg-amber-950/50 border-amber-500/40 text-amber-300 animate-pulse'
                }`}
              >
                {hasApiKey ? <Zap className="w-4 h-4" /> : <Key className="w-4 h-4" />}
              </button>
              <button
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/8 transition-colors border border-white/8"
              >
                {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>

          </div>
        </div>

        {/* ── Mobile Dropdown ── */}
        {isMobileMenuOpen && (
          <div className="md:hidden bg-[#0a0d1a]/97 backdrop-blur-3xl border border-white/10 rounded-3xl mt-2 py-4 px-4 space-y-1.5 shadow-2xl mobile-nav-enter border-t-violet-500/20">
            {NAV_TABS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  onClick={() => handleTabClick(id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-all ${
                    active
                      ? 'bg-violet-950/60 text-violet-300 border border-violet-500/35'
                      : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <Icon className="w-4 h-4 text-violet-400" />
                  {label}
                  {active && <span className="ml-auto w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(6,182,212,0.8)]" />}
                </button>
              );
            })}
            <div className="pt-3 border-t border-white/8 space-y-2">
              <button
                onClick={handleOpenDeveloper}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-2xl border border-violet-500/35 bg-violet-950/40 text-violet-300 text-xs font-bold"
              >
                <Code className="w-4 h-4 text-violet-400" />
                Developer: Jai Prakash Patel
              </button>
              <button
                onClick={() => { setIsKeyModalOpen(true); setIsMobileMenuOpen(false); }}
                className={`w-full flex items-center justify-center gap-2 py-3 rounded-2xl border text-xs font-bold transition-all ${
                  hasApiKey
                    ? 'bg-emerald-950/50 border-emerald-500/35 text-emerald-300'
                    : 'bg-amber-950/50 border-amber-500/35 text-amber-300'
                }`}
              >
                {hasApiKey ? <Zap className="w-4 h-4 text-emerald-400" /> : <Key className="w-4 h-4 text-amber-400" />}
                {hasApiKey ? 'Gemini AI Connected' : 'Set Gemini API Key'}
              </button>
            </div>
          </div>
        )}

        {/* ── Zen AI Chat Dropdown ── */}
        {isChatOpen && (
          <div className="absolute right-0 top-[calc(100%+8px)] w-[360px] sm:w-[400px] bg-[#0a0d1a]/97 backdrop-blur-3xl border border-violet-500/20 rounded-3xl shadow-[0_24px_60px_rgba(0,0,0,0.85),0_0_0_1px_rgba(124,58,237,0.12)] overflow-hidden animate-slide-down z-50"
            style={{ maxHeight: '520px' }}
          >
            {/* Chat Header */}
            <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-violet-950/80 via-[#0d1120] to-[#0a0d1a] border-b border-white/8">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-violet-500/15 border border-violet-500/25 rounded-xl">
                  <Sparkles className="w-3.5 h-3.5 text-violet-400 animate-pulse" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-xs text-white" style={{ fontFamily: 'var(--font-outfit)' }}>Zen — AI Study Buddy</span>
                    <div className="flex items-end gap-0.5 h-3.5 px-1.5 py-0.5 bg-violet-950/60 rounded-full border border-violet-500/25">
                      <div className="voice-wave-bar"></div>
                      <div className="voice-wave-bar"></div>
                      <div className="voice-wave-bar"></div>
                    </div>
                  </div>
                  <span className="text-[8px] text-slate-500 font-bold uppercase tracking-widest">Powered by Gemini</span>
                </div>
              </div>
              <button onClick={() => setIsChatOpen(false)}
                className="p-1.5 rounded-full hover:bg-white/8 text-slate-500 hover:text-white transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Chat Content */}
            <div style={{ height: '440px' }}>
              <ZenChat onClose={() => setIsChatOpen(false)} />
            </div>
          </div>
        )}

      </header>

      <ApiKeyModal
        isOpen={isKeyModalOpen}
        onClose={() => setIsKeyModalOpen(false)}
        onKeySaved={checkApiKey}
      />
      <DeveloperModal
        isOpen={isDevModalOpen}
        onClose={() => setIsDevModalOpen(false)}
      />
    </>
  );
}
