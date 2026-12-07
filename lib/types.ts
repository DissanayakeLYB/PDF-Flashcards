export type Card = {
  front: string;
  back: string;
};

/** When a card is due again, and how far it has climbed. */
export type Review = {
  due: string;
  days: number;
  reps: number;
};

/** Keyed by the card's position in the deck. */
export type Reviews = Record<number, Review>;

export type Deck = {
  id: string;
  name: string;
  createdAt: string;
  cards: Card[];
  reviews?: Reviews;
};
