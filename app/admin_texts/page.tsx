"use client";

/**
 * Admin page for editing the website texts (password protected, same password as /admin_tutors).
 * Tab "Pradinis puslapis": structured home page texts (fields and defaults in lib/siteTexts.ts).
 * Tab "Visi puslapiai": click-to-edit on any page (see AllPagesEdits.tsx and components/LiveTextEdits.tsx).
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown, ArrowUp, Check, ExternalLink, KeyRound, Plus, RotateCcw, Search, Trash2, Undo2,
} from "lucide-react";
import {
  DEFAULT_TEXTS, TEXT_SECTIONS, mergeTexts,
  type ListItem, type TextField, type TextValue, type TextValues,
} from "@/lib/siteTexts";
import AllPagesEdits from "./AllPagesEdits";

const STORAGE_KEY = "admin_secret"; // shared with /admin_tutors and /admin_access_codes

const same = (a: TextValue | undefined, b: TextValue | undefined) => JSON.stringify(a) === JSON.stringify(b);

/** Asks for the admin password, then shows every editable text grouped by page section. */
export default function TextsAdmin() {
  const [secret, setSecret] = useState("");
  const [loggedIn, setLoggedIn] = useState(false);
  const [saved, setSaved] = useState<TextValues>(DEFAULT_TEXTS);
  const [values, setValues] = useState<TextValues>(DEFAULT_TEXTS);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [tab, setTab] = useState<"home" | "all">("home");

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("skiltis") === "visi") setTab("all");
  }, []);

  const api = useCallback(async (method: string, body?: unknown, key = secret) => {
    const res = await fetch("/api/site-texts", {
      method,
      headers: { "Content-Type": "application/json", "x-admin-secret": key },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Klaida");
    return data;
  }, [secret]);

  const load = useCallback(async (key = secret) => {
    setError("");
    try {
      const { overrides } = await api("GET", undefined, key);
      const merged = mergeTexts(overrides);
      setSaved(merged);
      setValues(merged);
      setLoggedIn(true);
      try { sessionStorage.setItem(STORAGE_KEY, key); } catch {}
    } catch (e) {
      const msg = (e as Error).message;
      if (msg === "Neteisingas slaptažodis") setLoggedIn(false);
      setError(msg);
    }
  }, [api, secret]);

  useEffect(() => {
    let stored = "";
    try { stored = sessionStorage.getItem(STORAGE_KEY) || ""; } catch {}
    if (stored) { setSecret(stored); load(stored); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changedKeys = useMemo(
    () => Object.keys(DEFAULT_TEXTS).filter((k) => !same(values[k], saved[k])),
    [values, saved]
  );
  const dirty = changedKeys.length > 0;

  // Warn before leaving the page with unsaved edits
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = (key: string, v: TextValue) => { setValues((all) => ({ ...all, [key]: v })); setJustSaved(false); };

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      // A text equal to its default is stored as "no edit", so later default changes still apply
      const texts = Object.fromEntries(changedKeys.map((k) => [k, same(values[k], DEFAULT_TEXTS[k]) ? null : values[k]]));
      const { overrides } = await api("PUT", { texts });
      const merged = mergeTexts(overrides);
      setSaved(merged);
      setValues(merged);
      setJustSaved(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const q = query.trim().toLowerCase();
  const matches = (f: TextField) =>
    !q || f.label.toLowerCase().includes(q) || JSON.stringify(values[f.key]).toLowerCase().includes(q);
  const sections = TEXT_SECTIONS
    .map((s) => ({ ...s, fields: s.fields.filter(matches) }))
    .filter((s) => s.fields.length > 0);

  if (!loggedIn) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <form onSubmit={(e) => { e.preventDefault(); load(); }} className="bg-white p-8 rounded-2xl shadow w-full max-w-sm space-y-4">
          <h1 className="text-xl font-bold flex items-center gap-2"><KeyRound size={20} /> Svetainės tekstai</h1>
          <input type="password" value={secret} onChange={(e) => setSecret(e.target.value)}
            placeholder="Administratoriaus slaptažodis" className="w-full border rounded-lg px-3 py-2" autoFocus />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button className="w-full bg-slate-900 text-white rounded-lg py-2 font-semibold">Prisijungti</button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div className={`max-w-6xl mx-auto px-4 md:px-8 pt-6 md:pt-8 pb-32 ${tab === "home" ? "lg:grid lg:gap-8 lg:grid-cols-[14rem_1fr]" : "max-w-4xl"}`}>
        {/* Section menu (desktop) */}
        <aside className={tab === "home" ? "hidden lg:block" : "hidden"}>
          <nav className="sticky top-6 space-y-1 text-sm">
            <p className="font-bold text-slate-900 mb-2">Puslapio dalys</p>
            {TEXT_SECTIONS.map((s) => {
              const n = s.fields.filter((f) => changedKeys.includes(f.key)).length;
              return (
                <a key={s.id} href={`#${s.id}`} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-slate-600 hover:bg-white hover:text-slate-900">
                  <span className="truncate">{s.title}</span>
                  {n > 0 && <span className="shrink-0 w-2 h-2 rounded-full bg-amber-500" title="Neišsaugoti pakeitimai" />}
                </a>
              );
            })}
          </nav>
        </aside>

        <main className="space-y-6 min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold">Svetainės tekstai</h1>
              <p className="text-sm text-slate-500">
                {tab === "home"
                  ? "Pakeiskite tekstą ir paspauskite „Išsaugoti“ – pradinis puslapis atsinaujins iškart."
                  : "Bet kurio puslapio tekstus galite keisti tiesiog spustelėję ant jų."}
              </p>
            </div>
            <a href="/" target="_blank" rel="noopener" className="flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:underline">
              Atidaryti svetainę <ExternalLink size={14} />
            </a>
          </div>

          <div className="flex gap-1 p-1 bg-slate-200/60 rounded-xl w-fit text-sm font-semibold">
            {([["home", "Pradinis puslapis"], ["all", "Visi puslapiai"]] as const).map(([id, label]) => (
              <button key={id} onClick={() => setTab(id)}
                className={`px-4 py-1.5 rounded-lg ${tab === id ? "bg-white shadow-sm text-slate-900" : "text-slate-600 hover:text-slate-900"}`}>
                {label}
              </button>
            ))}
          </div>

          {tab === "all" ? <AllPagesEdits secret={secret} /> : <>
          <label className="flex items-center gap-2 bg-white rounded-xl border px-3 py-2 focus-within:ring-2 focus-within:ring-blue-200">
            <Search size={16} className="text-slate-400" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ieškoti teksto, pvz. „25 €“ arba „Google Meet“"
              className="w-full outline-none text-sm" />
          </label>

          {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}

          {sections.map((s) => (
            <section key={s.id} id={s.id} className="scroll-mt-6 bg-white rounded-2xl shadow-sm border border-slate-100 p-5 md:p-6 space-y-5">
              <h2 className="font-bold text-lg">{s.title}</h2>
              {s.fields.map((f) => (
                <FieldEditor
                  key={f.key}
                  field={f}
                  value={values[f.key]}
                  unsaved={changedKeys.includes(f.key)}
                  onChange={(v) => set(f.key, v)}
                  onUndo={() => set(f.key, saved[f.key])}
                />
              ))}
            </section>
          ))}
          {sections.length === 0 && <p className="text-center text-slate-500 py-8">Nieko nerasta</p>}
          </>}
        </main>
      </div>

      {/* Save bar */}
      {tab === "home" && <div className="fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur border-t border-slate-200">
        <div className="max-w-6xl mx-auto px-4 md:px-8 py-3 flex items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            {dirty
              ? <span className="font-semibold text-amber-700">Neišsaugota pakeitimų: {changedKeys.length}</span>
              : justSaved
                ? <span className="font-semibold text-green-700 flex items-center gap-1"><Check size={16} /> Išsaugota – svetainė atnaujinta</span>
                : "Pakeitimų nėra"}
          </p>
          <div className="flex gap-2">
            <button onClick={() => setValues(saved)} disabled={!dirty || saving}
              className="px-4 py-2 rounded-lg border text-sm font-semibold disabled:opacity-40">
              Atšaukti
            </button>
            <button onClick={save} disabled={!dirty || saving}
              className="px-5 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold disabled:opacity-40">
              {saving ? "Saugoma…" : "Išsaugoti"}
            </button>
          </div>
        </div>
      </div>}
    </div>
  );
}

/** One editable text: input (or list editor), plus undo / reset-to-default buttons. */
function FieldEditor({ field, value, unsaved, onChange, onUndo }: {
  field: TextField;
  value: TextValue;
  unsaved: boolean;
  onChange: (v: TextValue) => void;
  onUndo: () => void;
}) {
  const isDefault = same(value, field.default);
  const input = "w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400";

  return (
    <div className={`rounded-xl -mx-2 px-2 py-1 ${unsaved ? "bg-amber-50/70" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
        <label htmlFor={field.key} className="text-sm font-semibold text-slate-800 flex items-center gap-2">
          {field.label}
          {!isDefault && <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-blue-50 text-blue-700">pakeista</span>}
        </label>
        <div className="flex items-center gap-3 text-xs">
          {unsaved && (
            <button onClick={onUndo} className="flex items-center gap-1 text-slate-500 hover:text-slate-900" title="Grąžinti išsaugotą tekstą">
              <Undo2 size={13} /> Atšaukti
            </button>
          )}
          {!isDefault && (
            <button onClick={() => onChange(field.default)} className="flex items-center gap-1 text-slate-500 hover:text-slate-900" title="Grąžinti pradinį tekstą">
              <RotateCcw size={13} /> Pradinis tekstas
            </button>
          )}
        </div>
      </div>

      {field.kind === "text" && (
        <input id={field.key} value={value as string} onChange={(e) => onChange(e.target.value)} className={input} />
      )}
      {field.kind === "textarea" && (
        <textarea id={field.key} value={value as string} onChange={(e) => onChange(e.target.value)} rows={3} className={`${input} resize-y`} />
      )}
      {field.kind === "list" && (
        <ListEditor field={field} items={value as ListItem[]} onChange={onChange} inputClass={input} />
      )}
      {field.help && <p className="text-xs text-slate-500 mt-1">{field.help}</p>}
    </div>
  );
}

/** Editor for lists like the FAQ: edit, add, remove and reorder rows. */
function ListEditor({ field, items, onChange, inputClass }: {
  field: Extract<TextField, { kind: "list" }>;
  items: ListItem[];
  onChange: (v: ListItem[]) => void;
  inputClass: string;
}) {
  const update = (i: number, name: string, v: string) => onChange(items.map((it, k) => (k === i ? { ...it, [name]: v } : it)));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= items.length) return;
    const list = [...items];
    [list[i], list[j]] = [list[j], list[i]];
    onChange(list);
  };
  const remove = (i: number) => onChange(items.filter((_, k) => k !== i));
  const add = () => onChange([...items, Object.fromEntries(field.item.map(({ name }) => [name, ""]))]);
  const single = field.item.length === 1;

  return (
    <div className="space-y-2">
      {items.map((it, i) => (
        <div key={i} className="flex gap-2 items-start border border-slate-200 rounded-xl p-2 bg-white">
          <div className="flex flex-col pt-0.5">
            <button onClick={() => move(i, -1)} disabled={i === 0} className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-20" title="Aukštyn"><ArrowUp size={14} /></button>
            <button onClick={() => move(i, 1)} disabled={i === items.length - 1} className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-20" title="Žemyn"><ArrowDown size={14} /></button>
          </div>
          <div className="flex-1 min-w-0 space-y-1.5">
            {field.item.map(({ name, label, long }) => (
              <div key={name}>
                {!single && <p className="text-xs text-slate-500 mb-0.5">{label}</p>}
                {long
                  ? <textarea value={it[name] ?? ""} onChange={(e) => update(i, name, e.target.value)} rows={2} className={`${inputClass} resize-y`} aria-label={label} />
                  : <input value={it[name] ?? ""} onChange={(e) => update(i, name, e.target.value)} className={inputClass} aria-label={label} />}
              </div>
            ))}
          </div>
          <button onClick={() => remove(i)} className="p-1.5 text-slate-400 hover:text-red-600" title="Ištrinti"><Trash2 size={15} /></button>
        </div>
      ))}
      <button onClick={add} className="flex items-center gap-1 text-sm font-semibold text-blue-600 hover:underline">
        <Plus size={15} /> Pridėti
      </button>
    </div>
  );
}
