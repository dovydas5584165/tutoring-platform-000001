"use client";

/**
 * "Visi puslapiai" tab of /admin_texts: open any page in edit mode, and review / change / remove
 * the text changes made there (components/LiveTextEdits.tsx applies them).
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, Pencil, RotateCcw } from "lucide-react";
import { ALL_PAGES, EDITABLE_PAGES, normalizePath, type TextEdit } from "@/lib/textEdits";

const MODE_KEY = "text_edit_mode";

/** Opens a page with edit mode on (same tab, so the stored admin password comes along). */
function openInEditMode(path: string) {
  try { sessionStorage.setItem(MODE_KEY, "1"); } catch {}
  window.location.href = `${path}${path.includes("?") ? "&" : "?"}redaguoti=1`;
}

export default function AllPagesEdits({ secret }: { secret: string }) {
  const [edits, setEdits] = useState<TextEdit[] | null>(null);
  const [error, setError] = useState("");
  const [other, setOther] = useState("");

  const call = useCallback(async (method: string, body?: unknown) => {
    const res = await fetch(`/api/text-edits${method === "GET" ? "?fresh=1" : ""}`, {
      method,
      headers: { "Content-Type": "application/json", "x-admin-secret": secret },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Klaida");
    setEdits(data.edits);
  }, [secret]);

  const run = async (fn: () => Promise<void>) => {
    setError("");
    try { await fn(); } catch (e) { setError((e as Error).message); }
  };

  useEffect(() => { run(() => call("GET")); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [call]);

  const byPage = useMemo(() => {
    const groups = new Map<string, TextEdit[]>();
    for (const e of edits ?? []) groups.set(e.path, [...(groups.get(e.path) ?? []), e]);
    return [...groups.entries()].sort(([a], [b]) => (a === ALL_PAGES ? -1 : b === ALL_PAGES ? 1 : a.localeCompare(b)));
  }, [edits]);

  const pageLabel = (p: string) =>
    p === ALL_PAGES ? "Visuose puslapiuose" : `${EDITABLE_PAGES.find((x) => x.path === p)?.label ?? "Puslapis"} (${p})`;

  return (
    <div className="space-y-6">
      <section className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 md:p-6 space-y-4">
        <div>
          <h2 className="font-bold text-lg">Redaguoti bet kurį puslapį</h2>
          <p className="text-sm text-slate-500 mt-1">
            Pasirinkite puslapį – jis atsidarys redagavimo režimu. Spustelėkite ant bet kurio teksto, pakeiskite jį ir išsaugokite.
            Norėdami atidaryti langą (pvz. apmokėjimo) ar pereiti į kitą puslapį, apačioje spauskite „Pristabdyti“.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 gap-2">
          {EDITABLE_PAGES.map((p) => (
            <button key={p.path} onClick={() => openInEditMode(p.path)}
              className="group flex items-center justify-between gap-2 text-left rounded-xl border border-slate-200 px-3 py-2.5 hover:border-blue-400 hover:bg-blue-50/40">
              <span className="min-w-0">
                <span className="block font-semibold text-sm truncate">{p.label}</span>
                <span className="block text-xs text-slate-400 truncate">{p.path}</span>
              </span>
              <Pencil size={15} className="shrink-0 text-slate-400 group-hover:text-blue-600" />
            </button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); if (other.trim()) openInEditMode(normalizePath("/" + other.trim().replace(/^https?:\/\/[^/]+/, "").replace(/^\/+/, ""))); }}
          className="flex gap-2">
          <input value={other} onChange={(e) => setOther(e.target.value)} placeholder="Kitas puslapis, pvz. /schedule/fizika"
            className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-sm" />
          <button className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold flex items-center gap-1">
            Atidaryti <ArrowRight size={15} />
          </button>
        </form>
      </section>

      {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}

      <section className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 md:p-6 space-y-5">
        <h2 className="font-bold text-lg">Atlikti pakeitimai</h2>
        {edits === null && !error && <p className="text-sm text-slate-500">Kraunama…</p>}
        {edits?.length === 0 && <p className="text-sm text-slate-500">Pakeitimų dar nėra.</p>}
        {byPage.map(([path, list]) => (
          <div key={path} className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-700">{pageLabel(path)}</h3>
              {path !== ALL_PAGES && (
                <button onClick={() => openInEditMode(path)} className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1">
                  <Pencil size={12} /> Redaguoti puslapyje
                </button>
              )}
            </div>
            {list.map((e) => (
              <EditRow key={`${e.original}|${e.occurrence}`} edit={e}
                onSave={(text) => run(() => call("POST", { path: e.path, original: e.original, occurrence: e.occurrence, text }))}
                onRemove={() => run(() => call("DELETE", { path: e.path, original: e.original, occurrence: e.occurrence }))} />
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}

function EditRow({ edit, onSave, onRemove }: { edit: TextEdit; onSave: (text: string) => void; onRemove: () => void }) {
  const [value, setValue] = useState(edit.text);
  useEffect(() => setValue(edit.text), [edit.text]);
  const dirty = value !== edit.text;

  return (
    <div className={`rounded-xl border p-3 space-y-2 ${dirty ? "border-amber-300 bg-amber-50/50" : "border-slate-200"}`}>
      <p className="text-xs text-slate-500"><span className="font-semibold">Buvo:</span> <span className="line-through decoration-slate-300">{edit.original}</span>
        {edit.occurrence > 0 && <span className="ml-1 text-slate-400">(tik {edit.occurrence}-as toks tekstas puslapyje)</span>}
        {edit.occurrence === 0 && edit.path !== ALL_PAGES && <span className="ml-1 text-slate-400">(visi tokie tekstai puslapyje)</span>}</p>
      <textarea value={value} onChange={(e) => setValue(e.target.value)} rows={Math.min(6, Math.max(1, Math.ceil(value.length / 80)))}
        className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 resize-y" />
      <div className="flex justify-end gap-3 text-sm">
        <button onClick={() => { if (confirm("Grąžinti originalų tekstą?")) onRemove(); }} className="flex items-center gap-1 text-slate-500 hover:text-slate-900">
          <RotateCcw size={14} /> Grąžinti originalą
        </button>
        {dirty && (
          <button onClick={() => onSave(value)} className="flex items-center gap-1 px-3 py-1 rounded-lg bg-blue-600 text-white font-semibold">
            <Check size={14} /> Išsaugoti
          </button>
        )}
      </div>
    </div>
  );
}
