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

/** Swaps texts on the live page and keeps them swapped while React re-renders. */
class TextSwapper {
  private map = new Map<string, string>();
  private originals = new WeakMap<Text, string>();
  private written = new WeakMap<Text, string>();
  private observer: MutationObserver;

  constructor() {
    this.observer = new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === "characterData") this.process(m.target as Text);
        else m.addedNodes.forEach((n) => this.walk(n));
      }
    });
    this.observer.observe(document.body, { subtree: true, childList: true, characterData: true });
  }

  disconnect() { this.observer.disconnect(); }

  /** Edits for this page: "every page" edits first, then this page's own edits win. */
  setEdits(edits: TextEdit[], path: string) {
    const p = normalizePath(path);
    this.map.clear();
    if (!NO_EDIT_PATHS.some((re) => re.test(p))) {
      for (const e of edits) if (e.path === ALL_PAGES) this.map.set(e.original, e.text);
      for (const e of edits) if (e.path === p) this.map.set(e.original, e.text);
    }
    this.walk(document.body);
  }

  /** The text as the page's code wrote it (before our replacement). */
  originalOf(node: Text) {
    const cur = node.nodeValue ?? "";
    if (this.written.get(node) !== cur) this.originals.set(node, cur);
    return this.originals.get(node) ?? cur;
  }

  private walk(root: Node) {
    if (root.nodeType === Node.TEXT_NODE) { this.process(root as Text); return; }
    if (root.nodeType !== Node.ELEMENT_NODE) return;
    const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = it.nextNode(); n; n = it.nextNode()) this.process(n as Text);
  }

  private process(node: Text) {
    const cur = node.nodeValue ?? "";
    if (!cur.trim() || node.parentElement?.closest(SKIP)) return;
    const orig = this.originalOf(node);
    const rep = this.map.get(normalizeText(orig));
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

type Dialog = { node: Text; original: string; value: string; scope: "page" | "all"; existing: TextEdit | null };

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
      const own = edits.find((x) => x.path === path && x.original === original) ?? null;
      const global = edits.find((x) => x.path === ALL_PAGES && x.original === original) ?? null;
      const existing = own ?? global;
      setError("");
      setBoxes([]);
      setDialog({ node: n, original, value: existing?.text ?? original, scope: existing?.path === ALL_PAGES ? "all" : "page", existing });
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
    const target = dialog.scope === "all" ? ALL_PAGES : path;
    let list: TextEdit[] | undefined;
    // Moving the edit to another scope: drop the old one first
    if (dialog.existing && dialog.existing.path !== target) {
      list = await api("DELETE", { path: dialog.existing.path, original: dialog.original });
    }
    const unchanged = normalizeText(dialog.value) === dialog.original || !dialog.value.trim();
    if (unchanged) {
      const stillThere = (list ?? edits).find((x) => x.path === target && x.original === dialog.original);
      return stillThere ? api("DELETE", { path: target, original: dialog.original }) : list;
    }
    return api("POST", { path: target, original: dialog.original, text: dialog.value });
  });

  const resetToOriginal = () => run(async () => {
    if (!dialog?.existing) return;
    return api("DELETE", { path: dialog.existing.path, original: dialog.original });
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
                <input type="radio" checked={dialog.scope === "page"} onChange={() => setDialog({ ...dialog, scope: "page" })} />
                Tik šiame puslapyje <span className="text-slate-400">({path})</span>
              </label>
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
