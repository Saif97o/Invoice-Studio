<picture>
  <source media="(prefers-color-scheme: dark)" srcset="press/night.svg">
  <img src="press/day.svg" width="100%" alt="Invoice Studio · إعداد فواتير المبيعات">
</picture>

<p dir="rtl"><strong>أضف بنود الطلب وراجع الإجمالي رقمًا وكتابة قبل طباعة الفاتورة.</strong></p>

Create an Arabic or English invoice, check totals and keep a local backup.

<p align="center">
  <a href="https://saif97o.github.io/Invoice-Studio/"><img src="press/action.svg" width="360" alt="أنشئ فاتورة · Create an invoice"></a>
</p>

<p align="center"><code>JavaScript · Vite · PDF</code></p>

![Invoice Studio · معاينة الواجهة](https://raw.githubusercontent.com/Saif97o/Saif-Studio-Hub/main/public/images/Invoice-Studio.webp)

## نبذة عن المشروع

**Invoice Studio** تطبيق ويب يساعد أصحاب المتاجر والمطابع والمستقلين على إصدار فواتير مبيعات بالعربية أو الإنجليزية. تضيف شعارك وخدماتك مرة واحدة، ثم تُدخل بنود كل طلب ليحسب التطبيق الإجمالي ويعرضه رقماً وكتابةً. يمكنك طباعة الفاتورة أو حفظها بصيغة PDF، والرجوع إليها من سجل محفوظ في متصفحك.

## About the project

**Invoice Studio** helps shop owners, print studios, and freelancers create sales invoices in Arabic or English. Set up your logo and services once, then enter each order’s items to see the total in figures and words. Print the invoice, save it as a PDF, or find it later in your browser’s local archive.

## الاستخدام

داخل إعدادات المتجر ارفع شعارك وأضف الخدمات وبيانات التواصل والعملة. اختر قالب الفاتورة ولغتها بصورة مستقلة عن لغة الواجهة. أضف اسم الزبون والبنود والكميات والأسعار ثم كبّر المعاينة. يحفظ زر الطباعة الفاتورة قبل فتح نافذة اختيار الطابعة أو PDF. يضع اختصار الطباعة علامة مسودة على التعديلات غير المحفوظة في المحرر.

يمكنك البحث والتصفية والنسخ وإعادة الطباعة من السجل. يعرض قسم النظرة العامة إحصائيات المبيعات لكل عملة. استخدم CSV للتقارير وJSON للاستعادة.

**نقل البيانات** افتح موقعك السابق من نفس المتصفح والجهاز اللذين استخدمتهما عند الحفظ. من النسخ الاحتياطي نزّل نسخة كاملة. افتح الموقع الجديد، وصدّر أي سجلات موجودة فيه أولاً، ثم اختر استعادة البيانات وحدد ملف JSON. استعادة نسخة كاملة تستبدل السجل الموجود. قارن عدد الفواتير والرقم التالي والشعار قبل متابعة العمل. لا ترفع ملفات العملاء أو النسخ الاحتياطية إلى GitHub.

## Local development

Use Node.js 22.12+ or 24 and npm. Extract the archive, enter its directory and run the commands below.

```sh
npm ci
npm run dev
```

افتح عنوان الخادم الظاهر في الطرفية. لا تفتح index.html مباشرة من مدير الملفات. لا تحتاج قاعدة بيانات أو مفاتيح خارجية.

## Deployment

1. اختر مستودعك المخصص للمشروع. ضع محتويات مجلد Invoice-Studio في جذر المستودع بما فيها مجلد .github المخفي. لا تضعها داخل مجلد إضافي. احتفظ بالسجل الحالي إذا كان المستودع موجوداً.
2. من Settings → Pages → Build and deployment اختر GitHub Actions. راجع صلاحيات الوصول لأن نشر Pages قد يتيح الموقع للعامة.
3. من نسخة المستودع المحلية نفذ الأوامر التالية بعد مراجعة الملفات. عند العمل على فرع تطوير ادمجه في main بعد نجاح الاختبارات.

```sh
npm ci
npm run verify
git status
git add .github .gitignore index.html src public tests package.json package-lock.json tsconfig.json vite.config.ts README.md
git diff --cached --stat
git commit -m "Release Invoice Studio 3.0 for GitHub Pages"
git push origin main
```

4. افتح Actions ثم Invoice Studio Pages للتحقق من نجاح البناء والنشر. افتح الرابط الذي يظهر في بيئة github-pages. إذا فعّلت Pages بعد الرفع، شغّل Run workflow على main.
5. للتحديث عدّل ملفات المصدر ثم كرر التحقق والالتزام والرفع. لا تعدّل ملفات dist مباشرة.

The included workflow installs the locked dependencies, lints and type-checks the source, runs tests, builds the app, verifies its asset links and deploys only dist/ from main. Vite uses the Pages base path, falling back to the repository name on CI. Custom domains and user sites use the root when Pages reports an empty path. Hash navigation keeps deep links such as #/records valid without server rewrites.

The included dist/ build targets /Invoice-Studio/. Rebuild for another path. To preview locally at the root, run npm run build and then npm run preview. The default development address is http://localhost:5173/.

## Verification

```sh
npm run lint
npm run typecheck
npm test
npm run build
node tests/assets.mjs
```

The 19 tests cover totals, localization, sequential IDs, backup compatibility, filtering, rendering, CSV safety, print selection and DOM navigation. The DOM test uses jsdom. Check browser layout at 360, 768 and 1440 pixels, keyboard navigation, light/dark mode, a multi-page A4 PDF and your actual printer before production rollout. Check the Actions tab for deployment status. No Lighthouse score is claimed.

## Architecture and privacy

Vite + TypeScript entry and configuration, checked JavaScript modules, responsive CSS, self-hosted Inter and Noto Sans Arabic. See public/ for the bundled font license notices.

- src/app.js handles views, forms and navigation.
- src/domain.js handles calculations, validation, local storage and exports.
- src/invoice.js, src/print.js and src/words.js render documents and amounts.
- src/i18n.js and src/icons.js supply bilingual labels and icons.
- tests/ contains automated checks. The lock file pins build tooling.

The application stores data locally, without synchronization, authentication or server backups. Pages sites on the same origin can share browser storage. For sensitive records use a dedicated trusted origin and keep JSON backups private. Do not commit exports or credentials. Deploying this package does not move data from the original site.

---

<p align="center"><sub>Designed &amp; Developed by Saif S. Seead &nbsp; · &nbsp; GitHub: @saifiv</sub></p>
