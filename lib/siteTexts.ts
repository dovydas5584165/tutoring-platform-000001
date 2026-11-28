/**
 * Every home-page text that can be edited at /admin_texts, with its built-in default.
 * Edited values are stored in the Supabase `site_texts` table (see supabase/site_texts.sql);
 * anything not edited there falls back to the default below.
 *
 * To make another text editable: add a field here, then read it in the page with `s(key)` / `list(key)`.
 */

export type ItemField = { name: string; label: string; long?: boolean };
export type ListItem = Record<string, string>;

export type TextField =
  | { key: string; label: string; kind: "text" | "textarea"; default: string; help?: string }
  | { key: string; label: string; kind: "list"; item: ItemField[]; default: ListItem[]; help?: string };

export type TextSection = { id: string; title: string; fields: TextField[] };

export type TextValue = string | ListItem[];
export type TextValues = Record<string, TextValue>;

const NBSP = " ";

export const TEXT_SECTIONS: TextSection[] = [
  {
    id: "hero",
    title: "Viršus (pagrindinis blokas)",
    fields: [
      { key: "hero.title", label: "Pagrindinė antraštė", kind: "textarea", default: `Individualios pamokos nuotoliu${NBSP}– 25${NBSP}€ už 45${NBSP}min.` },
      { key: "hero.text", label: "Tekstas po antrašte", kind: "textarea", default: "Matematika, fizika, chemija, biologija, IT ir anglų k. 1–12 klasių mokiniams. Pažymėkite patogius laikus, o mokytojas susisieks pats." },
      { key: "hero.bullets", label: "Punktai su varnele", kind: "list", item: [{ name: "text", label: "Tekstas" }], default: [{ text: "Google Meet" }, { text: "1–12 klasės" }, { text: "NMPP, PUPP ir VBE" }] },
      { key: "hero.howLink", label: "Nuoroda „Kaip tai veikia?“", kind: "text", default: "Kaip tai veikia?" },
      { key: "hero.pickerTitle", label: "Dalykų lentelės antraštė", kind: "text", default: "Ką norite mokytis?" },
      { key: "hero.price", label: "Kaina prie dalykų lentelės", kind: "text", default: "25 € / 45 min." },
    ],
  },
  {
    id: "featured",
    title: "Grupinės pamokos ir karjeros testas",
    fields: [
      { key: "featured.group.title", label: "Grupinės pamokos – pavadinimas", kind: "text", default: "Grupinės pamokos", help: "Rodomas ir viršutiniame meniu." },
      { key: "featured.group.text", label: "Grupinės pamokos – aprašymas", kind: "text", default: "Mokykitės kartu su kitais – užsiregistruokite į grupę." },
      { key: "featured.career.title", label: "Karjeros testas – pavadinimas", kind: "text", default: "Karjeros testas", help: "Rodomas ir viršutiniame meniu." },
      { key: "featured.career.text", label: "Karjeros testas – aprašymas", kind: "text", default: "Sužinokite, kurie egzaminai ir studijos jums tinka." },
    ],
  },
  {
    id: "steps",
    title: "Kaip tai veikia",
    fields: [
      { key: "steps.title", label: "Antraštė", kind: "text", default: "Pamoką užsisakysite per 3 žingsnius" },
      {
        key: "steps.items", label: "Žingsniai", kind: "list",
        item: [{ name: "title", label: "Pavadinimas" }, { name: "text", label: "Aprašymas", long: true }],
        default: [
          { title: "Pasirinkite dalyką", text: "Paspauskite norimą pamoką puslapio viršuje." },
          { title: "Pažymėkite bent 5 laikus", text: "Kalendoriuje pažymėkite, kada mokiniui patogu mokytis." },
          { title: "Mokytojas susisiekia", text: "Mokytojas pasirenka laiką ir atsiunčia pamokos nuorodą el. paštu." },
        ],
      },
    ],
  },
  {
    id: "teachers",
    title: "Mokytojai",
    fields: [
      { key: "teachers.title", label: "Antraštė", kind: "text", default: "Pamokas veda patyrę mokytojai" },
      { key: "teachers.text", label: "Tekstas po antrašte", kind: "textarea", default: "Tiksliukai.lt – edukacinis projektas, kuriuo siekiame, kad kiekvienas mokinys Lietuvoje galėtų mokytis iš gerų mokytojų, nesvarbu, kur gyvena." },
      { key: "teachers.stat1.number", label: "1 skaičius", kind: "text", default: "1000+" },
      { key: "teachers.stat1.label", label: "1 skaičiaus aprašymas", kind: "text", default: "pravestų pamokų" },
      { key: "teachers.stat2.number", label: "2 skaičius", kind: "text", default: "100+" },
      { key: "teachers.stat2.label", label: "2 skaičiaus aprašymas", kind: "text", default: "laimingų šeimų" },
      { key: "teachers.stat3.label", label: "3 skaičiaus aprašymas", kind: "text", default: "mokytojai", help: "Skaičius skaičiuojamas automatiškai pagal rodomas mokytojų korteles." },
      { key: "teachers.experience", label: "Žodis prieš patirtį kortelėje", kind: "text", default: "Patirtis:" },
      { key: "teachers.swipe", label: "Užuomina telefone", kind: "text", default: "← Braukite, kad pamatytumėte daugiau →" },
    ],
  },
  {
    id: "reviews",
    title: "Atsiliepimai",
    fields: [
      { key: "reviews.title", label: "Antraštė", kind: "text", default: "Ką rašo tėvai ir mokiniai" },
      { key: "reviews.text", label: "Tekstas po antrašte", kind: "text", default: "Tikros žinutės, kurias gavome po pamokų." },
      { key: "reviews.instagram", label: "Nuoroda į Instagram", kind: "text", default: "Daugiau atsiliepimų mūsų Instagram" },
    ],
  },
  {
    id: "faq",
    title: "DUK (dažni klausimai)",
    fields: [
      { key: "faq.title", label: "Antraštė", kind: "text", default: "Kaina, pamokos ir atsiskaitymas" },
      {
        key: "faq.items", label: "Klausimai ir atsakymai", kind: "list",
        item: [{ name: "q", label: "Klausimas" }, { name: "a", label: "Atsakymas", long: true }],
        default: [
          { q: "Kiek kainuoja pamoka?", a: "Viena individuali pamoka trunka 45 minutes ir kainuoja 25 €." },
          { q: "Kaip užsisakyti pamoką?", a: "Pasirinkite dalyką ir kalendoriuje pažymėkite bent 5 jums tinkamus laikus. Mokytojas pasirinks vieną iš jų ir el. paštu atsiųs savo kontaktus." },
          { q: "Kaip vyksta pamokos?", a: "Nuotoliu per Google Meet. Pamokos nuorodą mokytojas atsiųs el. paštu." },
          { q: "Kokių klasių mokiniams?", a: "1–12 klasių mokiniams, taip pat ruošiantis NMPP, PUPP ir VBE." },
          { q: "Ar yra grupinių pamokų?", a: "Taip. Puslapyje „Grupinės pamokos“ galite užsiregistruoti į jus dominančią grupę." },
          { q: "Kaip atsiskaityti?", a: "Bankiniu pavedimu. Rekvizitus rasite skiltyje „Pastoviems klientams“ šio puslapio apačioje." },
          { q: "Kas, jei mokytojas negali pravesti pamokos?", a: "Mokytojas praneš el. paštu ir pasiūlys naujų laikų. Jei tinkamo laiko nerasite, pamoką perduosime kitam mokytojui." },
          { q: "Kas, jei vėluosiu?", a: "Mokytojas palauks iki 10 minučių. Jei vėlavimas ilgesnis, pamoka atšaukiama, o pinigai negrąžinami." },
        ],
      },
    ],
  },
  {
    id: "cta",
    title: "Kvietimas užsisakyti (mėlynas blokas apačioje)",
    fields: [
      { key: "cta.title", label: "Antraštė", kind: "text", default: "Pirmoji užklausa nemokama ir neįpareigoja" },
      { key: "cta.text", label: "Tekstas", kind: "text", default: "Pasirinkite dalyką ir pažymėkite patogius laikus." },
      { key: "cta.button", label: "Mygtukas", kind: "text", default: "Pasirinkti pamoką" },
    ],
  },
  {
    id: "games",
    title: "Žaidimai",
    fields: [
      { key: "games.title", label: "Antraštė", kind: "text", default: "Žaidimai" },
      { key: "games.stock.title", label: "Akcijų biržos žaidimas – pavadinimas", kind: "text", default: "Akcijų biržos žaidimas" },
      { key: "games.stock.text", label: "Akcijų biržos žaidimas – aprašymas", kind: "text", default: "Sudėtinės palūkanos žaidžiant" },
      { key: "games.race.title", label: "Night Run – pavadinimas", kind: "text", default: "Night Run" },
      { key: "games.race.text", label: "Night Run – aprašymas", kind: "text", default: "Lenktynių žaidimas" },
    ],
  },
  {
    id: "bank",
    title: "Pastoviems klientams (banko rekvizitai)",
    fields: [
      { key: "bank.title", label: "Antraštė", kind: "text", default: "Pastoviems klientams" },
      { key: "bank.text", label: "Tekstas", kind: "textarea", default: "Jei turite pastovius pamokų laikus, galite iš anksto pervesti už susitartą pamokų skaičių (25 € už pamoką)." },
      { key: "bank.recipient", label: "Gavėjas", kind: "text", default: "Dovydas Žilinskas" },
      { key: "bank.iban", label: "IBAN", kind: "text", default: "LT077300010164121505", help: "Patikrinkite du kartus – klientai pervedinės pinigus į šią sąskaitą." },
      { key: "bank.name", label: "Bankas", kind: "text", default: "Swedbank" },
    ],
  },
];

export const TEXT_FIELDS: Record<string, TextField> = Object.fromEntries(
  TEXT_SECTIONS.flatMap((s) => s.fields).map((f) => [f.key, f])
);

export const DEFAULT_TEXTS: TextValues = Object.fromEntries(
  Object.values(TEXT_FIELDS).map((f) => [f.key, f.default])
);

/** Defaults with the valid stored overrides applied on top. */
export function mergeTexts(overrides: Record<string, unknown> | null | undefined): TextValues {
  const out: TextValues = { ...DEFAULT_TEXTS };
  for (const [key, raw] of Object.entries(overrides ?? {})) {
    const v = cleanValue(key, raw);
    if (v !== null) out[key] = v;
  }
  return out;
}

const MAX_TEXT = 5000;
const MAX_ITEMS = 50;

/** Returns the value shaped as the field expects, or null if the key is unknown or the value is invalid. */
export function cleanValue(key: string, raw: unknown): TextValue | null {
  const field = TEXT_FIELDS[key];
  if (!field) return null;
  if (field.kind !== "list") return typeof raw === "string" ? raw.slice(0, MAX_TEXT) : null;
  if (!Array.isArray(raw)) return null;
  return raw.slice(0, MAX_ITEMS).filter((x) => x && typeof x === "object").map((x) =>
    Object.fromEntries(field.item.map(({ name }) => {
      const v = (x as Record<string, unknown>)[name];
      return [name, typeof v === "string" ? v.slice(0, MAX_TEXT) : ""];
    }))
  );
}

/** Small accessors for pages: `const { s, list } = textGetters(texts)`. */
export function textGetters(texts: TextValues) {
  return {
    s: (key: string) => {
      const v = texts[key] ?? DEFAULT_TEXTS[key];
      return typeof v === "string" ? v : "";
    },
    list: (key: string) => {
      const v = texts[key] ?? DEFAULT_TEXTS[key];
      return Array.isArray(v) ? v : [];
    },
  };
}
