/**
 * Curated study humor, mind-blowing facts, riddles, and game datasets.
 */

export interface StudyJoke {
  id: string;
  setup: string;
  punchline: string;
  tag: string;
  emoji: string;
}

export interface FunFact {
  id: string;
  fact: string;
  category: string;
  emoji: string;
}

export interface Riddle {
  id: string;
  question: string;
  answer: string;
  hint: string;
}

export interface WordScrambleItem {
  word: string;
  hint: string;
  category: string;
}

export const STUDY_JOKES: StudyJoke[] = [
  {
    id: 'j1',
    setup: 'Why do programmers always prefer dark mode?',
    punchline: 'Because light attracts bugs! 🐛💡',
    tag: 'Tech',
    emoji: '🕶️',
  },
  {
    id: 'j2',
    setup: 'Why did the student eat their homework?',
    punchline: 'Because the teacher told them it was a piece of cake! 🍰',
    tag: 'School',
    emoji: '📝',
  },
  {
    id: 'j3',
    setup: 'What is a programmer\'s favorite hangout spot?',
    punchline: 'The Foo Bar! 🍸',
    tag: 'Coding',
    emoji: '💻',
  },
  {
    id: 'j4',
    setup: 'Why was math class sad?',
    punchline: 'Because it had too many problems! 📐',
    tag: 'Math',
    emoji: '📊',
  },
  {
    id: 'j5',
    setup: 'How many programmers does it take to change a lightbulb?',
    punchline: 'None. That\'s a hardware problem! 🔌',
    tag: 'Tech',
    emoji: '💡',
  },
  {
    id: 'j6',
    setup: 'Why do plants hate algebra?',
    punchline: 'Because it gives them square roots! 🌿',
    tag: 'Science',
    emoji: '🌱',
  },
  {
    id: 'j7',
    setup: 'What do you call an intelligent dinosaur?',
    punchline: 'A Thesaurus! 🦖',
    tag: 'English',
    emoji: '📚',
  },
  {
    id: 'j8',
    setup: 'Why did the computer keep freezing?',
    punchline: 'Because someone left Windows open! 🪟❄️',
    tag: 'Tech',
    emoji: '🥶',
  },
  {
    id: 'j9',
    setup: 'Parallel lines have so much in common...',
    punchline: 'It’s a shame they’ll never meet! 💔',
    tag: 'Math',
    emoji: '📏',
  },
  {
    id: 'j10',
    setup: 'Why did the semicolon break up with the JavaScript code?',
    punchline: 'Because JavaScript said: "I don\'t even need you anymore!" 💔',
    tag: 'Coding',
    emoji: '⌨️',
  },
];

export const FUN_FACTS: FunFact[] = [
  {
    id: 'f1',
    fact: 'Chewing gum while studying and then chewing the same flavor during an exam actually boosts memory recall by up to 24% due to sensory association! 🧠🍬',
    category: 'Memory Hack',
    emoji: '🍬',
  },
  {
    id: 'f2',
    fact: 'Honey never spoils! Archaeologists found 3,000-year-old honey in Egyptian tombs that is still completely edible! 🍯',
    category: 'Science',
    emoji: '🍯',
  },
  {
    id: 'f3',
    fact: 'The human brain processes images in just 13 milliseconds — 60,000 times faster than text! That is why visual flashcards work so well! ⚡',
    category: 'Neuroscience',
    emoji: '⚡',
  },
  {
    id: 'f4',
    fact: 'Studying right before sleeping helps consolidate memories because your brain replays the learned material during REM sleep. 💤📚',
    category: 'Sleep & Brain',
    emoji: '🌙',
  },
  {
    id: 'f5',
    fact: 'Octopuses have 3 hearts, 9 brains, and blue blood! Each of their 8 tentacles has a mini-brain of its own! 🐙',
    category: 'Biology',
    emoji: '🐙',
  },
  {
    id: 'f6',
    fact: 'Listening to 432Hz and 14Hz alpha binaural beats synchronizes brainwaves between the left and right hemispheres, inducing high-focus flow state. 🎧',
    category: 'Focus Science',
    emoji: '🎵',
  },
  {
    id: 'f7',
    fact: 'The original Apollo 11 computer had only 4KB of RAM. Today, your smartphone has over 1,000,000 times more computing power! 🚀',
    category: 'Tech History',
    emoji: '🚀',
  },
  {
    id: 'f8',
    fact: 'A 20-minute power nap restores alertness as effectively as a 200mg shot of caffeine, without the jittery crash! ☕💤',
    category: 'Productivity',
    emoji: '☕',
  },
];

export const RIDDLES: Riddle[] = [
  {
    id: 'r1',
    question: 'The more you take of me, the more you leave behind. What am I?',
    answer: 'Footsteps 👣',
    hint: 'Think about walking!',
  },
  {
    id: 'r2',
    question: 'I speak without a mouth and hear without ears. I have no body, but I come alive with wind. What am I?',
    answer: 'An Echo 🗣️',
    hint: 'You hear me in deep canyons or empty halls.',
  },
  {
    id: 'r3',
    question: 'I have keys but no locks. I have space but no room. You can enter, but you can’t go outside. What am I?',
    answer: 'A Keyboard ⌨️',
    hint: 'You use me everyday while coding!',
  },
  {
    id: 'r4',
    question: 'What gets wetter and wetter the more it dries?',
    answer: 'A Towel 🛁',
    hint: 'Found in your bathroom.',
  },
  {
    id: 'r5',
    question: 'What belongs to you, but everyone else uses it much more than you do?',
    answer: 'Your Name! 🏷️',
    hint: 'People say this to get your attention.',
  },
  {
    id: 'r6',
    question: 'What has a head and a tail, but no body?',
    answer: 'A Coin 🪙',
    hint: 'You flip it for decisions!',
  },
];

export const SCRAMBLE_WORDS: WordScrambleItem[] = [
  { word: 'ALGORITHM', hint: 'Step-by-step procedure for solving a problem', category: 'CS' },
  { word: 'RECURSION', hint: 'A function that calls itself', category: 'CS' },
  { word: 'DATABASE', hint: 'An organized collection of data', category: 'Tech' },
  { word: 'NEURON', hint: 'Basic working unit of the brain and nervous system', category: 'Biology' },
  { word: 'QUANTUM', hint: 'The smallest possible discrete unit of any physical property', category: 'Physics' },
  { word: 'SYNAPSE', hint: 'Connection junction between nerve cells', category: 'Science' },
  { word: 'COMPILER', hint: 'Translates high-level code into machine instructions', category: 'Tech' },
  { word: 'POLYMORPHISM', hint: 'Ability in OOP of an object to take on many forms', category: 'CS' },
  { word: 'GRAVITY', hint: 'Force that attracts bodies toward the center of the earth', category: 'Physics' },
  { word: 'MNEMONIC', hint: 'Memory device that helps you remember information', category: 'Study' },
];

export const MEMORY_CARDS_DATA = [
  { id: '1', symbol: '⚛️', name: 'React / Atom' },
  { id: '2', symbol: '🧠', name: 'Brain / AI' },
  { id: '3', symbol: '🚀', name: 'Rocket / Velocity' },
  { id: '4', symbol: '⚡', name: 'Lightning / Energy' },
  { id: '5', symbol: '🔥', name: 'Streak / Fire' },
  { id: '6', symbol: '💎', name: 'Gem / Excellence' },
  { id: '7', symbol: '🎧', name: 'LoFi / Focus' },
  { id: '8', symbol: '☕', name: 'Coffee / Recharge' },
];
