/**
 * Where to buy Gentle Architect. Paste each Amazon link here once the listing is live
 * (KDP shows them under Bookshelf → "View on Amazon"); the buttons on the site appear by themselves.
 * While both are null the site says "Coming soon to Amazon and Kindle".
 */
export const book = {
  title: "Gentle Architect: The Lonely Build",
  kindle: "https://a.co/d/01zRZzWw" as string | null,
  paperback: null as string | null, // e.g. "https://www.amazon.com/dp/1234567890"
};

export const bookOnSale = () => Boolean(book.kindle || book.paperback);
/** Names only the formats that actually have a link. */
export const bookWhere = () => (book.kindle && book.paperback ? "on Amazon, in Kindle and paperback" : book.kindle ? "on Amazon Kindle" : "in paperback on Amazon");
