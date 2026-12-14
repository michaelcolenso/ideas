import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { getProduct } from "@/lib/config";
import { buildDeliveryEmail, resolveBaseUrl } from "@/lib/commerce";
import { emailConfigured, sendEmail } from "@/lib/email";

export async function POST(req: NextRequest) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    console.error("STRIPE_WEBHOOK_SECRET is not set; rejecting webhook.");
    return NextResponse.json({ error: "Webhook not configured" }, { status: 500 });
  }

  const sig = req.headers.get("stripe-signature");
  if (!sig) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  // Outside the try: a missing STRIPE_SECRET_KEY is a server error (500),
  // not a bad signature.
  const stripe = getStripe();
  const body = await req.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, sig, webhookSecret);
  } catch (err) {
    console.error("Webhook signature verification failed:", (err as Error).message);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      const productId = session.metadata?.productId;
      const email = session.customer_details?.email;
      const amount = (session.amount_total ?? 0) / 100;

      console.log(`[SALE] Product: ${productId}, Customer: ${email}, Amount: $${amount}`);

      // Async payment methods complete later via checkout.session.async_payment_succeeded.
      if (session.payment_status !== "paid") break;

      await deliver(session, req);
      break;
    }

    case "checkout.session.async_payment_succeeded": {
      await deliver(event.data.object as Stripe.Checkout.Session, req);
      break;
    }

    case "charge.refunded": {
      const charge = event.data.object as Stripe.Charge;
      // The success page re-checks refund status, so the download link stops
      // working there automatically. Revoke any other access you grant here.
      console.log(`[REFUND] Charge: ${charge.id}`);
      break;
    }
  }

  return NextResponse.json({ received: true });
}

async function deliver(session: Stripe.Checkout.Session, req: NextRequest) {
  const product = getProduct(session.metadata?.productId ?? "");
  const email = session.customer_details?.email;
  if (!product || !email) {
    console.error(`[DELIVERY] Missing product or email for session ${session.id}`);
    return;
  }

  if (!emailConfigured()) {
    console.warn(
      `[DELIVERY] RESEND_API_KEY/EMAIL_FROM not set; buyer ${email} gets the link on the success page only.`
    );
    return;
  }

  const baseUrl = resolveBaseUrl(process.env.NEXT_PUBLIC_BASE_URL, req.nextUrl.origin);
  const orderUrl = `${baseUrl}/success?session_id=${session.id}`;
  const msg = buildDeliveryEmail(product, session.amount_total, orderUrl);

  // Let errors propagate: a 500 makes Stripe retry the webhook.
  await sendEmail({ to: email, ...msg });
  console.log(`[DELIVERY] Emailed ${product.id} to ${email}`);
}
