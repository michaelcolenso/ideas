import { describe, expect, it } from "vitest";
import {
  buildCheckoutParams,
  buildDeliveryEmail,
  checkoutOptionsFromEnv,
  buildLineItem,
  normalizeEmail,
  purchaseStatus,
  resolveBaseUrl,
} from "./commerce";
import type { Product } from "./config";

const product: Product = {
  id: "kit",
  name: "Kit <Pro>",
  description: "desc",
  longDescription: "long",
  price: 4900,
  features: [],
  category: "Templates",
};

describe("normalizeEmail", () => {
  it("trims and lowercases valid emails", () => {
    expect(normalizeEmail("  Foo@Example.COM ")).toBe("foo@example.com");
  });
  it.each([undefined, 42, "", "foo", "foo@", "@bar.com", "a b@c.com", "a@b"])(
    "rejects %s",
    (v) => expect(normalizeEmail(v)).toBeNull()
  );
});

describe("resolveBaseUrl", () => {
  it("prefers the configured URL and strips trailing slashes", () => {
    expect(resolveBaseUrl("https://shop.example.com/", "http://x")).toBe(
      "https://shop.example.com"
    );
  });
  it("falls back to the request origin", () => {
    expect(resolveBaseUrl(undefined, "https://preview.vercel.app")).toBe(
      "https://preview.vercel.app"
    );
    expect(resolveBaseUrl("  ", "https://preview.vercel.app")).toBe(
      "https://preview.vercel.app"
    );
  });
});

describe("buildLineItem", () => {
  it("uses the Stripe Price when configured", () => {
    expect(buildLineItem({ ...product, stripePriceId: "price_123" })).toEqual({
      price: "price_123",
      quantity: 1,
    });
  });
  it("builds ad-hoc price_data in cents otherwise", () => {
    const item = buildLineItem(product);
    expect(item.price_data?.unit_amount).toBe(4900);
    expect(item.price_data?.currency).toBe("usd");
    expect(item.quantity).toBe(1);
  });
});

describe("purchaseStatus", () => {
  const paid = {
    payment_status: "paid" as const,
    metadata: { productId: "kit" },
    customer_details: { email: "a@b.com" },
  };
  it("grants access for a paid, unrefunded session", () => {
    expect(purchaseStatus(paid, false)).toEqual({
      state: "paid",
      productId: "kit",
      email: "a@b.com",
    });
  });
  it("withholds access when refunded", () => {
    expect(purchaseStatus(paid, true)).toEqual({ state: "refunded", productId: "kit" });
  });
  it("withholds access when unpaid", () => {
    expect(purchaseStatus({ ...paid, payment_status: "unpaid" }, false)).toEqual({
      state: "unpaid",
    });
  });
  it("rejects sessions without a productId", () => {
    expect(purchaseStatus({ ...paid, metadata: {} }, false)).toEqual({ state: "invalid" });
  });
});

describe("buildDeliveryEmail", () => {
  it("links the download URL and escapes HTML", () => {
    const msg = buildDeliveryEmail(
      { ...product, downloadUrl: "https://files.example.com/kit.zip" },
      4900,
      "https://shop/success?session_id=cs_1"
    );
    expect(msg.subject).toBe("Your Kit <Pro> download");
    expect(msg.html).toContain("Kit &lt;Pro&gt;");
    expect(msg.html).not.toContain("<Pro>");
    expect(msg.html).toContain('href="https://files.example.com/kit.zip"');
    expect(msg.text).toContain("$49.00");
  });
  it("falls back to the order page when no download URL is set", () => {
    const msg = buildDeliveryEmail(product, null, "https://shop/success?session_id=cs_1");
    expect(msg.text).toContain("Download: https://shop/success?session_id=cs_1");
  });
});

describe("checkoutOptionsFromEnv", () => {
  it("leaves Stripe Tax off unless explicitly enabled", () => {
    expect(checkoutOptionsFromEnv({}, true)).toEqual({
      allowPromotionCodes: true,
      automaticTax: false,
      taxBehavior: "exclusive",
    });
    expect(checkoutOptionsFromEnv({ STRIPE_AUTOMATIC_TAX: "1" }, false).automaticTax).toBe(false);
  });
  it("reads tax settings", () => {
    const opts = checkoutOptionsFromEnv(
      { STRIPE_AUTOMATIC_TAX: "true", STRIPE_TAX_BEHAVIOR: "inclusive" },
      false
    );
    expect(opts).toEqual({ allowPromotionCodes: false, automaticTax: true, taxBehavior: "inclusive" });
  });
});

describe("buildCheckoutParams", () => {
  const off = { allowPromotionCodes: false, automaticTax: false, taxBehavior: "exclusive" as const };

  it("builds a payment session with redirects and product metadata", () => {
    const p = buildCheckoutParams(product, "https://shop", off);
    expect(p.mode).toBe("payment");
    expect(p.success_url).toBe("https://shop/success?session_id={CHECKOUT_SESSION_ID}");
    expect(p.cancel_url).toBe("https://shop/products/kit");
    expect(p.metadata).toEqual({ productId: "kit" });
    expect(p.allow_promotion_codes).toBeUndefined();
    expect(p.automatic_tax).toBeUndefined();
    expect(p.line_items?.[0].price_data?.tax_behavior).toBeUndefined();
  });

  it("enables promotion codes", () => {
    const p = buildCheckoutParams(product, "https://shop", { ...off, allowPromotionCodes: true });
    expect(p.allow_promotion_codes).toBe(true);
  });

  it("enables Stripe Tax and sets tax behavior on ad-hoc prices", () => {
    const p = buildCheckoutParams(product, "https://shop", { ...off, automaticTax: true });
    expect(p.automatic_tax).toEqual({ enabled: true });
    expect(p.line_items?.[0].price_data?.tax_behavior).toBe("exclusive");
  });

  it("leaves Dashboard Prices untouched under Stripe Tax", () => {
    const p = buildCheckoutParams(
      { ...product, stripePriceId: "price_1" },
      "https://shop",
      { ...off, automaticTax: true }
    );
    expect(p.line_items?.[0]).toEqual({ price: "price_1", quantity: 1 });
  });
});
