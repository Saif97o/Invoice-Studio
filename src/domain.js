/**
 * Invoice Studio — persistence, exact decimal arithmetic and record validation.
 * Designed & Developed by Saif S. Seead.
 * Storage key and backup envelope deliberately remain compatible with V1.
 */
export const KEY = "invoice-studio-v1";
export const defaults = Object.freeze({
  name: "Your Store",
  logo: "",
  services: "",
  phone: "",
  email: "",
  address: "",
  color: "#137b77",
  currency: "IQD",
  language: "en",
  prefix: "INV-",
  start: 1,
  theme: "classic",
  footer: "Thank you for your business!",
});
export const clone = (o) => JSON.parse(JSON.stringify(o));
export const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const day = (date = new Date()) => {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Baghdad",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  return ["year", "month", "day"]
    .map((k) => p.find((x) => x.type === k).value)
    .join("-");
};
export const number = (n) =>
  Number.isFinite(Number(n)) ? Math.max(0, Number(n)) : 0;
export const cents = (n) => Math.round((n + Number.EPSILON) * 100);
/** @returns {[bigint,number]} */
const decimalParts = (value) => {
  const s = String(number(value)).toLowerCase();
  const [base, e = "0"] = s.split("e");
  const [whole, frac = ""] = base.split(".");
  return [BigInt(whole + frac), frac.length - Number(e)];
};
// Round nonnegative products once, to the smallest displayed unit. Avoid binary-float errors.
export function lineCents(r) {
  const [q, qs] = decimalParts(r.qty),
    [p, ps] = decimalParts(r.price);
  const scale = qs + ps - 2;
  const raw = q * p;
  if (scale <= 0) return Number(raw * 10n ** BigInt(-scale));
  const div = 10n ** BigInt(scale);
  return Number((raw + div / 2n) / div);
}
export const line = (r) => lineCents(r) / 100;
export const totalCents = (d) =>
  d.rows.reduce((sum, r) => sum + lineCents(r), 0);
export const total = (d) => totalCents(d) / 100;
const formatters = {
  IQD: new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }),
  USD: new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }),
  EUR: new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }),
};
export const fmt = (n, cur) => (formatters[cur] || formatters.IQD).format(n);
export const money = (n, cur) => fmt(n, cur) + " " + cur;
export const isLogo = (s) =>
  typeof s === "string" &&
  /^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(s);
export function settingsValid(s) {
  return !!(
    s &&
    typeof s === "object" &&
    Object.keys(defaults).every((k) =>
      k === "start" ? Number.isInteger(Number(s[k])) : typeof s[k] === "string",
    ) &&
    ["IQD", "USD", "EUR"].includes(s.currency) &&
    ["en", "ar"].includes(s.language) &&
    ["classic", "minimal", "bold"].includes(s.theme) &&
    /^#[0-9a-f]{6}$/i.test(s.color) &&
    (!s.logo || isLogo(s.logo)) &&
    Number(s.start) >= 1 &&
    Number(s.start) <= 999999999
  );
}
export function validDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const n = new Date(s + "T00:00:00Z");
  return Number.isFinite(n.getTime()) && n.toISOString().slice(0, 10) === s;
}
const validRow = (r) =>
  r &&
  typeof r.description === "string" &&
  Number.isFinite(Number(r.qty)) &&
  Number(r.qty) >= 0 &&
  Number(r.qty) <= 100000000 &&
  Number.isFinite(Number(r.price)) &&
  Number(r.price) >= 0 &&
  Number(r.price) <= 1000000000;
const safeSequence = (value) =>
  Number.isSafeInteger(value) &&
  value >= 1 &&
  value < Number.MAX_SAFE_INTEGER - 1;
export function invoiceValid(d, draftAllowed = false) {
  return !!(
    d &&
    typeof d === "object" &&
    (d.sequence == null || safeSequence(d.sequence)) &&
    (typeof d.id === "string" || (draftAllowed && d.id === null)) &&
    ["number", "customer", "contact", "notes", "date"].every(
      (k) => typeof d[k] === "string",
    ) &&
    (draftAllowed || validDate(d.date)) &&
    settingsValid(d.settings) &&
    Array.isArray(d.rows) &&
    d.rows.length > 0 &&
    d.rows.every((r) =>
      draftAllowed
        ? r &&
          typeof r.description === "string" &&
          Number.isFinite(Number(r.qty)) &&
          Number.isFinite(Number(r.price))
        : validRow(r),
    ) &&
    (draftAllowed ||
      (Number.isSafeInteger(totalCents(d)) && total(d) <= 999999999999))
  );
}
export function validateDraft(d) {
  if (!d.customer.trim()) return "customerRequired";
  if (!validDate(d.date)) return "dateRequired";
  const rows = nonemptyRows(d);
  if (
    !rows.length ||
    rows.some(
      (r) =>
        !r.description.trim() ||
        !validRow(r) ||
        r.price === "" ||
        Number(r.qty) <= 0,
    ) ||
    !Number.isSafeInteger(totalCents(d)) ||
    total(d) > 999999999999
  )
    return "itemsInvalid";
  return null;
}
export const nonemptyRows = (d) =>
  d.rows.filter((r) => r.description.trim() || number(r.price) > 0);
export const emptyDB = () => ({
  settings: clone(defaults),
  invoices: [],
  next: 1,
  draft: null,
});
export function hydrate(raw) {
  if (!raw) return emptyDB();
  const d = JSON.parse(raw);
  if (!d || !d.settings || !Array.isArray(d.invoices))
    throw Error("Invalid database");
  if (d.logoAssets) {
    [d.settings, ...d.invoices.map((i) => i.settings), d.draft?.settings]
      .filter(Boolean)
      .forEach((s) => {
        if (typeof s.logo === "string" && s.logo.startsWith("asset:")) {
          if (!Object.hasOwn(d.logoAssets, s.logo))
            throw Error("Missing logo asset");
          s.logo = d.logoAssets[s.logo];
        }
      });
    delete d.logoAssets;
  }
  d.settings = { ...defaults, ...d.settings };
  for (const inv of [...d.invoices, ...(d.draft ? [d.draft] : [])])
    inv.settings = { ...defaults, ...inv.settings };
  if (
    !settingsValid(d.settings) ||
    d.invoices.some((v) => !invoiceValid(v)) ||
    (d.draft && !invoiceValid(d.draft, true)) ||
    new Set(d.invoices.map((v) => v.id)).size !== d.invoices.length ||
    new Set(d.invoices.map((v) => v.number)).size !== d.invoices.length
  )
    throw Error("Invalid records");
  if (d.next != null && !safeSequence(d.next)) throw Error("Invalid sequence");
  d.next = d.invoices.reduce(
    (n, v) => Math.max(n, (v.sequence || 0) + 1),
    Math.max(d.next || 1, Number(d.settings.start)),
  );
  return d;
}
export function serialize(db) {
  const d = clone(db),
    assets = {},
    refs = new Map();
  for (const s of [
    d.settings,
    ...d.invoices.map((i) => i.settings),
    d.draft?.settings,
  ].filter(Boolean)) {
    if (!s.logo) continue;
    let key = refs.get(s.logo);
    if (!key) {
      key = "asset:" + refs.size;
      refs.set(s.logo, key);
      assets[key] = s.logo;
    }
    s.logo = key;
  }
  d.logoAssets = assets;
  return JSON.stringify(d);
}
export function nextIdentity(db) {
  let seq = Math.max(1, Number(db.next) || 1, Number(db.settings.start) || 1);
  let no;
  const existing = new Set(db.invoices.map((i) => i.number));
  do {
    if (!safeSequence(seq)) throw Error("Invalid sequence");
    no = db.settings.prefix + String(seq++).padStart(5, "0");
  } while (existing.has(no));
  return { number: no, sequence: seq - 1, next: seq };
}
export const blankDraft = (db) => ({
  id: null,
  number: nextIdentity(db).number,
  date: day(),
  customer: "",
  contact: "",
  rows: [{ description: "", qty: 1, price: 0 }],
  notes: "",
  settings: clone(db.settings),
});
export function saveInvoice(
  db,
  draft,
  id = () =>
    globalThis.crypto?.randomUUID?.() ||
    Date.now().toString(36) + Math.random().toString(36).slice(2),
  now = Date.now(),
) {
  const error = validateDraft(draft);
  if (error) throw Error(error);
  const next = clone(db),
    d = clone(draft);
  d.rows = nonemptyRows(d);
  if (!d.id) {
    const n = nextIdentity(next);
    d.number = n.number;
    d.sequence = n.sequence;
    d.id = id();
    next.next = n.next;
  } else {
    const existing = next.invoices.find((x) => x.id === d.id);
    if (!existing) throw Error("recordMissing");
    d.number = existing.number;
    d.sequence = existing.sequence;
  }
  d.savedAt = now;
  next.invoices = next.invoices.filter((x) => x.id !== d.id).concat(d);
  next.draft = clone(d);
  return { db: next, draft: d };
}
export function backupEnvelope(db) {
  return { format: "InvoiceStudio", version: 1, data: clone(db) };
}
export function parseBackup(text) {
  const obj = JSON.parse(text),
    d = obj.data;
  if (obj.version !== 1) throw Error("Invalid version");
  if (
    obj.format === "InvoiceStudio" &&
    d &&
    settingsValid(d.settings) &&
    Number.isSafeInteger(d.next) &&
    d.next >= 1 &&
    Array.isArray(d.invoices) &&
    d.invoices.every((v) => invoiceValid(v)) &&
    new Set(d.invoices.map((v) => v.number)).size === d.invoices.length &&
    new Set(d.invoices.map((v) => v.id)).size === d.invoices.length &&
    (!d.draft || invoiceValid(d.draft, true))
  )
    return { type: "full", data: hydrate(JSON.stringify(d)) };
  if (obj.format === "InvoiceStudio-invoice" && invoiceValid(d))
    return { type: "single", data: clone(d) };
  throw Error("Invalid backup");
}
export function currencyTotals(list) {
  const map = {};
  for (const d of list) {
    const c = d.settings.currency;
    map[c] = (map[c] || 0) + totalCents(d);
  }
  return Object.entries(map).map(([currency, c]) => ({
    currency,
    amount: c / 100,
  }));
}
export function filterRecords(
  list,
  { query = "", from = "", to = "", sort = "recent" } = {},
) {
  const q = query.trim().toLowerCase();
  const result = list.filter(
    (d) =>
      (!q ||
        [
          d.number,
          d.customer,
          d.date,
          ...d.rows.map((r) => r.description),
        ].some((v) => String(v).toLowerCase().includes(q))) &&
      (!from || d.date >= from) &&
      (!to || d.date <= to),
  );
  return result.sort((a, b) =>
    sort === "oldest"
      ? (a.savedAt || 0) - (b.savedAt || 0)
      : sort === "date"
        ? b.date.localeCompare(a.date) || (b.savedAt || 0) - (a.savedAt || 0)
        : (b.savedAt || 0) - (a.savedAt || 0),
  );
}
// Neutralize spreadsheet formulas in user-controlled text.
const csvCell = (v) => {
  let s = String(v ?? "");
  if (/^[\s\uFEFF]*[=+\-@\t\r\n]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
};
export function csv(list) {
  return (
    "\uFEFF" +
    [
      [
        "Invoice number",
        "Issue date",
        "Customer",
        "Contact",
        "Total",
        "Currency",
      ],
      ...list.map((d) => [
        d.number,
        d.date,
        d.customer,
        d.contact,
        total(d),
        d.settings.currency,
      ]),
    ]
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n")
  );
}
