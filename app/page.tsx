"use client";

import { useEffect, useState } from "react";
import ApiKey from "@/components/ApiKey";
import DeckCards from "@/components/DeckCards";
import DeckList from "@/components/DeckList";
import StudyView from "@/components/StudyView";
import TodayView, { type TodayEntry } from "@/components/TodayView";
import Uploader from "@/components/Uploader";
import { exportJson, loadDecks, makeDeck, saveDecks } from "@/lib/decks";
import { newId } from "@/lib/ids";
import { loadApiKey, saveApiKey } from "@/lib/keys";
import { exportPdf } from "@/lib/pdf";
import { dueIndices, schedule } from "@/lib/reviews";
import type { Card, Deck, Mark } from "@/lib/types";

type View =
  | { kind: "decks" }
  | { kind: "upload" }
  | { kind: "key" }
  | { kind: "study"; deckId: string }
  | { kind: "cards"; deckId: string }
  | { kind: "add-cards"; deckId: string }
  | { kind: "today" };

/** Drops one card and its review. Other cards keep their own schedule. */
function removeCard(deck: Deck, cardId: string): Deck {
  const reviews = { ...deck.reviews };
  delete reviews[cardId];
  return { ...deck, cards: deck.cards.filter((card) => card.id !== cardId), reviews };
}

export default function Home() {
  const [decks, setDecks] = useState<Deck[]>([]);
  const [apiKey, setApiKey] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<View>({ kind: "decks" });
  // A deck the browser would not store, so the only copy is in this tab.
  const [unsaved, setUnsaved] = useState<{ deck?: Deck } | null>(null);
  // The cards of the "due today" round, taken when the round starts.
  const [todayEntries, setTodayEntries] = useState<TodayEntry[]>([]);

  useEffect(() => {
    // Decks and the key live in localStorage, so they can only be read in the browser.
    void (async () => {
      setDecks(loadDecks());
      setApiKey(loadApiKey());
      setLoaded(true);
    })();
  }, []);

  function persist(next: Deck[], failedDeck?: Deck) {
    setDecks(next);
    // localStorage is the only copy, so a refused write must be visible.
    setUnsaved(saveDecks(next) ? null : { deck: failedDeck });
  }

  function addDeck(name: string, cards: Deck["cards"], partial = false) {
    // Gemini stopped early: name the deck so the missing cards are obvious.
    const deck = makeDeck(partial ? `${name} (${cards.length} cards, stopped early)` : name, cards);
    persist([deck, ...decks], deck);
    setView({ kind: "study", deckId: deck.id });
  }

  /** Replaces one deck and saves the list; `change` gets the deck as it is now. */
  function changeDeck(deckId: string, change: (deck: Deck) => Deck) {
    persist(
      decks.map((deck) => (deck.id === deckId ? change(deck) : deck)),
      decks.find((deck) => deck.id === deckId),
    );
  }

  function updateCard(deckId: string, cardId: string, card: Card) {
    changeDeck(deckId, (deck) => ({
      ...deck,
      cards: deck.cards.map((existing) => (existing.id === cardId ? card : existing)),
    }));
  }

  function addCard(deckId: string, card: Omit<Card, "id">) {
    const made: Card = { ...card, id: newId() };
    changeDeck(deckId, (deck) => ({ ...deck, cards: [...deck.cards, made] }));
  }


  function markCardById(deckId: string, cardId: string, mark: Mark) {
    persist(
      decks.map((deck) => {
        if (deck.id !== deckId) return deck;
        if (!deck.cards.some((card) => card.id === cardId)) return deck;
        return {
          ...deck,
          reviews: { ...deck.reviews, [cardId]: schedule(deck.reviews?.[cardId], mark) },
        };
      }),
    );
  }

  function markCard(deckId: string, cardIndex: number, mark: Mark) {
    const card = decks.find((deck) => deck.id === deckId)?.cards[cardIndex];
    if (card) markCardById(deckId, card.id, mark);
  }

  /** Collects every card due today, from every deck, into one round. */
  function startToday() {
    const entries: TodayEntry[] = [];
    for (const deck of decks) {
      for (const cardIndex of dueIndices(deck.cards, deck.reviews)) {
        const card = deck.cards[cardIndex];
        entries.push({
          deckId: deck.id,
          deckName: deck.name,
          cardId: card.id,
          front: card.front,
          back: card.back,
        });
      }
    }
    if (entries.length === 0) return;
    setTodayEntries(entries);
    setView({ kind: "today" });
  }

  function keepKey(key: string) {
    saveApiKey(key);
    setApiKey(key);
    setView({ kind: "decks" });
  }

  const studying = view.kind === "study" ? decks.find((deck) => deck.id === view.deckId) : undefined;
  const managing = view.kind === "cards" ? decks.find((deck) => deck.id === view.deckId) : undefined;
  const addingTo = view.kind === "add-cards" ? decks.find((deck) => deck.id === view.deckId) : undefined;
  const lostDeck = unsaved?.deck;

  return (
    <main className="flex min-h-dvh w-full flex-col">
      {unsaved ? (
        <div
          role="alert"
          className="mb-6 flex flex-col gap-3 rounded-2xl border border-red-500/40 bg-red-500/10 p-4 shadow-sm"
        >
          <div className="flex flex-col gap-1">
            <p className="text-base font-semibold text-red-700 dark:text-red-300">
              {lostDeck ? "This deck could not be saved" : "Your last change could not be saved"}
            </p>
            <p className="text-sm text-muted">
              {lostDeck
                ? "This browser's storage for the site is full, so this deck exists only in this tab. Download it now, or delete a deck to free space."
                : "This browser's storage for the site is full. Delete a deck to free space, then try again."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {lostDeck ? (
              <>
                <button
                  type="button"
                  onClick={() => exportPdf(lostDeck)}
                  className="min-h-11 rounded-lg bg-surface px-4 text-sm font-semibold shadow-sm transition hover:brightness-95"
                >
                  Download PDF
                </button>
                <button
                  type="button"
                  onClick={() => exportJson(lostDeck)}
                  className="min-h-11 rounded-lg bg-surface px-4 text-sm font-semibold shadow-sm transition hover:brightness-95"
                >
                  Download JSON
                </button>
              </>
            ) : null}
            <button
              type="button"
              onClick={() => setUnsaved(null)}
              className="min-h-11 rounded-lg px-3 text-sm font-medium text-muted transition hover:text-ink"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      {!loaded ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : view.kind === "key" || !apiKey ? (
        <ApiKey
          initial={apiKey}
          onSave={keepKey}
          onCancel={apiKey ? () => setView({ kind: "decks" }) : undefined}
        />
      ) : studying ? (
        <StudyView
          key={studying.id}
          deckId={studying.id}
          cards={studying.cards}
          title={studying.name}
          reviews={studying.reviews ?? {}}
          onMark={(cardIndex, mark) => markCard(studying.id, cardIndex, mark)}
          onExit={() => setView({ kind: "decks" })}
        />
      ) : view.kind === "today" ? (
        <TodayView
          entries={todayEntries}
          onMark={(entry, mark) => markCardById(entry.deckId, entry.cardId, mark)}
          onExit={() => setView({ kind: "decks" })}
        />
      ) : managing ? (
        <DeckCards
          deck={managing}
          onBack={() => setView({ kind: "decks" })}
          onSaveCard={(cardId, card) => updateCard(managing.id, cardId, card)}
          onDeleteCard={(cardId) => changeDeck(managing.id, (deck) => removeCard(deck, cardId))}
          onAddCard={(card) => addCard(managing.id, card)}
          onAddFromPdf={() => setView({ kind: "add-cards", deckId: managing.id })}
        />
      ) : addingTo ? (
        <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-5">
          <button
            type="button"
            onClick={() => setView({ kind: "cards", deckId: addingTo.id })}
            className="self-start min-h-11 text-sm text-muted underline-offset-4 hover:underline"
          >
            ← Back to the cards
          </button>
          <Uploader
            apiKey={apiKey}
            onEditKey={() => setView({ kind: "key" })}
            excludeFronts={addingTo.cards.map((card) => card.front)}
            title="Add more cards"
            description={`Choose the same PDF again. The ${addingTo.cards.length} cards in “${addingTo.name}” are skipped.`}
            onGenerated={(cards) => {
              changeDeck(addingTo.id, (deck) => ({ ...deck, cards: [...deck.cards, ...cards] }));
              setView({ kind: "cards", deckId: addingTo.id });
            }}
          />
        </div>
      ) : view.kind === "upload" ? (
        <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-5">
          <button
            type="button"
            onClick={() => setView({ kind: "decks" })}
            className="self-start text-sm text-muted underline-offset-4 hover:underline"
          >
            ← Back to decks
          </button>
          <Uploader
            apiKey={apiKey}
            onEditKey={() => setView({ kind: "key" })}
            onGenerated={(cards, fileName, partial) =>
              addDeck(fileName.replace(/\.pdf$/i, "").trim() || "New deck", cards, partial)
            }
          />
        </div>
      ) : (
        <DeckList
          decks={decks}
          onNew={() => setView({ kind: "upload" })}
          onOpen={(deck) => setView({ kind: "study", deckId: deck.id })}
          onCards={(deck) => setView({ kind: "cards", deckId: deck.id })}
          onStudyToday={startToday}
          onRename={(id, name) =>
            persist(
              decks.map((deck) => (deck.id === id ? { ...deck, name } : deck)),
              decks.find((deck) => deck.id === id),
            )
          }
          onDelete={(id) => persist(decks.filter((deck) => deck.id !== id))}
          onUndelete={(deck, index) => {
            const next = [...decks];
            next.splice(Math.min(Math.max(index, 0), next.length), 0, deck);
            persist(next, deck);
          }}
          onImport={(deck) => persist([deck, ...decks], deck)}
          onRestore={(restored) => persist([...restored, ...decks])}
          onEditKey={() => setView({ kind: "key" })}
        />
      )}
    </main>
  );
}
