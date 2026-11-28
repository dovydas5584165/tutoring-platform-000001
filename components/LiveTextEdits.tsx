"use client";

/**
 * Applies the "click to edit" text changes (lib/textEdits.ts) to whatever page is open, and provides
 * the edit mode: open any page with ?redaguoti=1 (or from /admin_texts → "Visi puslapiai"), click a
 * text, change it, save.
 *
 * How it works: texts are swapped in the browser, right after the page loads. Every text node on the
 * page is checked against the edits, and a MutationObserver re-checks whatever React renders later
 * (modals, test questions, client-side navigation), so it works without changing the pages' code.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Check, Pencil, Power, RotateCcw, X } from "lucide-react";
import { ALL_PAGES, NO_EDIT_PATHS, normalizePath, normalizeText, type TextEdit } from "@/lib/textEdits";

const CACHE_KEY = "text_edits_v1";   // last known edits, so repeat visits show them instantly
const MODE_KEY = "text_edit_mode";   // sessionStorage: edit mode on in this tab
const SECRET_KEY = "admin_secret";   // sessionStorage: shared with the admin pages
const UI_ATTR = "data-text-edit-ui"; // our own UI is never edited or intercepted
const SKIP = `script,style,noscript,textarea,input,select,option,[contenteditable=""],[contenteditable="true"],[${UI_ATTR}]`;

const fetchEdits = (fresh = false): Promise<TextEdit[]> =>
  fetch(`/api/text-edits${fresh ? "?fresh=1" : ""}`, { cache: fresh ? "no-store" : "default" })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((d) => d.edits as TextEdit[]);

// Start loading as soon as this file runs, before React effects
const firstLoad: Promise<TextEdit[] | null> | null = typeof window !== "undefined" ? fetchEdits().catch(() => null) : null;

const store = {
  get: (s: Storage | undefined, k: string) => { try { return s?.getItem(k) ?? null; } catch { return null; } },
  set: (s: Storage | undefined, k: string, v: string | null) => {
    try { if (v === null) s?.removeItem(k); else s?.setItem(k, v); } catch {}
  },
};
const ls = () => (typeof window !== "undefined" ? window.localStorage : undefined);
const ss = () => (typeof window !== "undefined" ? window.sessionStorage : undefined);

/** Keeps the original's leading/trailing spaces around the replacement (JSX relies on them). */
const keepSpaces = (orig: string, rep: string) =>
  (orig.match(/^[\s ]*/)?.[0] ?? "") + rep.trim() + (orig.match(/[\s ]*$/)?.[0] ?? "");

type Rule = { nth: Map<number, string>; pageAll?: string; globalAll?: string };

const eligible = (n: Text) => !!n.nodeValue?.trim() && !n.parentElement?.closest(SKIP);

/**
 * Swaps texts on the live page and keeps them swapped while React re-renders.
 * When an edit targets one occurrence of a repeated text ("the 2nd «Daugiau»"), the whole page is
 * rescanned in page order on every change, so the right one is counted.
 */
class TextSwapper {
  private rules = new Map<string, Rule>();
  private hasNth = false;
  private originals = new WeakMap<Text, string>();
  private written = new WeakMap<Text, string>();
  private observer: MutationObserver;

  constructor() {
    this.observer = new MutationObserver((muts) => {
      if (!this.rules.size) return;
      if (this.hasNth) { this.scan(); return; }
      for (const m of muts) {
        if (m.type === "characterData") this.apply(m.target as Text, 0);
        else m.addedNodes.forEach((n) => this.walk(n, (t) => this.apply(t, 0)));
      }
    });
    this.observer.observe(document.body, { subtree: true, childList: true, characterData: true });
  }

  disconnect() { this.observer.disconnect(); }

  /** Rules for this page. Priority: this exact occurrence > every occurrence on this page > every page. */
  setEdits(edits: TextEdit[], path: string) {
    const p = normalizePath(path);
    this.rules.clear();
    this.hasNth = false;
    if (!NO_EDIT_PATHS.some((re) => re.test(p))) {
      const rule = (o: string) => {
        if (!this.rules.has(o)) this.rules.set(o, { nth: new Map() });
        return this.rules.get(o)!;
      };
      for (const e of edits) {
        if (e.path === ALL_PAGES) rule(e.original).globalAll = e.text;
        else if (e.path === p && e.occurrence > 0) { rule(e.original).nth.set(e.occurrence, e.text); this.hasNth = true; }
        else if (e.path === p) rule(e.original).pageAll = e.text;
      }
    }
    this.scan();
  }

  /** The text as the page's code wrote it (before our replacement). */
  originalOf(node: Text) {
    const cur = node.nodeValue ?? "";
    if (this.written.get(node) !== cur) this.originals.set(node, cur);
    return this.originals.get(node) ?? cur;
  }

  /** Which occurrence of its text this node is on the page (1-based), and how many there are. */
  occurrenceOf(node: Text) {
    const key = normalizeText(this.originalOf(node));
    let index = 0, total = 0;
    this.walk(document.body, (t) => {
      if (normalizeText(this.originalOf(t)) !== key) return;
      total++;
      if (t === node) index = total;
    });
    return { index: index || 1, total: Math.max(total, 1) };
  }

  /** Re-applies every rule to the whole page, counting occurrences in page order. */
  private scan() {
    const counts = new Map<string, number>();
    this.walk(document.body, (t) => {
      const key = normalizeText(this.originalOf(t));
      const n = (counts.get(key) ?? 0) + 1;
      counts.set(key, n);
      this.apply(t, n);
    });
  }

  private walk(root: Node, fn: (t: Text) => void) {
    if (root.nodeType === Node.TEXT_NODE) { if (eligible(root as Text)) fn(root as Text); return; }
    if (root.nodeType !== Node.ELEMENT_NODE) return;
    const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = it.nextNode(); n; n = it.nextNode()) if (eligible(n as Text)) fn(n as Text);
  }

  /** Shows the right text in `node`; `nth` = its occurrence number (0 = unknown, only "all" rules apply). */
  private apply(node: Text, nth: number) {
    if (!eligible(node)) return;
    const cur = node.nodeValue ?? "";
    const orig = this.originalOf(node);
    const r = this.rules.get(normalizeText(orig));
    const rep = r ? (r.nth.get(nth) ?? r.pageAll ?? r.globalAll) : undefined;
    const want = rep === undefined ? orig : keepSpaces(orig, rep);
    if (want !== cur) {
      this.written.set(node, want);
      node.nodeValue = want;
    }
  }
}

/** Finds the text node under the pointer (only if the pointer is really over its letters). */
function textNodeAt(x: number, y: number): Text | null {
  const d = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  const hit = d.caretPositionFromPoint?.(x, y)?.offsetNode ?? d.caretRangeFromPoint?.(x, y)?.startContainer ?? null;
  const ok = (n: Node | null | undefined): n is Text =>
    !!n && n.nodeType === Node.TEXT_NODE && !!n.nodeValue?.trim() && !n.parentElement?.closest(SKIP);
  const over = (n: Text) => {
    const r = document.createRange();
    r.selectNodeContents(n);
    return Array.from(r.getClientRects()).some((b) => x >= b.left - 2 && x <= b.right + 2 && y >= b.top - 2 && y <= b.bottom + 2);
  };
  if (ok(hit) && over(hit)) return hit;
  // Fallback: a text directly inside the element under the pointer
  const el = document.elementFromPoint(x, y);
  const direct = el ? Array.from(el.childNodes).filter(ok) : [];
  return direct.find(over) ?? (direct.length === 1 ? direct[0] : null);
}

type Scope = "one" | "page" | "all";
type Dialog = { original: string; index: number; total: number; value: string; scope: Scope; existing: TextEdit | null };

/** Mounted once in the root layout. Renders nothing unless edit mode is on. */
export default function LiveTextEdits() {
  const pathname = usePathname() || "/";
  const path = normalizePath(pathname);
  const swapper = useRef<TextSwapper | null>(null);
  const [edits, setEdits] = useState<TextEdit[]>(() => {
    try { return JSON.parse(store.get(ls(), CACHE_KEY) || "[]"); } catch { return []; }
  });
  const [editMode, setEditMode] = useState(false);
  const [active, setActive] = useState(true); // false = clicks work normally (open modals, follow links)
  const [secret, setSecret] = useState("");
  const [needLogin, setNeedLogin] = useState(false);
  const [boxes, setBoxes] = useState<DOMRect[]>([]);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const isAdminPage = NO_EDIT_PATHS.some((re) => re.test(path));

  const remember = useCallback((list: TextEdit[]) => {
    setEdits(list);
    store.set(ls(), CACHE_KEY, JSON.stringify(list));
  }, []);

  // Swapper lives for the whole visit
  useEffect(() => {
    swapper.current = new TextSwapper();
    firstLoad?.then((list) => { if (list) remember(list); }); // null = request failed: keep the cached copy
    return () => swapper.current?.disconnect();
  }, [remember]);

  // Re-apply on new edits or page change (client-side navigation)
  useEffect(() => { swapper.current?.setEdits(edits, path); }, [edits, path]);

  // Turn edit mode on from ?redaguoti=1, keep it on in this tab until "Išeiti"
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("redaguoti")) {
      store.set(ss(), MODE_KEY, "1");
      url.searchParams.delete("redaguoti");
      window.history.replaceState(window.history.state, "", url.toString());
    }
    if (store.get(ss(), MODE_KEY) !== "1") return;
    setEditMode(true);
    const s = store.get(ss(), SECRET_KEY) || "";
    setSecret(s);
    setNeedLogin(!s);
    fetchEdits(true).then(remember).catch(() => {});
  }, [pathname, remember]);

  const showEditor = editMode && !isAdminPage;
  const intercept = showEditor && active && !needLogin && !dialog;

  // Hover outline + click to edit
  useEffect(() => {
    if (!intercept) { setBoxes([]); return; }
    const inUi = (t: EventTarget | null) => t instanceof Element && !!t.closest(`[${UI_ATTR}]`);
    const move = (e: MouseEvent) => {
      if (inUi(e.target)) { setBoxes([]); return; }
      const n = textNodeAt(e.clientX, e.clientY);
      if (!n) { setBoxes([]); return; }
      const r = document.createRange();
      r.selectNodeContents(n);
      setBoxes(Array.from(r.getClientRects()).filter((b) => b.width > 1));
    };
    const click = (e: MouseEvent) => {
      if (inUi(e.target)) return;
      const n = textNodeAt(e.clientX, e.clientY);
      if (!n || !swapper.current) return;
      e.preventDefault();
      e.stopPropagation();
      const original = normalizeText(swapper.current.originalOf(n));
      const { index, total } = swapper.current.occurrenceOf(n);
      const same = (x: TextEdit) => x.original === original;
      const one = edits.find((x) => same(x) && x.path === path && x.occurrence === index);
      const pageAll = edits.find((x) => same(x) && x.path === path && x.occurrence === 0);
      const global = edits.find((x) => same(x) && x.path === ALL_PAGES);
      const existing = one ?? pageAll ?? global ?? null;
      const scope: Scope = !existing || existing === one ? "one" : existing === pageAll ? "page" : "all";
      setError("");
      setBoxes([]);
      setDialog({ original, index, total, value: existing?.text ?? original, scope, existing });
    };
    window.addEventListener("mousemove", move, true);
    window.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("mousemove", move, true);
      window.removeEventListener("click", click, true);
    };
  }, [intercept, edits, path]);

  const api = async (method: "POST" | "DELETE", body: unknown) => {
    const res = await fetch("/api/text-edits", {
      method,
      headers: { "Content-Type": "application/json", "x-admin-secret": secret },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) { setNeedLogin(true); store.set(ss(), SECRET_KEY, null); }
    if (!res.ok) throw new Error(data.error || "Klaida");
    return data.edits as TextEdit[];
  };

  const run = async (fn: () => Promise<TextEdit[] | undefined>) => {
    setBusy(true);
    setError("");
    try {
      const list = await fn();
      if (list) remember(list);
      setDialog(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const save = () => run(async () => {
    if (!dialog) return;
    const { original, existing } = dialog;
    const target = dialog.scope === "all" ? { path: ALL_PAGES, occurrence: 0 }
      : { path, occurrence: dialog.scope === "one" ? dialog.index : 0 };
    let list: TextEdit[] | undefined;
    // Changing what the edit covers: drop the old one first
    if (existing && (existing.path !== target.path || existing.occurrence !== target.occurrence)) {
      list = await api("DELETE", { path: existing.path, original, occurrence: existing.occurrence });
    }
    const unchanged = normalizeText(dialog.value) === original || !dialog.value.trim();
    if (unchanged) {
      const stillThere = (list ?? edits).find((x) => x.path === target.path && x.original === original && x.occurrence === target.occurrence);
      return stillThere ? api("DELETE", { ...target, original }) : list;
    }
    return api("POST", { ...target, original, text: dialog.value });
  });

  const resetToOriginal = () => run(async () => {
    if (!dialog?.existing) return;
    return api("DELETE", { path: dialog.existing.path, original: dialog.original, occurrence: dialog.existing.occurrence });
  });

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/site-texts", { headers: { "x-admin-secret": secret } });
    if (res.ok) { store.set(ss(), SECRET_KEY, secret); setNeedLogin(false); }
    else setError("Neteisingas slaptažodis");
  };

  const exit = () => {
    store.set(ss(), MODE_KEY, null);
    setEditMode(false);
    setDialog(null);
  };

  if (!showEditor) return null;

  const changedHere = edits.filter((x) => x.path === path).length;

  return (
    <div {...{ [UI_ATTR]: "" }} className="font-sans text-slate-900">
      {boxes.map((b, i) => (
        <div key={i} className="fixed z-[190] pointer-events-none rounded border-2 border-blue-500 bg-blue-500/10"
          style={{ left: b.left - 3, top: b.top - 2, width: b.width + 6, height: b.height + 4 }} />
      ))}

      {/* Toolbar */}
      <div className="fixed z-[200] bottom-3 left-1/2 -translate-x-1/2 w-[calc(100%-1.5rem)] max-w-2xl rounded-2xl bg-slate-900 text-white shadow-2xl px-4 py-3 text-sm">
        {needLogin ? (
          <form onSubmit={login} className="flex flex-wrap items-center gap-2">
            <Pencil size={16} className="shrink-0" />
            <span className="font-semibold">Redagavimo režimas</span>
            <input type="password" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="Administratoriaus slaptažodis"
              className="flex-1 min-w-40 rounded-lg px-2 py-1 text-slate-900" autoFocus />
            <button className="rounded-lg bg-blue-500 px-3 py-1 font-semibold">Prisijungti</button>
            <button type="button" onClick={exit} className="rounded-lg px-2 py-1 text-slate-300 hover:text-white">Išeiti</button>
            {error && <p className="w-full text-red-300">{error}</p>}
          </form>
        ) : (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Pencil size={16} className="shrink-0" />
            <p className="flex-1 min-w-48">
              {active
                ? <><b>Spustelėkite ant teksto</b>, kurį norite pakeisti.</>
                : <>Redagavimas pristabdytas – galite spausti mygtukus ir nuorodas.</>}
              {changedHere > 0 && <span className="text-slate-400"> Šiame puslapyje pakeista: {changedHere}</span>}
            </p>
            <button onClick={() => setActive(!active)}
              className={`flex items-center gap-1 rounded-lg px-3 py-1 font-semibold ${active ? "bg-white/10 hover:bg-white/20" : "bg-blue-500"}`}
              title="Kai pristabdyta, galite atidaryti langus, pereiti į kitą puslapį ir pan.">
              <Power size={14} /> {active ? "Pristabdyti" : "Tęsti redagavimą"}
            </button>
            <a href="/admin_texts?skiltis=visi" className="rounded-lg px-2 py-1 text-slate-300 hover:text-white">Visi pakeitimai</a>
            <button onClick={exit} className="rounded-lg px-2 py-1 text-slate-300 hover:text-white">Išeiti</button>
          </div>
        )}
      </div>

      {/* Edit dialog */}
      {dialog && (
        <div className="fixed inset-0 z-[210] bg-black/40 flex items-end sm:items-center justify-center p-3" onClick={() => !busy && setDialog(null)}>
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-lg">Pakeisti tekstą</h2>
              <button onClick={() => setDialog(null)} className="p-1 text-slate-400 hover:text-slate-800" aria-label="Uždaryti"><X size={20} /></button>
            </div>
            {dialog.existing && (
              <div className="text-xs text-slate-500">
                <p className="font-semibold">Originalus tekstas:</p>
                <p className="mt-0.5 line-clamp-4">{dialog.original}</p>
              </div>
            )}
            <textarea value={dialog.value} onChange={(e) => setDialog({ ...dialog, value: e.target.value })} autoFocus
              rows={Math.min(10, Math.max(3, Math.ceil(dialog.value.length / 55)))}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400 resize-y"
              onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save(); }} />
            <fieldset className="text-sm space-y-1">
              <label className="flex items-center gap-2">
                <input type="radio" checked={dialog.scope === "one"} onChange={() => setDialog({ ...dialog, scope: "one" })} />
                Tik šį tekstą
                {dialog.total > 1 && <span className="text-slate-400">({dialog.index}-as iš {dialog.total} vienodų šiame puslapyje)</span>}
              </label>
              {dialog.total > 1 && (
                <label className="flex items-center gap-2">
                  <input type="radio" checked={dialog.scope === "page"} onChange={() => setDialog({ ...dialog, scope: "page" })} />
                  Visus {dialog.total} vienodus tekstus šiame puslapyje
                </label>
              )}
              <label className="flex items-center gap-2">
                <input type="radio" checked={dialog.scope === "all"} onChange={() => setDialog({ ...dialog, scope: "all" })} />
                Visuose puslapiuose, kur yra šis tekstas <span className="text-slate-400">(pvz. apačios juosta)</span>
              </label>
            </fieldset>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2">
              {dialog.existing ? (
                <button onClick={resetToOriginal} disabled={busy} className="flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900 disabled:opacity-40">
                  <RotateCcw size={14} /> Grąžinti originalą
                </button>
              ) : <span />}
              <div className="flex gap-2">
                <button onClick={() => setDialog(null)} disabled={busy} className="px-4 py-2 rounded-lg border text-sm font-semibold">Atšaukti</button>
                <button onClick={save} disabled={busy} className="px-5 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold flex items-center gap-1 disabled:opacity-50">
                  <Check size={16} /> {busy ? "Saugoma…" : "Išsaugoti"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
