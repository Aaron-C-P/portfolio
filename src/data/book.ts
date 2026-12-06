/**
 * Where to buy Gentle Architect. Paste each Amazon link here once the listing is live
 * (KDP shows them under Bookshelf → "View on Amazon"); the buttons on the site appear by themselves.
 * While both are null the site says "Coming soon to Amazon and Kindle".
 */
export const book = {
  title: "Gentle Architect: The Lonely Build",
  kindle: null as string | null, // e.g. "https://www.amazon.com/dp/B0XXXXXXXX"
  paperback: null as string | null, // e.g. "https://www.amazon.com/dp/1234567890"
};

export const bookOnSale = () => Boolean(book.kindle || book.paperback);
