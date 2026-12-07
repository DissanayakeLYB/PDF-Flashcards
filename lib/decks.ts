import { parseCards } from "./cards";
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

/**
 * Reads a deck from an exported JSON file (or a bare list of cards).
 * Returns null when the content is not a deck this app can use.
 */
export function readImportedDeck(raw: unknown): Deck | null {
  if (!raw || typeof raw !== "object") return null;

  const source = raw as { name?: unknown; createdAt?: unknown; cards?: unknown };
  const list = Array.isArray(raw) ? raw : Array.isArray(source.cards) ? source.cards : null;
  if (!list) return null;

  let cards: Card[];
  try {
    cards = parseCards(list);
  } catch {
    return null;
  }

  const name =
    !Array.isArray(raw) && typeof source.name === "string" && source.name.trim() !== ""
      ? source.name.trim().slice(0, 200)
      : "Imported deck";

  const deck = makeDeck(name, cards);
  const createdAt = !Array.isArray(raw) ? source.createdAt : undefined;
  if (typeof createdAt === "string" && !Number.isNaN(Date.parse(createdAt))) {
    deck.createdAt = createdAt;
  }

  return deck;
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
