'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Play, Pause, RotateCcw, Volume2, VolumeX, Maximize2, Minimize2,
  CheckCircle2, Clock, Sparkles, Flame, Tag, Coffee, Brain, Bell
} from 'lucide-react';
import { recordFocusSession, getFocusSessions, getTotalFocusMinutes, FocusSession } from '@/lib/storage';

interface FocusTimerPageProps {
  setActiveTab: (tab: string) => void;
}

const MODES = [
  { id: 'pomodoro', label: 'Pomodoro', mins: 25, color: '#6366f1', icon: Brain },
  { id: 'short-break', label: 'Short Break', mins: 5, color: '#10b981', icon: Coffee },
  { id: 'long-break', label: 'Long Break', mins: 15, color: '#3b82f6', icon: Coffee },
  { id: 'deep-work', label: 'Deep Work', mins: 50, color: '#8b5cf6', icon: Flame },
];

const SUBJECT_TAGS = ['General', 'Data Structures', 'Machine Learning', 'DBMS', 'Operating Systems', 'Mathematics', 'Revision'];

export default function FocusTimerPage({ setActiveTab }: FocusTimerPageProps) {
  const [modeIdx, setModeIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [selectedTag, setSelectedTag] = useState(SUBJECT_TAGS[0]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [customMins, setCustomMins] = useState(25);
  const [showCustomModal, setShowCustomModal] = useState(false);

  // Audio ambient synthesizer (Web Audio API)
  const [ambientSound, setAmbientSound] = useState<'none' | 'whitenoise' | 'binaural' | 'rain'>('none');
  const [volume, setVolume] = useState(0.2);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const soundNodesRef = useRef<{ source: AudioNode | null; gain: GainNode | null }>({ source: null, gain: null });

  // Persistence
  const [sessions, setSessions] = useState<FocusSession[]>([]);
  const [totalMins, setTotalMins] = useState(0);

  useEffect(() => {
    setSessions(getFocusSessions());
    setTotalMins(getTotalFocusMinutes());
  }, []);

  const currentMode = MODES[modeIdx];
  const totalSeconds = (currentMode ? currentMode.mins : customMins) * 60;
  const progressPercent = ((totalSeconds - secondsLeft) / totalSeconds) * 100;

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  // Timer interval
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    if (isRunning) {
      interval = setInterval(() => {
        setSecondsLeft(prev => {
          if (prev <= 1) {
            handleCompleteSession();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isRunning, modeIdx, selectedTag]);

  // Play pleasant chime on session completion (Web Audio)
  const playCompletionChime = () => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.50].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.12);
        gain.gain.setValueAtTime(0.15, now + i * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.6);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.12);
        osc.stop(now + i * 0.12 + 0.6);
      });
    } catch (e) {
      console.warn('Audio chime error:', e);
    }
  };

  const handleCompleteSession = () => {
    setIsRunning(false);
    playCompletionChime();
    const duration = Math.round(totalSeconds / 60);
    const newSession = recordFocusSession(duration, selectedTag, currentMode.id);
    setSessions(prev => [newSession, ...prev]);
    setTotalMins(prev => prev + duration);
  };

  const handleModeChange = (idx: number) => {
    setModeIdx(idx);
    setIsRunning(false);
    setSecondsLeft(MODES[idx].mins * 60);
  };

  const handleReset = () => {
    setIsRunning(false);
    setSecondsLeft(totalSeconds);
  };

  // Ambient sound synthesizer engine
  useEffect(() => {
    if (ambientSound === 'none' || !isRunning) {
      if (soundNodesRef.current.source) {
        try {
          (soundNodesRef.current.source as any).stop?.();
          soundNodesRef.current.source.disconnect();
        } catch {}
        soundNodesRef.current.source = null;
      }
      return;
    }

    try {
      const ctx = audioCtxRef.current || new (window.AudioContext || (window as any).webkitAudioContext)();
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(volume, ctx.currentTime);
      masterGain.connect(ctx.destination);

      if (ambientSound === 'binaural') {
        // Binaural beat: 210Hz left, 224Hz right (14Hz Alpha focus)
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const merger = ctx.createChannelMerger(2);

        osc1.frequency.value = 210;
        osc2.frequency.value = 224;

        osc1.connect(merger, 0, 0);
        osc2.connect(merger, 0, 1);
        merger.connect(masterGain);

        osc1.start();
        osc2.start();
        soundNodesRef.current = { source: osc1, gain: masterGain };
      } else {
        // White noise / Rain
        const bufferSize = ctx.sampleRate * 2;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        let lastOut = 0.0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          // Pink/Brown filtering for soft rain effect
          lastOut = (lastOut + 0.02 * white) / 1.02;
          data[i] = ambientSound === 'rain' ? lastOut * 3.5 : white * 0.15;
        }

        const noise = ctx.createBufferSource();
        noise.buffer = buffer;
        noise.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = ambientSound === 'rain' ? 'lowpass' : 'bandpass';
        filter.frequency.value = ambientSound === 'rain' ? 800 : 1200;

        noise.connect(filter);
        filter.connect(masterGain);
        noise.start();

        soundNodesRef.current = { source: noise, gain: masterGain };
      }
    } catch (e) {
      console.warn('Ambient sound error:', e);
    }

    return () => {
      if (soundNodesRef.current.source) {
        try {
          (soundNodesRef.current.source as any).stop?.();
          soundNodesRef.current.source.disconnect();
        } catch {}
      }
    };
  }, [ambientSound, isRunning, volume]);

  return (
    <div className={`space-y-8 max-w-5xl mx-auto min-w-0 pb-12 transition-all ${isFullscreen ? 'fixed inset-0 z-50 bg-slate-900 text-white p-8 flex flex-col justify-center items-center' : ''}`}>
      {/* Top Header */}
      {!isFullscreen && (
        <div
          className="relative overflow-hidden rounded-3xl p-6 md:p-8 text-white shadow-xl"
          style={{
            background: 'linear-gradient(135deg, #059669 0%, #10b981 50%, #0d9488 100%)',
            boxShadow: '0 8px 32px rgba(16, 185, 129, 0.25)',
          }}
        >
          <div className="relative z-10 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-bold mb-3 backdrop-blur-sm">
              <Clock className="w-4 h-4 text-emerald-200" />
              <span>Deep Focus Mode</span>
            </div>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-black leading-tight" style={{ fontFamily: 'var(--font-outfit)' }}>
              Pomodoro &amp; Focus Timer
            </h1>
            <p className="text-emerald-100 text-sm md:text-base mt-2 leading-relaxed">
              Maintain peak cognitive performance with structured study intervals, binaural focus beats, and session tracking.
            </p>
          </div>
        </div>
      )}

      {/* Main Timer Display Card */}
      <div className="sm-card p-6 md:p-10 flex flex-col items-center justify-center space-y-6 relative overflow-hidden">
        {/* Fullscreen button */}
        <button
          onClick={() => setIsFullscreen(f => !f)}
          className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Zen Mode'}
        >
          {isFullscreen ? <Minimize2 className="w-5 h-5 text-white" /> : <Maximize2 className="w-5 h-5" />}
        </button>

        {/* Mode Selector Tabs */}
        <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-slate-100/80 border border-slate-200/80">
          {MODES.map((m, idx) => {
            const Icon = m.icon;
            const active = modeIdx === idx;
            return (
              <button
                key={m.id}
                onClick={() => handleModeChange(idx)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-white text-slate-800 shadow-sm shadow-slate-200'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" style={{ color: active ? m.color : undefined }} />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Big Circular Progress Timer */}
        <div className="relative w-72 h-72 sm:w-80 sm:h-80 flex items-center justify-center">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 200 200">
            {/* Background ring */}
            <circle
              cx="100" cy="100" r="86"
              fill="none"
              stroke="#e2e8f0"
              strokeWidth="9"
            />
            {/* Animated progress ring */}
            <circle
              cx="100" cy="100" r="86"
              fill="none"
              stroke={currentMode.color}
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={2 * Math.PI * 86}
              strokeDashoffset={(2 * Math.PI * 86) * (1 - progressPercent / 100)}
              style={{ transition: 'stroke-dashoffset 0.8s ease' }}
            />
          </svg>

          {/* Time & Mode In Center */}
          <div className="absolute inset-0 flex flex-col items-center justify-center select-none">
            <span
              className="text-5xl sm:text-6xl font-black tracking-tight tabular-nums"
              style={{ fontFamily: 'var(--font-outfit)', color: isFullscreen ? '#ffffff' : '#1e293b' }}
            >
              {mins}:{secs}
            </span>
            <div className="flex items-center gap-1.5 mt-2">
              <span
                className="text-xs font-extrabold uppercase tracking-widest px-2.5 py-0.5 rounded-full"
                style={{ background: currentMode.color + '20', color: currentMode.color }}
              >
                {isRunning ? 'Focusing...' : currentMode.label}
              </span>
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-4">
          <button
            onClick={handleReset}
            className="p-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-all active:scale-95 cursor-pointer"
            title="Reset Timer"
          >
            <RotateCcw className="w-5 h-5" />
          </button>

          <button
            onClick={() => setIsRunning(r => !r)}
            className="w-16 h-16 rounded-full flex items-center justify-center text-white shadow-xl transition-all hover:scale-105 active:scale-95 cursor-pointer"
            style={{
              background: `linear-gradient(135deg, ${currentMode.color}, #2563eb)`,
              boxShadow: `0 8px 24px ${currentMode.color}40`,
            }}
          >
            {isRunning ? <Pause className="w-7 h-7" /> : <Play className="w-7 h-7 ml-1" />}
          </button>

          <button
            onClick={handleCompleteSession}
            className="p-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-all active:scale-95 cursor-pointer"
            title="Finish & Save Session"
          >
            <CheckCircle2 className="w-5 h-5" />
          </button>
        </div>

        {/* Subject Tag & Ambient Sound Bar */}
        <div className="w-full max-w-md pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          {/* Tag */}
          <div className="flex items-center gap-2">
            <Tag className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedTag}
              onChange={e => setSelectedTag(e.target.value)}
              className="bg-slate-100 border border-slate-200 rounded-xl px-2.5 py-1 text-xs font-bold text-slate-700 focus:outline-none"
            >
              {SUBJECT_TAGS.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          {/* Ambient Sound */}
          <div className="flex items-center gap-2">
            <Volume2 className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={ambientSound}
              onChange={e => setAmbientSound(e.target.value as any)}
              className="bg-slate-100 border border-slate-200 rounded-xl px-2.5 py-1 text-xs font-bold text-slate-700 focus:outline-none"
            >
              <option value="none">Audio: Off</option>
              <option value="binaural">Alpha Waves (14Hz)</option>
              <option value="rain">Soft Rain Noise</option>
              <option value="whitenoise">White Noise</option>
            </select>
          </div>
        </div>
      </div>

      {/* Focus Stats & Recent History */}
      {!isFullscreen && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="sm-card p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase">Today&apos;s Focus Time</span>
              <Clock className="w-4 h-4 text-emerald-500" />
            </div>
            <p className="text-3xl font-black text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
              {totalMins} <span className="text-sm font-semibold text-slate-400">mins</span>
            </p>
            <p className="text-[11px] text-slate-400">Recorded across all focus sessions</p>
          </div>

          <div className="sm-card p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase">Sessions Done</span>
              <CheckCircle2 className="w-4 h-4 text-indigo-500" />
            </div>
            <p className="text-3xl font-black text-slate-800" style={{ fontFamily: 'var(--font-outfit)' }}>
              {sessions.length} <span className="text-sm font-semibold text-slate-400">sessions</span>
            </p>
            <p className="text-[11px] text-slate-400">Completed with full concentration</p>
          </div>

          <div className="sm-card p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase">Focus Score</span>
              <Sparkles className="w-4 h-4 text-amber-500" />
            </div>
            <p className="text-3xl font-black text-amber-500" style={{ fontFamily: 'var(--font-outfit)' }}>
              {Math.min(100, Math.round(totalMins * 1.5))}%
            </p>
            <p className="text-[11px] text-slate-400">Cognitive flow state rating</p>
          </div>
        </div>
      )}

      {/* Recent Sessions List */}
      {!isFullscreen && (
        <div className="sm-card p-6 space-y-4">
          <h3 className="sm-card-title flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <span>Recent Completed Sessions</span>
          </h3>

          {sessions.length > 0 ? (
            <div className="space-y-2">
              {sessions.slice(0, 5).map(s => (
                <div
                  key={s.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xs">
                      ✓
                    </span>
                    <div>
                      <p className="text-xs font-bold text-slate-700">{s.tag}</p>
                      <p className="text-[10px] text-slate-400">
                        {new Date(s.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {s.mode}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-black text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-100">
                    +{s.durationMinutes}m
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-slate-400">
              <Clock className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p className="text-xs font-semibold">No sessions logged yet. Start the timer to log focus time!</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
