// القوائم والدوال المشتركة بين الاستمارة ولوحة الأدمن
const FIELDS = ['تعليم وتطوير', 'صحة', 'بيئة وزراعة', 'سكن', 'تشغيل', 'إغاثة ومساعدة', 'رياضية', 'أمن مجتمعي', 'أخرى'];
const CATEGORIES = ['طلبة', 'معلمين', 'باحثين عن عمل', 'موظفين', 'مرضى', 'فقراء', 'ايتام', 'كبار السن', 'أطفال', 'نساء',
  'سجناء', 'نازحين ولاجئين', 'مجتمع محلي', 'ذوي الاحتياجات الخاصة', 'مؤسسة حكومية', 'أخرى'];
const DISTRICTS = ['النجف', 'الكوفة', 'المناذرة', 'المشخاب', 'الحيدرية', 'العباسية'];
const SECTORS = ['الصحة والبيئة', 'العمل والخدمات الاجتماعية', 'التربية والتعليم', 'التخطيط والتنمية المستدامة', 'الزراعة والموارد المائية',
  'الإعمار والإسكان', 'الطاقة والطاقة المستدامة', 'المالية والتنمية الاقتصادية', 'التجارة والصناعة', 'النقل والخدمات اللوجستية',
  'الشباب والرياضة', 'الثقافة والسياحة والترفيه المجتمعي', 'التكنولوجيا والاتصالات والإعلام', 'الخارجية وتعزيز التعاون الدولي',
  'الديني والأخلاقي', 'الأمن والدفاع', 'العدل والحقوق والحريات', 'الرقابة المالية والنزاهة', 'الهجرة والمهجرين والنازحين',
  'التدريب وبناء القدرات', 'أخرى'];
const FIELD_TO_SECTOR = {
  'تعليم وتطوير': 'التربية والتعليم', 'صحة': 'الصحة والبيئة', 'بيئة وزراعة': 'الزراعة والموارد المائية',
  'سكن': 'الإعمار والإسكان', 'تشغيل': 'العمل والخدمات الاجتماعية', 'إغاثة ومساعدة': 'العمل والخدمات الاجتماعية',
  'رياضية': 'الشباب والرياضة', 'أمن مجتمعي': 'الأمن والدفاع', 'أخرى': 'أخرى',
};
const ADMIN_LISTS = {
  managerRole: ['مسؤول المبادرة', 'مسؤول حكومي', 'موظف حكومي', 'متطوع (مواطن)', 'فريق تطوعي', 'منظمة غير حكومية', 'نقابات او اتحادات', 'أخرى'],
  sector: SECTORS,
  relation: ['مرتبط كليا', 'مرتبط جزئيا', 'غير مرتبط'],
  idea: ['داخلي', 'مشترك', 'خارجي'],
  partnership: ['مشاركة كاملة', 'مشاركة جزئية', 'بدون شراكة'],
  documentation: ['موثق كليا', 'موثق جزئيا', 'غير موثق'],
  media: ['تغطية واسعة', 'تغطية جزئية', 'تغطية ضعيفة', 'لا يوجد تغطية'],
  spread: ['محافظة واحدة', 'محافظتين', 'اكثر من محافظتين'],
};
const LABELS = {
  orgName: 'الجهة المنظمة (اسم المدرسة)', governorate: 'المحافظة', district: 'القضاء', managerName: 'مسؤول المبادرة',
  phone: 'هاتف رئيس الجهة المنظمة', title: 'اسم المبادرة', description: 'وصف موجز للنشاط', hasBudget: 'هل رصد مبلغ مالي؟',
  amount: 'المبلغ (دينار)', startDate: 'تاريخ البداية', endDate: 'تاريخ النهاية', hours: 'عدد الساعات الفعلية',
  field: 'مجال المبادرة', fieldOther: 'المجال الآخر', activities: 'الأنشطة', men: 'المتطوعون من الرجال', women: 'المتطوعات من النساء',
  beneficiaries: 'عدد المستفيدين', categories: 'فئات المستفيدين', categoryOther: 'الفئة الأخرى',
  participants: 'المشاركون وعناوينهم الوظيفية', notes: 'ملاحظات ومقترحات', year: 'السنة', quarter: 'الفصل',
  sponsor: 'الجهة الراعية', subEntity: 'التشكيل الفرعي', managerRole: 'صفة القائم بالمبادرة', sector: 'القطاع',
  relation: 'الارتباط بالمهام الرسمية', idea: 'فكرة المبادرة وتنفيذها', partners: 'الجهات المشتركة بالتنفيذ',
  partnership: 'الشراكات والتعاون', documentation: 'التنظيم والتوثيق', media: 'التغطية الإعلامية',
  categoryNo: 'فئة المستفيدين (رقم)', categoryText: 'نوع الفئات المستفيدة', activityCount: 'عدد الأنشطة',
  spread: 'الانتشار الجغرافي', inKind: 'مواد عينية / لوجستية',
};
const NUMERIC = ['amount', 'hours', 'men', 'women', 'beneficiaries', 'activityCount', 'year', 'quarter'];
// إعداد الحقول قبل وصوله من الخادم: كل الحقول ظاهرة
const BASE_CONFIG = { governorate: { hide: false, def: 'النجف الأشرف' } };
const AUTO_FIELDS = { sector: 'من مجال المبادرة', categoryText: 'من فئات المستفيدين', activityCount: 'من الأنشطة المكتوبة' };
const QUARTERS = ['', 'الأول', 'الثاني', 'الثالث', 'الرابع'];

const PERIODS = {
  1: { label: 'الفصل الأول', quarters: [1], from: '1/1', to: '31/3' },
  2: { label: 'الفصل الثاني', quarters: [2], from: '1/4', to: '30/6' },
  3: { label: 'الفصل الثالث', quarters: [3], from: '1/7', to: '30/9' },
  4: { label: 'الفصل الرابع', quarters: [4], from: '1/10', to: '31/12' },
  h1: { label: 'النصف الأول', quarters: [1, 2], from: '1/1', to: '30/6' },
  h2: { label: 'النصف الثاني', quarters: [3, 4], from: '1/7', to: '31/12' },
};

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const latinDigits = (v) => String(v ?? '').replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0);
const toNumber = (v) => {
  const s = latinDigits(v).replace(/[,\s٬]/g, '');
  return s === '' ? null : Number(s);
};
const fmtNum = (n) => (n == null ? '' : Number(n).toLocaleString('en-US'));
const fmtDate = (s) => (/^\d{4}-\d{2}-\d{2}/.test(s || '') ? s.slice(0, 10).split('-').map(Number).reverse().join('/') : '');
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2));

/** كتابة الرقم بالكلمات (حقل المبلغ في الاستمارة يطلب رقما وكتابة). */
function numberToArabic(n) {
  n = Math.floor(Number(n) || 0);
  if (n <= 0) return 'صفر';
  const ones = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر', 'اثنا عشر',
    'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
  const tens = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const hundreds = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
  const small = (x) => {
    const parts = [];
    if (x >= 100) parts.push(hundreds[Math.floor(x / 100)]);
    x %= 100;
    if (x >= 20) { if (x % 10) parts.push(ones[x % 10]); parts.push(tens[Math.floor(x / 10)]); } else if (x) parts.push(ones[x]);
    return parts.join(' و');
  };
  const scales = [['مليار', 'ملياران', 'مليارات', 1e9], ['مليون', 'مليونان', 'ملايين', 1e6], ['ألف', 'ألفان', 'آلاف', 1e3]];
  const out = [];
  for (const [one, two, many, size] of scales) {
    const c = Math.floor(n / size);
    n %= size;
    if (!c) continue;
    if (c === 1) out.push(one);
    else if (c === 2) out.push(two);
    else {
      const last = c % 100;
      const words = c >= 1000 ? numberToArabic(c) : small(c).replace(/مائتان$/, 'مائتا');
      out.push(words + ' ' + (last >= 3 && last <= 10 ? many : one));
    }
  }
  if (n) out.push(small(n));
  return out.join(' و');
}

/** ما ينقص المبادرة حتى تكتمل في تقرير الوورد. */
function missingOf(r) {
  const need = ['orgName', 'district', 'phone', 'title', 'startDate', 'endDate', 'field'];
  const out = need.filter((k) => !r[k]).map((k) => LABELS[k]);
  if (!r.hours) out.push(LABELS.hours);
  if (!r.beneficiaries) out.push(LABELS.beneficiaries);
  if (!r.men && !r.women) out.push('عدد المتطوعين');
  if (!r.activities.length) out.push(LABELS.activities);
  if (!r.categories.length) out.push(LABELS.categories);
  if (r.hasBudget === 'نعم' && !r.amount) out.push(LABELS.amount);
  return out;
}
