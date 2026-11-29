# إعداد تسجيل الدخول بجوجل وحفظ مساحة كل مستخدم — ChartFlow Pro

هذا الدليل يشرح خطوة بخطوة كيف تفعّل:
- تسجيل الدخول بحساب Google عبر Supabase.
- حفظ رسومات كل مستخدم وإعداداته في قاعدة البيانات.
- حفظ قائمة المراقبة (Watchlist) لكل حساب.

---

## 1) إنشاء مشروع Supabase

1. ادخل إلى <https://supabase.com> وأنشئ حسابًا مجانيًا.
2. اضغط **New project**.
3. اختر اسمًا للمشروع (مثل `chartflow`)، وكلمة مرور قوية لقاعدة البيانات، وأقرب منطقة (Region) لك.
4. انتظر دقيقة حتى يجهز المشروع.

## 2) إنشاء الجداول

1. من القائمة اليسرى افتح **SQL Editor**.
2. اضغط **New query**.
3. افتح ملف `supabase/schema.sql` من المشروع وانسخ محتواه بالكامل.
4. الصقه في المحرر واضغط **Run**.
5. تأكد من ظهور `Success` — سيتم إنشاء جدولي `chart_layouts` و`user_workspaces` مع سياسات الحماية RLS.

## 3) إعداد Google OAuth

### أ) في Google Cloud Console

1. ادخل إلى <https://console.cloud.google.com>.
2. أنشئ مشروعًا جديدًا أو اختر مشروعًا موجودًا.
3. من **APIs & Services → OAuth consent screen**:
   - اختر **External**.
   - املأ اسم التطبيق وبريدك، واحفظ.
   - أضف بريدك في **Test users** أثناء التطوير.
4. من **APIs & Services → Credentials**:
   - اضغط **Create Credentials → OAuth client ID**.
   - النوع: **Web application**.
   - في **Authorized redirect URIs** أضف:
     ```
     https://<PROJECT-REF>.supabase.co/auth/v1/callback
     ```
     (استبدل `<PROJECT-REF>` بمعرّف مشروع Supabase الموجود في Settings → API).
   - احفظ، وانسخ **Client ID** و**Client Secret**.

### ب) في Supabase

1. افتح مشروعك → **Authentication → Providers**.
2. فعّل **Google**.
3. الصق **Client ID** و**Client Secret**.
4. اضغط **Save**.

## 4) ضبط روابط العودة (Redirect URLs)

من **Authentication → URL Configuration**:

- **Site URL**:
  ```
  http://localhost:3000
  ```
- **Redirect URLs** أضف:
  ```
  http://localhost:3000/auth/callback
  https://your-domain.vercel.app/auth/callback
  ```
  (استبدل الدومين بدومين Vercel بعد النشر، ويمكن إضافة `http://localhost:3000/**` للتطوير).

## 5) إضافة المفاتيح إلى المشروع

1. من Supabase افتح **Settings → API**.
2. انسخ:
   - `Project URL`
   - `anon public` key
3. أنشئ ملف `.env.local` في جذر المشروع (بجانب `package.json`) واكتب:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<PROJECT-REF>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-public-key>

# اختياري — تحليل الذكاء الاصطناعي
GEMINI_API_KEY=

NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_APP_NAME=ChartFlow Pro
```

4. أعد تشغيل السيرفر:

```powershell
npm run dev
```

> ⚠️ لا تضع مفتاح `service_role` في المشروع أبدًا. المفتاح `anon` فقط هو المسموح في المتصفح، والحماية تتم عبر RLS.

## 6) تجربة الميزة

1. افتح <http://localhost:3000/chart/BTCUSDT>.
2. اضغط على أي أداة رسم من الشريط الأيسر — ستظهر نافذة تسجيل الدخول بجوجل.
3. سجّل الدخول، ثم ارسم خط اتجاه أو مستطيلًا.
4. اضغط **Save** أو انتظر ثانية — يتم الحفظ تلقائيًا في Supabase.
5. أعد تحميل الصفحة أو افتحها من جهاز آخر بنفس الحساب — ستجد الرسومات والإعدادات كما هي.
6. جرّب تسجيل الخروج: تُمسح الرسومات المحلية، ولا يراها المستخدم التالي.

## 7) التحقق من الحماية

من **SQL Editor** نفّذ:

```sql
select * from public.chart_layouts;
```

ستجد صفوفًا لكل مستخدم مع `user_id` الخاص به. سياسات RLS تضمن أن كل مستخدم لا يقرأ أو يعدّل إلا صفوفه.

---

## 8) إعداد الإنتاج على Vercel (مهم لتسجيل الدخول)

السبب الأكثر شيوعًا لعدم عمل "تسجيل الدخول بجوجل" على Vercel هو غياب متغيرات البيئة. المتغيرات في `.env.local` **لا تُرفع إلى GitHub** ولا يراها Vercel، لذا يجب إضافتها يدويًا هناك.

### أ) متغيرات البيئة في Vercel

افتح مشروعك على Vercel → **Settings → Environment Variables**، وأضف:

| الاسم | القيمة |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://ajtlduzzugdnuzqdywto.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `sb_publishable_P81M-9yQRVSZjpl07wHFmA_4WwaW7fn` |
| `NEXT_PUBLIC_APP_NAME` | `ChartFlow Pro` |
| `NEXT_PUBLIC_APP_URL` | `https://<دومينك>.vercel.app` |

- اختر **Production** (وإن أردت Preview/Development أضفها لهم أيضًا).
- لا تضف `GEMINI_API_KEY` إلا إذا كنت تستخدم تحليل الذكاء الاصطناعي.
- **لا تضع أبدًا** مفتاح `service_role` هنا.

> ⚠️ بعد إضافة أو تعديل أي متغير، يجب عمل **Redeploy** من تبويب **Deployments** (النشر القديم لا يقرأ المتغيرات الجديدة).

### ب) روابط العودة في Supabase

من Supabase → **Authentication → URL Configuration**:

- **Site URL** اجعله دومين Vercel:
  ```
  https://<دومينك>.vercel.app
  ```
- في **Redirect URLs** أضف (مع الإبقاء على روابط localhost للتطوير):
  ```
  https://<دومينك>.vercel.app
  https://<دومينك>.vercel.app/**
  https://<دومينك>.vercel.app/auth/callback
  ```

### ج) Google Cloud

لا تحتاج لتغيير شيء إذا كان رابط التحويل موجودًا أصلًا:

```
https://ajtlduzzugdnuzqdywto.supabase.co/auth/v1/callback
```

### د) اختبار سريع بعد النشر

1. افتح `https://<دومينك>.vercel.app/chart/BTCUSDT`.
2. اختر أداة رسم من الشريط الأيسر → يجب أن تظهر نافذة Google.
3. سجّل الدخول، ارسم خطًا، وأعد التحميل — يجب أن تبقى الرسومات محفوظة.
4. تأكد من ظهور شارة `LIVE` للكريبتو و`DELAYED` للفوركس/الأسهم.

---

## ملاحظات مهمة

- **بدون إعداد Supabase** يعمل الموقع للعرض فقط، وأدوات الرسم تطلب تسجيل الدخول وتظهر رسالة بأن المفاتيح ناقصة.
- **الرسومات تُحفظ تلقائيًا** بعد كل تعديل (بتأخير 0.7 ثانية لتجميع التعديلات).
- **الحد المجاني** من Supabase كافٍ للتطوير والاختبار. راجع خطة الاستخدام عند النمو.
- **مصدر البيانات**: الكريبتو من Binance (لحظي عبر WebSocket)، والباقي من Yahoo Finance (متأخر). لا توجد أسعار محاكاة.
