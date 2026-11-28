/**
 * Server-only: loads the edited website texts from Supabase, merged over the built-in defaults.
 */

import { supabaseAdmin } from "./supabaseAdmin";
import { mergeTexts, type TextValues } from "./siteTexts";

/** Raw stored overrides ({ key: value }). Throws if the table can't be read. */
export async function loadTextOverrides(): Promise<Record<string, unknown>> {
  const { data, error } = await supabaseAdmin.from("site_texts").select("key, value");
  if (error) throw new Error(error.message);
  return Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
}

/** Texts for rendering. Never fails: if the DB is unreachable the defaults are used. */
export async function loadSiteTexts(): Promise<TextValues> {
  try {
    return mergeTexts(await loadTextOverrides());
  } catch (e) {
    console.error("site_texts: using defaults:", (e as Error).message);
    return mergeTexts(null);
  }
}
