# Publishing *Gentle Architect: The Lonely Build* on Amazon (Kindle + paperback)

Amazon's self-publishing service is **Kindle Direct Publishing (KDP)**: kdp.amazon.com. It is free. Amazon prints each paperback when someone orders it (no stock, no upfront cost) and sells the Kindle eBook worldwide. Check fees, royalty rates and payment options on KDP itself before you rely on them; they change.

## The files (ready)

| File | Use |
|---|---|
| `gentle-architect-book (no foreword).docx` | Kindle eBook manuscript (KDP accepts .docx) |
| `gentle-architect-book (no foreword).pdf` | Paperback interior: 89 pages, 6 × 9 in (KDP's most common trim size) |
| Cover art (`src/assets/portfolio/book-gentle-architect.jpg`) | Front panel → Kindle cover. The full wrap needs resizing for print (step 5) |

Fix before uploading:
- Copyright page says **ISBN: Pending**. Replace it with the ISBN KDP gives you (step 4). It also says © 2025: change it if needed.
- Kindle cover: a JPG at least 1600 × 2560 px (1:1.6). Crop the front panel of the wrap at full resolution.

## Step by step

1. **Sign in** at kdp.amazon.com with an Amazon account (create one if needed).
2. **Account → Tax information**: complete the tax interview (as a non-US author, the W-8BEN; Jamaica has no US tax treaty, so expect 30% US withholding on US sales).
3. **Account → Getting paid**: add your bank. If your bank's country can't take direct deposit, KDP offers a wire transfer. Check which options it shows for Jamaica.
4. **Create → Paperback** first, so the ISBN goes onto the copyright page before the eBook:
   - **Details**: title "Gentle Architect", subtitle "The Lonely Build", author Aaron Prince, a description (blurb below), up to 7 keywords, and 3 categories (e.g. Self-Help › Personal Transformation; Biographies & Memoirs; Body, Mind & Spirit).
   - **Content**: take the **free KDP ISBN**, then put it on the copyright page and re-export the PDF. Choose black-and-white or colour interior (colour if the illustrations matter; it raises the print cost), cream or white paper, trim 6 × 9 in, no bleed unless images run to the page edge. Upload the PDF.
   - **Cover**: use KDP's **Cover Calculator** (or download its template) for 89 pages on your paper. It gives the exact spine width and wrap size. Resize the wrap to it, or build one in **Cover Creator**. Then **Launch Previewer** and fix anything it flags.
   - **Pricing**: KDP shows the print cost and your royalty (60% of list price minus printing). Then order a **proof copy** before publishing.
5. **Create → Kindle eBook** and link it to the paperback: same details, upload the .docx, check every page in the **Kindle Previewer**, upload the cover JPG.
   - **Royalty**: 70% for a list price between US$2.99 and $9.99 in most markets; 35% otherwise.
   - **KDP Select** (optional, 90 days, Kindle exclusive): Kindle Unlimited reads and promotions.
6. **Publish.** Review takes up to 72 hours. When the books are live, open Bookshelf → *View on Amazon*, copy the two links into `src/data/book.ts` (`kindle`, `paperback`) and push. The portfolio switches from "Coming soon" to **Buy on Kindle / Buy the paperback** by itself.

## Getting it out there

- **Author Central** (author.amazon.com): claim the book, add your photo, bio and portfolio link. That gives you an author page on Amazon.
- **Launch week**: ask readers you know to buy and leave honest reviews in the first weeks; reviews drive Amazon's ranking. Never pay for reviews or swap them; Amazon removes them and can close the account.
- **Kindle promotions** (with KDP Select): a 5-day free run or a Kindle Countdown Deal, timed with posts.
- **Amazon Ads** in KDP (Marketing): start with a small daily budget on Sponsored Products and your keywords.
- **Social**: short clips of the "Gentle Action" prompts, one per chapter, on Instagram, TikTok and LinkedIn, each pointing to the portfolio's book section.
- **Local**: Jamaica Gleaner and Observer (you've been published there; pitch a story on the book), campus libraries, bookshops (KDP Expanded Distribution makes the paperback orderable by shops and libraries).
- **Goodreads**: add the book and run a giveaway.
- **Email**: anyone who uses "Tell me when it's out" on the portfolio reaches you through the contact form. Email them on launch day.

## Blurb (draft for the Amazon description)

> This book was not born from expertise, but from need. *Gentle Architect: The Lonely Build* is for anyone who feels lost in the life they're supposed to be living: the quiet one, the late starter, the one building alone. Through chapters that move from blueprint to foundation, walls and interior, Aaron Prince offers a compassionate way to rebuild a life: brick by brick, one quiet morning at a time. Each chapter ends with a Gentle Action, a small step you can take today.
