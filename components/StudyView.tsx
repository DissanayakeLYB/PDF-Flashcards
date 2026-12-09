"use client";

import { useEffect, useRef, useState } from "react";
import { dueIndices } from "@/lib/reviews";
import { clearSession, loadSession, orderFromIds, saveSession } from "@/lib/session";
import type { Card, Mark, Reviews } from "@/lib/types";

type Props = {
  deckId: string;
  cards: Card[];
  title: string;
  reviews: Reviews;
  onMark: (cardIndex: number, mark: Mark) => void;
  onExit: () => void;
};

export default function StudyView({ deckId, cards, title, reviews, onMark, onExit }: Props) {
  // A round left open in a closed tab comes back at the same card.
  const [initial] = useState(() => {
    const saved = loadSession(deckId);
    if (saved) {
      const order = orderFromIds(saved.orderIds, cards);
      if (order.length > 0) {
        const marks: Record<number, Mark> = {};
        for (const [id, mark] of Object.entries(saved.marks)) {
          const at = cards.findIndex((card) => card.id === id);
          if (at >= 0 && order.includes(at)) marks[at] = mark;
        }
        return {
          order,
          dueOnly: saved.dueOnly,
          index: Math.min(saved.index, order.length - 1),
          flipped: saved.flipped,
          marks,
          resumed: true,
        };
      }
    }

    // Cards due today are studied first; a deck with nothing due studies in full.
    const due = dueIndices(cards, reviews);
    return {
      order: due.length > 0 ? due : cards.map((_, cardIndex) => cardIndex),
      dueOnly: due.length > 0,
      index: 0,
      flipped: false,
      marks: {} as Record<number, Mark>,
      resumed: false,
    };
  });
  const [order, setOrder] = useState<number[]>(initial.order);
  const [dueOnly, setDueOnly] = useState(initial.dueOnly);
  const [index, setIndex] = useState(initial.index);
  const [flipped, setFlipped] = useState(initial.flipped);
  const [marks, setMarks] = useState<Record<number, Mark>>(initial.marks);
  const [finished, setFinished] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  // Every change is saved, so a refresh or a closed tab can continue.
  useEffect(() => {
    if (finished) {
      clearSession(deckId);
      return;
    }
    saveSession({
      deckId,
      orderIds: order.map((cardIndex) => cards[cardIndex].id),
      index,
      flipped,
      marks: Object.fromEntries(
        Object.entries(marks).map(([at, mark]) => [cards[Number(at)].id, mark]),
      ),
      dueOnly,
    });
  }, [deckId, cards, order, index, flipped, marks, dueOnly, finished]);

  /** Leaving the deck ends the round; the next visit starts at the top. */
  function exit() {
    clearSession(deckId);
    onExit();
  }

  const total = order.length;
  const card = cards[order[index]];

  function studyAll() {
    setOrder(cards.map((_, cardIndex) => cardIndex));
    setIndex(0);
    setFlipped(false);
    setMarks({});
    setFinished(false);
    setDueOnly(false);
  }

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
    // Schedules the next look and saves it with the deck.
    onMark(cardIndex, mark);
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

  function restudyAgain() {
    const again = order.filter((cardIndex) => marks[cardIndex] === "again");
    if (again.length === 0) return;
    setOrder(again);
    setIndex(0);
    setFlipped(false);
    setMarks({});
    setFinished(false);
  }

  // Space flips the card; the arrow keys move. A focused button is left alone so
  // Space still presses it, which is how the card itself flips when tabbed to.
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
      } else if (event.key === " ") {
        if (target?.tagName === "BUTTON") return;
        event.preventDefault();
        setFlipped((value) => !value);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        goTo(index - 1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        if (index + 1 >= total) finish();
        else goTo(index + 1);
      }
    }

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // finish/goTo only touch state setters, so the latest index is all this needs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, index, total, marks]);

  const known = order.filter((cardIndex) => marks[cardIndex] === "know").length;
  const hard = order.filter((cardIndex) => marks[cardIndex] === "hard").length;
  const again = order.filter((cardIndex) => marks[cardIndex] === "again").length;

  if (finished || !card) {
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6">
        <header className="flex flex-col gap-1">
          <p className="text-base text-muted">Summary</p>
          <h1 className="text-3xl font-semibold tracking-tight break-words">{title}</h1>
          {dueOnly ? (
            <p className="text-base text-muted">
              The {total} card{total === 1 ? "" : "s"} due today
            </p>
          ) : null}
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
          <button
            type="button"
            onClick={restudyAgain}
            className="min-h-16 rounded-xl bg-accent px-5 text-lg font-semibold text-accent-ink shadow-sm transition hover:brightness-105 active:scale-[0.99]"
          >
            Restudy {again} card{again === 1 ? "" : "s"}
          </button>
        ) : hard > 0 ? (
          <p className="text-base text-muted">
            The cards you marked Hard stay on their step.
          </p>
        ) : (
          <p className="text-base text-muted">You knew every card in this round.</p>
        )}

        {dueOnly && cards.length > total ? (
          <button
            type="button"
            onClick={studyAll}
            className="min-h-14 rounded-xl border border-line bg-surface px-4 text-base font-medium transition hover:border-accent/40"
          >
            Study all {cards.length} cards
          </button>
        ) : null}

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
          <h1 className="truncate text-lg font-semibold">{title}</h1>
          <p className="text-base text-muted">
            {index + 1} / {total}
            {dueOnly ? " · due today" : ""}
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
            <p className="text-2xl font-medium text-balance sm:text-3xl">{card.front}</p>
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
            <p className="text-xl leading-relaxed text-pretty sm:text-2xl">{card.back}</p>
            {card.page ? <span className="text-sm text-muted">From page {card.page}</span> : null}
          </div>
        </div>
      </button>

      <p className="text-center text-base text-muted">Tap the card to flip · swipe to move</p>
      <p className="hidden text-center text-sm text-muted sm:block">Space flips · ← → move · 1 2 3 grade</p>

      <div className="mt-auto flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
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
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => goTo(index - 1)}
            disabled={index === 0}
            className="min-h-12 rounded-xl border border-line px-4 text-base font-medium transition hover:border-accent/40 disabled:opacity-40 disabled:hover:border-line"
          >
            Previous
          </button>
          <button
            type="button"
            onClick={() => (index + 1 >= total ? finish() : goTo(index + 1))}
            className="min-h-12 rounded-xl border border-line px-4 text-base font-medium transition hover:border-accent/40"
          >
            Next
          </button>
        </div>
        <button
          type="button"
          onClick={shuffle}
          className="min-h-11 rounded-xl px-4 text-sm font-medium text-muted underline-offset-4 transition hover:text-ink hover:underline"
        >
          Shuffle
        </button>
      </div>
    </div>
  );
}
