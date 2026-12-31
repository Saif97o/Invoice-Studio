/** Application controller — Designed & Developed by Saif S. Seead. */
import {
  KEY,
  defaults,
  clone,
  esc,
  day,
  number,
  fmt,
  money,
  line,
  total,
  emptyDB,
  hydrate,
  serialize,
  nextIdentity,
  blankDraft,
  validateDraft,
  saveInvoice,
  backupEnvelope,
  parseBackup,
  currencyTotals,
  filterRecords,
  csv,
  settingsValid,
  isLogo,
} from "./domain.js";
import { setupPrinting } from "./print.js";
import { amountWords } from "./words.js";
import { invMarkup } from "./invoice.js";
import { ico } from "./icons.js";
import { t } from "./i18n.js";
const $ = (id) => document.getElementById(id);
const prefsKey = "invoice-studio-ui-v2";
let lastRaw = null,
  unreadable = false,
  unavailable = false,
  conflict = false;
let db = emptyDB();
try {
  lastRaw = localStorage.getItem(KEY);
  try {
    db = hydrate(lastRaw);
  } catch {
    unreadable = true;
  }
} catch {
  unavailable = true;
}
let draft = clone(db.draft || blankDraft(db));
const prefs = { lang: "ar", theme: "light", lastBackup: "" };
try {
  const p = JSON.parse(localStorage.getItem(prefsKey) || "{}");
  if (["ar", "en"].includes(p.lang)) prefs.lang = p.lang;
  if (["dark", "light"].includes(p.theme)) prefs.theme = p.theme;
  if (typeof p.lastBackup === "string") prefs.lastBackup = p.lastBackup;
} catch {}
let page = "editor",
  settingsForm = null,
  filters = { query: "", from: "", to: "", sort: "recent" },
  chartCurrency = db.settings.currency;
let autosaveTimer,
  toastTimer,
  blockedNotified = false,
  draftStatus = "draft";
const tr = (key) => t(prefs.lang, key);
const str = (key) => esc(tr(key));
const navItems = [
  ["dashboard", "dashboard"],
  ["editor", "plus"],
  ["records", "archive"],
  ["settings", "settings"],
  ["backup", "download"],
  ["help", "help"],
];
function storePrefs() {
  try {
    localStorage.setItem(prefsKey, JSON.stringify(prefs));
  } catch {}
}
function toast(key, error = false, extra = "") {
  const el = $("toast");
  el.innerHTML =
    ico(error ? "warning" : "check") +
    "<span>" +
    esc(tr(key) + (extra ? " " + extra : "")) +
    "</span>";
  el.className = "toast show" + (error ? " error" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.className = "toast";
  }, 4200);
}
function persist(candidate, { restore = false } = {}) {
  if ((unreadable && !restore) || unavailable || conflict) {
    if (!blockedNotified) {
      blockedNotified = true;
      toast(
        unreadable
          ? "storageCorrupt"
          : conflict
            ? "storageConflict"
            : "storageError",
        true,
      );
    }
    return false;
  }
  try {
    const current = localStorage.getItem(KEY);
    if (current !== lastRaw) {
      conflict = true;
      toast("storageConflict", true);
      showStorageBanner();
      return false;
    }
    const encoded = serialize(candidate);
    localStorage.setItem(KEY, encoded);
    lastRaw = encoded;
    db = candidate;
    unreadable = false;
    blockedNotified = false;
    return true;
  } catch {
    toast("storageError", true);
    return false;
  }
}
function showStorageBanner() {
  const b = $("storageBanner");
  if (b) b.innerHTML = storageBanner();
}
function storageBanner() {
  if (!unreadable && !unavailable && !conflict) return "";
  const error = unreadable
    ? "storageCorrupt"
    : conflict
      ? "storageConflict"
      : "storageError";
  return (
    '<div class="notice warning" style="margin-bottom:16px">' +
    ico("warning") +
    '<div class="message">' +
    str(error) +
    '<div class="actions">' +
    (unreadable
      ? btn("downloadRaw", "download", "raw", "small")
      : btn("draftExport", "download", "export-all", "small")) +
    (conflict ? btn("reload", "archive", "reload", "small") : "") +
    "</div></div></div>"
  );
}
function flushDraft() {
  clearTimeout(autosaveTimer);
  autosaveTimer = null;
  const candidate = { ...db, draft: clone(draft) };
  draftStatus = persist(candidate) ? "autosaved" : "unsaved";
  if ($("draftState")) $("draftState").textContent = tr(draftStatus);
}
function scheduleDraft() {
  draftStatus = "unsaved";
  if ($("draftState")) $("draftState").textContent = tr(draftStatus);
  clearTimeout(autosaveTimer);
  autosaveTimer = null;
  autosaveTimer = setTimeout(flushDraft, 250);
}
function dirtyDraft() {
  if (!draft.id)
    return !!(
      draft.customer.trim() ||
      draft.contact.trim() ||
      draft.notes.trim() ||
      draft.rows.some((r) => r.description.trim() || number(r.price) > 0)
    );
  const old = db.invoices.find((d) => d.id === draft.id);
  return !old || JSON.stringify(old) !== JSON.stringify(draft);
}
function dialog(title, body) {
  const dlg = /** @type {HTMLDialogElement} */ ($("confirmDialog"));
  if (!dlg.showModal) return Promise.resolve(window.confirm(tr(body)));
  $("dialogTitle").textContent = tr(title);
  $("dialogBody").textContent = tr(body);
  $("dialogCancel").textContent = tr("cancel");
  $("dialogConfirm").textContent = tr("confirm");
  dlg.returnValue = "cancel";
  dlg.showModal();
  return new Promise((resolve) =>
    dlg.addEventListener(
      "close",
      () => resolve(dlg.returnValue === "confirm"),
      { once: true },
    ),
  );
}
const btn = (label, icon, action, cls = "", attrs = "") =>
  '<button type="button" class="btn ' +
  cls +
  '" data-action="' +
  action +
  '" ' +
  attrs +
  ">" +
  (icon ? ico(icon) : "") +
  str(label) +
  "</button>";
const iconBtn = (label, icon, action, id, cls = "") =>
  '<button type="button" class="btn icon ' +
  cls +
  '" title="' +
  str(label) +
  '" aria-label="' +
  str(label) +
  '" data-action="' +
  action +
  '" data-id="' +
  esc(id) +
  '">' +
  ico(icon) +
  "</button>";
const field = (label, content, hint = "", cls = "") => {
  const id = content.match(/id="([^"]+)"/)?.[1];
  return (
    '<div class="field ' +
    cls +
    '"><label' +
    (id ? ' for="' + id + '"' : "") +
    ">" +
    str(label) +
    "</label>" +
    content +
    (hint ? '<p class="hint">' + str(hint) + "</p>" : "") +
    "</div>"
  );
};
const input = (id, value, placeholder = "", type = "text", extra = "") =>
  '<input id="' +
  id +
  '" type="' +
  type +
  '" value="' +
  esc(value) +
  '" placeholder="' +
  (placeholder ? str(placeholder) : "") +
  '" ' +
  extra +
  ">";
const textarea = (id, value, placeholder = "") =>
  '<textarea id="' +
  id +
  '" placeholder="' +
  (placeholder ? str(placeholder) : "") +
  '" dir="auto">' +
  esc(value) +
  "</textarea>";
const option = (v, label, current) =>
  '<option value="' +
  esc(v) +
  '" ' +
  (v === current ? "selected" : "") +
  ">" +
  str(label) +
  "</option>";
const select = (id, options, current) =>
  '<select id="' +
  id +
  '">' +
  options.map(([v, k]) => option(v, k, current)).join("") +
  "</select>";
const currencyOptions = [
  ["IQD", "currencyIQD"],
  ["USD", "currencyUSD"],
  ["EUR", "currencyEUR"],
];
const panel = (title, icon, body, extra = "") =>
  '<section class="panel"><div class="panel-head"><h2>' +
  ico(icon) +
  str(title) +
  "</h2>" +
  extra +
  '</div><div class="panel-body">' +
  body +
  "</div></section>";
const heading = (title, desc, actions = "") =>
  '<div class="heading"><div><h1>' +
  str(title) +
  "</h1><p>" +
  str(desc) +
  '</p></div><div class="actions">' +
  actions +
  "</div></div>";
const pill = (text, neutral = false) =>
  '<span class="pill' +
  (neutral ? " neutral" : "") +
  '">' +
  esc(text) +
  "</span>";
const notice = (key, icon = "shield") =>
  '<div class="notice">' +
  ico(icon) +
  '<div class="message">' +
  str(key) +
  "</div></div>";
function preview(d) {
  return (
    '<section class="panel preview-panel"><div class="panel-head"><h2>' +
    ico("eye") +
    str("preview") +
    "</h2>" +
    btn("enlarge","eye","enlarge","small soft") +
    '</div><div class="preview-wrap"><div class="paperbox" id="preview">' +
    invMarkup(d) +
    '</div></div><div class="preview-caption"><span>' +
    str("previewInfo") +
    '</span><span dir="ltr">210 × 297 mm</span></div></section>'
  );
}
function draftState() {
  return draftStatus === "autosaved"
    ? tr("autosaved")
    : draftStatus === "unsaved"
      ? tr("unsaved")
      : draft.id
        ? tr("saved")
        : tr("draft");
}
function rowMarkup(r, i) {
  const c = draft.settings.currency;
  return (
    '<div class="item-row" data-row="' +
    i +
    '"><span class="num">' +
    String(i + 1).padStart(2, "0") +
    '</span><input data-key="description" dir="auto" aria-label="' +
    str("description") +
    " " +
    (i + 1) +
    '" value="' +
    esc(r.description) +
    '" placeholder="' +
    str("itemHint") +
    '"><label class="mobile-qty" for="qty-' +
    i +
    '">' +
    str("qty") +
    '</label><input id="qty-' +
    i +
    '" data-key="qty" type="number" min="0" max="100000000" step="any" inputmode="decimal" aria-label="' +
    str("qty") +
    " " +
    (i + 1) +
    '" value="' +
    esc(r.qty) +
    '"><label class="mobile-price" for="price-' +
    i +
    '">' +
    str("unitPrice") +
    '</label><input id="price-' +
    i +
    '" data-key="price" type="number" min="0" max="1000000000" step="0.01" inputmode="decimal" aria-label="' +
    str("unitPrice") +
    " " +
    (i + 1) +
    '" value="' +
    esc(r.price) +
    '"><span class="mobile-total">' +
    str("lineTotal") +
    '</span><div class="row-total">' +
    fmt(line(r), c) +
    '</div><button type="button" class="tiny" data-action="delete-row" data-index="' +
    i +
    '" aria-label="' +
    str("removeRow") +
    " " +
    (i + 1) +
    '" title="' +
    str("removeRow") +
    '">' +
    ico("trash") +
    "</button></div>"
  );
}
function editor() {
  const s = draft.settings;
  return (
    heading(
      draft.id ? "editInvoice" : "createTitle",
      draft.id ? "editDesc" : "createDesc",
      btn("newInvoice", "plus", "new") +
        btn("print", "print", "print") +
        btn("saveInvoice", "save", "save", "primary"),
    ) +
    '<div class="layout"><div class="stack">' +
    panel(
      "details",
      "invoice",
      '<div class="grid2">' +
        field(
          "number",
          input("invNumber", draft.number, "", "text", 'readonly dir="ltr"'),
        ) +
        field("date", input("invDate", draft.date, "", "date", "required")) +
        '</div><div class="grid2">' +
        field(
          "customer",
          input(
            "customer",
            draft.customer,
            "customerHint",
            "text",
            'required dir="auto" autocomplete="off"',
          ),
        ) +
        field(
          "contact",
          input("contact", draft.contact, "contactHint", "text", 'dir="auto"'),
        ) +
        "</div>",
      '<span class="pill neutral draft-state" id="draftState">' +
        esc(draftState()) +
        "</span>",
    ) +
    panel(
      "items",
      "items",
      '<div class="item-head"><span>#</span><span>' +
        str("description") +
        "</span><span>" +
        str("qty") +
        "</span><span>" +
        str("unitPrice") +
        "</span><span>" +
        str("lineTotal") +
        '</span><span></span></div><div id="itemRows">' +
        draft.rows.map(rowMarkup).join("") +
        '</div><button type="button" class="add" data-action="add-row">' +
        ico("plus") +
        str("addItem") +
        "</button>" +
        '<div class="summary"><div><label>' +
        str("grand") +
        '</label><strong id="grand">' +
        money(total(draft), s.currency) +
        '</strong></div><div class="words"><span>' +
        str("amountWords") +
        '</span><div id="words" dir="' +
        (s.language === "ar" ? "rtl" : "ltr") +
        '">' +
        esc(amountWords(total(draft), s.currency, s.language)) +
        "</div></div></div>",
      pill(s.currency),
    ) +
    panel(
      "notes",
      "edit",
      field("notesOptional", textarea("notes", draft.notes, "notesHint")),
    ) +
    panel(
      "design",
      "settings",
      '<div class="grid2">' +
        field(
          "invoiceLanguage",
          select(
            "draftLanguage",
            [
              ["en", "langEn"],
              ["ar", "langAr"],
            ],
            s.language,
          ),
        ) +
        field(
          "invoiceStyle",
          select(
            "draftTheme",
            [
              ["classic", "classic"],
              ["minimal", "minimal"],
              ["bold", "bold"],
            ],
            s.theme,
          ),
        ) +
        "</div>",
      btn("settings", "settings", "settings", "small quiet"),
    ) +
    "</div>" +
    preview(draft) +
    "</div>"
  );
}
function recordRows(records, noMatch = false) {
  if (!records.length)
    return (
      '<div class="empty">' +
      ico(noMatch ? "search" : "archive") +
      "<h3>" +
      str(noMatch ? "noMatches" : "noInvoices") +
      "</h3><p>" +
      str(noMatch ? "noMatchesDesc" : "noInvoicesDesc") +
      "</p>" +
      (noMatch
        ? btn("reset", "filter", "reset-filters")
        : btn("newInvoice", "plus", "new", "primary")) +
      "</div>"
    );
  return (
    '<div class="table-scroll"><table class="records"><thead><tr>' +
    ["number", "date", "customer", "grand", "actions"]
      .map((k) => '<th scope="col">' + str(k) + "</th>")
      .join("") +
    "</tr></thead><tbody>" +
    records
      .map(
        (d) =>
          '<tr><td><bdi class="record-number">' +
          esc(d.number) +
          "</bdi></td><td><bdi>" +
          esc(d.date) +
          '</bdi></td><td dir="auto">' +
          esc(d.customer) +
          '</td><td><bdi class="money">' +
          money(total(d), d.settings.currency) +
          '</bdi></td><td><div class="btn-group">' +
          btn("open", "edit", "open", "small", 'data-id="' + esc(d.id) + '"') +
          iconBtn("duplicate", "copy", "duplicate", d.id) +
          iconBtn("printOne", "print", "record-print", d.id) +
          iconBtn("downloadOne", "download", "record-export", d.id) +
          iconBtn("delete", "trash", "record-delete", d.id, "danger") +
          "</div></td></tr>",
      )
      .join("") +
    "</tbody></table></div>"
  );
}
function totalText(list) {
  const groups = currencyTotals(list);
  return esc(
    groups.length
      ? groups.map((g) => money(g.amount, g.currency)).join(" · ")
      : money(0, db.settings.currency),
  );
}
function stat(label, value, icon, foot = "", cls = "") {
  return (
    '<article class="stat ' +
    cls +
    '"><div class="stat-top"><span>' +
    str(label) +
    '</span><span class="stat-icon">' +
    ico(icon) +
    "</span></div><strong>" +
    value +
    "</strong>" +
    (foot ? '<p class="foot">' + esc(foot) + "</p>" : "") +
    "</article>"
  );
}
function chart() {
  const now = day(),
    [year, month] = now.split("-").map(Number);
  const months = Array.from({ length: 6 }, (_, i) => {
    const date = new Date(Date.UTC(year, month - 1 - (5 - i), 1));
    const key = date.toISOString().slice(0, 7);
    return {
      key,
      label: new Intl.DateTimeFormat(prefs.lang === "ar" ? "ar-IQ" : "en-US", {
        month: "short",
        timeZone: "UTC",
      }).format(date),
      value: db.invoices
        .filter(
          (d) =>
            d.date.startsWith(key) && d.settings.currency === chartCurrency,
        )
        .reduce((s, d) => s + total(d), 0),
    };
  });
  const max = Math.max(1, ...months.map((m) => m.value));
  return (
    '<div class="chart" role="img" aria-label="' +
    esc(
      months
        .map((m) => m.label + ": " + money(m.value, chartCurrency))
        .join("; "),
    ) +
    '">' +
    months
      .map(
        (m) =>
          '<div class="chart-col"><div class="bar-area" title="' +
          esc(m.label + " — " + money(m.value, chartCurrency)) +
          '"><div class="bar" style="height:' +
          Math.max((m.value / max) * 100, 1) +
          '%"></div></div><span class="bar-label">' +
          esc(m.label) +
          "</span></div>",
      )
      .join("") +
    '</div><p class="chart-total" dir="ltr">' +
    esc(
      money(
        months.reduce((s, m) => s + m.value, 0),
        chartCurrency,
      ),
    ) +
    "</p>"
  );
}
function dashboard() {
  const month = day().slice(0, 7);
  const monthly = db.invoices.filter((d) => d.date.startsWith(month));
  return (
    heading(
      "dashboard",
      "overviewDesc",
      btn("newInvoice", "plus", "new", "primary"),
    ) +
    '<div class="stats">' +
    stat(
      "allInvoices",
      String(db.invoices.length),
      "invoice",
      tr("totalCount"),
    ) +
    stat("allSales", totalText(db.invoices), "money", tr("allSales"), "hero") +
    stat(
      "monthlySales",
      totalText(monthly),
      "calendar",
      monthly.length + " " + tr("totalCount"),
    ) +
    "</div>" +
    '<div class="dashboard-grid">' +
    panel(
      "salesTrend",
      "chart",
      '<p class="chart-sub">' +
        str("salesTrendDesc") +
        '</p><div id="chartContent">' +
        chart() +
        "</div>",
      '<div class="field" style="min-width:100px">' +
        select(
          "chartCurrency",
          [
            ["IQD", "IQD"],
            ["USD", "USD"],
            ["EUR", "EUR"],
          ],
          chartCurrency,
        ).replace("<select", '<select aria-label="' + str("currency") + '"') +
        "</div>",
    ) +
    '<section class="panel"><div class="panel-head"><h2>' +
    ico("invoice") +
    str("nextNumber") +
    "</h2>" +
    pill(tr("sequence"), true) +
    '</div><div class="panel-body quickpanel"><div><div class="next">' +
    esc(nextIdentity(db).number) +
    "</div><small>" +
    esc(day()) +
    "</small></div>" +
    '<div class="quick-block"><h3>' +
    str("storeReady") +
    "</h3><p>" +
    str("storeReadyDesc") +
    "</p>" +
    btn("manageStore", "settings", "settings", "soft") +
    "</div></div></section></div>" +
    '<section class="panel"><div class="panel-head"><h2>' +
    ico("archive") +
    str("recent") +
    "</h2>" +
    btn("viewAll", "", "records", "small") +
    "</div>" +
    recordRows(filterRecords(db.invoices).slice(0, 6)) +
    "</section>"
  );
}
function filtered() {
  return filterRecords(db.invoices, filters);
}
function records() {
  return (
    heading(
      "records",
      "archiveDesc",
      btn("newInvoice", "plus", "new", "primary") +
        btn("exportCSV", "download", "export-csv") +
        btn("exportArchive", "archive", "export-all"),
    ) +
    '<section class="panel"><div class="panel-head"><h2>' +
    ico("filter") +
    str("searchLabel") +
    '</h2><span class="pill" id="resultsCount">' +
    filtered().length +
    " / " +
    db.invoices.length +
    '</span></div><div class="panel-body"><div class="filter-row">' +
    field(
      "searchLabel",
      '<div class="search-wrap">' +
        ico("search") +
        input("search", filters.query, "search", "search", 'dir="auto"') +
        "</div>",
      "",
      "search-field",
    ) +
    field("from", input("fromDate", filters.from, "", "date")) +
    field("to", input("toDate", filters.to, "", "date")) +
    field(
      "sort",
      select(
        "recordSort",
        [
          ["recent", "latest"],
          ["oldest", "oldest"],
          ["date", "dateSort"],
        ],
        filters.sort,
      ),
    ) +
    '<div class="reset-field">' +
    btn("reset", "filter", "reset-filters") +
    '</div></div><p class="hint" id="rangeWarning" ' +
    (filters.from && filters.to && filters.from > filters.to ? "" : "hidden") +
    ">" +
    str("invalidDateRange") +
    '</p></div><div id="recordTable">' +
    recordRows(filtered(), !!db.invoices.length) +
    "</div></section>"
  );
}
function settings() {
  settingsForm ??= clone(db.settings);
  const s = settingsForm,
    sample = {
      ...blankDraft(db),
      number: nextIdentity(db).number,
      customer: draft.customer || "",
      rows: draft.rows,
      settings: s,
    };
  return (
    heading(
      "settings",
      "settingsDesc",
      btn("saveSettings", "save", "save-settings", "primary"),
    ) +
    '<div class="setting-layout"><div class="stack">' +
    panel(
      "identity",
      "settings",
      '<div class="stack"><div class="logo-upload">' +
        (isLogo(s.logo)
          ? '<img class="logo-thumb" alt="Logo" src="' + esc(s.logo) + '">'
          : '<div class="stat-icon" style="width:70px;height:70px">' +
            ico("invoice") +
            "</div>") +
        '<div><button type="button" class="btn small" data-action="upload-logo">' +
        ico("upload") +
        str("uploadLogo") +
        '</button><input id="logoUpload" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden> ' +
        btn("removeLogo", "", "remove-logo", "small quiet") +
        '<p class="hint">' +
        str("logoHint") +
        "</p></div></div>" +
        field(
          "storeName",
          input("set-name", s.name, "", "text", 'dir="auto"'),
        ) +
        field(
          "services",
          textarea("set-services", s.services, "servicesHint"),
        ) +
        '<div class="grid2">' +
        field("phone", input("set-phone", s.phone, "", "tel", 'dir="ltr"')) +
        field("email", input("set-email", s.email, "", "email", 'dir="ltr"')) +
        "</div>" +
        field(
          "address",
          input("set-address", s.address, "", "text", 'dir="auto"'),
        ) +
        "</div>",
    ) +
    panel(
      "design",
      "edit",
      '<div class="stack"><div class="grid2">' +
        field("color", input("set-color", s.color, "", "color")) +
        field(
          "invoiceStyle",
          select(
            "set-theme",
            [
              ["classic", "classic"],
              ["minimal", "minimal"],
              ["bold", "bold"],
            ],
            s.theme,
          ),
        ) +
        '</div><div class="grid2">' +
        field(
          "invoiceLanguage",
          select(
            "set-language",
            [
              ["en", "langEn"],
              ["ar", "langAr"],
            ],
            s.language,
          ),
        ) +
        field("currency", select("set-currency", currencyOptions, s.currency)) +
        "</div>" +
        field("footer", textarea("set-footer", s.footer)) +
        "</div>",
    ) +
    panel(
      "sequence",
      "invoice",
      '<div class="grid2">' +
        field(
          "prefix",
          input("set-prefix", s.prefix, "", "text", 'maxlength="20" dir="ltr"'),
        ) +
        field(
          "start",
          input(
            "set-start",
            s.start,
            "",
            "number",
            'min="1" max="999999999" step="1" inputmode="numeric"',
          ),
        ) +
        '</div><p class="hint">' +
        str("seqHint") +
        '</p><div style="height:12px"></div>' +
        notice("settingsNotice", "help"),
    ) +
    "</div>" +
    preview(sample) +
    "</div>"
  );
}
function backupCard(title, desc, icon, action) {
  return (
    '<div class="backup-card"><div class="stat-icon">' +
    ico(icon) +
    '</div><div class="intro"><h3>' +
    str(title) +
    "</h3><p>" +
    str(desc) +
    "</p></div>" +
    action +
    "</div>"
  );
}
function backup() {
  let bytes = 0;
  try {
    bytes = new Blob([serialize(db)]).size;
  } catch {}
  return (
    heading("backup", "backupDesc") +
    '<div class="stack">' +
    notice("backupNotice") +
    '<div class="stats">' +
    stat("allInvoices", String(db.invoices.length), "invoice") +
    stat(
      "storageSize",
      (bytes / 1024).toFixed(1) + " KB",
      "shield",
      "",
      "hero",
    ) +
    stat(
      "lastBackup",
      prefs.lastBackup ? esc(prefs.lastBackup) : "—",
      "calendar",
      prefs.lastBackup ? "" : tr("never"),
    ) +
    "</div>" +
    '<section class="panel">' +
    backupCard(
      "fullBackup",
      "fullBackupDesc",
      "download",
      btn("downloadBackup", "download", "export-all", "primary"),
    ) +
    backupCard(
      "restore",
      "restoreDesc",
      "upload",
      btn("chooseFile", "upload", "import"),
    ) +
    backupCard(
      "exportCSV",
      "archiveDesc",
      "file",
      btn("exportCSV", "download", "export-csv"),
    ) +
    "</section>" +
    notice("backupTip", "help") +
    "</div>"
  );
}
function help() {
  const cards = [
    ["step1", "step1Desc", "settings", "settings", "configuration"],
    ["step2", "step2Desc", "plus", "new", "newInvoice"],
    ["step3", "step3Desc", "print", "editor", "editor"],
    ["step4", "step4Desc", "shield", "backup", "backup"],
  ];
  return (
    heading("helpTitle", "helpDesc") +
    '<div class="guide">' +
    cards
      .map(
        ([k, d, icon, a, label]) =>
          '<section class="panel guide-card"><span class="stat-icon">' +
          ico(icon) +
          "</span><div><h2>" +
          str(k) +
          "</h2><p>" +
          str(d) +
          "</p>" +
          btn(label, "", a, "small soft") +
          "</div></section>",
      )
      .join("") +
    "</div>"
  );
}
const pages = { editor, dashboard, records, settings, backup, help };
function render(animate = false) {
  if (window.location && window.location.hash !== "#/"+page) {
    const method=window.location.hash ? "pushState" : "replaceState";
    window.history[method](null,"","#/"+page);
  }
  document.documentElement.lang = prefs.lang;
  document.documentElement.dir = prefs.lang === "ar" ? "rtl" : "ltr";
  document.documentElement.dataset.theme = prefs.theme;
  $("nav").setAttribute("aria-label", tr("workspace"));
  document.title = "Invoice Studio — " + tr(page);
  $("nav").innerHTML = navItems
    .map(
      ([p, i]) =>
        '<button type="button" data-page="' +
        p +
        '" ' +
        (p === page ? 'class="active" aria-current="page"' : "") +
        ">" +
        ico(i) +
        "<span>" +
        str(p) +
        "</span></button>",
    )
    .join("");
  $("crumb").textContent = tr(page);
  $("workspaceTag").textContent = tr("workspace");
  $("localLabel").textContent = tr("local");
  $("skipLink").textContent = tr("skip");
  $("languageLabel").textContent = tr("switchLang");
  $("langBtn").setAttribute("aria-label", tr("switchLangLabel"));
  $("themeBtn").innerHTML = ico(prefs.theme === "dark" ? "sun" : "moon");
  $("themeBtn").title = tr(prefs.theme === "dark" ? "light" : "dark");
  $("themeBtn").setAttribute("aria-label", $("themeBtn").title);
  $("today").textContent = new Intl.DateTimeFormat(
    prefs.lang === "ar" ? "ar-IQ" : "en-US",
    { dateStyle: "medium", timeZone: "Asia/Baghdad" },
  ).format(new Date());
  $("app").innerHTML =
    '<div id="storageBanner">' +
    storageBanner() +
    "</div><div " +
    (animate ? 'class="app-transition"' : "") +
    ">" +
    pages[page]() +
    '</div><footer class="mobile-footer">Designed &amp; Developed by Saif S. Seead. · v3.0</footer>';
}
function go(p) {
  if (!Object.hasOwn(pages,p)) return;
  if (page === "editor" && autosaveTimer) flushDraft();
  page = p;
  render(true);
  window.scrollTo({ top: 0, behavior: "instant" });
}
function refreshEditor() {
  scheduleDraft();
  if ($("preview")) $("preview").innerHTML = invMarkup(draft);
  if ($("grand"))
    $("grand").textContent = money(total(draft), draft.settings.currency);
  if ($("words"))
    $("words").dir = draft.settings.language === "ar" ? "rtl" : "ltr";
  if ($("words"))
    $("words").textContent = amountWords(
      total(draft),
      draft.settings.currency,
      draft.settings.language,
    );
}
function refreshRows() {
  $("itemRows").innerHTML = draft.rows.map(rowMarkup).join("");
  refreshEditor();
}
function refreshRecords() {
  $("recordTable").innerHTML = recordRows(filtered(), !!db.invoices.length);
  $("resultsCount").textContent =
    filtered().length + " / " + db.invoices.length;
  $("rangeWarning").hidden = !(
    filters.from &&
    filters.to &&
    filters.from > filters.to
  );
}
function refreshSettingPreview() {
  const s = settingsForm,
    d = {
      ...blankDraft(db),
      settings: s,
      customer: draft.customer,
      rows: draft.rows,
    };
  $("preview").innerHTML = invMarkup(d);
}
async function startDraft(source = null) {
  if (dirtyDraft() && !(await dialog("newInvoice", "newConfirm"))) return;
  clearTimeout(autosaveTimer);
  autosaveTimer = null;
  draft = source
    ? {
        ...clone(source),
        id: null,
        sequence: undefined,
        savedAt: undefined,
        number: nextIdentity(db).number,
        date: day(),
      }
    : blankDraft(db);
  draftStatus = "draft";
  const candidate = { ...db, draft: clone(draft) };
  if (!persist(candidate)) draftStatus = "unsaved";
  page = "editor";
  render(true);
  window.scrollTo({ top: 0, behavior: "instant" });
  if (source) toast("draftCopied");
}
async function openInvoice(d) {
  if (dirtyDraft() && !(await dialog("open", "openConfirm"))) return;
  clearTimeout(autosaveTimer);
  autosaveTimer = null;
  draft = clone(d);
  draftStatus = "saved";
  persist({ ...db, draft: clone(draft) });
  page = "editor";
  render(true);
  window.scrollTo({ top: 0, behavior: "instant" });
}
function saveCurrent(announce = true) {
  clearTimeout(autosaveTimer);
  autosaveTimer = null;
  const error = validateDraft(draft);
  if (error) {
    toast(error, true);
    if (error === "customerRequired") $("customer")?.focus();
    if (error === "dateRequired") $("invDate")?.focus();
    if (error === "itemsInvalid")
      $("itemRows")?.querySelector("input")?.focus();
    return false;
  }
  try {
    const result = saveInvoice(db, draft);
    if (!persist(result.db)) return false;
    draft = result.draft;
    draftStatus = "saved";
    render();
    if (announce) toast("savedToast", false, draft.number);
    return true;
  } catch (e) {
    toast(
      e.message === "recordMissing" ? "recordMissing" : "storageError",
      true,
    );
    return false;
  }
}
const printInvoice = setupPrinting(
  window,
  $("printRoot"),
  () =>
    page === "editor"
      ? { invoice: draft, draft: !draft.id || dirtyDraft() }
      : null,
  toast,
);
function download(name, value, type = "application/json") {
  const blob = new Blob(
    [typeof value === "string" ? value : JSON.stringify(value, null, 2)],
    { type },
  );
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
function exportAll() {
  download(
    "InvoiceStudio-backup-" + day() + ".json",
    backupEnvelope({ ...db, draft: clone(draft) }),
  );
  prefs.lastBackup = day();
  storePrefs();
  if (page === "backup") render();
  toast("backupReady");
}
function exportOne(d) {
  download((d.number.replace(/[^a-z0-9_-]/gi, "_") || "invoice") + ".json", {
    format: "InvoiceStudio-invoice",
    version: 1,
    data: d,
  });
  toast("fileReady");
}
function exportCSV() {
  const rows = page === "records" ? filtered() : db.invoices;
  if (!rows.length) {
    toast("nothingToExport", true);
    return;
  }
  download(
    "InvoiceStudio-register-" + day() + ".csv",
    csv(rows),
    "text/csv;charset=utf-8",
  );
  toast("fileReady");
}
function saveSettings() {
  const s = clone(settingsForm);
  s.start = Math.floor(Number(s.start));
  s.name = s.name.trim() || defaults.name;
  s.prefix = s.prefix.trim();
  if (!settingsValid(s) || s.prefix.length > 20) {
    toast("invalidSettings", true);
    return;
  }
  const candidate = { ...db, settings: s, next: Math.max(db.next, s.start) };
  const edited = clone(draft);
  if (!edited.id) {
    edited.settings = clone(s);
    edited.number = nextIdentity(candidate).number;
    candidate.draft = clone(edited);
  }
  if (persist(candidate)) {
    draft = edited;
    settingsForm = clone(s);
    render();
    toast("settingsSaved");
  }
}
async function importFile(file) {
  try {
    if (file.size > 64 * 1024 * 1024) throw Error("large");
    const parsed = parseBackup(await file.text());
    let candidate = clone(db),
      updated = clone(draft);
    if (parsed.type === "full") {
      if (!(await dialog("restore", "restoreConfirm"))) return;
      candidate = parsed.data;
      updated = clone(candidate.draft || blankDraft(candidate));
    } else {
      const v = parsed.data;
      if (
        candidate.invoices.some((d) => d.id === v.id || d.number === v.number)
      ) {
        toast("duplicateExists", true);
        return;
      }
      candidate.invoices.push(v);
      candidate.next = Math.max(candidate.next, (Number(v.sequence) || 0) + 1);
      if (!updated.id) updated.number = nextIdentity(candidate).number;
      candidate.draft = clone(updated);
    }
    clearTimeout(autosaveTimer);
    autosaveTimer = null;
    if (!persist(candidate, { restore: parsed.type === "full" })) return;
    draft = updated;
    settingsForm = null;
    draftStatus = "draft";
    render();
    go("records");
    toast("restored");
  } catch {
    toast("importError", true);
  }
}
$("importFile").addEventListener("change", (e) => {
  const picker = /** @type {HTMLInputElement} */ (e.target);
  const f = picker.files[0];
  picker.value = "";
  if (f) importFile(f);
});
document.addEventListener("click", async (e) => {
  const target = /** @type {HTMLElement} */ (e.target);
  const nav = /** @type {HTMLElement} */ (target.closest("[data-page]"));
  if (nav) {
    go(nav.dataset.page);
    return;
  }
  const b = /** @type {HTMLElement} */ (target.closest("[data-action]"));
  if (!b) return;
  const a = b.dataset.action,
    d = db.invoices.find((x) => x.id === b.dataset.id);
  switch (a) {
    case "enlarge": {
      const dialog = /** @type {HTMLDialogElement} */ ($("proof"));
      $("proofTitle").textContent=tr("preview")+" · A4";
      $("closeProof").textContent=tr("closeProof");
      $("proofPage").innerHTML=$("preview").innerHTML;
      dialog.showModal();
      dialog.scrollTop=0;
      break;
    }
    case "upload-logo":
      $("logoUpload").click();
      break;
    case "language":
      prefs.lang = prefs.lang === "ar" ? "en" : "ar";
      storePrefs();
      render();
      break;
    case "theme":
      prefs.theme = prefs.theme === "dark" ? "light" : "dark";
      storePrefs();
      render();
      break;
    case "new":
      await startDraft();
      break;
    case "duplicate":
      if (d) await startDraft(d);
      break;
    case "open":
      if (d) await openInvoice(d);
      break;
    case "save":
      saveCurrent();
      break;
    case "print":
      if (saveCurrent(false)) printInvoice(draft);
      break;
    case "add-row":
      draft.rows.push({ description: "", qty: 1, price: 0 });
      refreshRows();
      $("itemRows").lastElementChild.querySelector("input").focus();
      break;
    case "delete-row":
      draft.rows.splice(Number(b.dataset.index), 1);
      if (!draft.rows.length)
        draft.rows.push({ description: "", qty: 1, price: 0 });
      refreshRows();
      break;
    case "record-print":
      if (d) printInvoice(d);
      break;
    case "record-export":
      if (d) exportOne(d);
      break;
    case "record-delete":
      if (d && (await dialog("delete", "deleteConfirm"))) {
        clearTimeout(autosaveTimer);
        autosaveTimer = null;
        const candidate = {
          ...db,
          invoices: db.invoices.filter((x) => x.id !== d.id),
        };
        let updated = draft;
        if (draft.id === d.id) updated = blankDraft(candidate);
        candidate.draft = clone(updated);
        if (persist(candidate)) {
          draft = updated;
          render();
          toast("deleted");
        }
      }
      break;
    case "export-all":
      exportAll();
      break;
    case "export-csv":
      exportCSV();
      break;
    case "import":
      $("importFile").click();
      break;
    case "raw":
      if (lastRaw !== null)
        download("InvoiceStudio-original-storage.json", lastRaw);
      break;
    case "reload":
      location.reload();
      break;
    case "save-settings":
      saveSettings();
      break;
    case "remove-logo":
      settingsForm.logo = "";
      render();
      break;
    case "reset-filters":
      filters = { query: "", from: "", to: "", sort: "recent" };
      render();
      break;
    default:
      if (a in pages) go(a);
  }
});
document.addEventListener("input", (e) => {
  const el =
      /** @type {HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement} */ (
        e.target
      ),
    id = el.id;
  if (page === "editor") {
    if (id === "invDate") draft.date = el.value;
    else if (id === "customer") draft.customer = el.value;
    else if (id === "contact") draft.contact = el.value;
    else if (id === "notes") draft.notes = el.value;
    else if (id === "draftLanguage") draft.settings.language = el.value;
    else if (id === "draftTheme") draft.settings.theme = el.value;
    else if (el.dataset.key) {
      const row = /** @type {HTMLElement} */ (el.closest("[data-row]")),
        i = Number(row.dataset.row);
      draft.rows[i][el.dataset.key] =
        el.dataset.key === "description"
          ? el.value
          : el.value === ""
            ? ""
            : Number(el.value);
      row.querySelector(".row-total").textContent = fmt(
        line(draft.rows[i]),
        draft.settings.currency,
      );
    } else return;
    refreshEditor();
  } else if (page === "settings" && id.startsWith("set-")) {
    settingsForm[id.slice(4)] = el.value;
    refreshSettingPreview();
  } else if (page === "records") {
    if (id === "search") filters.query = el.value;
    else if (id === "fromDate") filters.from = el.value;
    else if (id === "toDate") filters.to = el.value;
    else if (id === "recordSort") filters.sort = el.value;
    else return;
    refreshRecords();
  } else if (page === "dashboard" && id === "chartCurrency") {
    chartCurrency = el.value;
    $("chartContent").innerHTML = chart();
  }
});
document.addEventListener("change", async (e) => {
  const el = /** @type {HTMLInputElement} */ (e.target);
  if (el.id !== "logoUpload") return;
  const file = el.files[0];
  if (!file) return;
  if (
    file.size > 1024 * 1024 ||
    !["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)
  ) {
    toast("logoError", true);
    return;
  }
  try {
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    if (!isLogo(data)) throw Error("logo");
    const img = new Image();
    img.src = data;
    await img.decode();
    settingsForm.logo = data;
    render();
  } catch {
    toast("logoError", true);
  }
});
window.addEventListener("storage", (e) => {
  if (e.key === KEY && e.newValue !== lastRaw) {
    conflict = true;
    toast("storageConflict", true);
    showStorageBanner();
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && draftStatus === "unsaved")
    flushDraft();
});
window.addEventListener("pagehide", () => {
  if (draftStatus === "unsaved") flushDraft();
});
document.querySelectorAll("[data-icon]").forEach((el) => {
  el.innerHTML = ico(el.getAttribute("data-icon"));
});

function route(){
  const path=window.location?.hash.slice(2);
  return path && Object.hasOwn(pages,path) ? path : "editor";
}
window.addEventListener("hashchange",()=>{if(window.location.hash!=="#app" && route()!==page) go(route())});
page=route();
render();
