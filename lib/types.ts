export type Card = {
  /** Stays with the card when the deck is edited, so reviews follow it. */
  id: string;
  front: string;
  back: string;
  /** The PDF page the fact came from, when Gemini could tell. */
  page?: string;
};

/** How well a card was known in a study round. */
export type Mark = "again" | "hard" | "know";

/** When a card is due again, and how far it has climbed. */
export type Review = {
  due: string;
  days: number;
  reps: number;
};

/** Keyed by the card's ID, not its position. */
export type Reviews = Record<string, Review>;

export type Deck = {
  id: string;
  name: string;
  createdAt: string;
  cards: Card[];
  reviews?: Reviews;
};
