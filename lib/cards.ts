import { newId } from "./ids";
import type { Card } from "./types";

/** Drops duplicates and blanks, and trims what is left. */
function cleanCards(list: unknown[]): Card[] {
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

    const id = typeof (item as Card).id === "string" ? (item as Card).id : newId();
    const rawPage = (item as Card).page;
    const page = typeof rawPage === "string" ? rawPage.trim().slice(0, 20) : "";
    cards.push({
      id,
      front: front.slice(0, 300),
      back: back.slice(0, 1000),
      ...(page ? { page } : {}),
    });
  }

  return cards;
}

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

  const cards = cleanCards(list);

  if (cards.length === 0) {
    throw new Error("Gemini returned no usable flashcards. Try a different PDF.");
  }

  return cards;
}

/**
 * Keeps the cards that are already complete in a half-written JSON reply, so a
 * reply that is cut short still leaves a usable deck.
 */
export function salvageCards(text: string): Card[] {
  const found: unknown[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];

    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }

    if (char === '"') {
      inString = true;
    } else if (char === "{") {
      if (depth === 0) start = index;
      depth += 1;
    } else if (char === "}" && depth > 0) {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        try {
          const value: unknown = JSON.parse(text.slice(start, index + 1));
          if (value && typeof value === "object") found.push(value);
        } catch {
          // A broken object is skipped; later ones may still be whole.
        }
        start = -1;
      }
    }
  }

  return cleanCards(found);
}
