import { test } from "node:test";
import assert from "node:assert/strict";
import {
  KEY,
  emptyDB,
  blankDraft,
  saveInvoice,
  serialize,
  hydrate,
} from "../src/domain.js";
// A minimal DOM/event harness verifies controller output and state transitions.
// It is not a rendering engine, accessibility audit or real browser test.
test("controller routes, languages, theme, persistence and record operations", async () => {
  const events = {},
    windowEvents = {},
    els = new Map(),
    storage = new Map();
  const element = (id) => {
    if (!els.has(id))
      els.set(id, {
        id,
        innerHTML: "",
        textContent: "",
        className: "",
        dataset: {},
        attributes: {},
        setAttribute(k, v) {
          this.attributes[k] = v;
        },
        querySelector() {
          return { focus() {}, textContent: "" };
        },
        focus() {},
        addEventListener() {},
      });
    return els.get(id);
  };
  const localStorage = {
    getItem: (k) => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, String(v)),
  };
  const db = emptyDB(),
    d = blankDraft(db);
  d.customer = "Legacy customer";
  d.rows = [{ description: "Print product", qty: 3, price: 12500 }];
  d.date = "2026-12-22";
  const old = saveInvoice(db, d, () => "legacy-1", 1).db;
  old.draft = null;
  storage.set(KEY, serialize(old));
  globalThis.localStorage = localStorage;
  globalThis.document = {
    documentElement: { dataset: {} },
    getElementById: element,
    querySelectorAll: () => [],
    addEventListener: (k, f) => (events[k] = f),
  };
  globalThis.window = {
    scrollTo() {},
    addEventListener: (k, f) => (windowEvents[k] = f),
    confirm: () => true,
  };
  const click = (action, id) =>
    events.click({
      target: {
        closest(sel) {
          return sel === "[data-action]" ? { dataset: { action, id } } : null;
        },
      },
    });
  const nav = (page) =>
    events.click({
      target: {
        closest(sel) {
          return sel === "[data-page]" ? { dataset: { page } } : null;
        },
      },
    });
  const html = () => element("app").innerHTML;
  const input = (id, value) =>
    events.input({ target: { id, value, dataset: {} } });
  await import("../src/app.js");
  assert.match(html(), /إنشاء فاتورة مبيعات/);
  assert.match(html(), /INV-00002/);
  await click("language");
  assert.equal(document.documentElement.lang, "en");
  assert.equal(document.documentElement.dir, "ltr");
  assert.match(html(), /Create sales invoice/);
  await click("theme");
  assert.equal(document.documentElement.dataset.theme, "dark");
  await nav("dashboard");
  assert.match(html(), /Overview/);
  assert.match(html(), /37,500 IQD/);
  await nav("records");
  assert.match(html(), /Legacy customer/);
  input("search", "not found");
  assert.match(element("recordTable").innerHTML, /No matching invoices/);
  await click("reset-filters");
  assert.match(html(), /Legacy customer/);
  await click("open", "legacy-1");
  assert.match(html(), /Edit invoice/);
  assert.match(html(), /Legacy customer/);
  input("customer", "Updated customer");
  await click("save");
  assert.equal(
    hydrate(storage.get(KEY)).invoices[0].customer,
    "Updated customer",
  );
  assert.equal(hydrate(storage.get(KEY)).invoices[0].number, "INV-00001");
  await click("duplicate", "legacy-1");
  assert.match(html(), /INV-00002/);
  assert.match(html(), /Updated customer/);
  await click("save");
  assert.equal(hydrate(storage.get(KEY)).invoices.length, 2);
  await nav("settings");
  assert.match(html(), /Store identity/);
  input("set-name", "STUDIO PRINT");
  await click("save-settings");
  assert.equal(hydrate(storage.get(KEY)).settings.name, "STUDIO PRINT");
  assert.equal(
    hydrate(storage.get(KEY)).invoices[0].settings.name,
    "Your Store",
  );
  await nav("backup");
  assert.match(html(), /Full backup/);
  await nav("help");
  assert.match(html(), /Quick start guide/);
  await click("language");
  assert.equal(document.documentElement.dir, "rtl");
  assert.match(html(), /دليل الاستخدام/);
  // An external writer must prevent overwriting the database, including draft autosave.
  storage.set(KEY, serialize({ ...hydrate(storage.get(KEY)), next: 77 }));
  windowEvents.storage({ key: KEY, newValue: storage.get(KEY) });
  await click("new");
  assert.equal(hydrate(storage.get(KEY)).next, 77);
});
