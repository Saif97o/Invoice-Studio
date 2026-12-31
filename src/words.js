import { cents } from "./domain.js";
const en1 = [
    "zero",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
    "twelve",
    "thirteen",
    "fourteen",
    "fifteen",
    "sixteen",
    "seventeen",
    "eighteen",
    "nineteen",
  ],
  en10 = [
    "",
    "",
    "twenty",
    "thirty",
    "forty",
    "fifty",
    "sixty",
    "seventy",
    "eighty",
    "ninety",
  ];
function underEn(n) {
  return n < 20
    ? en1[n]
    : n < 100
      ? en10[Math.floor(n / 10)] + (n % 10 ? "-" + en1[n % 10] : "")
      : en1[Math.floor(n / 100)] +
        " hundred" +
        (n % 100 ? " " + underEn(n % 100) : "");
}
function wordsEn(n) {
  if (n === 0) return "zero";
  const out = [],
    scales = ["", "thousand", "million", "billion", "trillion"];
  for (let i = 0; n > 0 && i < scales.length; i++, n = Math.floor(n / 1000)) {
    const g = n % 1000;
    if (g) out.unshift(underEn(g) + (scales[i] ? " " + scales[i] : ""));
  }
  return out.join(" ");
}
const ar1 = [
    "صفر",
    "واحد",
    "اثنان",
    "ثلاثة",
    "أربعة",
    "خمسة",
    "ستة",
    "سبعة",
    "ثمانية",
    "تسعة",
    "عشرة",
    "أحد عشر",
    "اثنا عشر",
    "ثلاثة عشر",
    "أربعة عشر",
    "خمسة عشر",
    "ستة عشر",
    "سبعة عشر",
    "ثمانية عشر",
    "تسعة عشر",
  ],
  ar10 = [
    "",
    "",
    "عشرون",
    "ثلاثون",
    "أربعون",
    "خمسون",
    "ستون",
    "سبعون",
    "ثمانون",
    "تسعون",
  ],
  ar100 = [
    "",
    "مائة",
    "مائتان",
    "ثلاثمائة",
    "أربعمائة",
    "خمسمائة",
    "ستمائة",
    "سبعمائة",
    "ثمانمائة",
    "تسعمائة",
  ];
function underAr(n) {
  if (n < 20) return ar1[n];
  if (n < 100)
    return (n % 10 ? ar1[n % 10] + " و" : "") + ar10[Math.floor(n / 10)];
  return ar100[Math.floor(n / 100)] + (n % 100 ? " و" + underAr(n % 100) : "");
}
function wordsAr(n) {
  if (n === 0) return "صفر";
  const out = [],
    sc = [
      [],
      ["ألف", "ألفان", "آلاف"],
      ["مليون", "مليونان", "ملايين"],
      ["مليار", "ملياران", "مليارات"],
      ["تريليون", "تريليونان", "تريليونات"],
    ];
  for (let i = 0; n > 0 && i < sc.length; i++, n = Math.floor(n / 1000)) {
    const g = n % 1000;
    if (!g) continue;
    out.unshift(
      i === 0
        ? underAr(g)
        : g === 1
          ? sc[i][0]
          : g === 2
            ? sc[i][1]
            : underAr(g) +
              " " +
              (g >= 3 && g <= 10
                ? sc[i][2]
                : g >= 11 && g <= 99
                  ? sc[i][0] + "ًا"
                  : sc[i][0]),
    );
  }
  return out.join(" و");
}
export function amountWords(n, cur, lang) {
  const units = {
      IQD: ["Iraqi dinar", "Iraqi dinars", "دينار عراقي", "فلس", "fils"],
      USD: ["US dollar", "US dollars", "دولار أمريكي", "سنت", "cent"],
      EUR: ["euro", "euros", "يورو", "سنت", "cent"],
    },
    u = units[cur] || [cur, cur, cur, "جزء من مائة", "hundredth"];
  const whole = Math.floor(cents(n) / 100),
    f = cents(n) % 100;
  if (lang === "ar") {
    const nouns = {
      IQD: [
        "دينار عراقي",
        "ديناران عراقيان",
        "دنانير عراقية",
        "دينارًا عراقيًا",
      ],
      USD: [
        "دولار أمريكي",
        "دولاران أمريكيان",
        "دولارات أمريكية",
        "دولارًا أمريكيًا",
      ],
      EUR: ["يورو", "يوروان", "يوروهات", "يورو"],
    };
    const n = nouns[cur] || [u[2], u[2], u[2], u[2]],
      tail = whole % 100;
    const principal =
      whole === 1
        ? n[0] + " واحد"
        : whole === 2
          ? n[1]
          : wordsAr(whole) +
            " " +
            (tail >= 3 && tail <= 10
              ? n[2]
              : tail >= 11 && tail <= 99
                ? n[3]
                : n[0]);
    return (
      principal +
      (f ? " و" + wordsAr(cur === "IQD" ? f * 10 : f) + " " + u[3] : "") +
      " فقط لا غير"
    );
  }
  const s =
    wordsEn(whole) +
    " " +
    (whole === 1 ? u[0] : u[1]) +
    (f
      ? " and " +
        wordsEn(cur === "IQD" ? f * 10 : f) +
        " " +
        u[4] +
        (cur === "IQD" ? "" : f === 1 ? "" : "s")
      : "") +
    " only";
  return s.charAt(0).toUpperCase() + s.slice(1);
}
