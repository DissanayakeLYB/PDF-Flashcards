"use client";

import { useEffect, useState } from "react";
import DeckList from "@/components/DeckList";
import Gate from "@/components/Gate";
import StudyView from "@/components/StudyView";
import Uploader from "@/components/Uploader";
import { loadDecks, makeDeck, saveDecks } from "@/lib/decks";
import type { Deck } from "@/lib/types";

type Phase = "checking" | "locked" | "ready";
type View = { kind: "decks" } | { kind: "upload" } | { kind: "study"; deckId: string };

export default function Home() {
  const [phase, setPhase] = useState<Phase>("checking");
  const [decks, setDecks] = useState<Deck[]>([]);
  const [view, setView] = useState<View>({ kind: "decks" });

  useEffect(() => {
    let alive = true;
    fetch("/api/auth")
      .then((response) => response.json())
      .then((data) => {
        if (!alive) return;
        setDecks(loadDecks());
        setPhase(data.authed ? "ready" : "locked");
      })
      .catch(() => {
        if (alive) setPhase("locked");
      });
    return () => {
      alive = false;
    };
  }, []);

  function persist(next: Deck[]) {
    setDecks(next);
    saveDecks(next);
  }

  function addDeck(name: string, cards: Deck["cards"]) {
    const deck = makeDeck(name, cards);
    persist([deck, ...decks]);
    setView({ kind: "study", deckId: deck.id });
  }

  const studying = view.kind === "study" ? decks.find((deck) => deck.id === view.deckId) : undefined;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 py-6">
      {phase === "checking" ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : phase === "locked" ? (
        <div className="flex flex-1 flex-col justify-center">
          <Gate onUnlock={() => setPhase("ready")} />
        </div>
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
            onGenerated={(cards, fileName) =>
              addDeck(fileName.replace(/\.pdf$/i, "").trim() || "New deck", cards)
            }
            onExpired={() => setPhase("locked")}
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
        />
      )}
    </main>
  );
}
