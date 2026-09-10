export interface Flashcard {
  id: string;
  question: string;
  answer: string;
  hint?: string;
  interval: number; // in days
  repetitions: number;
  easeFactor: number;
  dueDate: string; // ISO String
}

export interface Deck {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  cards: Flashcard[];
}

export interface DayPlan {
  day: number;
  topics: string[];
  durationMin: number;
  actions: string[];
  id: string; // e.g. "week-1-day-1"
}

export interface WeekPlan {
  week: number;
  goal: string;
  days: DayPlan[];
}

export interface StudySchedule {
  id: string;
  subject: string;
  difficulty: string;
  dailyHours: number;
  durationWeeks: number;
  startDate: string;
  endDate: string;
  weeks: WeekPlan[];
  completedDays: string[]; // List of day IDs (e.g., "week-1-day-1")
  progress: number; // percentage
  createdAt: string;
}

export interface ProgressStats {
  streak: number;
  lastStudyDate: string | null; // YYYY-MM-DD
  totalReviewed: number;
  dailyStudyLog: Record<string, number>; // { 'YYYY-MM-DD': cardsReviewed }
}

const KEYS = {
  GEMINI_API_KEY: 'smart_flashcard_gemini_api_key',
  DECKS: 'smart_flashcard_decks',
  SCHEDULES: 'smart_flashcard_schedules',
  STATS: 'smart_flashcard_stats',
};

// --- API Key Storage ---
export function saveApiKey(key: string): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(KEYS.GEMINI_API_KEY, key);
  }
}

export function getApiKey(): string {
  if (typeof window !== 'undefined') {
    return localStorage.getItem(KEYS.GEMINI_API_KEY) || '';
  }
  return '';
}

export function removeApiKey(): void {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(KEYS.GEMINI_API_KEY);
  }
}

// --- Decks & Flashcards Storage ---
export function getDecks(): Deck[] {
  if (typeof window === 'undefined') return [];
  const decksRaw = localStorage.getItem(KEYS.DECKS);
  if (!decksRaw) return [];
  try {
    return JSON.parse(decksRaw);
  } catch {
    return [];
  }
}

export function saveDecks(decks: Deck[]): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(KEYS.DECKS, JSON.stringify(decks));
  }
}

export function saveDeck(deck: Deck): void {
  const decks = getDecks();
  const index = decks.findIndex(d => d.id === deck.id);
  if (index >= 0) {
    decks[index] = deck;
  } else {
    decks.push(deck);
  }
  saveDecks(decks);
}

export function deleteDeck(deckId: string): void {
  const decks = getDecks().filter(d => d.id !== deckId);
  saveDecks(decks);
}

// --- Study Schedules Storage ---
export function getSchedules(): StudySchedule[] {
  if (typeof window === 'undefined') return [];
  const schedulesRaw = localStorage.getItem(KEYS.SCHEDULES);
  if (!schedulesRaw) return [];
  try {
    return JSON.parse(schedulesRaw);
  } catch {
    return [];
  }
}

export function saveSchedules(schedules: StudySchedule[]): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(KEYS.SCHEDULES, JSON.stringify(schedules));
  }
}

export function saveSchedule(schedule: StudySchedule): void {
  const schedules = getSchedules();
  const index = schedules.findIndex(s => s.id === schedule.id);
  if (index >= 0) {
    schedules[index] = schedule;
  } else {
    schedules.push(schedule);
  }
  saveSchedules(schedules);
}

export function getActiveSchedule(): StudySchedule | null {
  const schedules = getSchedules();
  if (schedules.length === 0) return null;
  // Return the most recently updated/created schedule
  return schedules[schedules.length - 1];
}

export function deleteSchedule(scheduleId: string): void {
  const schedules = getSchedules().filter(s => s.id !== scheduleId);
  saveSchedules(schedules);
}

// --- Progress Tracking Stats ---
export function getProgressStats(): ProgressStats {
  const defaultStats: ProgressStats = {
    streak: 0,
    lastStudyDate: null,
    totalReviewed: 0,
    dailyStudyLog: {},
  };
  if (typeof window === 'undefined') return defaultStats;
  const statsRaw = localStorage.getItem(KEYS.STATS);
  if (!statsRaw) return defaultStats;
  try {
    const parsed = JSON.parse(statsRaw);
    // Ensure dailyStudyLog exists for older data
    if (!parsed.dailyStudyLog) parsed.dailyStudyLog = {};
    return parsed;
  } catch {
    return defaultStats;
  }
}

export function saveProgressStats(stats: ProgressStats): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(KEYS.STATS, JSON.stringify(stats));
  }
}

export function recordReviewSession(cardCount: number): ProgressStats {
  const stats = getProgressStats();
  const today = new Date().toISOString().split('T')[0];

  // Update daily log
  stats.dailyStudyLog[today] = (stats.dailyStudyLog[today] || 0) + cardCount;

  if (stats.lastStudyDate === today) {
    // Already studied today, just increment card count
    stats.totalReviewed += cardCount;
  } else {
    // Check streak continuity
    if (stats.lastStudyDate) {
      const lastDate = new Date(stats.lastStudyDate);
      const currentDate = new Date(today);
      const diffTime = Math.abs(currentDate.getTime() - lastDate.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays === 1) {
        stats.streak += 1;
      } else if (diffDays > 1) {
        stats.streak = 1; // Streak broken, restart
      }
    } else {
      stats.streak = 1; // First study session
    }
    stats.lastStudyDate = today;
    stats.totalReviewed += cardCount;
  }

  saveProgressStats(stats);
  return stats;
}
