import { test } from "node:test";
import assert from "node:assert/strict";
import {
  defaults,
  emptyDB,
  blankDraft,
  day,
  line,
  lineCents,
  total,
  saveInvoice,
  serialize,
  hydrate,
  parseBackup,
  backupEnvelope,
  nextIdentity,
  validateDraft,
  filterRecords,
  csv,
  currencyTotals,
} from "../src/domain.js";
import { amountWords } from "../src/words.js";
import { invMarkup } from "../src/invoice.js";
import { t } from "../src/i18n.js";
function data() {
  const db = emptyDB();
  const draft = blankDraft(db);
  draft.customer = "Test customer";
  draft.date = "2026-12-28";
  draft.rows = [{ description: "Business cards", qty: 3, price: 12500 }];
  return { db, draft };
}
test("amount and English/Arabic wording", () => {
  const { draft } = data();
  assert.equal(total(draft), 37500);
  assert.equal(
    amountWords(total(draft), "IQD", "en"),
    "Thirty-seven thousand five hundred Iraqi dinars only",
  );
  assert.match(amountWords(total(draft), "IQD", "ar"), /دينار عراقي/);
});
test("exact decimal multiplication and cent rounding", () => {
  assert.equal(lineCents({ qty: 1, price: 1.005 }), 101);
  assert.equal(line({ qty: 3, price: 0.1 }), 0.3);
  assert.equal(line({ qty: 1.5, price: 2.35 }), 3.53);
  assert.equal(line({ qty: 1, price: 1e-7 }), 0);
});
test("numbering, edits and deletion do not rewind", () => {
  let { db, draft } = data();
  let a = saveInvoice(db, draft, () => "a", 1);
  assert.equal(a.draft.number, "INV-00001");
  assert.equal(nextIdentity(a.db).number, "INV-00002");
  let edited = saveInvoice(a.db, { ...a.draft, customer: "New" }, () => "b", 2);
  assert.equal(edited.draft.number, "INV-00001");
  assert.equal(edited.db.invoices.length, 1);
  edited.db.invoices = [];
  assert.equal(nextIdentity(edited.db).number, "INV-00002");
});
test("same prefix collision handled", () => {
  let { db, draft } = data();
  let a = saveInvoice(db, draft, () => "a");
  a.db.next = 1;
  assert.equal(nextIdentity(a.db).number, "INV-00002");
});
test("legacy storage hydration retains invoice identity and logo", () => {
  let { db, draft } = data();
  const logo = "data:image/png;base64,ABCD";
  db.settings.logo = logo;
  draft.settings.logo = logo;
  let a = saveInvoice(db, draft, () => "a");
  const raw = serialize(a.db);
  assert.equal(JSON.parse(raw).settings.logo, "asset:0");
  assert.equal(Object.keys(JSON.parse(raw).logoAssets).length, 1);
  const restored = hydrate(raw);
  assert.deepEqual(restored, a.db);
  assert.deepEqual(hydrate(JSON.stringify(a.db)), a.db);
});
test("legacy backups round trip and reject duplicate invoice identities", () => {
  let { db, draft } = data();
  let a = saveInvoice(db, draft, () => "a");
  const back = backupEnvelope(a.db);
  assert.deepEqual(parseBackup(JSON.stringify(back)).data, a.db);
  assert.equal(
    parseBackup(
      JSON.stringify({
        format: "InvoiceStudio-invoice",
        version: 1,
        data: a.draft,
      }),
    ).type,
    "single",
  );
  back.data.invoices.push(a.draft);
  assert.throws(() => parseBackup(JSON.stringify(back)));
});
test("invalid stored data is rejected rather than erased", () => {
  assert.throws(() => hydrate("garbage"));
  assert.throws(() => hydrate('{"settings":{},"invoices":[null]}'));
});
test("unfinished legacy drafts remain editable", () => {
  const db = emptyDB();
  db.draft = blankDraft(db);
  db.draft.rows = [{ description: "", qty: -4, price: 0 }];
  db.draft.date = "";
  assert.deepEqual(hydrate(serialize(db)).draft, db.draft);
  assert.equal(validateDraft(db.draft), "customerRequired");
});
test("validation rejects invalid dates and negative rates", () => {
  let { draft } = data();
  draft.date = "2026-02-30";
  assert.equal(validateDraft(draft), "dateRequired");
  draft.date = "2026-12-28";
  draft.rows[0].price = -1;
  assert.equal(validateDraft(draft), "itemsInvalid");
});
test("filters and totals keep currencies separate", () => {
  let { db, draft } = data();
  let a = saveInvoice(db, draft, () => "a", 1);
  const b = {
    ...a.draft,
    id: "b",
    number: "INV-00002",
    date: "2026-11-28",
    customer: "Another",
    settings: { ...defaults, currency: "USD" },
    rows: [{ description: "Item", qty: 1, price: 10 }],
    savedAt: 2,
  };
  const records = [a.draft, b];
  assert.equal(filterRecords(records, { query: "card" }).length, 1);
  assert.equal(filterRecords(records, { from: "2026-12-01" }).length, 1);
  assert.equal(filterRecords(records, { sort: "oldest" })[0].id, "a");
  assert.deepEqual(currencyTotals(records), [
    { currency: "IQD", amount: 37500 },
    { currency: "USD", amount: 10 },
  ]);
});
test("CSV quotes and neutralizes spreadsheet formula input", () => {
  let { draft } = data();
  draft.customer = '=HYPERLINK("evil")';
  assert.match(csv([draft]), /"'=HYPERLINK\(""evil""\)"/);
  assert.ok(csv([draft]).startsWith("\uFEFF"));
});
test("invoice escaping and Arabic direction", () => {
  let { draft } = data();
  draft.customer = "<img onerror=alert(1)>";
  draft.settings.language = "ar";
  draft.settings.logo = "javascript:alert(1)";
  const html = invMarkup(draft);
  assert.ok(html.includes('dir="rtl"'));
  assert.ok(html.includes("&lt;img"));
  assert.ok(!html.includes('src="javascript:'));
  assert.ok(html.includes("37,500 IQD"));
});
test("Baghdad date boundary and interface translations", () => {
  assert.equal(day(new Date("2026-12-27T22:00:00Z")), "2026-12-28");
  assert.equal(t("ar", "editor"), "إنشاء فاتورة");
  assert.equal(t("en", "editor"), "Create invoice");
});
