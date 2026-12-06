export type Card = {
  front: string;
  back: string;
};

export type Deck = {
  id: string;
  name: string;
  createdAt: string;
  cards: Card[];
};
