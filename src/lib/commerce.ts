// Pure helpers for checkout, fulfillment and email capture.
// Kept free of Stripe/network calls so they can be unit tested.

import type Stripe from "stripe";
import { formatPrice, store, type Product } from "./config";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const email = input.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) return null;
  return email;
}

/**
 * Base URL for Stripe redirects. Prefers the configured store URL; falls back
 * to the incoming request's origin so preview deploys work without config.
 */
export function resolveBaseUrl(
  configured: string | undefined,
  requestOrigin: string
): string {
  const base = configured?.trim() || requestOrigin;
  return base.replace(/\/+$/, "");
}

export type TaxBehavior = "exclusive" | "inclusive";

export interface CheckoutOptions {
  /** Show Stripe's "Add promotion code" field. Codes are created in the Dashboard. */
  allowPromotionCodes: boolean;
  /** Stripe Tax. Must be activated (with an origin address) in the Dashboard first. */
  automaticTax: boolean;
  /** Whether config prices include tax. Applies to ad-hoc prices only. */
  taxBehavior: TaxBehavior;
}

export function checkoutOptionsFromEnv(
  env: Record<string, string | undefined>,
  allowPromotionCodes: boolean
): CheckoutOptions {
  return {
    allowPromotionCodes,
    automaticTax: env.STRIPE_AUTOMATIC_TAX === "true",
    taxBehavior: env.STRIPE_TAX_BEHAVIOR === "inclusive" ? "inclusive" : "exclusive",
  };
}

export function buildLineItem(
  product: Product,
  taxBehavior?: TaxBehavior
): Stripe.Checkout.SessionCreateParams.LineItem {
  if (product.stripePriceId) {
    // Stripe Prices carry their own tax behavior, set in the Dashboard.
    return { price: product.stripePriceId, quantity: 1 };
  }
  return {
    price_data: {
      currency: "usd",
      product_data: {
        name: product.name,
        description: product.description,
      },
      unit_amount: product.price,
      ...(taxBehavior ? { tax_behavior: taxBehavior } : {}),
    },
    quantity: 1,
  };
}

export function buildCheckoutParams(
  product: Product,
  baseUrl: string,
  opts: CheckoutOptions
): Stripe.Checkout.SessionCreateParams {
  return {
    mode: "payment",
    line_items: [buildLineItem(product, opts.automaticTax ? opts.taxBehavior : undefined)],
    success_url: `${baseUrl}/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/products/${product.id}`,
    metadata: { productId: product.id },
    allow_promotion_codes: opts.allowPromotionCodes || undefined,
    ...(opts.automaticTax ? { automatic_tax: { enabled: true } } : {}),
  };
}

export type PurchaseStatus =
  | { state: "paid"; productId: string; email: string | null }
  | { state: "refunded"; productId: string }
  | { state: "unpaid" }
  | { state: "invalid" };

/**
 * Decides what a Checkout Session entitles the buyer to.
 * `refunded` must be resolved by the caller (from the session's charge).
 */
export function purchaseStatus(
  session: Pick<Stripe.Checkout.Session, "payment_status" | "metadata"> & {
    customer_details?: { email?: string | null } | null;
  },
  refunded: boolean
): PurchaseStatus {
  const productId = session.metadata?.productId;
  if (!productId) return { state: "invalid" };
  if (session.payment_status !== "paid") return { state: "unpaid" };
  if (refunded) return { state: "refunded", productId };
  return {
    state: "paid",
    productId,
    email: session.customer_details?.email ?? null,
  };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface DeliveryEmail {
  subject: string;
  html: string;
  text: string;
}

export function buildDeliveryEmail(
  product: Product,
  amountTotal: number | null,
  orderUrl: string
): DeliveryEmail {
  const link = product.downloadUrl || orderUrl;
  const amount = formatPrice(amountTotal ?? product.price);
  const subject = `Your ${product.name} download`;
  const text = [
    `Thanks for buying ${product.name} (${amount}).`,
    ``,
    `Download: ${link}`,
    ``,
    `You can also return to your order page any time: ${orderUrl}`,
    ``,
    `Questions? Reply to this email.`,
    `— ${store.name}`,
  ].join("\n");
  const html = `
    <p>Thanks for buying <strong>${escapeHtml(product.name)}</strong> (${escapeHtml(amount)}).</p>
    <p><a href="${escapeHtml(link)}">Download ${escapeHtml(product.name)}</a></p>
    <p>You can also return to <a href="${escapeHtml(orderUrl)}">your order page</a> any time.</p>
    <p>Questions? Reply to this email.<br/>— ${escapeHtml(store.name)}</p>
  `.trim();
  return { subject, html, text };
}
