import type { Card } from "./types";

export type SessionMark = "know" | "review";

/** One study round, saved so it can be picked up later. */
export type StudySession = {
  deckId: string;
  /** Card IDs in the order they are studied, so deleted cards do not shift it. */
  orderIds: string[];
  index: number;
  flipped: boolean;
  marks: Record<string, SessionMark>;
  dueOnly: boolean;
};

const KEY = "pdf-flashcards.session.v1";

function isMark(value: unknown): value is SessionMark {
  return value === "know" || value === "review";
}

export function loadSession(deckId: string): StudySession | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const value = parsed as Partial<StudySession>;

    if (value.deckId !== deckId) return null;
    if (!Array.isArray(value.orderIds) || !value.orderIds.every((id) => typeof id === "string")) {
      return null;
    }
    const orderIds = value.orderIds as string[];
    if (orderIds.length === 0) return null;

    const marks: Record<string, SessionMark> = {};
    if (value.marks && typeof value.marks === "object") {
      for (const [id, mark] of Object.entries(value.marks)) {
        if (isMark(mark)) marks[id] = mark;
      }
    }

    const index = typeof value.index === "number" && Number.isFinite(value.index) ? value.index : 0;

    return {
      deckId,
      orderIds,
      index: Math.max(0, Math.min(Math.round(index), orderIds.length - 1)),
      flipped: value.flipped === true,
      marks,
      dueOnly: value.dueOnly === true,
    };
  } catch {
    return null;
  }
}

export function saveSession(session: StudySession): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(session));
  } catch {
    // Storage can be full or blocked; the round still works in this tab.
  }
}

/** Forgets the saved round, so the next visit starts at the first card. */
export function clearSession(deckId?: string): void {
  try {
    if (deckId) {
      const saved = loadSession(deckId);
      if (!saved) return;
    }
    window.localStorage.removeItem(KEY);
  } catch {
    // Ignore blocked storage.
  }
}

/** Turns saved card IDs into the positions the deck holds now. */
export function orderFromIds(orderIds: string[], cards: Card[]): number[] {
  const position = new Map(cards.map((card, index) => [card.id, index]));
  const seen = new Set<number>();
  const order: number[] = [];

  for (const id of orderIds) {
    const index = position.get(id);
    if (index === undefined || seen.has(index)) continue;
    seen.add(index);
    order.push(index);
  }

  return order;
}
