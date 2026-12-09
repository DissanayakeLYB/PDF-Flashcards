"use client";

import { useEffect, useState } from "react";
import ApiKey from "@/components/ApiKey";
import DeckCards from "@/components/DeckCards";
import DeckList from "@/components/DeckList";
import StudyView from "@/components/StudyView";
import Uploader from "@/components/Uploader";
import { exportJson, loadDecks, makeDeck, saveDecks } from "@/lib/decks";
import { loadApiKey, saveApiKey } from "@/lib/keys";
import { exportPdf } from "@/lib/pdf";
import { schedule } from "@/lib/reviews";
import type { Card, Deck } from "@/lib/types";

type View =
  | { kind: "decks" }
  | { kind: "upload" }
  | { kind: "key" }
  | { kind: "study"; deckId: string }
  | { kind: "cards"; deckId: string }
  | { kind: "add-cards"; deckId: string };

/** Drops one card and moves the review of each later card down with it. */
function removeCardAt(deck: Deck, cardIndex: number): Deck {
  const cards = deck.cards.filter((_, index) => index !== cardIndex);
  const reviews: Deck["reviews"] = {};
  for (const [key, review] of Object.entries(deck.reviews ?? {})) {
    const at = Number(key);
    if (at !== cardIndex) reviews[at > cardIndex ? at - 1 : at] = review;
  }
  return { ...deck, cards, reviews };
}

export default function Home() {
  const [decks, setDecks] = useState<Deck[]>([]);
  const [apiKey, setApiKey] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<View>({ kind: "decks" });
  // A deck the browser would not store, so the only copy is in this tab.
  const [unsaved, setUnsaved] = useState<{ deck?: Deck } | null>(null);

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

  function updateCard(deckId: string, cardIndex: number, card: Card) {
    changeDeck(deckId, (deck) => ({
      ...deck,
      cards: deck.cards.map((existing, index) => (index === cardIndex ? card : existing)),
    }));
  }

  function addCard(deckId: string, card: Card) {
    changeDeck(deckId, (deck) => ({ ...deck, cards: [...deck.cards, card] }));
  }

  function markCard(deckId: string, cardIndex: number, mark: "know" | "review") {
    persist(
      decks.map((deck) =>
        deck.id === deckId
          ? {
              ...deck,
              reviews: { ...deck.reviews, [cardIndex]: schedule(deck.reviews?.[cardIndex], mark) },
            }
          : deck,
      ),
    );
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
    <main className="flex min-h-dvh w-full flex-col px-5 pt-8 pb-10 sm:px-8 sm:pt-12 lg:px-12 2xl:px-16">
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
          cards={studying.cards}
          title={studying.name}
          reviews={studying.reviews ?? {}}
          onMark={(cardIndex, mark) => markCard(studying.id, cardIndex, mark)}
          onExit={() => setView({ kind: "decks" })}
        />
      ) : managing ? (
        <DeckCards
          deck={managing}
          onBack={() => setView({ kind: "decks" })}
          onSaveCard={(cardIndex, card) => updateCard(managing.id, cardIndex, card)}
          onDeleteCard={(cardIndex) => changeDeck(managing.id, (deck) => removeCardAt(deck, cardIndex))}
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
          onRename={(id, name) =>
            persist(
              decks.map((deck) => (deck.id === id ? { ...deck, name } : deck)),
              decks.find((deck) => deck.id === id),
            )
          }
          onDelete={(id) => persist(decks.filter((deck) => deck.id !== id))}
          onImport={(deck) => persist([deck, ...decks], deck)}
          onEditKey={() => setView({ kind: "key" })}
        />
      )}
    </main>
  );
}
