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

export function saveDecks(decks: Deck[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(decks));
  } catch {
    // Storage can be full or blocked; the app still works for this session.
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

function download(fileName: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function safeName(name: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, "-").trim() || "deck";
}

export function exportCsv(deck: Deck): void {
  const rows = [["front", "back"], ...deck.cards.map((card) => [card.front, card.back])];
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  download(`${safeName(deck.name)}.csv`, csv, "text/csv;charset=utf-8");
}

export function exportJson(deck: Deck): void {
  download(`${safeName(deck.name)}.json`, JSON.stringify(deck, null, 2), "application/json");
}
