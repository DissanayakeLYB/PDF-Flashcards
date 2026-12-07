"use client";

import { useEffect, useState } from "react";
import ApiKey from "@/components/ApiKey";
import DeckList from "@/components/DeckList";
import StudyView from "@/components/StudyView";
import Uploader from "@/components/Uploader";
import { loadDecks, makeDeck, saveDecks } from "@/lib/decks";
import { loadApiKey, saveApiKey } from "@/lib/keys";
import type { Deck } from "@/lib/types";

type View = { kind: "decks" } | { kind: "upload" } | { kind: "key" } | { kind: "study"; deckId: string };

export default function Home() {
  const [decks, setDecks] = useState<Deck[]>([]);
  const [apiKey, setApiKey] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<View>({ kind: "decks" });

  useEffect(() => {
    // Decks and the key live in localStorage, so they can only be read in the browser.
    void (async () => {
      setDecks(loadDecks());
      setApiKey(loadApiKey());
      setLoaded(true);
    })();
  }, []);

  function persist(next: Deck[]) {
    setDecks(next);
    saveDecks(next);
  }

  function addDeck(name: string, cards: Deck["cards"], partial = false) {
    // Gemini stopped early: name the deck so the missing cards are obvious.
    const deck = makeDeck(partial ? `${name} (${cards.length} cards, stopped early)` : name, cards);
    persist([deck, ...decks]);
    setView({ kind: "study", deckId: deck.id });
  }

  function keepKey(key: string) {
    saveApiKey(key);
    setApiKey(key);
    setView({ kind: "decks" });
  }

  const studying = view.kind === "study" ? decks.find((deck) => deck.id === view.deckId) : undefined;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-8 pb-10 sm:max-w-2xl sm:px-8 sm:pt-12">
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
          onExit={() => setView({ kind: "decks" })}
        />
      ) : view.kind === "upload" ? (
        <div className="flex flex-1 flex-col justify-center gap-5">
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
          onRename={(id, name) =>
            persist(decks.map((deck) => (deck.id === id ? { ...deck, name } : deck)))
          }
          onDelete={(id) => persist(decks.filter((deck) => deck.id !== id))}
          onEditKey={() => setView({ kind: "key" })}
        />
      )}
    </main>
  );
}
