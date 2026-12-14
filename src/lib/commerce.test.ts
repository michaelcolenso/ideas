import { describe, expect, it } from "vitest";
import {
  buildDeliveryEmail,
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
