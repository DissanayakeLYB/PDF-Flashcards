import type { Card, Deck } from "./types";

const KEY = "pdf-flashcards.decks.v1";

function isCard(value: unknown): value is Card {
  return (
    !!value &&
    typeof value === "object" &&
    typeof (value as Card).front === "string" &&
    typeof (value as Card).back === "string"
  );
}

function isDeck(value: unknown): value is Deck {
  return (
    !!value &&
    typeof value === "object" &&
    typeof (value as Deck).id === "string" &&
    typeof (value as Deck).name === "string" &&
    typeof (value as Deck).createdAt === "string" &&
    Array.isArray((value as Deck).cards) &&
    (value as Deck).cards.every(isCard)
  );
}

export function loadDecks(): Deck[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isDeck);
  } catch {
    return [];
  }
}

/** Returns false when the browser refused the write, so the caller can warn. */
export function saveDecks(decks: Deck[]): boolean {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(decks));
    return true;
  } catch {
    // Storage can be full or blocked; the decks still work for this session.
    return false;
  }
}

export function makeDeck(name: string, cards: Card[]): Deck {
  return {
    id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name,
    createdAt: new Date().toISOString(),
    cards,
  };
}

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
}

export function downloadBlob(fileName: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function safeName(name: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, "-").trim() || "deck";
}

export function exportCsv(deck: Deck): void {
  const rows = [["front", "back"], ...deck.cards.map((card) => [card.front, card.back])];
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  downloadBlob(
    `${safeName(deck.name)}.csv`,
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
}

export function exportJson(deck: Deck): void {
  downloadBlob(
    `${safeName(deck.name)}.json`,
    new Blob([JSON.stringify(deck, null, 2)], { type: "application/json" }),
  );
}
