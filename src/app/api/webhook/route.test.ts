import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { NextRequest } from "next/server";

const sendEmail = vi.fn();
vi.mock("@/lib/email", () => ({
  emailConfigured: () => Boolean(process.env.RESEND_API_KEY),
  sendEmail: (...args: unknown[]) => sendEmail(...args),
}));

const SECRET = "whsec_test_secret";

function signedRequest(event: object): NextRequest {
  const payload = JSON.stringify(event);
  const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: SECRET });
  return new NextRequest("http://localhost:3000/api/webhook", {
    method: "POST",
    body: payload,
    headers: { "stripe-signature": header },
  });
}

function completedEvent(overrides: Record<string, unknown> = {}) {
  return {
    id: "evt_1",
    type: "checkout.session.completed",
    data: {
      object: {
        id: "cs_test_1",
        payment_status: "paid",
        amount_total: 4900,
        metadata: { productId: "starter-kit" },
        customer_details: { email: "buyer@example.com" },
        ...overrides,
      },
    },
  };
}

async function loadRoute() {
  vi.resetModules();
  return import("./route");
}

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_dummy");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("NEXT_PUBLIC_BASE_URL", "https://shop.example.com");
  sendEmail.mockReset().mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/webhook", () => {
  it("emails the buyer on a paid checkout", async () => {
    const { POST } = await loadRoute();
    const res = await POST(signedRequest(completedEvent()));
    expect(res.status).toBe(200);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const msg = sendEmail.mock.calls[0][0];
    expect(msg.to).toBe("buyer@example.com");
    expect(msg.text).toContain("https://shop.example.com/success?session_id=cs_test_1");
  });

  it("does not deliver unpaid (async) sessions yet", async () => {
    const { POST } = await loadRoute();
    const res = await POST(signedRequest(completedEvent({ payment_status: "unpaid" })));
    expect(res.status).toBe(200);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("returns 500 when email fails so Stripe retries", async () => {
    sendEmail.mockRejectedValue(new Error("resend down"));
    const { POST } = await loadRoute();
    await expect(POST(signedRequest(completedEvent()))).rejects.toThrow("resend down");
  });

  it("skips email when Resend is not configured", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const { POST } = await loadRoute();
    const res = await POST(signedRequest(completedEvent()));
    expect(res.status).toBe(200);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("rejects a bad signature with 400", async () => {
    const { POST } = await loadRoute();
    const req = new NextRequest("http://localhost/api/webhook", {
      method: "POST",
      body: "{}",
      headers: { "stripe-signature": "t=1,v1=bad" },
    });
    expect((await POST(req)).status).toBe(400);
  });

  it("returns 500 (not 400) when the webhook secret is missing", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    const { POST } = await loadRoute();
    expect((await POST(signedRequest(completedEvent()))).status).toBe(500);
  });
});
