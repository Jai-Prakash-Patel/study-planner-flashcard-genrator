'use client';

import React, { useState, useEffect } from 'react';
import { Headphones, Play, Pause, Volume2, Sparkles, X, ChevronUp, Music } from 'lucide-react';
import { soundEngine } from '@/lib/audioEngine';

interface FloatingLoFiPillProps {
  onOpenChillZone?: () => void;
}

export default function FloatingLoFiPill({ onOpenChillZone }: FloatingLoFiPillProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [volume, setVolume] = useState(0.4);

  useEffect(() => {
    setIsPlaying(soundEngine.isLoFiActive());
    const unsub = soundEngine.subscribe(() => {
      setIsPlaying(soundEngine.isLoFiActive());
    });
    return unsub;
  }, []);

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    soundEngine.toggleLoFi(volume);
    setIsPlaying(soundEngine.isLoFiActive());
  };

  const handleVolumeChange = (v: number) => {
    setVolume(v);
    soundEngine.setLoFiVolume(v);
  };

  return (
    <div className="fixed bottom-[78px] right-4 sm:right-6 z-40 select-none flex flex-col items-end">
      {/* Expanded Mini Panel */}
      {isExpanded && (
        <div className="mb-2 p-4 w-72 rounded-3xl bg-slate-900/95 text-white border border-white/15 shadow-2xl backdrop-blur-xl animate-pop-in space-y-3">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <div className="flex items-center gap-2">
              <span className="text-base">🎧</span>
              <p className="text-xs font-black text-white">Lo-Fi Study Player</p>
            </div>
            <button
              onClick={() => setIsExpanded(false)}
              className="text-white/40 hover:text-white p-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${isPlaying ? 'bg-indigo-600 text-white animate-pulse' : 'bg-white/10 text-white/60'}`}>
              <Music className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-black text-white truncate">Midnight Study Beats</p>
              <p className="text-[10px] text-indigo-300 truncate">Warm Chords • 72 BPM</p>
            </div>
          </div>

          {/* Volume */}
          <div className="flex items-center gap-2 pt-1">
            <Volume2 className="w-3.5 h-3.5 text-white/50 shrink-0" />
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={volume}
              onChange={e => handleVolumeChange(parseFloat(e.target.value))}
              className="w-full accent-indigo-500 h-1 bg-white/20 rounded cursor-pointer"
            />
            <span className="text-[10px] text-white/60 font-bold w-6 text-right">
              {Math.round(volume * 100)}%
            </span>
          </div>

          {/* Open full chill lounge */}
          {onOpenChillZone && (
            <button
              onClick={() => {
                setIsExpanded(false);
                onOpenChillZone();
              }}
              className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-indigo-200 text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer border border-white/10"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Open Chill & Arcade Lounge →</span>
            </button>
          )}
        </div>
      )}

      {/* Floating Pill Trigger */}
      <div
        onClick={() => setIsExpanded(e => !e)}
        className={`group flex items-center gap-2.5 px-3.5 py-2.5 rounded-full shadow-xl border backdrop-blur-xl transition-all cursor-pointer hover:scale-105 active:scale-95 ${
          isPlaying
            ? 'bg-indigo-900/90 border-indigo-400/40 text-white shadow-indigo-500/25'
            : 'bg-slate-900/80 border-white/10 text-white/80 hover:bg-slate-900 shadow-slate-900/30'
        }`}
      >
        <div className="relative">
          <Headphones className={`w-4 h-4 ${isPlaying ? 'text-indigo-300 animate-bounce' : 'text-white/60'}`} />
          {isPlaying && (
            <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          )}
        </div>

        <span className="text-xs font-extrabold tracking-wide hidden sm:inline">
          {isPlaying ? 'Lo-Fi Chill Beats' : 'Study Music'}
        </span>

        {/* Play/Pause quick button */}
        <button
          onClick={handleToggle}
          className={`w-6 h-6 rounded-full flex items-center justify-center transition-all cursor-pointer ${
            isPlaying
              ? 'bg-rose-500 hover:bg-rose-600 text-white'
              : 'bg-white/20 hover:bg-white/30 text-white'
          }`}
          title={isPlaying ? 'Pause' : 'Play Lo-Fi Music'}
        >
          {isPlaying ? <Pause className="w-3 h-3 fill-white" /> : <Play className="w-3 h-3 fill-white ml-0.5" />}
        </button>
      </div>
    </div>
  );
}
