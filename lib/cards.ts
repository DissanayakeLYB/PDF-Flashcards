import type { Card } from "./types";

/**
 * Validates the raw model output and returns clean cards.
 * Throws an Error with a user-facing message when the payload is unusable.
 */
export function parseCards(raw: unknown): Card[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { cards?: unknown }).cards)
      ? (raw as { cards: unknown[] }).cards
      : null;

  if (!list) {
    throw new Error("Gemini did not return a list of flashcards.");
  }

  const cards: Card[] = [];
  const seen = new Set<string>();

  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const front = typeof (item as Card).front === "string" ? (item as Card).front.trim() : "";
    const back = typeof (item as Card).back === "string" ? (item as Card).back.trim() : "";
    if (!front || !back) continue;

    const key = front.toLowerCase().replace(/\s+/g, " ");
    if (seen.has(key)) continue;
    seen.add(key);

    cards.push({
      front: front.slice(0, 300),
      back: back.slice(0, 1000),
    });
  }

  if (cards.length === 0) {
    throw new Error("Gemini returned no usable flashcards. Try a different PDF.");
  }

  return cards;
}
