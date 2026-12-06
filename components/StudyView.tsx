"use client";

import { useRef, useState } from "react";
import type { Card } from "@/lib/types";

type Mark = "know" | "review";

type Props = {
  cards: Card[];
  title: string;
  onExit: () => void;
};

export default function StudyView({ cards, title, onExit }: Props) {
  const [order, setOrder] = useState<number[]>(() => cards.map((_, index) => index));
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [marks, setMarks] = useState<Record<number, Mark>>({});
  const [finished, setFinished] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const total = order.length;
  const card = cards[order[index]];

  function goTo(next: number) {
    if (next < 0 || next >= total) return;
    setFlipped(false);
    setIndex(next);
  }

  function finish() {
    setFlipped(false);
    setFinished(true);
  }

  function mark(mark: Mark) {
    if (!card) return;
    const cardIndex = order[index];
    setMarks((current) => ({ ...current, [cardIndex]: mark }));
    if (index + 1 >= total) {
      finish();
    } else {
      goTo(index + 1);
    }
  }

  function shuffle() {
    const next = [...order];
    for (let i = next.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    setOrder(next);
    setIndex(0);
    setFlipped(false);
    setMarks({});
    setFinished(false);
  }

  function restudyReview() {
    const review = order.filter((cardIndex) => marks[cardIndex] === "review");
    if (review.length === 0) return;
    setOrder(review);
    setIndex(0);
    setFlipped(false);
    setMarks({});
    setFinished(false);
  }

  const known = order.filter((cardIndex) => marks[cardIndex] === "know").length;
  const review = order.filter((cardIndex) => marks[cardIndex] === "review").length;

  if (finished || !card) {
    return (
      <div className="flex flex-1 flex-col gap-6">
        <header className="flex flex-col gap-1">
          <p className="text-sm text-muted">Summary</p>
          <h1 className="text-2xl font-semibold tracking-tight break-words">{title}</h1>
        </header>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-3xl font-semibold">{known}</p>
            <p className="text-sm text-muted">Know it</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-3xl font-semibold">{review}</p>
            <p className="text-sm text-muted">Review again</p>
          </div>
        </div>

        {review > 0 ? (
          <button
            type="button"
            onClick={restudyReview}
            className="min-h-14 rounded-xl bg-accent px-4 text-base font-semibold text-accent-ink active:scale-[0.99]"
          >
            Restudy {review} card{review === 1 ? "" : "s"}
          </button>
        ) : (
          <p className="text-sm text-muted">You knew every card in this round.</p>
        )}

        <div className="mt-auto flex flex-col gap-3">
          <button
            type="button"
            onClick={onExit}
            className="min-h-12 rounded-xl border border-line px-4 font-medium"
          >
            Back to decks
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold">{title}</h1>
          <p className="text-sm text-muted">
            {index + 1} / {total}
          </p>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="shrink-0 rounded-lg px-2 py-1 text-sm text-muted underline-offset-2 hover:underline"
        >
          Close
        </button>
      </header>

      <div className="h-1 w-full overflow-hidden rounded-full bg-line">
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-300"
          style={{ width: `${((index + (flipped ? 0.5 : 0)) / total) * 100}%` }}
        />
      </div>

      <button
        type="button"
        onClick={() => setFlipped((value) => !value)}
        aria-label={flipped ? "Card answer. Tap to see the question." : "Card question. Tap to see the answer."}
        onTouchStart={(event) => {
          const point = event.changedTouches[0];
          touchStart.current = { x: point.clientX, y: point.clientY };
        }}
        onTouchEnd={(event) => {
          const start = touchStart.current;
          if (!start) return;
          touchStart.current = null;
          const point = event.changedTouches[0];
          const dx = point.clientX - start.x;
          const dy = point.clientY - start.y;
          if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) {
            goTo(dx < 0 ? index + 1 : index - 1);
          }
        }}
        className="block w-full touch-pan-y text-left"
        style={{ perspective: "1200px" }}
      >
        <div
          className="relative w-full"
          style={{
            height: "min(46dvh, 20rem)",
            transformStyle: "preserve-3d",
            transition: "transform 450ms cubic-bezier(0.2, 0.8, 0.2, 1)",
            transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)",
          }}
        >
          <div
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-y-auto rounded-2xl border border-line bg-surface p-6 text-center shadow-sm"
            style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}
          >
            <span className="text-xs font-medium tracking-[0.2em] text-muted uppercase">Front</span>
            <p className="text-xl font-medium text-balance sm:text-2xl">{card.front}</p>
          </div>
          <div
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-y-auto rounded-2xl border border-accent bg-accent-soft p-6 text-center"
            style={{
              backfaceVisibility: "hidden",
              WebkitBackfaceVisibility: "hidden",
              transform: "rotateY(180deg)",
            }}
          >
            <span className="text-xs font-medium tracking-[0.2em] text-muted uppercase">Back</span>
            <p className="text-lg leading-relaxed text-pretty sm:text-xl">{card.back}</p>
          </div>
        </div>
      </button>

      <p className="text-center text-sm text-muted">Tap the card to flip · swipe to move</p>

      <div className="mt-auto flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => mark("review")}
            className="min-h-14 rounded-xl border border-line bg-surface px-4 text-base font-semibold active:scale-[0.99]"
          >
            Review again
          </button>
          <button
            type="button"
            onClick={() => mark("know")}
            className="min-h-14 rounded-xl bg-accent px-4 text-base font-semibold text-accent-ink active:scale-[0.99]"
          >
            Know it
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => goTo(index - 1)}
            disabled={index === 0}
            className="min-h-12 rounded-xl border border-line px-4 text-sm font-medium disabled:opacity-40"
          >
            Previous
          </button>
          <button
            type="button"
            onClick={() => (index + 1 >= total ? finish() : goTo(index + 1))}
            className="min-h-12 rounded-xl border border-line px-4 text-sm font-medium"
          >
            Next
          </button>
        </div>
        <button
          type="button"
          onClick={shuffle}
          className="min-h-11 rounded-xl px-4 text-sm font-medium text-muted underline-offset-4 hover:underline"
        >
          Shuffle
        </button>
      </div>
    </div>
  );
}
