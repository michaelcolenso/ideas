import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { normalizeEmail } from "@/lib/commerce";
import { addContact, audienceConfigured } from "@/lib/email";

// Local-development fallback only. Serverless hosts (Vercel) have a read-only,
// ephemeral filesystem, so configure RESEND_AUDIENCE_ID in production.
const SUBSCRIBERS_FILE = path.join(process.cwd(), "subscribers.json");

async function saveToFile(email: string): Promise<boolean> {
  let subscribers: string[] = [];
  try {
    subscribers = JSON.parse(await fs.readFile(SUBSCRIBERS_FILE, "utf-8"));
  } catch {
    // missing or unreadable file: start fresh
  }
  if (subscribers.includes(email)) return false;
  subscribers.push(email);
  await fs.writeFile(SUBSCRIBERS_FILE, JSON.stringify(subscribers, null, 2));
  return true;
}

export async function POST(req: NextRequest) {
  let body: { email?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const email = normalizeEmail(body.email);
  if (!email) {
    return NextResponse.json({ error: "Invalid email" }, { status: 400 });
  }

  try {
    if (audienceConfigured()) {
      await addContact(email);
    } else {
      const added = await saveToFile(email);
      if (!added) return NextResponse.json({ message: "Already subscribed" });
    }
    console.log(`[SUBSCRIBER] New: ${email}`);
    return NextResponse.json({ message: "Subscribed" });
  } catch (err) {
    console.error("Subscribe error:", err);
    return NextResponse.json({ error: "Failed to subscribe" }, { status: 500 });
  }
}
