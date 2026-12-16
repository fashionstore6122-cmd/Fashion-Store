/* ===== إعدادات المتجر — عدّل هنا بس ===== */
window.STORE_CONFIG = {
  STORE_NAME: 'Fashion Store',

  // رابط الـ Web App بتاع Apps Script (من Deploy > Web app URL)
  // لو سبته فاضي، المتجر هيشتغل بالمنتجات التجريبية اللي في products.json
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbx3LZzr0IDDsHvvga8arbGoto9kzyDoYR54GSAn9Yb98Ewy-cnj-MvT05A8UsIN5sPh/exec',

  // رقم الواتساب بيزنس بصيغة دولية من غير + ولا مسافات
  WHATSAPP: '201125598170',
  WHATSAPP_DISPLAY: '01125598170',

  FACEBOOK: 'https://www.facebook.com/share/1A8qMk268v/',
  INSTAGRAM: '',
  TIKTOK: '',

  CURRENCY: 'ج.م',

  // ===== Meta Pixel (فيس بوك وإنستجرام) =====
  // حط رقم البيكسل (Pixel ID / Dataset ID) — أرقام بس، مثال: '1234567890123456'
  META_PIXEL_ID: '1197180796428819',

  CATEGORIES: ['ترنجات', 'سوتات', 'عبايات', 'إسدالات'],

  // الشحن
  SHIPPING_DEFAULT: 75,
  SHIPPING_SPECIAL: 100,
  SHIPPING_SPECIAL_AREAS: ['أسوان', 'الأقصر', 'جنوب سيناء - شرم الشيخ', 'البحر الأحمر - الغردقة'],

  GOVERNORATES: [
    'القاهرة', 'الجيزة', 'الإسكندرية', 'القليوبية', 'الشرقية', 'الدقهلية', 'الغربية', 'المنوفية',
    'البحيرة', 'كفر الشيخ', 'دمياط', 'بورسعيد', 'الإسماعيلية', 'السويس', 'الفيوم', 'بني سويف',
    'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان',
    'البحر الأحمر - الغردقة', 'البحر الأحمر - مدن أخرى', 'الوادي الجديد', 'مطروح', 'شمال سيناء',
    'جنوب سيناء - شرم الشيخ', 'جنوب سيناء - مدن أخرى'
  ],

  PAYMENTS: ['الدفع عند الاستلام', 'InstaPay', 'محفظة إلكترونية (فودافون كاش وغيرها)'],

  // ===== بيانات التحويل (بتظهر للعميلة بعد ما تختار InstaPay أو المحفظة) =====
  // اسم صاحب الحساب زي ما بيظهر في تأكيد التحويل
  PAY_HOLDER_NAME: 'Yasmin Ibrahim',

  // InstaPay: العنوان (IPA) ورابط الدفع من التطبيق (اضغط "مشاركة" على حسابك في InstaPay)
  INSTAPAY_IPA: 'yasminibrahim33@instapay',            // مثال: fashionstore@instapay
  INSTAPAY_LINK: 'https://ipn.eg/S/yasminibrahim33/instapay/9iFDX3',           // مثال: https://ipn.eg/S/fashionstore/instapay/AbC123

  // المحفظة الإلكترونية
  WALLET_NUMBER: '01125598170',           // مثال: 01xxxxxxxxx
  WALLET_NAME: 'فودافون كاش',  // نوع المحفظة

  POLICY: 'المعاينة عند الاستلام — افحصي القطعة قدام المندوب قبل الدفع.'
};
