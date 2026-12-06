"use client";

import { useEffect, useState } from "react";
import Gate from "@/components/Gate";
import Uploader from "@/components/Uploader";
import type { Card } from "@/lib/types";

type Phase = "checking" | "locked" | "ready";

export default function Home() {
  const [phase, setPhase] = useState<Phase>("checking");
  const [cards, setCards] = useState<Card[] | null>(null);

  useEffect(() => {
    fetch("/api/auth")
      .then((response) => response.json())
      .then((data) => setPhase(data.authed ? "ready" : "locked"))
      .catch(() => setPhase("locked"));
  }, []);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 py-8">
      {phase === "checking" ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : phase === "locked" ? (
        <div className="flex flex-1 flex-col justify-center">
          <Gate onUnlock={() => setPhase("ready")} />
        </div>
      ) : cards ? (
        <div className="flex flex-col gap-4">
          <h2 className="text-xl font-semibold">{cards.length} cards ready</h2>
          <ul className="flex flex-col gap-2">
            {cards.map((card, index) => (
              <li key={index} className="rounded-xl border border-line bg-surface p-3 text-sm">
                <p className="font-medium">{card.front}</p>
                <p className="text-muted">{card.back}</p>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setCards(null)}
            className="min-h-12 rounded-xl border border-line px-4 font-medium"
          >
            Make another deck
          </button>
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-center">
          <Uploader
            onGenerated={(next) => setCards(next)}
            onExpired={() => setPhase("locked")}
          />
        </div>
      )}
    </main>
  );
}
