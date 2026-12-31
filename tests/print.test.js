import { test } from "node:test";
import assert from "node:assert/strict";
import { setupPrinting } from "../src/print.js";
import {
  blankDraft,
  emptyDB,
  hydrate,
  validateDraft,
  parseBackup,
} from "../src/domain.js";
import { invMarkup } from "../src/invoice.js";
function harness() {
  const events = {},
    pages = [],
    messages = [];
  const root = { innerHTML: "", querySelectorAll: () => [] };
  const host = {
    addEventListener: (k, f) => (events[k] = f),
    print() {
      events.beforeprint();
      pages.push(root.innerHTML);
      events.afterprint();
    },
  };
  const doc = blankDraft(emptyDB());
  doc.customer = "Active";
  const run = setupPrinting(
    host,
    root,
    () => ({ invoice: doc, draft: true }),
    (k) => messages.push(k),
  );
  return { host, root, pages, run, doc, messages };
}
test("archive print cannot leak into a subsequent browser shortcut", async () => {
  const { host, root, pages, run, doc } = harness();
  await run({ ...doc, customer: "Archive" });
  assert.match(pages[0], /Archive/);
  assert.doesNotMatch(pages[0], /DRAFT/);
  assert.equal(root.innerHTML, "");
  host.print();
  assert.match(pages[1], /DRAFT/);
  assert.match(pages[1], /Active/);
  assert.doesNotMatch(pages[1], /Archive/);
});
test("logo decode failure clears output and allows retry", async () => {
  const { root, pages, run, doc, messages } = harness();
  root.querySelectorAll = () => [
    {
      decode: async () => {
        throw Error();
      },
    },
  ];
  await run(doc);
  assert.equal(pages.length, 0);
  assert.equal(messages[0], "printError");
  root.querySelectorAll = () => [];
  await run(doc);
  assert.equal(pages.length, 1);
});
test("fractional input remains visible and missing prices require correction", () => {
  const { doc } = harness();
  doc.rows = [{ qty: 1.125, price: 5.125, description: "Paper" }];
  assert.match(invMarkup(doc), /1\.125/);
  assert.match(invMarkup(doc), /5\.125/);
  doc.rows[0].price = "";
  assert.equal(validateDraft(doc), "itemsInvalid");
  doc.rows[0].price = 0;
  assert.equal(validateDraft(doc), null);
});
test("out-of-range backup sequences rejected before allocation", () => {
  const db = emptyDB();
  db.next = 1e30;
  assert.throws(() => hydrate(JSON.stringify(db)));
  db.next = 1;
  const doc = blankDraft(db);
  doc.sequence = 1e30;
  doc.id = "record";
  assert.throws(() =>
    parseBackup(
      JSON.stringify({
        format: "InvoiceStudio-invoice",
        version: 1,
        data: doc,
      }),
    ),
  );
});
