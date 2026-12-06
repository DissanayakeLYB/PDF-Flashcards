"use client";

import { useEffect, useState } from "react";
import Gate from "@/components/Gate";
import StudyView from "@/components/StudyView";
import Uploader from "@/components/Uploader";
import type { Card } from "@/lib/types";

type Phase = "checking" | "locked" | "ready";
type Session = { name: string; cards: Card[] };

export default function Home() {
  const [phase, setPhase] = useState<Phase>("checking");
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    fetch("/api/auth")
      .then((response) => response.json())
      .then((data) => setPhase(data.authed ? "ready" : "locked"))
      .catch(() => setPhase("locked"));
  }, []);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 py-6">
      {phase === "checking" ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : phase === "locked" ? (
        <div className="flex flex-1 flex-col justify-center">
          <Gate onUnlock={() => setPhase("ready")} />
        </div>
      ) : session ? (
        <StudyView
          cards={session.cards}
          title={session.name}
          onExit={() => setSession(null)}
        />
      ) : (
        <div className="flex flex-1 flex-col justify-center">
          <Uploader
            onGenerated={(cards, fileName) =>
              setSession({ name: fileName.replace(/\.pdf$/i, ""), cards })
            }
            onExpired={() => setPhase("locked")}
          />
        </div>
      )}
    </main>
  );
}
