"use client";

import { useState } from "react";
import type { Card, Deck } from "@/lib/types";

type Props = {
  deck: Deck;
  onBack: () => void;
  onSaveCard: (cardId: string, card: Card) => void;
  onDeleteCard: (cardId: string) => void;
  onAddCard: (card: Omit<Card, "id">) => void;
  onAddFromPdf: () => void;
};

export default function DeckCards({
  deck,
  onBack,
  onSaveCard,
  onDeleteCard,
  onAddCard,
  onAddFromPdf,
}: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Omit<Card, "id">>({ front: "", back: "" });
  const [adding, setAdding] = useState(false);
  const [newCard, setNewCard] = useState<Omit<Card, "id">>({ front: "", back: "" });
  const [error, setError] = useState<string | null>(null);

  function startEdit(card: Card) {
    setAdding(false);
    setError(null);
    setEditing(card.id);
    setDraft({ front: card.front, back: card.back });
  }

  function saveEdit() {
    if (editing === null) return;
    const front = draft.front.trim();
    const back = draft.back.trim();
    if (!front || !back) {
      setError("A card needs text on both sides.");
      return;
    }
    onSaveCard(editing, { id: editing, front, back });
    setEditing(null);
    setError(null);
  }

  function saveNew() {
    const front = newCard.front.trim();
    const back = newCard.back.trim();
    if (!front || !back) {
      setError("A card needs text on both sides.");
      return;
    }
    onAddCard({ front, back });
    setNewCard({ front: "", back: "" });
    setAdding(false);
    setError(null);
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5">
      <button
        type="button"
        onClick={onBack}
        className="self-start min-h-11 text-base text-muted underline-offset-4 hover:underline"
      >
        ← Back to decks
      </button>

      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight break-words sm:text-3xl">{deck.name}</h1>
        <p className="text-base text-muted">
          {deck.cards.length} card{deck.cards.length === 1 ? "" : "s"} · edit, delete or add
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setError(null);
            setAdding(true);
          }}
          className="min-h-12 rounded-xl border border-line bg-surface px-5 text-base font-medium transition hover:border-accent/40"
        >
          Add card
        </button>
        <button
          type="button"
          onClick={onAddFromPdf}
          className="min-h-12 rounded-xl bg-accent px-5 text-base font-semibold text-accent-ink shadow-sm transition hover:brightness-105 active:scale-[0.99]"
        >
          Add more from the PDF
        </button>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : null}

      {adding ? (
        <form
          className="flex flex-col gap-3 rounded-2xl border border-accent bg-accent-soft p-4 shadow-sm"
          onSubmit={(event) => {
            event.preventDefault();
            saveNew();
          }}
        >
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">Front (the question)</span>
            <textarea
              autoFocus
              value={newCard.front}
              onChange={(event) => setNewCard({ ...newCard, front: event.target.value })}
              rows={2}
              className="rounded-lg border border-line bg-canvas px-3 py-2 text-base outline-none focus:border-accent"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">Back (the answer)</span>
            <textarea
              value={newCard.back}
              onChange={(event) => setNewCard({ ...newCard, back: event.target.value })}
              rows={3}
              className="rounded-lg border border-line bg-canvas px-3 py-2 text-base outline-none focus:border-accent"
            />
          </label>
          <div className="flex gap-2">
            <button
              type="submit"
              className="min-h-11 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-ink"
            >
              Add card
            </button>
            <button
              type="button"
              onClick={() => {
                setAdding(false);
                setNewCard({ front: "", back: "" });
                setError(null);
              }}
              className="min-h-11 rounded-lg px-3 text-sm font-medium text-muted transition hover:text-ink"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {deck.cards.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line bg-surface/60 p-8 text-center text-base text-muted">
          This deck has no cards. Add one above.
        </p>
      ) : (
        <ol className="flex flex-col gap-3">
          {deck.cards.map((card, cardIndex) => (
            <li key={card.id} className="rounded-2xl border border-line bg-surface p-4 shadow-sm">
              {editing === card.id ? (
                <form
                  className="flex flex-col gap-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    saveEdit();
                  }}
                >
                  <label className="flex flex-col gap-1">
                    <span className="text-sm font-medium">Front (the question)</span>
                    <textarea
                      autoFocus
                      value={draft.front}
                      onChange={(event) => setDraft({ ...draft, front: event.target.value })}
                      rows={2}
                      className="rounded-lg border border-line bg-canvas px-3 py-2 text-base outline-none focus:border-accent"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-sm font-medium">Back (the answer)</span>
                    <textarea
                      value={draft.back}
                      onChange={(event) => setDraft({ ...draft, back: event.target.value })}
                      rows={3}
                      className="rounded-lg border border-line bg-canvas px-3 py-2 text-base outline-none focus:border-accent"
                    />
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="min-h-11 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-ink"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(null);
                        setError(null);
                      }}
                      className="min-h-11 rounded-lg px-3 text-sm font-medium text-muted transition hover:text-ink"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-1">
                    <p className="text-base font-semibold break-words">
                      {cardIndex + 1}. {card.front}
                    </p>
                    <p className="text-base text-muted break-words">{card.back}</p>
                    {card.page ? (
                      <p className="text-sm text-muted">From page {card.page}</p>
                    ) : null}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit(card)}
                      className="min-h-11 rounded-lg border border-line px-3.5 text-sm font-medium transition hover:border-accent/40"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm("Delete this card? This cannot be undone.")) {
                          setEditing(null);
                          onDeleteCard(card.id);
                        }
                      }}
                      className="min-h-11 rounded-lg px-3.5 text-sm font-medium text-red-600 transition hover:bg-red-500/10 dark:text-red-400"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
