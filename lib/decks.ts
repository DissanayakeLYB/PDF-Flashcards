import { parseCards } from "./cards";
import { newId } from "./ids";
import type { Card, Deck, Review, Reviews } from "./types";

const KEY = "pdf-flashcards.decks.v1";

/** A card read from storage; decks saved before IDs existed have none. */
type StoredCard = Omit<Card, "id"> & { id?: string };

function isCard(value: unknown): value is StoredCard {
  return (
    !!value &&
    typeof value === "object" &&
    typeof (value as Card).front === "string" &&
    typeof (value as Card).back === "string"
  );
}

type StoredDeck = Omit<Deck, "cards"> & { cards: StoredCard[] };

function isDeck(value: unknown): value is StoredDeck {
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

function readReview(value: unknown): Review | null {
  if (!value || typeof value !== "object") return null;
  const { due, days, reps } = value as Partial<Review>;
  if (typeof due !== "string" || Number.isNaN(Date.parse(due))) return null;
  return {
    due,
    days: typeof days === "number" && Number.isFinite(days) ? days : 0,
    reps: typeof reps === "number" && Number.isFinite(reps) ? reps : 0,
  };
}

/**
 * Reads reviews that are keyed either by card ID (new decks) or by card
 * position (decks saved before IDs existed, and older exported files).
 */
function readReviews(value: unknown, cards: Card[]): Reviews {
  const reviews: Reviews = {};
  if (!value || typeof value !== "object") return reviews;

  for (const [key, item] of Object.entries(value)) {
    const review = readReview(item);
    if (!review) continue;

    const byId = cards.find((card) => card.id === key);
    const position = Number(key);
    const target = byId ?? (Number.isInteger(position) ? cards[position] : undefined);
    if (target) reviews[target.id] = review;
  }

  return reviews;
}

/** Gives every card an ID and moves position-keyed reviews onto those IDs. */
function normalizeDeck(deck: StoredDeck): Deck {
  const cards: Card[] = deck.cards.map((card) => ({ ...card, id: card.id ?? newId() }));
  return { ...deck, cards, reviews: readReviews(deck.reviews, cards) };
}

export function loadDecks(): Deck[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isDeck).map(normalizeDeck);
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

  const source = raw as {
    name?: unknown;
    createdAt?: unknown;
    cards?: unknown;
    reviews?: unknown;
  };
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
  if (!Array.isArray(raw)) {
    const createdAt = source.createdAt;
    if (typeof createdAt === "string" && !Number.isNaN(Date.parse(createdAt))) {
      deck.createdAt = createdAt;
    }
    // The review history comes back with the deck.
    const reviews = readReviews(source.reviews, cards);
    if (Object.keys(reviews).length > 0) deck.reviews = reviews;
  }

  return deck;
}

/** One deck from a backup file, keeping its ID and review history. */
function readBackupDeck(value: unknown): Deck | null {
  if (!value || typeof value !== "object") return null;
  const source = value as {
    id?: unknown;
    name?: unknown;
    createdAt?: unknown;
    cards?: unknown;
    reviews?: unknown;
  };
  if (!Array.isArray(source.cards)) return null;

  let cards: Card[];
  try {
    cards = parseCards(source.cards);
  } catch {
    return null;
  }

  const deck: Deck = {
    id: typeof source.id === "string" && source.id.trim() !== "" ? source.id : newId(),
    name:
      typeof source.name === "string" && source.name.trim() !== ""
        ? source.name.trim().slice(0, 200)
        : "Imported deck",
    createdAt:
      typeof source.createdAt === "string" && !Number.isNaN(Date.parse(source.createdAt))
        ? source.createdAt
        : new Date().toISOString(),
    cards,
  };

  const reviews = readReviews(source.reviews, cards);
  if (Object.keys(reviews).length > 0) deck.reviews = reviews;
  return deck;
}

/**
 * Reads a backup of every deck, or a plain list of decks. Returns null when the
 * content holds no deck this app can use.
 */
export function readBackup(raw: unknown): Deck[] | null {
  if (!raw || typeof raw !== "object") return null;
  const nested = (raw as { decks?: unknown }).decks;
  const list = Array.isArray(raw) ? raw : Array.isArray(nested) ? nested : null;
  if (!list) return null;

  const decks = list.map(readBackupDeck).filter((deck): deck is Deck => deck !== null);
  return decks.length > 0 ? decks : null;
}

/** One file with every deck, its cards and its review dates. */
export function exportAllDecks(decks: Deck[]): void {
  const backup = {
    app: "pdf-flashcards",
    version: 1,
    exportedAt: new Date().toISOString(),
    decks,
  };
  downloadBlob(
    `flashcards-backup-${new Date().toISOString().slice(0, 10)}.json`,
    new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }),
  );
}

export function makeDeck(name: string, cards: Card[]): Deck {
  return {
    id: newId(),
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

/** Bytes the saved decks take in this browser, for the storage line. */
export function deckBytes(): number {
  try {
    return window.localStorage.getItem(KEY)?.length ?? 0;
  } catch {
    return 0;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** A tab-separated file that Anki's text import reads without column mapping. */
export function exportAnki(deck: Deck): void {
  const cell = (text: string) => text.replace(/\t/g, " ").replace(/\r?\n/g, "<br>");
  const rows = deck.cards.map((card) => `${cell(card.front)}\t${cell(card.back)}`);
  const file = [
    "#separator:tab",
    "#html:true",
    `#deck:${deck.name.replace(/[\t\r\n]+/g, " ").trim() || "PDF Flashcards"}`,
    ...rows,
  ].join("\n");

  downloadBlob(
    `${safeName(deck.name)}-anki.txt`,
    new Blob([file], { type: "text/plain;charset=utf-8" }),
  );
}

export function exportJson(deck: Deck): void {
  downloadBlob(
    `${safeName(deck.name)}.json`,
    new Blob([JSON.stringify(deck, null, 2)], { type: "application/json" }),
  );
}
