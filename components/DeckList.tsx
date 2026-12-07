"use client";

import { useState } from "react";
import { exportCsv, exportJson } from "@/lib/decks";
import { exportPdf } from "@/lib/pdf";
import type { Deck } from "@/lib/types";

type Props = {
  decks: Deck[];
  onOpen: (deck: Deck) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onNew: () => void;
  onEditKey: () => void;
};

export default function DeckList({ decks, onOpen, onRename, onDelete, onNew, onEditKey }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  return (
    <div className="flex flex-1 flex-col gap-5">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Your decks</h1>
          <p className="text-sm text-muted">
            {decks.length === 0 ? "Saved on this device" : `${decks.length} saved on this device`}
          </p>
        </div>
        <button
          type="button"
          onClick={onNew}
          className="min-h-11 shrink-0 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink active:scale-[0.99]"
        >
          New deck
        </button>
      </header>

      {decks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line p-8 text-center">
          <p className="font-medium">No decks yet</p>
          <p className="mt-1 text-sm text-muted">Upload a PDF to make your first deck.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {decks.map((deck) => {
            const editing = editingId === deck.id;
            return (
              <li key={deck.id} className="rounded-2xl border border-line bg-surface p-4">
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
                    <span className="font-semibold break-words">{deck.name}</span>
                    <span className="text-sm text-muted">
                      {deck.cards.length} card{deck.cards.length === 1 ? "" : "s"} ·{" "}
                      {new Date(deck.createdAt).toLocaleDateString()}
                    </span>
                  </button>
                )}

                <div className="mt-3 flex flex-wrap gap-2 text-sm">
                  <button
                    type="button"
                    onClick={() => onOpen(deck)}
                    className="min-h-9 rounded-lg border border-line px-3 font-medium"
                  >
                    Study
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(deck.id);
                      setDraft(deck.name);
                    }}
                    className="min-h-9 rounded-lg border border-line px-3 font-medium"
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    onClick={() => exportCsv(deck)}
                    className="min-h-9 rounded-lg border border-line px-3 font-medium"
                  >
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => exportPdf(deck)}
                    className="min-h-9 rounded-lg border border-line px-3 font-medium"
                  >
                    PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => exportJson(deck)}
                    className="min-h-9 rounded-lg border border-line px-3 font-medium"
                  >
                    JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Delete "${deck.name}"? This cannot be undone.`)) {
                        onDelete(deck.id);
                      }
                    }}
                    className="min-h-9 rounded-lg px-3 font-medium text-red-600 dark:text-red-400"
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
        className="mt-auto self-start py-2 text-sm text-muted underline-offset-4 hover:underline"
      >
        Gemini API key
      </button>
    </div>
  );
}
