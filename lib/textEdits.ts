/**
 * "Click to edit" text replacements that work on any page (see components/LiveTextEdits.tsx).
 * Each edit says: on page `path` (or "*" = every page), show `text` instead of `original`.
 * `occurrence` picks which one when the same text appears several times on the page:
 * 1 = the first in page order, 2 = the second, ...; 0 = every occurrence.
 * Stored in the Supabase `site_text_edits` table (see supabase/site_text_edits.sql).
 */

export type TextEdit = { path: string; original: string; text: string; occurrence: number };

/** Page paths that never get edits applied (admin pages must stay as written). */
export const NO_EDIT_PATHS = [/^\/admin/];

export const ALL_PAGES = "*";
export const MAX_EDIT_LENGTH = 5000;

/** Matching key: trimmed, with any run of whitespace (incl. non-breaking spaces) as one space. */
export const normalizeText = (s: string) => s.replace(/[\s ]+/g, " ").trim();

/** Normalizes a page path: no query/hash, no trailing slash ("/" stays "/"). */
export const normalizePath = (p: string) =>
  p === ALL_PAGES ? p : (p.split(/[?#]/)[0].replace(/\/+$/, "") || "/");

/** Validates an edit coming from the admin. Returns null if invalid. */
export function cleanEdit(raw: unknown): TextEdit | null {
  if (!raw || typeof raw !== "object") return null;
  const { path, original, text, occurrence = 0 } = raw as Record<string, unknown>;
  if (typeof path !== "string" || typeof original !== "string" || typeof text !== "string") return null;
  if (!Number.isInteger(occurrence) || (occurrence as number) < 0 || (occurrence as number) > 10000) return null;
  const p = normalizePath(path.trim());
  const o = normalizeText(original);
  if ((p !== ALL_PAGES && !p.startsWith("/")) || p.length > 300) return null;
  if (!o || o.length > MAX_EDIT_LENGTH || text.length > MAX_EDIT_LENGTH) return null;
  // "Every page" edits always cover every occurrence (positions differ from page to page)
  return { path: p, original: o, text, occurrence: p === ALL_PAGES ? 0 : (occurrence as number) };
}

/** Public pages offered in the admin as starting points for edit mode. */
export const EDITABLE_PAGES: { path: string; label: string }[] = [
  { path: "/", label: "Pradinis puslapis" },
  { path: "/career_test", label: "Karjeros testas" },
  { path: "/test-start", label: "Karjeros testo pradžia (po apmokėjimo)" },
  { path: "/grupines", label: "Grupinės pamokos" },
  { path: "/schedule/matematika", label: "Pamokos užsakymas (pvz. matematika)" },
  { path: "/aciu", label: "Ačiū (po užsakymo)" },
  { path: "/payment-success", label: "Sėkmingas apmokėjimas" },
  { path: "/akciju_birza", label: "Akcijų biržos žaidimas" },
  { path: "/games/games_2", label: "Night Run" },
  { path: "/auth", label: "Registracija" },
  { path: "/auth/log-in", label: "Prisijungimas" },
  { path: "/auth/forgot_pass", label: "Pamiršau slaptažodį" },
  { path: "/taisykles", label: "Naudojimosi taisyklės" },
  { path: "/privatumo-politika", label: "Privatumo politika" },
  { path: "/sutarties-atsisakymas", label: "Sutarties atsisakymas" },
  { path: "/tutor_dashboard", label: "Mokytojo paskyra (reikia prisijungti)" },
  { path: "/student_dashboard", label: "Mokinio paskyra (reikia prisijungti)" },
];
