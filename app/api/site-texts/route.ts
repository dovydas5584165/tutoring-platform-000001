/**
 * Website texts API (admin only): read the stored edits and save / reset them.
 * The public site reads the texts on the server (lib/siteTextsServer.ts), not through this route.
 */

import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "../../../lib/supabaseAdmin";
import { isAdmin } from "../../../lib/accessCodes";
import { cleanValue, TEXT_FIELDS } from "../../../lib/siteTexts";
import { loadTextOverrides } from "../../../lib/siteTextsServer";

const unauthorized = () => NextResponse.json({ error: "Neteisingas slaptažodis" }, { status: 401 });

/** Admin: the stored edits ({ key: value }); keys not listed use their default. */
export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized();
  try {
    return NextResponse.json({ overrides: await loadTextOverrides() });
  } catch (e) {
    const msg = (e as Error).message;
    const hint = /site_texts/.test(msg) ? " (ar paleidote supabase/site_texts.sql?)" : "";
    return NextResponse.json({ error: msg + hint }, { status: 500 });
  }
}

/** Admin: save edits. Body: { texts: { key: value | null } } – null resets that text to its default. */
export async function PUT(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized();
  const body = await req.json().catch(() => ({}));
  const texts = body?.texts;
  if (!texts || typeof texts !== "object") return NextResponse.json({ error: "Nėra ką išsaugoti" }, { status: 400 });

  const upserts: { key: string; value: unknown; updated_at: string }[] = [];
  const resets: string[] = [];
  const now = new Date().toISOString();

  for (const [key, raw] of Object.entries(texts as Record<string, unknown>)) {
    if (!TEXT_FIELDS[key]) return NextResponse.json({ error: `Nežinomas tekstas: ${key}` }, { status: 400 });
    if (raw === null) { resets.push(key); continue; }
    const value = cleanValue(key, raw);
    if (value === null) return NextResponse.json({ error: `Netinkama reikšmė: ${key}` }, { status: 400 });
    upserts.push({ key, value, updated_at: now });
  }

  if (upserts.length) {
    const { error } = await supabaseAdmin.from("site_texts").upsert(upserts);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (resets.length) {
    const { error } = await supabaseAdmin.from("site_texts").delete().in("key", resets);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Show the new texts right away instead of waiting for the cache to expire
  revalidatePath("/");
  return NextResponse.json({ overrides: await loadTextOverrides().catch(() => ({})) });
}
