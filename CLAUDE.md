# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A single-store digital product storefront: Next.js 14 (App Router) + TypeScript (strict) + Tailwind CSS + Stripe Checkout. No database. Products live in code, payments go through hosted Stripe Checkout, and Stripe itself is the record of orders.

## Commands

```bash
npm install
cp .env.example .env.local    # .env.example documents every variable
npm run dev                   # http://localhost:3000
npm test                      # vitest (src/**/*.test.ts)
npx vitest run src/lib/commerce.test.ts -t "purchaseStatus"   # single file / test name
npm run typecheck             # tsc --noEmit
npm run lint                  # next lint (next/core-web-vitals)
npm run build
```

CI (`.github/workflows/ci.yml`) runs lint, typecheck, test and build with no env vars set, so the build must keep working without Stripe credentials.

Local webhooks: `stripe listen --forward-to localhost:3000/api/webhook`, then put the printed `whsec_...` in `STRIPE_WEBHOOK_SECRET`.

## Architecture

**The catalog is code.** `src/lib/config.ts` holds `store` (name, URL, support email, `allowPromotionCodes`), `hero` and `stats` (landing-page copy) and the `products` array. The shipped products are samples. The landing grid, the statically generated `/products/[id]` pages, checkout and fulfillment all read from there. Each product's optional `stripePriceId` and `downloadUrl` come from `STRIPE_PRICE_<ID>` and `DOWNLOAD_URL_<ID>` env vars. Adding a product means adding a config entry plus those env vars to `.env.example`.

**Purchase and delivery flow:**
1. `products/[id]/BuyButton.tsx` (client) POSTs `{ productId }` to `/api/checkout`.
2. `api/checkout/route.ts` builds the session with `buildCheckoutParams()`: the line item is a Stripe Price if one is configured, otherwise ad-hoc `price_data`; it puts `productId` in the session `metadata`, adds the promotion-code field, and turns on Stripe Tax when `STRIPE_AUTOMATIC_TAX=true` (`tax_behavior` from `STRIPE_TAX_BEHAVIOR` applies to ad-hoc prices only). Stripe Tax stays opt-in because checkout fails if it isn't activated in the Dashboard. Redirect URLs come from `resolveBaseUrl()`: `NEXT_PUBLIC_BASE_URL`, or the request origin if that's unset.
3. `/success?session_id=...` (dynamic, server-rendered) gets the session with `payment_intent.latest_charge` expanded. `purchaseStatus()` then decides between paid, unpaid, refunded and invalid, and the page shows `downloadUrl` only when the order is paid and not refunded. This page is the main delivery path and works without email.
4. `api/webhook/route.ts` verifies the signature. On `checkout.session.completed` (when paid) or `checkout.session.async_payment_succeeded`, `deliver()` emails the link through Resend, but only if `RESEND_API_KEY` and `EMAIL_FROM` are set. Delivery errors propagate as a 500 so Stripe retries. Delivery isn't idempotent, so a retried event can send a second email.

**Module boundaries:**
- `lib/commerce.ts` holds pure logic (line items, purchase status, email body, email validation, base URL). It makes no Stripe calls and no network calls, so put new decision logic here and unit-test it.
- `lib/stripe.ts` exports a lazy `getStripe()`. Never create the Stripe client at module scope, because that breaks `next build` when no key is set.
- `lib/email.ts` is a thin Resend REST client over `fetch`. There's no SDK. Route tests mock this module (see `api/webhook/route.test.ts`, which signs real events with `Stripe.webhooks.generateTestHeaderString`).

**Conventions and gotchas:**
- Prices are integer **cents** everywhere. Use `formatPrice()` to display them (USD only).
- `config.ts` reads server-only env vars. Keep it out of client components. Currently only `BuyButton` and `Newsletter` are clients, and neither imports it. Never prefix `DOWNLOAD_URL_*` with `NEXT_PUBLIC_`.
- `api/subscribe` writes to a Resend audience when `RESEND_AUDIENCE_ID` is set. Otherwise it falls back to `subscribers.json` (gitignored), which only works locally because Vercel's filesystem is read-only.
- The `@/*` path alias maps to `src/*` (mirrored in `vitest.config.ts`).
- Pages put `Header`/`Footer` in place themselves, since there's no layout-level chrome. Header links use `/#section` so they work from any page.
