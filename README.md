# Your own Gumroad, live in 5 minutes

A storefront for digital products that you own: your domain, your Stripe account, your customer list. Buyers pay through Stripe Checkout and get their download as soon as they've paid. You can change any part of it, because it's a plain Next.js codebase.

Built with Next.js 14, TypeScript, Tailwind CSS and Stripe. Runs on Vercel's free tier.

## Why own your store

- **Your customers are yours.** Every buyer is in *your* Stripe account and every subscriber is on *your* list. No marketplace sits between you and the people who pay you, or can change the terms later.
- **Change anything.** Design, checkout, delivery: it's your code. Swap download links for GitHub repo invites or license keys, add bundles, restyle it to match your brand.
- **Delivery works on day one.** After paying, the buyer lands on an order page with their download, and gets an email too if you turn it on. Refunds cut off access automatically.
- **No platform cut.** You pay Stripe's processing fee and nothing else. On $10,000 in sales that's about $700 more in your pocket than a 10% platform fee.

## Is it right for you?

| | This storefront | Gumroad, Lemon Squeezy and similar |
|---|---|---|
| Fees per sale | Stripe processing only (2.9% + 30¢ in the US) | Roughly 5–10% plus a per-sale fee, all-in (check current pricing) |
| Customer data | Yours, in your Stripe account | Theirs, shared with you |
| Customization | Anything; it's your code | Themes and settings |
| Sales tax / VAT | Calculated and collected with optional [Stripe Tax](#sales-tax-and-vat). **You** register, file and pay | The platform is merchant of record and handles it |
| Setup | Deploy to Vercel, add env vars | Sign up |

**Good fit:** developers and technical creators selling code, templates, prompts or other files, who are comfortable deploying to Vercel.

**Not a fit:** if you don't want to deal with sales tax at all, a merchant-of-record platform is worth its fee.

## Features

- **Stripe Checkout:** secure, PCI-compliant one-time payments
- **Discount codes:** a promotion-code field at checkout. Create codes in the Stripe Dashboard
- **Sales tax and VAT:** optional Stripe Tax calculates and collects the right tax per buyer
- **Instant delivery:** the order page checks the payment with Stripe and shows the download; optional email delivery through Resend
- **Refund-aware:** downloads stop working on the order page once a charge is refunded
- **Product catalog in one file:** add products by editing `src/lib/config.ts`
- **Landing page:** hero, stats, product grid and newsletter signup, all driven by config
- **Email capture:** newsletter signups go to a Resend audience (or a local JSON file in development)
- **SEO ready:** Open Graph and Twitter cards, statically generated product pages
- **Tested:** unit and webhook tests, plus CI that runs lint, typecheck, tests and build

> The products in `src/lib/config.ts` are **samples** that show the format. Replace them with your own, and make sure every claim on the page is true for what you sell.

## Quick Start

### 1. Clone and install

```bash
git clone https://github.com/michaelcolenso/ideas.git
cd ideas
npm install
```

### 2. Set up Stripe

1. Create a [Stripe account](https://dashboard.stripe.com/register) (free)
2. Get your API keys from the [Stripe Dashboard](https://dashboard.stripe.com/apikeys)
3. Copy the environment template:

```bash
cp .env.example .env.local
```

4. Fill in your keys. At minimum:

```
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
NEXT_PUBLIC_BASE_URL=http://localhost:3000
DOWNLOAD_URL_STARTER_KIT=https://...   # one per product: what buyers get
```

`.env.example` documents every variable, including the optional Stripe Price IDs and Resend email settings.

### 3. Customize your products

Edit `src/lib/config.ts` to add your own products:

```typescript
export const products: Product[] = [
  {
    id: "my-product",
    name: "My Digital Product",
    description: "A short compelling description.",
    longDescription: "The full pitch that appears on the product page.",
    price: 2900, // $29.00 in cents
    features: ["Feature 1", "Feature 2", "Feature 3"],
    category: "Templates",
  },
];
```

### 4. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and you'll see your storefront.

To test webhooks locally, install the [Stripe CLI](https://stripe.com/docs/stripe-cli) and run:

```bash
stripe listen --forward-to localhost:3000/api/webhook
```

Put the `whsec_...` value it prints in `STRIPE_WEBHOOK_SECRET`. Buy with test card `4242 4242 4242 4242`.

Checks (CI runs all four on every push and PR):

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

### 5. Deploy to Vercel (free)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new)

1. Push this repo to your GitHub
2. Import it on [vercel.com/new](https://vercel.com/new)
3. Add your environment variables in the Vercel dashboard
4. Deploy — your store is live

### 6. Set up Stripe Webhooks (for order fulfillment)

1. In Stripe Dashboard, go to Developers → Webhooks
2. Add endpoint: `https://yourdomain.com/api/webhook`
3. Select events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `charge.refunded`
4. Copy the webhook signing secret to your `STRIPE_WEBHOOK_SECRET` env var

## Project Structure

```
src/
├── app/
│   ├── page.tsx                    # Landing page
│   ├── layout.tsx                  # Root layout with SEO metadata
│   ├── globals.css                 # Tailwind imports + base styles
│   ├── success/page.tsx            # Post-purchase confirmation
│   ├── products/[id]/
│   │   ├── page.tsx                # Product detail page
│   │   └── BuyButton.tsx           # Client-side purchase button
│   └── api/
│       ├── checkout/route.ts       # Creates Stripe checkout session
│       ├── webhook/route.ts        # Handles Stripe webhooks
│       └── subscribe/route.ts      # Newsletter email capture
├── components/
│   ├── Header.tsx                  # Navigation bar
│   ├── Hero.tsx                    # Above-the-fold hero section
│   ├── ProductCard.tsx             # Product card component
│   ├── ProductGrid.tsx             # Product listing grid
│   ├── SocialProof.tsx             # Stats/social proof bar
│   ├── Newsletter.tsx              # Email signup form
│   └── Footer.tsx                  # Site footer
└── lib/
    ├── config.ts                   # Store config + product catalog
    ├── commerce.ts                 # Pure checkout/fulfillment helpers (unit tested)
    ├── email.ts                    # Resend email + audience client
    └── stripe.ts                   # Lazy Stripe client
```

## Fulfillment

Delivery works out of the box:

1. **Success page.** `/success?session_id=...` gets the Checkout Session from Stripe. If it's paid and not refunded, the page shows the product's download link. That URL is the buyer's permanent order link.
2. **Email (optional).** Set `RESEND_API_KEY` and `EMAIL_FROM` (on a domain you've verified in Resend). The webhook then emails the buyer the download link and their order page. If sending fails, the webhook returns 500, so Stripe retries.

Set each product's `DOWNLOAD_URL_*` env var to wherever the file lives: a signed or unlisted storage URL, a private repo invite page, a Notion share link, and so on. These links are server-only and never appear in the browser bundle. Anyone who has the link can download, so use expiring or signed URLs if that matters to you.

To deliver something else (license keys, repo access, memberships), extend `deliver()` in `src/app/api/webhook/route.ts`.

## Discount codes

The checkout shows an "Add promotion code" field (turn it off with `allowPromotionCodes` in `src/lib/config.ts`). Create codes in the Stripe Dashboard under **Products → Coupons**, for example `LAUNCH20` for 20% off during launch week.

## Sales tax and VAT

Selling digital products can make you liable for sales tax in US states and VAT in the EU and UK, depending on where your buyers are and how much you sell there. Stripe Tax calculates and collects it at checkout:

1. In the Stripe Dashboard, activate **Stripe Tax** and set your origin address.
2. Add the jurisdictions where you're registered.
3. Set `STRIPE_AUTOMATIC_TAX=true`. Set `STRIPE_TAX_BEHAVIOR=inclusive` if your config prices already include tax.

Stripe charges a fee per transaction for Stripe Tax. It **collects** tax but doesn't file or pay it for you; you (or a service such as Stripe's filing partners) still do that. If you'd rather not handle tax at all, a merchant-of-record platform is the better choice. This isn't tax advice.

## Customization

| What | Where |
|------|-------|
| Store name, tagline, description, support email, discount codes | `src/lib/config.ts` → `store` object |
| Hero headline, badge, bullets | `src/lib/config.ts` → `hero` |
| Landing page stats bar | `src/lib/config.ts` → `stats` |
| Products and pricing | `src/lib/config.ts` → `products` array |
| Colors and fonts | `tailwind.config.js` |
| Landing page layout | `src/app/page.tsx` |
| SEO metadata | `src/app/layout.tsx` |

## Revenue Strategies

This storefront supports multiple business models:

1. **Sell digital products directly** — templates, ebooks, courses, software
2. **Sell this boilerplate** — the code itself is a product others will buy
3. **Build and flip** — customize for a niche, sell the whole business
4. **White-label** — set up stores for clients as a service
5. **Bundle and upsell** — add more products over time to increase average order value

## License

MIT — use it however you want, commercially or otherwise.
