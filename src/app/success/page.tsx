import Link from "next/link";
import type Stripe from "stripe";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { getProduct, store } from "@/lib/config";
import { purchaseStatus, type PurchaseStatus } from "@/lib/commerce";
import { emailConfigured } from "@/lib/email";
import { getStripe } from "@/lib/stripe";

export const dynamic = "force-dynamic";

async function lookup(sessionId: string | undefined): Promise<PurchaseStatus> {
  if (!sessionId || !sessionId.startsWith("cs_")) return { state: "invalid" };
  try {
    const session = await getStripe().checkout.sessions.retrieve(sessionId, {
      expand: ["payment_intent.latest_charge"],
    });
    const pi = session.payment_intent as Stripe.PaymentIntent | null;
    const charge = pi?.latest_charge as Stripe.Charge | null | undefined;
    return purchaseStatus(session, Boolean(charge?.refunded));
  } catch (err) {
    console.error("Success page session lookup failed:", err);
    return { state: "invalid" };
  }
}

export default async function SuccessPage({
  searchParams,
}: {
  searchParams: { session_id?: string };
}) {
  const status = await lookup(searchParams.session_id);
  const product = "productId" in status ? getProduct(status.productId) : undefined;

  return (
    <>
      <Header />
      <main className="pt-32 pb-20 px-6">
        <div className="max-w-2xl mx-auto text-center">
          {status.state === "paid" && product ? (
            <Paid
              productName={product.name}
              downloadUrl={product.downloadUrl}
              email={status.email}
            />
          ) : status.state === "unpaid" ? (
            <Message title="Payment processing">
              Your payment hasn&apos;t cleared yet. We&apos;ll email your download as soon
              as it does. You can also refresh this page later.
            </Message>
          ) : status.state === "refunded" ? (
            <Message title="Order refunded">
              This order was refunded, so the download is no longer available.
            </Message>
          ) : (
            <Message title="Order not found">
              We couldn&apos;t find that order. If you were charged, contact{" "}
              <a className="text-blue-600" href={`mailto:${store.supportEmail}`}>
                {store.supportEmail}
              </a>{" "}
              and we&apos;ll sort it out.
            </Message>
          )}
          <Link href="/" className="text-blue-600 hover:text-blue-500 font-medium transition">
            &larr; Back to store
          </Link>
        </div>
      </main>
      <Footer />
    </>
  );
}

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <h1 className="text-4xl font-bold mb-4">{title}</h1>
      <p className="text-gray-600 text-lg mb-8">{children}</p>
    </>
  );
}

function Paid({
  productName,
  downloadUrl,
  email,
}: {
  productName: string;
  downloadUrl?: string;
  email: string | null;
}) {
  const emailed = emailConfigured() && email;
  return (
    <>
      <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
        <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
        </svg>
      </div>
      <h1 className="text-4xl font-bold mb-4">Payment successful!</h1>
      <p className="text-gray-600 text-lg mb-8">
        Thanks for buying {productName}.
        {emailed && <> We&apos;ve also emailed the download link to {email}.</>}
      </p>
      {downloadUrl ? (
        <a
          href={downloadUrl}
          className="inline-block mb-8 px-8 py-3.5 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-500 transition shadow-lg shadow-blue-600/20"
        >
          Download {productName}
        </a>
      ) : (
        <p className="text-gray-600 mb-8">
          We&apos;ll send your files to {email ?? "your email"} shortly. Questions? Contact{" "}
          <a className="text-blue-600" href={`mailto:${store.supportEmail}`}>
            {store.supportEmail}
          </a>
          .
        </p>
      )}
      <p className="text-sm text-gray-500 mb-8">
        Bookmark this page: it&apos;s your permanent link to this order.
      </p>
    </>
  );
}
