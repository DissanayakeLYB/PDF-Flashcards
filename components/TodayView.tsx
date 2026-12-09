"use client";

import { useEffect, useState } from "react";
import { clearTodaySession, loadTodaySession, saveTodaySession } from "@/lib/session";
import type { Mark } from "@/lib/types";

export type TodayEntry = {
  deckId: string;
  deckName: string;
  cardId: string;
  front: string;
  back: string;
};

type Props = {
  entries: TodayEntry[];
  onMark: (entry: TodayEntry, mark: Mark) => void;
  onExit: () => void;
};

const keyOf = (entry: { deckId: string; cardId: string }) => `${entry.deckId}:${entry.cardId}`;

export default function TodayView({ entries, onMark, onExit }: Props) {
  // A round left open in a closed tab comes back at the same card.
  const [initial] = useState(() => {
    const saved = loadTodaySession();
    if (saved) {
      const byKey = new Map(entries.map((entry) => [keyOf(entry), entry]));
      const queue = saved.entries
        .map((entry) => byKey.get(`${entry.deckId}:${entry.cardId}`))
        .filter((entry): entry is TodayEntry => entry !== undefined);

      if (queue.length > 0) {
        const marks: Record<string, Mark> = {};
        for (const [key, mark] of Object.entries(saved.marks)) {
          if (byKey.has(key)) marks[key] = mark;
        }
        // Cards marked since the round was saved are no longer due, so the
        // saved card is found again by its key instead of its old position.
        const nextKey = keyOf(saved.entries[saved.index] ?? saved.entries[0]);
        const at = queue.findIndex((item) => keyOf(item) === nextKey);
        return {
          queue,
          index: at >= 0 ? at : Math.min(saved.index, queue.length - 1),
          flipped: saved.flipped,
          marks,
          resumed: true,
        };
      }
    }

    return {
      queue: entries,
      index: 0,
      flipped: false,
      marks: {} as Record<string, Mark>,
      resumed: false,
    };
  });

  const [queue] = useState<TodayEntry[]>(initial.queue);
  const [index, setIndex] = useState(initial.index);
  const [flipped, setFlipped] = useState(initial.flipped);
  const [marks, setMarks] = useState<Record<string, Mark>>(initial.marks);
  const [finished, setFinished] = useState(false);

  const total = queue.length;
  const entry = queue[index];

  useEffect(() => {
    if (finished) {
      clearTodaySession();
      return;
    }
    saveTodaySession({
      entries: queue.map((item) => ({ deckId: item.deckId, cardId: item.cardId })),
      index,
      flipped,
      marks,
    });
  }, [queue, index, flipped, marks, finished]);

  // Space flips the card, the same as in a single deck.
  useEffect(() => {
    if (finished) return;

    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }
      if (event.key === "1" || event.key === "2" || event.key === "3") {
        event.preventDefault();
        mark(event.key === "1" ? "again" : event.key === "2" ? "hard" : "know");
      } else if (event.key === " " && target?.tagName !== "BUTTON") {
        event.preventDefault();
        setFlipped((value) => !value);
      }
    }

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // mark only changes with the card in view, which `index` covers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, index, marks]);

  function exit() {
    clearTodaySession();
    onExit();
  }

  function mark(mark: Mark) {
    if (!entry) return;
    onMark(entry, mark);
    setMarks((current) => ({ ...current, [keyOf(entry)]: mark }));
    setFlipped(false);
    if (index + 1 >= total) {
      setFinished(true);
    } else {
      setIndex(index + 1);
    }
  }

  const known = queue.filter((item) => marks[keyOf(item)] === "know").length;
  const hard = queue.filter((item) => marks[keyOf(item)] === "hard").length;
  const again = queue.filter((item) => marks[keyOf(item)] === "again").length;

  if (finished || !entry) {
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6">
        <header className="flex flex-col gap-1">
          <p className="text-base text-muted">Summary</p>
          <h1 className="text-3xl font-semibold tracking-tight">Due today</h1>
          <p className="text-base text-muted">
            {total} card{total === 1 ? "" : "s"} from your decks
          </p>
        </header>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-line bg-surface p-4 shadow-sm">
            <p className="text-3xl font-semibold">{again}</p>
            <p className="mt-1 text-sm text-muted">Again</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4 shadow-sm">
            <p className="text-3xl font-semibold">{hard}</p>
            <p className="mt-1 text-sm text-muted">Hard</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4 shadow-sm">
            <p className="text-3xl font-semibold">{known}</p>
            <p className="mt-1 text-sm text-muted">Know it</p>
          </div>
        </div>

        {again > 0 ? (
          <p className="text-base text-muted">
            The {again} card{again === 1 ? "" : "s"} you marked Again come back tomorrow.
          </p>
        ) : (
          <p className="text-base text-muted">Nothing comes back tomorrow from this round.</p>
        )}

        <div className="mt-auto flex flex-col gap-3">
          <button
            type="button"
            onClick={exit}
            className="min-h-14 rounded-xl border border-line bg-surface px-4 text-base font-medium transition hover:border-accent/40"
          >
            Back to decks
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold">Due today</h1>
          <p className="text-base text-muted">
            {index + 1} / {total} · {entry.deckName}
            {initial.resumed ? " · continued" : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={exit}
          className="min-h-10 shrink-0 rounded-lg px-3 text-base text-muted transition hover:text-ink"
        >
          Close
        </button>
      </header>

      <div
        role="progressbar"
        aria-label="Cards studied"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={index + 1}
        aria-valuetext={`Card ${index + 1} of ${total}`}
        className="h-1.5 w-full overflow-hidden rounded-full bg-line"
      >
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-300"
          style={{ width: `${((index + (flipped ? 0.5 : 0)) / total) * 100}%` }}
        />
      </div>

      <button
        type="button"
        onClick={() => setFlipped((value) => !value)}
        aria-label={flipped ? "Card answer. Tap to see the question." : "Card question. Tap to see the answer."}
        className="block w-full touch-pan-y text-left"
        style={{ perspective: "1200px" }}
      >
        <div
          className="relative mx-auto h-[min(48dvh,24rem)] w-full max-w-3xl lg:h-[min(44dvh,26rem)]"
          style={{
            transformStyle: "preserve-3d",
            transition: "transform 450ms cubic-bezier(0.2, 0.8, 0.2, 1)",
            transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)",
          }}
        >
          <div
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-y-auto rounded-3xl border border-line bg-surface p-7 text-center shadow-md"
            style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}
          >
            <span className="text-xs font-medium tracking-[0.2em] text-muted uppercase">Front</span>
            <p className="text-2xl font-medium text-balance sm:text-3xl">{entry.front}</p>
          </div>
          <div
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-y-auto rounded-3xl border border-accent bg-accent-soft p-7 text-center shadow-md"
            style={{
              backfaceVisibility: "hidden",
              WebkitBackfaceVisibility: "hidden",
              transform: "rotateY(180deg)",
            }}
          >
            <span className="text-xs font-medium tracking-[0.2em] text-muted uppercase">Back</span>
            <p className="text-xl leading-relaxed text-pretty sm:text-2xl">{entry.back}</p>
          </div>
        </div>
      </button>

      <p className="text-center text-base text-muted">Tap the card to flip</p>
      <p className="hidden text-center text-sm text-muted sm:block">Space flips · 1 2 3 grade</p>

      <div className="mt-auto grid grid-cols-3 gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => mark("again")}
          className="min-h-16 rounded-xl border border-line bg-surface px-2 text-base font-semibold shadow-sm transition hover:border-accent/40 active:scale-[0.99]"
        >
          Again
        </button>
        <button
          type="button"
          onClick={() => mark("hard")}
          className="min-h-16 rounded-xl border border-line bg-surface px-2 text-base font-semibold shadow-sm transition hover:border-accent/40 active:scale-[0.99]"
        >
          Hard
        </button>
        <button
          type="button"
          onClick={() => mark("know")}
          className="min-h-16 rounded-xl bg-accent px-2 text-base font-semibold text-accent-ink shadow-sm transition hover:brightness-105 active:scale-[0.99]"
        >
          Know it
        </button>
      </div>
    </div>
  );
}
