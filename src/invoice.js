import {
  defaults,
  esc,
  number,
  fmt,
  money,
  line,
  total,
  isLogo,
} from "./domain.js";
import { amountWords } from "./words.js";
function precise(value, currency) {
  const n = number(value);
  if (Number(n.toFixed(2)) === n) return fmt(n, currency);
  return n.toLocaleString("en-US", { maximumSignificantDigits: 16 });
}
export function invMarkup(d) {
  const s = { ...defaults, ...d.settings },
    ar = s.language === "ar",
    L = ar
      ? {
          title: "فاتورة مبيعات",
          no: "رقم الفاتورة",
          date: "التاريخ",
          customer: "العميل",
          desc: "تفاصيل المنتج / الخدمة",
          qty: "العدد",
          unit: "سعر المفرد",
          sum: "الإجمالي",
          total: "المجموع",
          words: "المبلغ كتابة",
          notes: "ملاحظات",
          placeholder: "اسم العميل",
          item: "تفاصيل المنتج",
        }
      : {
          title: "SALES INVOICE",
          no: "Invoice No.",
          date: "Issue date",
          customer: "BILL TO",
          desc: "Description",
          qty: "Qty",
          unit: "Unit price",
          sum: "Amount",
          total: "TOTAL",
          words: "Amount in words",
          notes: "Notes",
          placeholder: "Customer name",
          item: "Product description",
        };
  const color = /^#[0-9a-f]{6}$/i.test(s.color) ? s.color : defaults.color;
  const validLogo = isLogo(s.logo);
  let rows = d.rows.filter((r) => r.description.trim() || number(r.price) > 0);
  if (!rows.length) rows = [{ description: "—", qty: 0, price: 0 }];
  return (
    '<article class="invoice inv-' +
    (["classic", "minimal", "bold"].includes(s.theme) ? s.theme : "classic") +
    '" dir="' +
    (ar ? "rtl" : "ltr") +
    '" lang="' +
    (ar ? "ar" : "en") +
    '" style="--brand:' +
    color +
    '"><div class="inv-topbar"></div><div class="inv-content"><div class="inv-head"><div style="max-width:53%">' +
    (validLogo
      ? '<img class="inv-logo" src="' + esc(s.logo) + '" alt="Logo">'
      : '<div class="inv-logo-placeholder">' +
        esc((s.name || "S").trim()[0] || "S") +
        "</div>") +
    '<div class="inv-store">' +
    esc(s.name || "Your Store") +
    '</div><div class="inv-services">' +
    esc(s.services) +
    '</div><div class="inv-contact">' +
    esc([s.phone, s.email, s.address].filter(Boolean).join("\n")) +
    '</div></div><div><div class="inv-title">' +
    L.title +
    '</div><div class="inv-meta">' +
    L.no +
    "<strong>" +
    esc(d.number) +
    "</strong>" +
    L.date +
    ': <span dir="ltr">' +
    esc(d.date) +
    '</span></div></div></div><div class="inv-client"><label>' +
    L.customer +
    '</label><strong dir="auto">' +
    esc(d.customer || L.placeholder) +
    "</strong><span>" +
    esc(d.contact) +
    '</span></div><table class="inv-table"><thead><tr><th>#</th><th>' +
    L.desc +
    "</th><th>" +
    L.qty +
    "</th><th>" +
    L.unit +
    "</th><th>" +
    L.sum +
    "</th></tr></thead><tbody>" +
    rows
      .map(
        (r, i) =>
          "<tr><td>" +
          String(i + 1).padStart(2, "0") +
          '</td><td dir="auto">' +
          esc(r.description || "—") +
          "</td><td>" +
          precise(r.qty) +
          "</td><td>" +
          precise(r.price, s.currency) +
          "</td><td>" +
          fmt(line(r), s.currency) +
          "</td></tr>",
      )
      .join("") +
    '</tbody></table><div class="inv-totals"><span>' +
    L.total +
    "</span><strong>" +
    money(total(d), s.currency) +
    '</strong></div><div class="inv-words"><b>' +
    L.words +
    ": </b>" +
    esc(amountWords(total(d), s.currency, s.language)) +
    "</div>" +
    (d.notes
      ? '<div class="inv-notes"><b>' +
        L.notes +
        ": </b>" +
        esc(d.notes) +
        "</div>"
      : "") +
    '<div style="min-height:10cqw;flex:1"></div>' +
    (s.footer ? '<div class="inv-footer">' + esc(s.footer) + "</div>" : "") +
    '<div class="inv-bottom"><span>' +
    esc(s.name) +
    '</span><span dir="ltr">' +
    esc(d.number) +
    "</span></div></div></article>"
  );
}
