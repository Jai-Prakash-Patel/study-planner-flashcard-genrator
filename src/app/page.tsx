'use client';

import React, { useState } from 'react';
import Navbar from '@/components/UI/Navbar';
import Dashboard from '@/components/Dashboard/Dashboard';
import Planner from '@/components/Planner/Planner';
import Flashcards from '@/components/Flashcards/Flashcards';
import DeveloperModal from '@/components/UI/DeveloperModal';

const LinkedInIcon = ({ className = "w-3.5 h-3.5" }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24">
    <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9v8.37H9.25V10.9H6.46M7.86 6.88a1.45 1.45 0 1 0 0 2.9 1.45 1.45 0 0 0 0-2.9Z"/>
  </svg>
);

export default function Home() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'planner' | 'flashcards'>('dashboard');
  const [isDevModalOpen, setIsDevModalOpen] = useState(false);

  const [generatePayload, setGeneratePayload] = useState<{ topic: string; notes: string } | null>(null);
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(null);

  const handleSetGeneratePayload = (payload: { topic: string; notes: string }) => {
    setGeneratePayload(payload);
  };

  const handleClearGeneratePayload = () => {
    setGeneratePayload(null);
  };

  const handleSetSelectedDeckId = (id: string | null) => {
    setSelectedDeckId(id);
  };

  return (
    <div className="relative flex flex-col min-h-screen overflow-hidden text-slate-100 bg-[#070b14] pt-20 sm:pt-24">

      {/* Ambient Blobs — deep violet + cyan */}
      <div className="bg-blob w-[500px] h-[500px] bg-violet-700/12 top-0 -left-40" />
      <div className="bg-blob w-[400px] h-[400px] bg-cyan-500/8 bottom-20 -right-32" style={{ animationDelay: '-5s' }} />
      <div className="bg-blob w-72 h-72 bg-violet-500/7 top-[45%] left-[60%]" style={{ animationDelay: '-10s' }} />
      <div className="bg-blob w-64 h-64 bg-emerald-500/6 top-[70%] left-[15%]" style={{ animationDelay: '-15s' }} />

      {/* Navigation */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        openDevModal={() => setIsDevModalOpen(true)}
      />

      {/* Main Content */}
      <main className="relative z-10 flex-grow max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeTab === 'dashboard' && (
          <Dashboard
            setActiveTab={setActiveTab}
            setSelectedDeckId={handleSetSelectedDeckId}
            openDevModal={() => setIsDevModalOpen(true)}
          />
        )}
        {activeTab === 'planner' && (
          <Planner
            setActiveTab={setActiveTab}
            setGenerateFlashcardPayload={handleSetGeneratePayload}
          />
        )}
        {activeTab === 'flashcards' && (
          <Flashcards
            generatePayload={generatePayload}
            clearGeneratePayload={handleClearGeneratePayload}
            selectedDeckId={selectedDeckId}
            setSelectedDeckId={handleSetSelectedDeckId}
          />
        )}
      </main>



      {/* Footer */}
      <footer className="relative z-10 border-t border-white/6 py-6 mt-8"
        style={{ background: 'linear-gradient(180deg, transparent 0%, rgba(7,11,20,0.95) 100%)', backdropFilter: 'blur(20px)' }}
      >
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            {/* Brand */}
            <div className="flex items-center gap-2 text-center sm:text-left">
              <div className="text-xs text-slate-600 font-bold tracking-widest uppercase">
                AetherStudy &copy; {new Date().getFullYear()}
              </div>
              <span className="text-slate-700 hidden sm:inline">·</span>
              <div className="text-xs text-slate-600 hidden sm:inline">Modern AI Study Engine</div>
            </div>

            {/* Team Badges */}
            <div className="flex flex-wrap items-center justify-center gap-2.5 text-xs font-semibold">
              <button
                onClick={() => setIsDevModalOpen(true)}
                className="inline-flex items-center gap-2 text-violet-300 font-extrabold tracking-wide bg-violet-950/50 hover:bg-violet-900/70 border border-violet-500/30 hover:border-violet-400/50 px-3.5 py-1.5 rounded-full shadow-[0_0_14px_rgba(124,58,237,0.2)] transition-all hover:scale-105"
              >
                <img src="/developer_avatar.png" alt="Jai Prakash Patel"
                  className="w-5 h-5 rounded-full object-cover border border-violet-400/80 shadow-[0_0_6px_rgba(124,58,237,0.5)]" />
                <LinkedInIcon className="w-3.5 h-3.5 text-violet-400" />
                <span>Jai Prakash Patel</span>
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* Developer Modal */}
      <DeveloperModal
        isOpen={isDevModalOpen}
        onClose={() => setIsDevModalOpen(false)}
      />
    </div>
  );
}
