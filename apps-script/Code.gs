/**
 * نظام توثيق المبادرات التطوعية - الجزء الخلفي (Google Apps Script)
 * الجداول في Google Sheets والصور في Google Drive بحساب الشعبة.
 *
 * أول تشغيل: اختر الدالة setup ثم Run، وستظهر كلمة مرور الأدمن في Execution log.
 */

const SHEET_DATA = 'المبادرات';
const SHEET_USERS = 'المستخدمون';
const SHEET_LOG = 'السجل';

// ترتيب الأعمدة في الجدول. النوع: s نص، n رقم، l قائمة (سطر لكل عنصر)
const COLS = [
  ['id', 'رقم المتابعة', 's'], ['status', 'الحالة', 's'], ['year', 'السنة', 'n'], ['quarter', 'الفصل', 'n'],
  ['num', 'رقم المبادرة', 'n'], ['orgName', 'الجهة المنظمة (المدرسة)', 's'], ['governorate', 'المحافظة', 's'],
  ['district', 'القضاء', 's'], ['managerName', 'مسؤول المبادرة', 's'], ['phone', 'هاتف رئيس الجهة', 's'],
  ['title', 'اسم المبادرة', 's'], ['description', 'وصف موجز', 's'], ['hasBudget', 'رصد مبلغ', 's'],
  ['amount', 'المبلغ', 'n'], ['startDate', 'تاريخ البداية', 's'], ['endDate', 'تاريخ النهاية', 's'],
  ['hours', 'عدد الساعات', 'n'], ['field', 'المجال (الوورد)', 's'], ['fieldOther', 'مجال آخر', 's'],
  ['activities', 'الأنشطة', 'l'], ['men', 'المتطوعون رجال', 'n'], ['women', 'المتطوعون نساء', 'n'],
  ['beneficiaries', 'عدد المستفيدين', 'n'], ['categories', 'فئات المستفيدين', 'l'],
  ['categoryOther', 'فئة أخرى', 's'], ['participants', 'المشاركون وعناوينهم الوظيفية', 's'],
  ['notes', 'ملاحظات ومقترحات', 's'], ['sponsor', 'الجهة الراعية', 's'], ['subEntity', 'التشكيل الفرعي', 's'],
  ['managerRole', 'صفة القائم بالمبادرة', 's'], ['sector', 'القطاع (الإكسل)', 's'], ['relation', 'الارتباط بالمهام الرسمية', 's'],
  ['idea', 'فكرة المبادرة', 's'], ['partners', 'الجهات المشتركة', 's'], ['partnership', 'الشراكات والتعاون', 's'],
  ['documentation', 'التنظيم والتوثيق', 's'], ['media', 'التغطية الإعلامية', 's'], ['categoryNo', 'فئة المستفيدين (رقم)', 's'],
  ['categoryText', 'نوع الفئات المستفيدة', 's'], ['activityCount', 'عدد الأنشطة', 'n'], ['spread', 'الانتشار الجغرافي', 's'],
  ['inKind', 'مواد عينية / لوجستية', 's'], ['reviewNote', 'ملاحظة المراجعة', 's'], ['reviewedBy', 'راجعها', 's'],
  ['photos', 'معرفات الصور', 'l'], ['source', 'المصدر', 's'], ['createdAt', 'تاريخ الإدخال', 's'],
  ['updatedAt', 'آخر تعديل', 's'], ['rev', 'نسخة', 'n'], ['clientKey', 'مفتاح الإرسال', 's'],
];
const TYPE = COLS.reduce(function (o, c) { o[c[0]] = c[2]; return o; }, {});

// الحقول التي يملؤها المتقدم، والحقول التي يعدلها الأدمن فقط
const APPLICANT_FIELDS = ['orgName', 'governorate', 'district', 'managerName', 'phone', 'title', 'description', 'hasBudget',
  'amount', 'startDate', 'endDate', 'hours', 'field', 'fieldOther', 'activities', 'men', 'women', 'beneficiaries',
  'categories', 'categoryOther', 'participants', 'notes'];
const ADMIN_FIELDS = APPLICANT_FIELDS.concat(['year', 'quarter', 'sponsor', 'subEntity', 'managerRole', 'sector', 'relation',
  'idea', 'partners', 'partnership', 'documentation', 'media', 'categoryNo', 'categoryText', 'activityCount', 'spread', 'inKind']);

const FIELDS = ['تعليم وتطوير', 'صحة', 'بيئة وزراعة', 'سكن', 'تشغيل', 'إغاثة ومساعدة', 'رياضية', 'أمن مجتمعي', 'أخرى'];
const CATEGORIES = ['طلبة', 'معلمين', 'باحثين عن عمل', 'موظفين', 'مرضى', 'فقراء', 'ايتام', 'كبار السن', 'أطفال', 'نساء',
  'سجناء', 'نازحين ولاجئين', 'مجتمع محلي', 'ذوي الاحتياجات الخاصة', 'مؤسسة حكومية', 'أخرى'];
const FIELD_TO_SECTOR = {
  'تعليم وتطوير': 'التربية والتعليم', 'صحة': 'الصحة والبيئة', 'بيئة وزراعة': 'الزراعة والموارد المائية',
  'سكن': 'الإعمار والإسكان', 'تشغيل': 'العمل والخدمات الاجتماعية', 'إغاثة ومساعدة': 'العمل والخدمات الاجتماعية',
  'رياضية': 'الشباب والرياضة', 'أمن مجتمعي': 'الأمن والدفاع', 'أخرى': 'أخرى',
};
// القيم الثابتة في جدول الوزارة. هذه قيم البداية، وتتغير من تبويب "حقول الاستمارة" في لوحة الأدمن
const DEFAULTS = {
  governorate: 'النجف الأشرف', sponsor: 'وزارة التربية', subEntity: 'المديرية العامة لتربية النجف الأشرف',
  managerRole: 'موظف حكومي', relation: 'مرتبط كليا', idea: 'داخلي', partners: 'إدارة المدرسة',
  partnership: 'بدون شراكة', documentation: 'موثق كليا', media: 'تغطية جزئية', categoryNo: '1', spread: 'محافظة واحدة',
};

// الحقول التي يمكن إخفاؤها من لوحة الأدمن، والقيمة: هل هي مخفية في البداية؟
const CONFIGURABLE = {
  governorate: true, district: false, description: false, hasBudget: false, field: false, participants: false, categories: false, notes: false,
  sponsor: true, subEntity: true, managerRole: true, relation: true, idea: true, partners: false, partnership: false,
  documentation: true, media: false, categoryNo: true, spread: true, inKind: false, sector: true, categoryText: true, activityCount: true,
};
// القوائم المنسدلة التي يعدلها مدير النظام من لوحة الأدمن. هذه خيارات البداية
const LISTS = {
  district: ['النجف', 'الكوفة', 'المناذرة', 'المشخاب', 'الحيدرية', 'العباسية'],
  managerRole: ['مسؤول المبادرة', 'مسؤول حكومي', 'موظف حكومي', 'متطوع (مواطن)', 'فريق تطوعي', 'منظمة غير حكومية', 'نقابات او اتحادات', 'أخرى'],
  relation: ['مرتبط كليا', 'مرتبط جزئيا', 'غير مرتبط'],
  idea: ['داخلي', 'مشترك', 'خارجي'],
  partnership: ['مشاركة كاملة', 'مشاركة جزئية', 'بدون شراكة'],
  documentation: ['موثق كليا', 'موثق جزئيا', 'غير موثق'],
  media: ['تغطية واسعة', 'تغطية جزئية', 'تغطية ضعيفة', 'لا يوجد تغطية'],
  spread: ['محافظة واحدة', 'محافظتين', 'اكثر من محافظتين'],
};
const AUTO_FIELDS = ['sector', 'categoryText', 'activityCount']; // تحسب من حقول أخرى
const MAY_BE_EMPTY = ['description', 'participants', 'notes', 'inKind']; // تخفى حتى بدون قيمة افتراضية

const MAX_PHOTOS = 2;
const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
const SESSION_SECONDS = 21600;

/* ============ الإعداد الأول ============ */

function setup() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('SHEET_ID')) {
    Logger.log('النظام معد مسبقا. ملف البيانات: ' + SpreadsheetApp.openById(props.getProperty('SHEET_ID')).getUrl());
    return;
  }
  const folder = DriveApp.createFolder('العمل التطوعي - بيانات النظام');
  const ss = SpreadsheetApp.create('العمل التطوعي - الجداول');
  DriveApp.getFileById(ss.getId()).moveTo(folder);

  const data = ss.getSheets()[0].setName(SHEET_DATA);
  initSheet_(data, COLS.map(function (c) { return c[1]; }));
  initSheet_(ss.insertSheet(SHEET_USERS), ['اسم المستخدم', 'الاسم', 'الصلاحية', 'فعال', 'salt', 'hash']);
  initSheet_(ss.insertSheet(SHEET_LOG), ['الوقت', 'المستخدم', 'العملية', 'رقم المتابعة', 'التفاصيل']);

  props.setProperties({ SHEET_ID: ss.getId(), FOLDER_ID: folder.getId() });
  const password = randomCode_(10);
  writeUser_({ username: 'admin', name: 'مدير النظام', role: 'owner', active: true }, password);
  Logger.log('تم الإعداد. ملف البيانات: ' + ss.getUrl());
  Logger.log('اسم المستخدم: admin');
  Logger.log('كلمة المرور: ' + password);
  Logger.log('احفظ كلمة المرور الآن وغيرها بعد أول دخول.');
}

/** عند نسيان كلمة مرور الأدمن: شغل هذه الدالة لتوليد كلمة جديدة. */
function resetAdminPassword() {
  const password = randomCode_(10);
  writeUser_({ username: 'admin', name: 'مدير النظام', role: 'owner', active: true }, password);
  Logger.log('كلمة مرور admin الجديدة: ' + password);
}

function initSheet_(sheet, headers) {
  if (sheet.getMaxColumns() < headers.length) sheet.insertColumnsAfter(sheet.getMaxColumns(), headers.length - sheet.getMaxColumns());
  sheet.getRange(1, 1, sheet.getMaxRows(), headers.length).setNumberFormat('@');
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  sheet.setRightToLeft(true);
}

/* ============ نقطة الدخول ============ */

function doGet() {
  return json_({ ok: true, data: 'النظام يعمل' });
}

const PUBLIC_ACTIONS = { submit: submit_, track: track_, resubmit: resubmit_, login: login_, publicFormConfig: publicFormConfig_ };
const ADMIN_ACTIONS = {
  me: function (p, u) { return publicUser_(u); }, logout: logout_, list: list_, photos: photos_, review: review_, save: save_,
  create: create_, addPhoto: addPhoto_, removePhoto: removePhoto_, importRows: importRows_, changePassword: changePassword_,
  formConfig: formConfig_,
};
const OWNER_ACTIONS = { users: users_, saveUser: saveUser_, remove: remove_, saveFormConfig: saveFormConfig_, saveList: saveList_ };

function doPost(e) {
  try {
    const p = JSON.parse(e.postData.contents);
    const has = function (o) { return Object.prototype.hasOwnProperty.call(o, p.action); };
    if (has(PUBLIC_ACTIONS)) return json_({ ok: true, data: PUBLIC_ACTIONS[p.action](p) });
    const user = requireUser_(p.token);
    if (has(ADMIN_ACTIONS)) return json_({ ok: true, data: ADMIN_ACTIONS[p.action](p, user) });
    if (has(OWNER_ACTIONS)) {
      if (user.role !== 'owner') fail_('هذه العملية لمدير النظام فقط.');
      return json_({ ok: true, data: OWNER_ACTIONS[p.action](p, user) });
    }
    fail_('عملية غير معروفة.');
  } catch (err) {
    if (err && err.userMessage) return json_({ ok: false, error: err.userMessage, code: err.code || '', fields: err.fields || null });
    console.error(err && err.stack || err);
    return json_({ ok: false, error: 'حدث خطأ في الخادم. حاول مرة أخرى.', code: 'server' });
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function fail_(message, code, fields) {
  const e = new Error(message);
  e.userMessage = message; e.code = code; e.fields = fields;
  throw e;
}

/* ============ إعداد حقول الاستمارة ============ */

/** لكل حقل: hide هل هو مخفي، و def قيمته الافتراضية، و options خيارات القائمة إن كان قائمة قابلة للتعديل. */
function formConfig_() {
  const props = PropertiesService.getScriptProperties().getProperties();
  const saved = JSON.parse(props.FORM_CONFIG || '{}');
  return Object.keys(CONFIGURABLE).reduce(function (o, k) {
    o[k] = saved[k] || { hide: CONFIGURABLE[k], def: DEFAULTS[k] || '' };
    if (LISTS[k]) o[k].options = props['LIST_' + k] ? JSON.parse(props['LIST_' + k]) : LISTS[k];
    return o;
  }, {});
}

function publicFormConfig_() {
  const all = formConfig_();
  return APPLICANT_FIELDS.reduce(function (o, k) { if (all[k]) o[k] = all[k]; return o; }, {});
}

function saveFormConfig_(p, user) {
  const raw = p.config;
  if (!raw || typeof raw !== 'object') fail_('بيانات غير صالحة.');
  const out = {}, e = {}, now = formConfig_();
  Object.keys(CONFIGURABLE).forEach(function (k) {
    const c = raw[k];
    if (!c) fail_('بيانات ناقصة. حدث الصفحة ثم حاول.');
    const auto = AUTO_FIELDS.indexOf(k) >= 0;
    out[k] = { hide: c.hide === true, def: auto ? '' : text_(c.def, 150).replace(/\n/g, ' ') };
    if (out[k].hide && !out[k].def && !auto && MAY_BE_EMPTY.indexOf(k) < 0) e[k] = 'اكتب القيمة الافتراضية حتى يمكن إخفاء الحقل.';
  });
  // "أخرى" و"نعم" تحتاجان حقلا إضافيا، فلا تصلحان قيمة افتراضية
  const only = function (k, list) { if (out[k].def && list.indexOf(out[k].def) < 0) e[k] = 'اختر من القائمة.'; };
  Object.keys(LISTS).forEach(function (k) { only(k, now[k].options); });
  only('hasBudget', ['لا']);
  only('field', FIELDS.filter(function (x) { return x !== 'أخرى'; }));
  only('categories', CATEGORIES.filter(function (x) { return x !== 'أخرى'; }));
  if (Object.keys(e).length) fail_('راجع الحقول المؤشرة.', 'invalid', e);
  PropertiesService.getScriptProperties().setProperty('FORM_CONFIG', JSON.stringify(out));
  log_(user.username, 'تعديل حقول الاستمارة', '', 'المخفية: ' + Object.keys(out).filter(function (k) { return out[k].hide; }).join(', '));
  return formConfig_();
}

/** يحفظ خيارات قائمة منسدلة واحدة. المبادرات المسجلة لا تتغير. */
function saveList_(p, user) {
  const key = String(p.key || '');
  if (!Object.prototype.hasOwnProperty.call(LISTS, key)) fail_('هذه القائمة غير قابلة للتعديل.');
  const list = (Array.isArray(p.options) ? p.options : []).map(function (x) { return text_(x, 80).replace(/\s+/g, ' '); })
    .filter(function (x, i, all) { return x && all.indexOf(x) === i; });
  if (!list.length) fail_('اكتب خيارا واحدا على الأقل.');
  if (list.length > 40) fail_('40 خيارا كحد أعلى.');
  const def = formConfig_()[key].def;
  if (def && list.indexOf(def) < 0) fail_('"' + def + '" هي القيمة الافتراضية لهذا الحقل. غيرها واحفظ قبل حذفها من القائمة.');
  PropertiesService.getScriptProperties().setProperty('LIST_' + key, JSON.stringify(list));
  log_(user.username, 'تعديل قائمة', '', key + ': ' + list.join('، '));
  return formConfig_();
}

function defaults_(cfg) {
  return Object.keys(cfg).reduce(function (o, k) {
    if (cfg[k].def) o[k] = TYPE[k] === 'l' ? [cfg[k].def] : cfg[k].def;
    return o;
  }, {});
}

/** بيانات المتقدم. الحقل المخفي لا يؤخذ من المتصفح: تبقى قيمته السابقة، أو توضع الافتراضية. */
function applicantData_(raw, before) {
  if (!raw || typeof raw !== 'object') fail_('بيانات غير صالحة.');
  const cfg = publicFormConfig_(), def = defaults_(cfg), fixed = {};
  const hidden = Object.keys(cfg).filter(function (k) { return cfg[k].hide; });
  hidden.forEach(function (k) {
    const old = before && before[k];
    fixed[k] = old && old.length ? old : def[k] || '';
  });
  const data = cleanFields_(Object.assign({}, raw, fixed), APPLICANT_FIELDS);
  validateComplete_(data, hidden);
  Object.keys(cfg).forEach(function (k) {
    if (!cfg[k].options || cfg[k].hide || (before && before[k] === data[k])) return;
    if (cfg[k].options.indexOf(data[k]) < 0) { const e = {}; e[k] = 'اختر من القائمة.'; fail_('راجع الحقول المؤشرة.', 'invalid', e); }
  });
  return data;
}

/* ============ المتقدمون ============ */

function submit_(p) {
  if (p.website) fail_('تعذر قبول الطلب.'); // حقل مخفي لا يملؤه إلا البرامج الآلية
  const data = applicantData_(p.data);
  const blobs = readPhotos_(p.photos);
  if (blobs.length !== MAX_PHOTOS) fail_('يجب إرفاق صورتين.', 'invalid', { photos: 'أرفق صورتين.' });
  const clientKey = text_(p.clientKey, 60);
  const previous = clientKey && readAll_().filter(function (r) { return r.clientKey === clientKey; })[0];
  if (previous) return { id: previous.id };
  limit_('submit:' + data.phone, 15, 3600);
  limit_('submit:all', 300, 3600);
  return { id: insert_(data, blobs, { status: 'pending', source: 'form', clientKey: clientKey }, 'متقدم').id };
}

function track_(p) {
  const r = findForApplicant_(p);
  const out = { id: r.id, status: r.status, title: r.title, orgName: r.orgName, reviewNote: '', num: null };
  if (r.status === 'returned' || r.status === 'rejected') out.reviewNote = r.reviewNote;
  if (r.status === 'approved') { out.num = r.num; out.quarter = r.quarter; out.year = r.year; }
  if (r.status === 'returned') {
    out.data = {};
    APPLICANT_FIELDS.forEach(function (k) { out.data[k] = r[k]; });
    out.photoCount = r.photos.length;
  }
  return out;
}

function resubmit_(p) {
  const before = findForApplicant_(p);
  if (before.status !== 'returned') fail_('هذا الطلب غير مفتوح للتعديل.');
  const data = applicantData_(p.data, before);
  const blobs = readPhotos_(p.photos);
  if (blobs.length ? blobs.length !== MAX_PHOTOS : before.photos.length !== MAX_PHOTOS) fail_('يجب إرفاق صورتين.', 'invalid', { photos: 'أرفق صورتين.' });
  const period = periodOf_(data.startDate);
  const ids = blobs.length ? savePhotos_(blobs, period.year, period.quarter, before.id) : null;
  try {
    withLock_(function () {
      const found = findRow_(before.id);
      if (found.rec.status !== 'returned') fail_('هذا الطلب غير مفتوح للتعديل.');
      const rec = Object.assign(found.rec, data, period, derived_(data), { status: 'pending' });
      if (ids) rec.photos = ids;
      writeRow_(found.row, rec);
      log_('متقدم', 'إعادة إرسال', rec.id, '');
    });
  } catch (e) { trash_(ids); throw e; }
  if (ids) trash_(before.photos);
  return { id: before.id };
}

function findForApplicant_(p) {
  const id = text_(p.id, 20).toUpperCase();
  const phone = phone_(p.phone);
  limit_('track:' + phone, 30, 600);
  const r = readAll_().filter(function (x) { return x.id === id && x.phone && x.phone === phone && x.status !== 'deleted'; })[0];
  if (!r) fail_('لم نجد طلبا بهذا الرقم والهاتف. تأكد منهما وحاول مرة أخرى.');
  return r;
}

/* ============ لوحة الأدمن ============ */

function list_() {
  return readAll_().filter(function (r) { return r.status !== 'deleted'; }).map(function (r) { delete r.clientKey; return r; });
}

function photos_(p) {
  const ids = (p.ids || []).slice(0, 6);
  const allowed = {};
  readAll_().forEach(function (r) { r.photos.forEach(function (id) { allowed[id] = true; }); });
  return ids.map(function (id) {
    if (!allowed[id]) return { id: id, data: null };
    try {
      return { id: id, data: Utilities.base64Encode(DriveApp.getFileById(id).getBlob().getBytes()) };
    } catch (e) { return { id: id, data: null }; }
  });
}

function review_(p, user) {
  const map = { approve: 'approved', 'return': 'returned', reject: 'rejected', reopen: 'pending' };
  const labels = { approve: 'موافقة', 'return': 'إرجاع للتصحيح', reject: 'رفض', reopen: 'إعادة للمراجعة' };
  if (!Object.prototype.hasOwnProperty.call(map, p.decision)) fail_('قرار غير معروف.');
  const note = text_(p.note, 500);
  if ((p.decision === 'return' || p.decision === 'reject') && !note) fail_('اكتب السبب حتى يطلع عليه المتقدم.');
  return mutate_(p, user, labels[p.decision], note, function (r, all) {
    if (p.decision === 'return' && !r.phone) fail_('لا يمكن إرجاع مبادرة بدون رقم هاتف، عدلها من اللوحة مباشرة.');
    if (p.decision === 'approve' && !(r.year && r.quarter)) fail_('حدد السنة والفصل قبل الموافقة.');
    r.status = map[p.decision];
    r.reviewNote = note;
    r.reviewedBy = user.name;
    if (r.status !== 'approved') r.num = null;
    else if (!r.num) r.num = nextNum_(all, r.year, r.quarter, r.id);
  });
}

function save_(p, user) {
  const data = cleanFields_(p.data, ADMIN_FIELDS);
  validateFormats_(data);
  return mutate_(p, user, 'تعديل', '', function (r, all) {
    const y = r.year, q = r.quarter;
    Object.assign(r, data);
    if (r.status === 'approved') {
      if (!(r.year && r.quarter)) fail_('السنة والفصل مطلوبان للمبادرة المعتمدة.');
      if (r.year !== y || r.quarter !== q) r.num = nextNum_(all, r.year, r.quarter, r.id);
    }
  });
}

function create_(p, user) {
  const data = cleanFields_(p.data, ADMIN_FIELDS);
  validateFormats_(data);
  if (!data.title) fail_('اسم المبادرة مطلوب.', 'invalid', { title: 'مطلوب.' });
  if (!data.startDate && !(data.year && data.quarter)) fail_('حدد تاريخ البداية أو السنة والفصل.');
  const blobs = readPhotos_(p.photos);
  return forAdmin_(insert_(data, blobs, { status: 'approved', source: 'admin', reviewedBy: user.name }, user.username));
}

function addPhoto_(p, user) {
  const blob = readPhotos_([p.photo])[0];
  if (!blob) fail_('الصورة غير صالحة.');
  const r = findRow_(p.id).rec;
  if (r.photos.length >= MAX_PHOTOS) fail_('الحد الأعلى صورتان. احذف صورة أولا.');
  const ids = savePhotos_([blob], r.year, r.quarter, r.id);
  try {
    return mutate_(p, user, 'إضافة صورة', '', function (rec) {
      if (rec.photos.length >= MAX_PHOTOS) fail_('الحد الأعلى صورتان. احذف صورة أولا.');
      rec.photos = rec.photos.concat(ids);
    });
  } catch (e) { trash_(ids); throw e; }
}

function removePhoto_(p, user) {
  const out = mutate_(p, user, 'حذف صورة', p.photoId, function (r) {
    if (r.photos.indexOf(p.photoId) < 0) fail_('الصورة غير موجودة.');
    r.photos = r.photos.filter(function (id) { return id !== p.photoId; });
  });
  trash_([p.photoId]);
  return out;
}

function remove_(p, user) {
  mutate_(p, user, 'حذف مبادرة', '', function (r) { r.status = 'deleted'; r.num = null; });
  return true;
}

function importRows_(p, user) {
  const rows = p.rows || [];
  if (!rows.length || rows.length > 500) fail_('عدد الصفوف يجب أن يكون بين 1 و500.');
  const clean = rows.map(function (raw, i) {
    const d = cleanFields_(raw, ADMIN_FIELDS);
    if (!(d.year && d.quarter)) fail_('الصف ' + (i + 1) + ': السنة والفصل مطلوبان.');
    return d;
  });
  const blobs = rows.map(function (raw) { return readPhotos_(raw.photos); });
  const ids = clean.map(function () { return randomCode_(8); });
  const photos = [];
  try {
    clean.forEach(function (d, i) { photos.push(blobs[i].length ? savePhotos_(blobs[i], d.year, d.quarter, ids[i]) : []); });
    return importSave_(clean, ids, photos, user);
  } catch (e) {
    photos.forEach(trash_);
    throw e;
  }
}

function importSave_(clean, ids, photos, user) {
  // ملفات الإكسل القديمة تأخذ ثوابت جدول الوزارة فقط، لا القيم الافتراضية لباقي الحقول
  const current = defaults_(formConfig_()), fixed = {};
  Object.keys(DEFAULTS).forEach(function (k) { if (current[k]) fixed[k] = current[k]; });
  return withLock_(function () {
    const all = readAll_();
    const now = new Date().toISOString();
    const recs = clean.map(function (d, i) {
      const r = Object.assign(blank_(), fixed, d, {
        id: ids[i], photos: photos[i], status: 'approved', source: 'import', createdAt: now, updatedAt: now, rev: 1, reviewedBy: user.name,
      });
      r.num = nextNum_(all, r.year, r.quarter, r.id);
      all.push(r);
      return r;
    });
    appendRows_(recs);
    log_(user.username, 'استيراد', '', recs.length + ' مبادرة');
    return { count: recs.length };
  });
}

/* ============ المستخدمون والدخول ============ */

function login_(p) {
  const username = text_(p.username, 40).toLowerCase();
  const cache = CacheService.getScriptCache();
  const key = 'fail:' + username;
  const fails = Number(cache.get(key) || 0);
  if (fails >= 6) fail_('محاولات كثيرة. انتظر 10 دقائق ثم حاول.');
  const u = readUsers_().filter(function (x) { return x.username === username; })[0];
  const hash = hash_(String(p.password || ''), u ? u.salt : 'x');
  if (!u || !u.active || hash !== u.hash) {
    cache.put(key, String(fails + 1), 600);
    fail_('اسم المستخدم أو كلمة المرور غير صحيحة.');
  }
  cache.remove(key);
  const token = Utilities.getUuid() + Utilities.getUuid();
  cache.put('session:' + token, username + '|' + u.salt, SESSION_SECONDS);
  return { token: token, user: publicUser_(u) };
}

function requireUser_(token) {
  const v = token && CacheService.getScriptCache().get('session:' + token);
  if (v) {
    const u = readUsers_().filter(function (x) { return x.username + '|' + x.salt === v; })[0];
    if (u && u.active) return u; // تغيير كلمة المرور يغير salt فتنتهي الجلسات القديمة
  }
  fail_('انتهت الجلسة. سجل الدخول من جديد.', 'auth');
}

function logout_(p) { CacheService.getScriptCache().remove('session:' + p.token); return true; }

function changePassword_(p, user) {
  if (hash_(String(p.current || ''), user.salt) !== user.hash) fail_('كلمة المرور الحالية غير صحيحة.');
  checkPassword_(p.password);
  const saved = writeUser_(user, p.password);
  CacheService.getScriptCache().put('session:' + p.token, saved.username + '|' + saved.salt, SESSION_SECONDS);
  return true;
}

function users_() { return readUsers_().map(publicUser_); }

function saveUser_(p, user) {
  const username = text_(p.username, 40).toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) fail_('اسم المستخدم: حروف إنكليزية وأرقام، 3 على الأقل.');
  const name = text_(p.name, 80);
  if (!name) fail_('الاسم مطلوب.');
  const existing = readUsers_().filter(function (x) { return x.username === username; })[0];
  if (p.isNew && existing) fail_('اسم المستخدم موجود مسبقا.');
  if (!p.isNew && !existing) fail_('المستخدم غير موجود.');
  if (username === user.username && (p.active === false || p.role !== 'owner')) fail_('لا يمكنك إيقاف حسابك أو تغيير صلاحيته.');
  if (p.isNew || p.password) checkPassword_(p.password);
  writeUser_(Object.assign({}, existing, { username: username, name: name, role: p.role === 'owner' ? 'owner' : 'admin', active: p.active !== false }), p.password);
  log_(user.username, 'حفظ مستخدم', '', username);
  return users_();
}

function checkPassword_(v) { if (String(v || '').length < 8) fail_('كلمة المرور يجب ألا تقل عن 8 أحرف.'); }
function publicUser_(u) { return { username: u.username, name: u.name, role: u.role, active: u.active }; }

function readUsers_() {
  const sh = sheet_(SHEET_USERS);
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues().map(function (v, i) {
    return { row: i + 2, username: String(v[0]), name: String(v[1]), role: String(v[2]), active: String(v[3]) === 'نعم', salt: String(v[4]), hash: String(v[5]) };
  });
}

function writeUser_(u, password) {
  return withLock_(function () {
    const existing = readUsers_().filter(function (x) { return x.username === u.username; })[0];
    const salt = password ? Utilities.getUuid() : existing.salt;
    const hash = password ? hash_(String(password), salt) : existing.hash;
    const sh = sheet_(SHEET_USERS);
    const row = existing ? existing.row : sh.getLastRow() + 1;
    writeCells_(sh, row, [[u.username, u.name, u.role, u.active ? 'نعم' : 'لا', salt, hash]]);
    return Object.assign({}, u, { salt: salt, hash: hash });
  });
}

function hash_(password, salt) {
  let v = Utilities.newBlob(salt + '|' + password).getBytes();
  const key = Utilities.newBlob(salt).getBytes();
  for (let i = 0; i < 300; i++) v = Utilities.computeHmacSha256Signature(v, key);
  return Utilities.base64Encode(v);
}

/* ============ التنظيف والتحقق ============ */

function text_(v, max) {
  return String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\ufffe\uffff]/g, ' ').trim().slice(0, max || 1000);
}
function digits_(v) {
  return String(v == null ? '' : v).replace(/[٠-٩]/g, function (d) { return d.charCodeAt(0) - 0x660; }).replace(/[۰-۹]/g, function (d) { return d.charCodeAt(0) - 0x6f0; });
}
function phone_(v) {
  const d = digits_(v).replace(/\D/g, '').replace(/^(00)?964/, '0').replace(/^00/, '0');
  return /^7\d{9}$/.test(d) ? '0' + d : d.slice(0, 15);
}
function number_(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(digits_(v).replace(/[,\s٬]/g, ''));
  return isFinite(n) && n >= 0 && n <= 1e12 ? n : NaN;
}

function cleanFields_(raw, allowed) {
  if (!raw || typeof raw !== 'object') fail_('بيانات غير صالحة.');
  const out = {}, bad = {};
  allowed.forEach(function (k) {
    if (raw[k] === undefined) return;
    if (k === 'phone') out[k] = phone_(raw[k]);
    else if (TYPE[k] === 'n') { out[k] = number_(raw[k]); if (out[k] !== out[k]) bad[k] = 'اكتب رقما صحيحا.'; }
    else if (TYPE[k] === 'l') out[k] = (Array.isArray(raw[k]) ? raw[k] : []).slice(0, 20).map(function (x) { return text_(x, 200).replace(/\n/g, ' '); }).filter(String);
    else out[k] = text_(raw[k], k === 'participants' ? 4000 : k === 'description' || k === 'notes' ? 1000 : 200);
  });
  if (Object.keys(bad).length) fail_('بعض الأرقام غير صحيحة.', 'invalid', bad);
  if (out.hasBudget === 'لا') out.amount = null;
  if (out.field !== undefined && out.field !== 'أخرى') out.fieldOther = '';
  if (out.categories && out.categories.indexOf('أخرى') < 0) out.categoryOther = '';
  return out;
}

function validateFormats_(d) {
  const e = {};
  const date = function (k) { if (d[k] && !isDate_(d[k])) e[k] = 'تاريخ غير صحيح.'; };
  date('startDate'); date('endDate');
  if (d.startDate && d.endDate && !e.startDate && !e.endDate && d.endDate < d.startDate) e.endDate = 'تاريخ النهاية قبل تاريخ البداية.';
  if (d.phone && !/^0\d{10}$/.test(d.phone)) e.phone = 'رقم الهاتف 11 رقما.';
  if (d.hasBudget && ['نعم', 'لا'].indexOf(d.hasBudget) < 0) e.hasBudget = 'اختر نعم أو لا.';
  if (d.field && FIELDS.indexOf(d.field) < 0) e.field = 'اختر من القائمة.';
  if (d.categories && d.categories.some(function (c) { return CATEGORIES.indexOf(c) < 0; })) e.categories = 'اختر من القائمة.';
  if (d.activities && d.activities.length > 3) e.activities = 'ثلاثة أنشطة كحد أعلى.';
  ['men', 'women', 'beneficiaries', 'amount', 'activityCount'].forEach(function (k) { if (d[k] != null && d[k] % 1) e[k] = 'اكتب رقما بدون كسور.'; });
  if (d.quarter != null && [1, 2, 3, 4].indexOf(d.quarter) < 0) e.quarter = 'الفصل من 1 إلى 4.';
  if (d.year != null && (d.year % 1 || d.year < 2020 || d.year > 2100)) e.year = 'سنة غير صحيحة.';
  if (Object.keys(e).length) fail_('راجع الحقول المؤشرة.', 'invalid', e);
}

function validateComplete_(d, hidden) {
  validateFormats_(d);
  const e = {}, req = 'هذا الحقل مطلوب.';
  ['orgName', 'governorate', 'district', 'managerName', 'phone', 'title', 'description', 'hasBudget', 'startDate', 'endDate',
    'field', 'participants'].forEach(function (k) { if (!d[k]) e[k] = req; });
  if (d.managerName && d.managerName.split(/\s+/).length < 3) e.managerName = 'اكتب الاسم الثلاثي.';
  if (d.hasBudget === 'نعم' && !(d.amount > 0)) e.amount = 'اكتب المبلغ بالدينار.';
  if (!(d.hours > 0)) e.hours = req;
  if (!(d.beneficiaries > 0)) e.beneficiaries = req;
  if (d.men == null) e.men = 'اكتب 0 إذا لا يوجد.';
  if (d.women == null) e.women = 'اكتب 0 إذا لا يوجد.';
  if (d.men === 0 && d.women === 0) e.men = 'يجب أن يكون هناك متطوع واحد على الأقل.';
  if (!d.activities || !d.activities.length) e.activities = 'اكتب نشاطا واحدا على الأقل.';
  if (!d.categories || !d.categories.length) e.categories = 'اختر فئة واحدة على الأقل.';
  if (d.field === 'أخرى' && !d.fieldOther) e.fieldOther = req;
  if (d.categories && d.categories.indexOf('أخرى') >= 0 && !d.categoryOther) e.categoryOther = req;
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  if (d.endDate && d.endDate > tomorrow) e.endDate = 'لا يمكن توثيق مبادرة قبل انتهائها.';
  if (d.startDate && d.startDate < '2020-01-01') e.startDate = 'تاريخ غير صحيح.';
  hidden.forEach(function (k) { delete e[k]; });
  if (Object.keys(e).length) fail_('راجع الحقول المؤشرة.', 'invalid', e);
}

function isDate_(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
}

function readPhotos_(list) {
  return (Array.isArray(list) ? list : []).slice(0, MAX_PHOTOS).map(function (b64) {
    let bytes;
    try { bytes = Utilities.base64Decode(String(b64 || '')); } catch (e) { fail_('الصورة غير صالحة.'); }
    if (bytes.length > MAX_PHOTO_BYTES) fail_('حجم الصورة كبير جدا.');
    if ((bytes[0] & 255) !== 0xff || (bytes[1] & 255) !== 0xd8) fail_('الصورة يجب أن تكون بصيغة JPG.');
    return bytes;
  });
}

function limit_(key, max, seconds) {
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get('lim:' + key) || 0);
  if (n >= max) fail_('طلبات كثيرة خلال وقت قصير. حاول بعد قليل.');
  cache.put('lim:' + key, String(n + 1), seconds);
}

/* ============ التخزين ============ */

function periodOf_(date) {
  return { year: Number(date.slice(0, 4)), quarter: Math.ceil(Number(date.slice(5, 7)) / 3) };
}

function derived_(d) {
  const out = {};
  if (d.field) out.sector = FIELD_TO_SECTOR[d.field];
  if (d.categories) out.categoryText = d.categories.map(function (c) { return c === 'أخرى' ? d.categoryOther : c; }).join('، ').slice(0, 200);
  if (d.activities) out.activityCount = d.activities.length || null;
  return out;
}

function blank_() {
  return COLS.reduce(function (o, c) { o[c[0]] = c[2] === 'n' ? null : c[2] === 'l' ? [] : ''; return o; }, {});
}

/** يضيف مبادرة جديدة. الصور ترفع أولا، وإذا فشل الحفظ تحذف. */
function insert_(data, blobs, extra, actor) {
  const now = new Date().toISOString();
  const auto = Object.assign({}, defaults_(formConfig_()), derived_(data), data.startDate ? periodOf_(data.startDate) : {});
  const rec = Object.assign(blank_(), auto, { createdAt: now, updatedAt: now, rev: 1 });
  // قيم الأدمن المكتوبة تتقدم على القيم التلقائية، والفارغة لا تمسحها
  Object.keys(data).forEach(function (k) {
    if (!(k in auto) || (data[k] !== '' && data[k] !== null)) rec[k] = data[k];
  });
  Object.assign(rec, extra, { id: randomCode_(8) });
  const ids = blobs.length ? savePhotos_(blobs, rec.year, rec.quarter, rec.id) : [];
  rec.photos = ids;
  try {
    withLock_(function () {
      if (rec.status === 'approved') rec.num = nextNum_(readAll_(), rec.year, rec.quarter, rec.id);
      appendRows_([rec]);
      log_(actor, 'إضافة', rec.id, rec.title);
    });
  } catch (e) { trash_(ids); throw e; }
  return rec;
}

function mutate_(p, user, label, detail, fn) {
  return withLock_(function () {
    const all = readAll_();
    const found = findRow_(p.id, all);
    if (Number(p.rev) !== found.rec.rev) fail_('عدل مستخدم آخر هذه المبادرة قبلك. حدث القائمة ثم حاول.', 'conflict');
    fn(found.rec, all);
    writeRow_(found.row, found.rec);
    log_(user.username, label, found.rec.id, detail);
    return forAdmin_(found.rec);
  });
}

function forAdmin_(r) { const o = Object.assign({}, r); delete o.clientKey; return o; }

function nextNum_(all, year, quarter, exceptId) {
  return all.reduce(function (m, r) {
    return r.id !== exceptId && r.status === 'approved' && r.year === year && r.quarter === quarter ? Math.max(m, r.num || 0) : m;
  }, 0) + 1;
}

function readAll_() {
  const sh = sheet_(SHEET_DATA);
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, COLS.length).getValues().map(function (v) {
    const r = {};
    COLS.forEach(function (c, i) {
      let x = v[i];
      if (x instanceof Date) x = Utilities.formatDate(x, Session.getScriptTimeZone(), 'yyyy-MM-dd');
      if (c[2] === 'n') { const n = number_(x); r[c[0]] = n === n ? n : null; }
      else if (c[2] === 'l') r[c[0]] = String(x).split('\n').map(function (s) { return s.trim(); }).filter(String);
      else r[c[0]] = String(x);
    });
    if (r.phone) r.phone = phone_(r.phone);
    return r;
  });
}

function findRow_(id, all) {
  all = all || readAll_();
  for (let i = 0; i < all.length; i++) if (id && all[i].id === id && all[i].status !== 'deleted') return { row: i + 2, rec: all[i] };
  fail_('المبادرة غير موجودة. حدث القائمة.');
}

function toRow_(r) {
  return COLS.map(function (c) {
    const v = r[c[0]];
    return v == null ? '' : c[2] === 'l' ? v.join('\n') : String(v);
  });
}

function writeRow_(row, rec) {
  rec.rev = (rec.rev || 0) + 1;
  rec.updatedAt = new Date().toISOString();
  writeCells_(sheet_(SHEET_DATA), row, [toRow_(rec)]);
}

function appendRows_(recs) {
  const sh = sheet_(SHEET_DATA);
  writeCells_(sh, sh.getLastRow() + 1, recs.map(toRow_));
}

/** كتابة كنص صرف: الفاصلة العليا تمنع تفسير النص كمعادلة. */
function writeCells_(sh, row, values) {
  const missing = row + values.length - 1 - sh.getMaxRows();
  if (missing > 0) sh.insertRowsAfter(sh.getMaxRows(), missing + 50);
  sh.getRange(row, 1, values.length, values[0].length).setNumberFormat('@').setValues(values.map(function (r) {
    return r.map(function (v) { return /^[=+\-@']/.test(v) ? "'" + v : v; });
  }));
}

function log_(who, action, id, detail) {
  const sh = sheet_(SHEET_LOG);
  writeCells_(sh, sh.getLastRow() + 1, [[new Date().toISOString(), who, action, id, String(detail || '').slice(0, 300)]]);
}

let ss_ = null;
function sheet_(name) {
  if (!ss_) {
    const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
    if (!id) fail_('النظام غير معد بعد. شغل الدالة setup.');
    ss_ = SpreadsheetApp.openById(id);
  }
  return ss_.getSheetByName(name);
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) fail_('النظام مشغول. حاول بعد لحظات.');
  try {
    const out = fn();
    SpreadsheetApp.flush();
    return out;
  } finally { lock.releaseLock(); }
}

function savePhotos_(blobs, year, quarter, id) {
  const root = DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('FOLDER_ID'));
  const folder = child_(child_(root, 'صور ' + (year || 'بدون سنة')), 'الفصل ' + (quarter || '-'));
  const ids = [];
  try {
    blobs.forEach(function (bytes, i) {
      ids.push(folder.createFile(Utilities.newBlob(bytes, 'image/jpeg', id + '-' + (i + 1) + '.jpg')).getId());
    });
  } catch (e) { trash_(ids); throw e; }
  return ids;
}

function child_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function trash_(ids) {
  (ids || []).forEach(function (id) { try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { console.warn('تعذر حذف ' + id); } });
}

function randomCode_(n) {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // بدون الحروف المتشابهة
  let out = '';
  while (out.length < n) {
    const hex = Utilities.getUuid().replace(/-/g, '');
    // البايتات 0-5 فقط: الباقي فيه بتات ثابتة
    for (let i = 0; i < 12 && out.length < n; i += 2) {
      const b = parseInt(hex.substr(i, 2), 16);
      if (b < 248) out += abc[b % 31];
    }
  }
  return out;
}
