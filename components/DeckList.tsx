"use client";

import { useEffect, useRef, useState } from "react";
import {
  deckBytes,
  exportAllDecks,
  exportAnki,
  exportCsv,
  exportJson,
  formatBytes,
  readBackup,
  readImportedDeck,
} from "@/lib/decks";
import { dueIndices } from "@/lib/reviews";
import { exportPdf } from "@/lib/pdf";
import type { Deck } from "@/lib/types";

type Props = {
  decks: Deck[];
  onOpen: (deck: Deck) => void;
  onCards: (deck: Deck) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onUndelete: (deck: Deck, index: number) => void;
  onNew: () => void;
  onImport: (deck: Deck) => void;
  onRestore: (decks: Deck[]) => void;
  onStudyToday: () => void;
  onEditKey: () => void;
};

export default function DeckList({
  decks,
  onOpen,
  onCards,
  onRename,
  onDelete,
  onUndelete,
  onNew,
  onImport,
  onRestore,
  onStudyToday,
  onEditKey,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [removed, setRemoved] = useState<{ deck: Deck; index: number } | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const backupRef = useRef<HTMLInputElement>(null);

  // How much room the decks take, so a full browser is not a surprise. This
  // screen only renders in the browser, after the decks have been read.
  const used = deckBytes();

  // The undo offer goes away on its own after a few seconds.
  useEffect(() => {
    if (!removed) return;
    const timer = setTimeout(() => setRemoved(null), 10000);
    return () => clearTimeout(timer);
  }, [removed]);

  const dueTotal = decks.reduce(
    (sum, deck) => sum + dueIndices(deck.cards, deck.reviews).length,
    0,
  );

  const search = query.trim().toLowerCase();
  const shown = search
    ? decks.filter(
        (deck) =>
          deck.name.toLowerCase().includes(search) ||
          deck.cards.some(
            (card) =>
              card.front.toLowerCase().includes(search) || card.back.toLowerCase().includes(search),
          ),
      )
    : decks;

  async function importFile(file: File | null) {
    if (!file) return;
    setImportError(null);

    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      setImportError("That file is not JSON. Choose a JSON file exported from this app.");
      return;
    }

    const deck = readImportedDeck(parsed);
    if (!deck) {
      setImportError("That file does not look like a deck. Choose a JSON file exported from this app.");
      return;
    }
    onImport(deck);
  }

  async function restoreFile(file: File | null) {
    if (!file) return;
    setImportError(null);
    setNotice(null);

    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      setImportError("That file is not JSON. Choose a backup file made by Back up all.");
      return;
    }

    const restored = readBackup(parsed);
    if (!restored) {
      setImportError("That file holds no decks this app can use. Choose a backup file made by Back up all.");
      return;
    }

    // A deck already in the browser stays as it is; a backup never overwrites it.
    const here = new Set(decks.map((deck) => deck.id));
    const fresh = restored.filter((deck) => !here.has(deck.id));
    const skipped = restored.length - fresh.length;

    if (fresh.length === 0) {
      setNotice(
        `Nothing to add: ${restored.length === 1 ? "that deck is" : `all ${restored.length} decks are`} already here.`,
      );
      return;
    }

    onRestore(fresh);
    setNotice(
      `Restored ${fresh.length} deck${fresh.length === 1 ? "" : "s"}` +
        (skipped > 0 ? `; ${skipped} already here.` : "."),
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-6">
      <header className="flex flex-col gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Your decks</h1>
          <p className="mt-1 text-base text-muted">
            {decks.length === 0
              ? "Saved on this device"
              : `${decks.length} saved on this device · ${formatBytes(used)} used`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onNew}
            className="min-h-12 rounded-xl bg-accent px-5 text-base font-semibold text-accent-ink shadow-sm transition hover:brightness-105 active:scale-[0.99]"
          >
            New deck
          </button>
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0] ?? null;
              event.target.value = "";
              void importFile(file);
            }}
          />
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="min-h-12 rounded-xl border border-line bg-surface px-5 text-base font-medium transition hover:border-accent/40"
          >
            Import deck
          </button>
          <input
            ref={backupRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0] ?? null;
              event.target.value = "";
              void restoreFile(file);
            }}
          />
          <button
            type="button"
            onClick={() => backupRef.current?.click()}
            className="min-h-12 rounded-xl border border-line bg-surface px-5 text-base font-medium transition hover:border-accent/40"
          >
            Restore backup
          </button>
          <button
            type="button"
            onClick={() => exportAllDecks(decks)}
            disabled={decks.length === 0}
            className="min-h-12 rounded-xl border border-line bg-surface px-5 text-base font-medium transition hover:border-accent/40 disabled:opacity-40 disabled:hover:border-line"
          >
            Back up all
          </button>
        </div>
        {decks.length >= 4 ? (
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search decks and cards"
            aria-label="Search decks and cards"
            className="min-h-11 w-full rounded-xl border border-line bg-surface px-4 text-base outline-none transition focus:border-accent sm:max-w-sm"
          />
        ) : null}
        {dueTotal > 0 ? (
          <button
            type="button"
            onClick={onStudyToday}
            className="min-h-14 w-full rounded-xl bg-accent px-5 text-base font-semibold text-accent-ink shadow-sm transition hover:brightness-105 active:scale-[0.99] sm:w-auto sm:self-start sm:px-6"
          >
            Study {dueTotal} card{dueTotal === 1 ? "" : "s"} due today
          </button>
        ) : null}
        {removed ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3 shadow-sm"
          >
            <p className="text-sm">Deleted “{removed.deck.name}”.</p>
            <button
              type="button"
              onClick={() => {
                onUndelete(removed.deck, removed.index);
                setRemoved(null);
              }}
              className="min-h-10 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-ink"
            >
              Undo
            </button>
          </div>
        ) : null}
        {importError ? (
          <p role="alert" className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
            {importError}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="rounded-xl bg-accent-soft px-4 py-3 text-sm font-medium">
            {notice}
          </p>
        ) : null}
      </header>

      {decks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface/60 p-10 text-center">
          <p className="text-lg font-medium">No decks yet</p>
          <p className="mt-2 text-base text-muted">Upload a PDF to make your first deck.</p>
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface/60 p-10 text-center">
          <p className="text-lg font-medium">No decks match “{query.trim()}”</p>
          <button
            type="button"
            onClick={() => setQuery("")}
            className="mt-3 min-h-11 rounded-lg px-3 text-sm text-muted underline-offset-4 hover:text-ink hover:underline"
          >
            Clear the search
          </button>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {shown.map((deck) => {
            const editing = editingId === deck.id;
            const due = dueIndices(deck.cards, deck.reviews).length;
            return (
              <li
                key={deck.id}
                className="rounded-2xl border border-line bg-surface p-5 shadow-sm transition hover:border-accent/40 hover:shadow-md"
              >
                {editing ? (
                  <form
                    className="flex gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      onRename(deck.id, draft.trim() || deck.name);
                      setEditingId(null);
                    }}
                  >
                    <input
                      autoFocus
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      className="min-h-11 w-full rounded-lg border border-line bg-canvas px-3 text-base outline-none focus:border-accent"
                      aria-label="Deck name"
                    />
                    <button
                      type="submit"
                      className="min-h-11 shrink-0 rounded-lg bg-accent px-3 text-sm font-semibold text-accent-ink"
                    >
                      Save
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpen(deck)}
                    className="flex w-full flex-col gap-1 text-left"
                  >
                    <span className="text-lg font-semibold break-words">{deck.name}</span>
                    <span className="text-sm text-muted">
                      {deck.cards.length} card{deck.cards.length === 1 ? "" : "s"} ·{" "}
                      {new Date(deck.createdAt).toLocaleDateString()}
                    </span>
                    <span className="text-sm font-medium">
                      {due > 0 ? `${due} due today` : "Nothing due today"}
                    </span>
                  </button>
                )}

                <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
                  <button
                    type="button"
                    onClick={() => onOpen(deck)}
                    className="min-h-10 rounded-lg bg-accent-soft px-3.5 font-semibold text-ink transition hover:brightness-95"
                  >
                    Study
                  </button>
                  <button
                    type="button"
                    onClick={() => onCards(deck)}
                    className="min-h-10 rounded-lg border border-line px-3.5 font-medium transition hover:border-accent/40"
                  >
                    Cards
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(deck.id);
                      setDraft(deck.name);
                    }}
                    className="min-h-10 rounded-lg border border-line px-3.5 font-medium transition hover:border-accent/40"
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    onClick={() => exportAnki(deck)}
                    className="min-h-10 rounded-lg border border-line px-3.5 font-medium transition hover:border-accent/40"
                  >
                    Anki
                  </button>
                  <button
                    type="button"
                    onClick={() => exportCsv(deck)}
                    className="min-h-10 rounded-lg border border-line px-3.5 font-medium transition hover:border-accent/40"
                  >
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => exportPdf(deck)}
                    className="min-h-10 rounded-lg border border-line px-3.5 font-medium transition hover:border-accent/40"
                  >
                    PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => exportJson(deck)}
                    className="min-h-10 rounded-lg border border-line px-3.5 font-medium transition hover:border-accent/40"
                  >
                    JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const at = decks.findIndex((item) => item.id === deck.id);
                      onDelete(deck.id);
                      setRemoved({ deck, index: at });
                    }}
                    className="min-h-10 rounded-lg px-3.5 font-medium text-red-600 transition hover:bg-red-500/10 dark:text-red-400"
                  >
                    Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <button
        type="button"
        onClick={onEditKey}
        className="mt-auto self-start py-2 text-sm text-muted underline-offset-4 transition hover:text-ink hover:underline"
      >
        Gemini API key
      </button>
    </div>
  );
}
