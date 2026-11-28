/**
 * "Click to edit" text changes for any page.
 * Public GET: every edit (small list, applied in the browser by components/LiveTextEdits.tsx).
 * Admin POST (save one) / DELETE (remove one).
 */

import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "../../../lib/supabaseAdmin";
import { isAdmin } from "../../../lib/accessCodes";
import { cleanEdit, normalizePath, normalizeText, type TextEdit } from "../../../lib/textEdits";

const unauthorized = () => NextResponse.json({ error: "Neteisingas slaptažodis" }, { status: 401 });

async function allEdits(): Promise<TextEdit[]> {
  const { data, error } = await supabaseAdmin.from("site_text_edits")
    .select("path, original, replacement, occurrence").order("path").order("original").order("occurrence");
  if (error) {
    const hint = /site_text_edits/.test(error.message) ? " (ar paleidote supabase/site_text_edits.sql?)" : "";
    throw new Error(error.message + hint);
  }
  return (data ?? []).map((r) => ({ path: r.path, original: r.original, text: r.replacement, occurrence: r.occurrence ?? 0 }));
}

/** Every edit. `?fresh=1` (used in edit mode) skips the CDN cache. */
export async function GET(req: NextRequest) {
  const fresh = req.nextUrl.searchParams.get("fresh") === "1";
  try {
    return NextResponse.json({ edits: await allEdits() }, {
      headers: { "Cache-Control": fresh ? "no-store" : "public, s-maxage=10, stale-while-revalidate=60" },
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message, edits: [] }, { status: 500 });
  }
}

/** Admin: save one edit. Body: { path, original, text } */
export async function POST(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized();
  const edit = cleanEdit(await req.json().catch(() => null));
  if (!edit) return NextResponse.json({ error: "Netinkamas tekstas" }, { status: 400 });

  const { error } = await supabaseAdmin.from("site_text_edits").upsert(
    { path: edit.path, original: edit.original, occurrence: edit.occurrence, replacement: edit.text, updated_at: new Date().toISOString() },
    { onConflict: "path,original,occurrence" }
  );
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ edits: await allEdits().catch(() => []) });
}

/** Admin: remove one edit (the page shows the original text again). Body: { path, original, occurrence } */
export async function DELETE(req: NextRequest) {
  if (!isAdmin(req)) return unauthorized();
  const body = await req.json().catch(() => ({}));
  if (typeof body?.path !== "string" || typeof body?.original !== "string") {
    return NextResponse.json({ error: "Trūksta duomenų" }, { status: 400 });
  }
  const { error } = await supabaseAdmin.from("site_text_edits").delete()
    .eq("path", normalizePath(body.path)).eq("original", normalizeText(body.original))
    .eq("occurrence", Number.isInteger(body.occurrence) ? body.occurrence : 0);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ edits: await allEdits().catch(() => []) });
}
