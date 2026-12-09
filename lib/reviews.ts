import type { Card, Review, Reviews } from "./types";

/** Days until the next look, in the order a card climbs them. */
const INTERVALS = [3, 7, 21, 60];
/** A card marked "review again" comes back tomorrow. */
const AGAIN_DAYS = 1;

/** Local calendar day as YYYY-MM-DD, so a review is not due a day early in UTC+. */
export function dayKey(date = new Date()): string {
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function inDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return dayKey(date);
}

/** Cards never studied, or whose due day has arrived, need work today. */
export function isDue(review: Review | undefined, today = dayKey()): boolean {
  return !review || review.due <= today;
}

export function dueIndices(cards: Card[], reviews: Reviews | undefined, today = dayKey()): number[] {
  return cards
    .map((_, index) => index)
    .filter((index) => isDue(reviews?.[cards[index].id], today));
}

/** "Know it" climbs 3 → 7 → 21 → 60 days; "review again" starts over at 1. */
export function schedule(review: Review | undefined, mark: "know" | "review"): Review {
  if (mark === "review") {
    return { due: inDays(AGAIN_DAYS), days: AGAIN_DAYS, reps: 0 };
  }
  const reps = (review?.reps ?? 0) + 1;
  const days = INTERVALS[Math.min(reps - 1, INTERVALS.length - 1)];
  return { due: inDays(days), days, reps };
}
