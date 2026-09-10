import { Flashcard } from './storage';

/**
 * Calculates spaced repetition variables based on SuperMemo-2 algorithm.
 * 
 * Quality ratings mapping:
 * - 0 (Again): Blackout, incorrect response.
 * - 3 (Hard): Correct response with serious difficulty.
 * - 4 (Good): Correct response after hesitation.
 * - 5 (Easy): Perfect, immediate response.
 */
export function calculateSRS(card: Flashcard, quality: number): Flashcard {
  let { interval, repetitions, easeFactor } = card;

  // If response was incorrect, reset repetitions and interval
  if (quality < 3) {
    repetitions = 0;
    interval = 1;
  } else {
    if (repetitions === 0) {
      interval = 1;
    } else if (repetitions === 1) {
      interval = 6;
    } else {
      interval = Math.round(interval * easeFactor);
    }
    repetitions = repetitions + 1;
  }

  // Update ease factor formula
  easeFactor = easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  
  // Ease factor cannot drop below 1.3
  if (easeFactor < 1.3) {
    easeFactor = 1.3;
  }

  // Calculate new due date (current date + interval days)
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + interval);

  return {
    ...card,
    interval,
    repetitions,
    easeFactor,
    dueDate: dueDate.toISOString(),
  };
}

/**
 * Checks if a card is currently due for review.
 */
export function isCardDue(card: Flashcard): boolean {
  const now = new Date();
  const dueDate = new Date(card.dueDate);
  return now >= dueDate;
}

/**
 * Filter and sort due cards from a deck.
 */
export function getDueCards(cards: Flashcard[]): Flashcard[] {
  return cards
    .filter(isCardDue)
    .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
}
