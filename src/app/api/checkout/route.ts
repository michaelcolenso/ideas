import { NextRequest, NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { getProduct } from "@/lib/config";
import { buildLineItem, resolveBaseUrl } from "@/lib/commerce";

export async function POST(req: NextRequest) {
  let productId: unknown;
  try {
    ({ productId } = await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const product = typeof productId === "string" ? getProduct(productId) : undefined;
  if (!product) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  const baseUrl = resolveBaseUrl(process.env.NEXT_PUBLIC_BASE_URL, req.nextUrl.origin);

  try {
    const session = await getStripe().checkout.sessions.create({
      mode: "payment",
      line_items: [buildLineItem(product)],
      success_url: `${baseUrl}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/products/${product.id}`,
      metadata: { productId: product.id },
    });

    return NextResponse.json({ url: session.url });
  } catch (err) {
    console.error("Checkout error:", err);
    // Don't leak Stripe/config details to the browser.
    return NextResponse.json(
      { error: "Could not start checkout. Please try again." },
      { status: 500 }
    );
  }
}
