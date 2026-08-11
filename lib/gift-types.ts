export type GiftView = {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  priceCents: number | null;
  storeUrl: string | null;
  categoryId: string | null;
  myQuantity: number;
  maxSelectable: number;
};

/** `id` e `title` nulos representam a seção "sem categoria". */
export type GiftSection = {
  id: string | null;
  title: string | null;
  icon: string | null;
  gifts: GiftView[];
};
