import Stripe from "stripe";

let client: Stripe | null = null;

/**
 * Returns a shared Stripe client, created on first use.
 *
 * Created lazily (not at import time) so `next build` and pages that never
 * touch Stripe work without STRIPE_SECRET_KEY set.
 */
export function getStripe(): Stripe {
  if (client) return client;

  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error(
      "STRIPE_SECRET_KEY is not set. Add it to your .env.local file."
    );
  }

  client = new Stripe(key, {
    apiVersion: "2023-10-16",
    typescript: true,
  });
  return client;
}
