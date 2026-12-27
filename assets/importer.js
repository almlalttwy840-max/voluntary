// قراءة جداول الإكسل القديمة وتحويلها إلى مبادرات
const Importer = {
  // عناوين الأعمدة كما هي في جدول الوزارة. الترتيب مهم: الأدق أولا
  HEADERS: [
    ['men', /المتطوعون من الرجال/], ['women', /المتطوعون من النساء/], ['total', /مجموع المتطوع/], ['managerRole', /^صفة القائم/],
    ['managerName', /مسؤول/], ['num', /^رقم المبادرة/], ['title', /^اسم المبادرة/], ['sponsor', /الجهة الراعية/], ['subEntity', /التشكيل الفرعي/],
    ['governorate', /مكان تنفيذ/], ['sector', /مجال المبادرة/], ['relation', /ارتباط المبادرة/], ['idea', /فكرة المبادرة/], ['partners', /الجهات المشتركة/],
    ['partnership', /الشراكات/], ['documentation', /التنظيم والتوثيق/], ['media', /التغطية/], ['categoryNo', /^فئة المستفيدين/],
    ['categoryText', /نوع الفئات/], ['activityCount', /عدد الأنشطة/], ['spread', /الانتشار/], ['beneficiaries', /عدد المستفيدين/],
    ['amount', /مبالغ مالية/], ['inKind', /مواد عينية/], ['hours', /عدد الساعات/], ['notes', /الملاحظات/],
    ['orgName', /الجهة المنظمة|اسم المدرسة/], ['phone', /هاتف/], ['district', /القضاء/], ['startDate', /تاريخ البد|بدأت/], ['endDate', /تاريخ النهاية|تاريخ الانتهاء|انتهت/], ['quarter', /^الفصل$/],
  ],
  SECTOR_TO_FIELD: { 'التربية والتعليم': 'تعليم وتطوير', 'الزراعة والموارد المائية': 'بيئة وزراعة', 'الإعمار والإسكان': 'سكن', 'الشباب والرياضة': 'رياضية', 'الأمن والدفاع': 'أمن مجتمعي' },

  value(cell) {
    let v = cell.value;
    if (v && typeof v === 'object' && !(v instanceof Date)) v = v.richText ? v.richText.map((t) => t.text).join('') : 'result' in v || 'formula' in v || 'sharedFormula' in v ? v.result : v.text ?? null;
    if (v && typeof v === 'object' && !(v instanceof Date)) v = null; // قيمة خطأ من معادلة
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    return typeof v === 'string' ? v.replace(/\u00a0/g, ' ').trim() : v ?? '';
  },
  /** الفترة من التواريخ في العنوان. اسم الفصل المكتوب لا يعتمد لأنه خاطئ في بعض الملفات. */
  period(text) {
    const t = latinDigits(text);
    const m = /من\s*(\d+)\/(\d+)\s*لغاية\s*(?:20\d\d\/)?(\d+)\/(\d+)/.exec(t);
    if (!m) return null;
    // التاريخ يكتب شهر/يوم أو يوم/شهر. اليوم في البداية هو 1 وفي النهاية 28 فأكثر
    const from = Number(m[2]) === 1 ? Number(m[1]) : Number(m[2]);
    const to = Number(m[4]) > 12 ? Number(m[3]) : Number(m[4]);
    const year = /20\d\d/.exec(t);
    const q1 = Math.ceil(from / 3), q2 = Math.ceil(to / 3);
    // عنوان يغطي أكثر من فصل لا يحدد فصل كل صف، فيختاره المستخدم
    return { quarter: q1 === q2 && q1 >= 1 && q1 <= 4 ? q1 : null, year: year ? Number(year[0]) : null };
  },
  quarterOf(v) {
    const s = latinDigits(v);
    const i = ['', 'أول|اول|^1$', 'ثاني|^2$', 'ثالث|^3$', 'رابع|^4$'].findIndex((p) => p && new RegExp(p).test(s));
    return i > 0 ? i : null;
  },

  async read(buffer) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const rows = [];
    let empty = 0;
    for (const ws of wb.worksheets) {
      let map = null, headerAt = 0, period = this.period(ws.name) || {};
      if (!period.quarter && /فصل/.test(ws.name)) period.quarter = this.quarterOf(ws.name);
      for (let i = 1; i <= ws.rowCount; i++) {
        const row = ws.getRow(i);
        const cells = [];
        row.eachCell({ includeEmpty: false }, (c, n) => { if (!c.isMerged || c.master === c) cells.push([n, this.value(c)]); });
        if (!cells.length) continue;
        const title = cells.find(([, v]) => typeof v === 'string' && /لغاية/.test(v));
        if (title) { period = this.period(title[1]) || period; continue; }
        const isHeader = cells.some(([, v]) => /^اسم المبادرة/.test(v)) && cells.some(([, v]) => /مسؤول|الجهة/.test(v));
        if (isHeader || (map && i <= headerAt + 2 && !map.done)) {
          if (isHeader) { map = {}; headerAt = i; }
          for (const [n, v] of cells) {
            const hit = this.HEADERS.find(([k, re]) => !(k in map) && re.test(String(v)));
            if (hit) map[hit[0]] = n;
          }
          if (isHeader || cells.some(([, v]) => /المتطوعون|مبالغ|عدد الأنشطة/.test(v))) continue;
          map.done = true;
        }
        if (!map || cells.some(([, v]) => /^Column\d+$/.test(v))) continue;
        const at = (k) => (map[k] ? this.value(row.getCell(map[k])) : '');
        if (!at('title') && !at('managerName')) continue;
        // صفوف القالب الجاهزة: فيها القيم الثابتة فقط
        if (!at('managerName') && !at('men') && !at('women') && !at('beneficiaries') && !at('hours')) { empty++; continue; }
        rows.push(this.record(at, period, `${ws.name}، صف ${i}`));
      }
    }
    return { rows, empty };
  },

  /** حزمة جاهزة: ملف zip فيه data.json ومجلد photos. */
  async readPackage(buffer) {
    const zip = await JSZip.loadAsync(buffer);
    const file = zip.file('data.json');
    if (!file) throw new Error('no data.json');
    const rows = JSON.parse(await file.async('string'));
    for (const r of rows) r.photos = (r.photos || []).map((p) => zip.file(p)).filter(Boolean);
    return { rows, empty: 0 };
  },

  record(at, period, where) {
    const d = { warn: [] };
    for (const [k] of this.HEADERS) {
      if (k === 'num' || k === 'total' || k === 'quarter') continue;
      const v = at(k);
      if (v === '') continue;
      if (NUMERIC.includes(k)) {
        const n = toNumber(v);
        if (n >= 0) d[k] = n; else d.warn.push(`${LABELS[k]}: ${v}`);
      } else d[k] = String(v).replace(/\s+/g, ' ');
    }
    for (const k of ['men', 'women', 'beneficiaries', 'amount', 'activityCount']) if (d[k] % 1) { d.warn.push(`${LABELS[k]}: ${d[k]}`); delete d[k]; }
    for (const k of ['startDate', 'endDate']) if (d[k] && !/^\d{4}-\d{2}-\d{2}$/.test(d[k])) { d.warn.push(`${LABELS[k]}: ${d[k]}`); delete d[k]; }
    if (d.amount > 0) d.hasBudget = 'نعم'; else delete d.amount;
    if (this.SECTOR_TO_FIELD[d.sector]) d.field = this.SECTOR_TO_FIELD[d.sector];
    if (/طلاب|طلبة|تلاميذ|طالبات/.test(d.categoryText || '')) d.categories = ['طلبة'];
    d.quarter = this.quarterOf(at('quarter')) || period.quarter || null;
    d.year = period.year || null;
    d.where = where;
    return d;
  },
  key: (r) => [r.managerName, r.title, r.men || 0, r.women || 0, r.beneficiaries || 0, r.amount || 0, r.hours || 0, r.activityCount || 0, r.sector].map((x) => String(x ?? '').replace(/\s+/g, ' ').trim()).join('|'),
};
