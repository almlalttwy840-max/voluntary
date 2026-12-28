// لوحة الأدمن
const $ = (id) => document.getElementById(id);
const view = $('view'), dlg = $('dlg');
const STATUS = { pending: 'قيد المراجعة', approved: 'معتمدة', returned: 'مرجعة للتصحيح', rejected: 'مرفوضة' };
const photoCache = {};
let user = null, records = [], tab = 'review';
let filters = { q: '', year: '', quarter: '', status: '', miss: '' };
let imported = null;
let config = BASE_CONFIG;

/* ---------- أدوات ---------- */
let toastTimer;
const toastEl = $('toast');
function toast(msg, bad) {
  toastEl.textContent = msg;
  toastEl.className = 'toast' + (bad ? ' bad' : '');
  toastEl.hidden = false;
  // النافذة المفتوحة تغطي الصفحة، فننقل الرسالة داخلها
  (dlg.open ? dlg : document.body).append(toastEl);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, bad ? 7000 : 3500);
}
dlg.addEventListener('close', () => document.body.append(toastEl));
/** يعطل الزر أثناء العملية ويعرض الخطأ إن حدث. */
async function busy(btn, fn) {
  if (btn) btn.disabled = true;
  try { return await fn(); } catch (e) {
    if (e.code === 'auth') { signOut(e.message); return undefined; }
    if (!(e instanceof ApiError)) console.error(e);
    toast(e instanceof ApiError ? e.message : 'حدث خطأ غير متوقع: ' + e.message, true);
    if (e.code === 'conflict') { dlg.close(); await load(); }
    if (e.fields && dlg.open) { const f = dlg.querySelector('form'); if (f) FieldKit.errors(f, e.fields); }
    return undefined;
  } finally { if (btn) btn.disabled = false; }
}
function script(src) {
  return new Promise((ok, no) => {
    if (document.querySelector(`script[src="${src}"]`)?.dataset.ready) return ok();
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => { s.dataset.ready = 1; ok(); };
    s.onerror = () => { s.remove(); no(new ApiError('تعذر تحميل مكتبة التقرير. حدث الصفحة.')); };
    document.head.append(s);
  });
}
async function loadPhotos(ids, onProgress = () => {}) {
  const need = ids.filter((id) => !(id in photoCache));
  const groups = [];
  for (let i = 0; i < need.length; i += 4) groups.push(need.slice(i, i + 4));
  let done = 0;
  await Promise.all([0, 1, 2].map(async () => {
    while (groups.length) {
      const g = groups.shift();
      let out;
      try { out = await api('photos', { ids: g }); } catch (e) { if (e.code === 'auth') throw e; out = await api('photos', { ids: g }); }
      out.forEach((p) => { if (p.data) photoCache[p.id] = p.data; });
      onProgress(done += g.length, need.length);
    }
  }));
}
const replaceRec = (r) => { records = records.map((x) => (x.id === r.id ? r : x)); };
const years = () => [...new Set([new Date().getFullYear(), ...records.map((r) => r.year).filter(Boolean)])].sort((a, b) => b - a);
const options = (list, sel) => list.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(t)}</option>`).join('');
const volunteers = (r) => (r.men || 0) + (r.women || 0);

/* ---------- الدخول ---------- */
function signOut(msg) {
  sessionStorage.removeItem('token');
  user = null; records = [];
  if (dlg.open) dlg.close();
  $('main').hidden = $('userBar').hidden = true;
  $('login').hidden = false;
  $('loginErr').textContent = msg || '';
  view.innerHTML = '';
}
$('login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('button');
  btn.disabled = true;
  $('loginErr').textContent = '';
  try {
    const out = await api('login', { username: $('lu').value, password: $('lp').value });
    sessionStorage.setItem('token', out.token);
    $('lp').value = '';
    await enter(out.user);
  } catch (err) { $('loginErr').textContent = err.message; } finally { btn.disabled = false; }
});
$('btnOut').addEventListener('click', () => { api('logout').catch(() => {}); signOut(); });
async function enter(u) {
  user = u;
  $('login').hidden = true;
  $('main').hidden = $('userBar').hidden = false;
  $('userName').textContent = u.name;
  document.querySelectorAll('[data-tab=users],[data-tab=fields]').forEach((b) => { b.hidden = u.role !== 'owner'; });
  view.innerHTML = '<p class="empty">جاري تحميل المبادرات...</p>';
  await load();
}
async function load() {
  await busy(null, async () => {
    // إذا الخادم نسخة قديمة تبقى كل الحقول ظاهرة
    const cfg = api('formConfig').catch(() => BASE_CONFIG);
    records = await api('list');
    config = await cfg;
  });
  if (user) render();
}
$('tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  tab = b.dataset.tab;
  render();
});
function render() {
  document.querySelectorAll('#tabs button').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
    if (b.dataset.tab === 'review') { const n = records.filter((r) => r.status === 'pending').length; b.textContent = 'المراجعة' + (n ? ` (${n})` : ''); }
  });
  ({ review: renderReview, list: renderList, reports: renderReports, import: renderImport, link: renderLink, fields: renderFields, users: renderUsers })[tab]();
}

/* ---------- الجداول ---------- */
function table(list, withStatus) {
  if (!list.length) return '<p class="empty">لا توجد مبادرات هنا.</p>';
  return `<div class="tablewrap"><table class="data"><thead><tr><th>رقم</th><th>المبادرة</th><th>الجهة المنظمة</th><th>المسؤول</th><th>الفصل</th><th>المتطوعون</th><th>المستفيدون</th><th>${withStatus ? 'الحالة' : 'وصلت'}</th></tr></thead><tbody>${
    list.map((r) => {
      const miss = r.status === 'approved' ? missingOf(r) : [];
      return `<tr class="click"><td class="n">${r.num ?? ''}</td><td><button class="linkbtn" data-open="${esc(r.id)}">${esc(r.title || 'بدون اسم')}</button></td><td>${esc(r.orgName)}</td><td>${esc(r.managerName)}</td><td class="n">${r.quarter ? esc(QUARTERS[r.quarter]) + ' ' + r.year : ''}</td><td class="n">${volunteers(r) || ''}</td><td class="n">${fmtNum(r.beneficiaries)}</td><td>${
        withStatus ? `<span class="tag ${r.status}">${STATUS[r.status]}</span>${r.status === 'approved' && r.photos.length < 2 ? '<span class="tag miss">ناقصة صور</span>' : ''}${miss.length ? `<span class="tag miss" title="${esc(miss.join('، '))}">ناقصة بيانات</span>` : ''}` : esc(fmtDate(r.createdAt))}</td></tr>`;
    }).join('')}</tbody></table></div>`;
}
view.addEventListener('click', (e) => {
  const b = e.target.closest('[data-open]');
  if (b) openRecord(b.dataset.open);
});
function renderReview() {
  const by = (s) => records.filter((r) => r.status === s);
  view.innerHTML = `<div class="bar"><h1 style="margin:0;flex:1">طلبات بانتظار المراجعة</h1><button class="btn" id="refresh">تحديث</button></div>${table(by('pending'))}
    ${by('returned').length ? `<h2 style="margin-top:28px">مرجعة وتنتظر تصحيح المتقدم</h2>${table(by('returned'))}` : ''}`;
  $('refresh').onclick = (e) => busy(e.target, load);
}
function filtered() {
  const q = filters.q.trim();
  return records.filter((r) => (!q || [r.title, r.orgName, r.managerName, r.phone, r.id].some((x) => x.includes(q)))
    && (!filters.year || r.year === Number(filters.year)) && (!filters.quarter || r.quarter === Number(filters.quarter))
    && (!filters.status || r.status === filters.status)
    && (!filters.miss || (r.status === 'approved' && (filters.miss === 'photos' ? r.photos.length < 2 : missingOf(r).length))))
    .sort((a, b) => (b.year || 0) - (a.year || 0) || (b.quarter || 0) - (a.quarter || 0) || (a.num ?? 1e9) - (b.num ?? 1e9));
}
function renderList() {
  view.innerHTML = `<div class="bar">
    <label class="grow">بحث<input id="fq" type="search" placeholder="المبادرة، المدرسة، المسؤول، الهاتف" value="${esc(filters.q)}"></label>
    <label>السنة<select id="fy">${options([['', 'الكل'], ...years().map((y) => [y, y])], filters.year)}</select></label>
    <label>الفصل<select id="fquarter">${options([['', 'الكل'], ...[1, 2, 3, 4].map((x) => [x, QUARTERS[x]])], filters.quarter)}</select></label>
    <label>الحالة<select id="fs">${options([['', 'الكل'], ...Object.entries(STATUS)], filters.status)}</select></label>
    <label>النواقص<select id="fm">${options([['', 'الكل'], ['photos', 'ناقصة صور'], ['data', 'ناقصة بيانات']], filters.miss)}</select></label>
    <button class="btn primary" id="add">إضافة مبادرة</button></div><p class="hint" id="count"></p><div id="rows"></div>`;
  const draw = () => {
    filters = { q: $('fq').value, year: $('fy').value, quarter: $('fquarter').value, status: $('fs').value, miss: $('fm').value };
    const list = filtered();
    $('count').textContent = `${list.length} مبادرة`;
    $('rows').innerHTML = table(list, true);
  };
  ['fq', 'fy', 'fquarter', 'fs', 'fm'].forEach((id) => { $(id).oninput = draw; });
  $('add').onclick = () => openEditor(null);
  draw();
}

/* ---------- عرض مبادرة ---------- */
function openRecord(id) {
  const r = records.find((x) => x.id === id);
  if (!r) return;
  const val = { ...r, amount: r.amount ? Report.amountText(r) : '', startDate: fmtDate(r.startDate), endDate: fmtDate(r.endDate), activities: r.activities.join('\n'),
    categories: r.categories.join('، '), quarter: r.quarter ? QUARTERS[r.quarter] : '', beneficiaries: fmtNum(r.beneficiaries) };
  const dl = (keys) => `<dl class="view">${keys.filter((k) => val[k] !== '' && val[k] != null).map((k) => `<dt>${esc(LABELS[k])}</dt><dd>${esc(val[k])}</dd>`).join('')}</dl>`;
  const miss = missingOf(r);
  const act = {
    pending: '<button class="btn ok" data-do="approve">موافقة</button><button class="btn" data-do="return">إرجاع للتصحيح</button><button class="btn danger" data-do="reject">رفض</button>',
    returned: '<button class="btn ok" data-do="approve">موافقة</button><button class="btn danger" data-do="reject">رفض</button>',
    rejected: '<button class="btn" data-do="reopen">إعادة للمراجعة</button>',
    approved: '<button class="btn" data-do="reopen">سحب الموافقة</button>',
  }[r.status];
  dlg.innerHTML = `<div class="dhead"><h2>${esc(r.title || 'بدون اسم')}</h2><span class="tag ${r.status}">${STATUS[r.status]}${r.num ? ' - رقم ' + r.num : ''}</span><button class="btn sm" data-do="close">إغلاق</button></div>
    <div class="dbody">
    ${miss.length ? `<p class="note">ينقصها لتقرير الوورد: ${esc(miss.join('، '))}</p>` : ''}
    ${r.reviewNote ? `<p class="note">ملاحظة المراجعة: ${esc(r.reviewNote)}</p>` : ''}
    <section class="card"><h2>الصور (${r.photos.length} من 2)</h2><div class="shots">${r.photos.map((p) => `<figure class="shot" data-photo="${esc(p)}"><span class="hint">جاري التحميل...</span><button class="btn sm danger" data-rm="${esc(p)}">حذف</button></figure>`).join('')}</div>
      ${r.photos.length < 2 ? '<p class="row" style="margin:12px 0 0"><label class="btn">إضافة صورة<input type="file" accept="image/*" multiple hidden id="addPhoto"></label></p>' : ''}</section>
    <section class="card"><h2>بيانات الاستمارة</h2>${dl(['orgName', 'governorate', 'district', 'managerName', 'phone', 'title', 'description', 'hasBudget', 'amount', 'startDate', 'endDate', 'hours', 'field', 'fieldOther', 'activities', 'men', 'women', 'participants', 'beneficiaries', 'categories', 'categoryOther', 'notes'])}</section>
    <section class="card"><h2>بيانات جدول الإكسل</h2>${dl(['year', 'quarter', 'sponsor', 'subEntity', 'managerRole', 'sector', 'relation', 'idea', 'partners', 'partnership', 'documentation', 'media', 'categoryNo', 'categoryText', 'activityCount', 'spread', 'inKind'])}</section>
    <p class="hint">رقم المتابعة <bdi>${esc(r.id)}</bdi>${r.reviewedBy ? ' - راجعها ' + esc(r.reviewedBy) : ''}</p></div>
    <div class="dfoot">${act}<button class="btn" data-do="edit">تعديل</button>${user.role === 'owner' ? '<button class="btn danger" data-do="remove" style="margin-inline-start:auto">حذف</button>' : ''}</div>`;
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;

  const after = (rec, msg) => { replaceRec(rec); render(); openRecord(rec.id); toast(msg); };
  dlg.onclick = async (e) => {
    const rm = e.target.closest('[data-rm]');
    if (rm) {
      if (!confirm('حذف هذه الصورة؟')) return;
      await busy(rm, async () => after(await api('removePhoto', { id: r.id, rev: r.rev, photoId: rm.dataset.rm }), 'حذفت الصورة.'));
      return;
    }
    const b = e.target.closest('[data-do]');
    if (!b) return;
    const what = b.dataset.do;
    if (what === 'close') dlg.close();
    else if (what === 'edit') openEditor(r);
    else if (what === 'remove') {
      if (!confirm(`حذف المبادرة "${r.title}" من النظام؟`)) return;
      await busy(b, async () => { await api('remove', { id: r.id, rev: r.rev }); records = records.filter((x) => x.id !== r.id); dlg.close(); render(); toast('حذفت المبادرة.'); });
    } else if (what === 'return' || what === 'reject') askNote(r, what);
    else await busy(b, async () => {
      const rec = await api('review', { id: r.id, rev: r.rev, decision: what, note: '' });
      replaceRec(rec);
      render();
      if (what === 'approve') { dlg.close(); toast(`تمت الموافقة. رقم المبادرة ${rec.num} في الفصل ${QUARTERS[rec.quarter]}.`); } else after(rec, 'أعيدت إلى المراجعة.');
    });
  };
  const add = $('addPhoto');
  if (add) add.onchange = () => busy(add, async () => {
    let rec = r;
    for (const f of [...add.files].slice(0, 2 - r.photos.length)) {
      toast('جاري رفع الصورة...');
      const data = await compressPhoto(f);
      rec = await api('addPhoto', { id: r.id, rev: rec.rev, photo: data });
      photoCache[rec.photos[rec.photos.length - 1]] = data;
      replaceRec(rec);
    }
    after(rec, 'أضيفت الصورة.');
  });
  busy(null, async () => {
    await loadPhotos(r.photos);
    dlg.querySelectorAll('[data-photo]').forEach((el) => {
      const data = photoCache[el.dataset.photo];
      const span = el.querySelector('span');
      if (!span) return;
      if (!data) { span.textContent = 'الصورة غير موجودة في Drive'; return; }
      const img = Object.assign(new Image(), { src: jpegUrl(data), alt: 'صورة النشاط' });
      img.onclick = () => { const w = open(); if (w) { w.document.title = r.title; w.document.body.append(Object.assign(w.document.createElement('img'), { src: img.src, style: 'max-width:100%' })); } };
      span.replaceWith(img);
    });
  });
}
function askNote(r, decision) {
  const ret = decision === 'return';
  dlg.innerHTML = `<form><div class="dhead"><h2>${ret ? 'إرجاع للتصحيح' : 'رفض الطلب'}</h2></div><div class="dbody"><div class="f"><label for="note">${ret ? 'ما المطلوب تصحيحه؟' : 'سبب الرفض'}</label><textarea id="note" rows="4" maxlength="500" required></textarea><p class="hint">يظهر هذا النص للمتقدم في صفحة المتابعة.</p></div></div>
    <div class="dfoot"><button class="btn primary">${ret ? 'إرجاع' : 'رفض'}</button><button type="button" class="btn" data-back>رجوع</button></div></form>`;
  $('note').focus();
  dlg.onclick = (e) => { if (e.target.closest('[data-back]')) openRecord(r.id); };
  dlg.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    busy(e.submitter, async () => {
      replaceRec(await api('review', { id: r.id, rev: r.rev, decision, note: $('note').value }));
      dlg.close();
      render();
      toast(ret ? 'أرجعت للمتقدم. أخبره أن يدخل على صفحة متابعة طلب.' : 'رفض الطلب.');
    });
  };
}

/* ---------- إضافة وتعديل ---------- */
function openEditor(r) {
  const F = FieldKit;
  dlg.innerHTML = `<form novalidate><div class="dhead"><h2>${r ? 'تعديل المبادرة' : 'إضافة مبادرة'}</h2></div><div class="dbody">${F.main(true)}
    <section class="card"><h2>الفصل وبيانات جدول الإكسل</h2><div class="grid">
      ${F.input('year', { max: 4 })}${F.input('quarter', { options: ['1', '2', '3', '4'] })}
      ${F.input('sponsor', { max: 100 })}${F.input('subEntity', { max: 100 })}
      ${['managerRole', 'sector', 'relation', 'idea', 'partnership', 'documentation', 'media', 'spread'].map((k) => F.input(k, { options: ADMIN_LISTS[k] })).join('')}
      ${F.input('partners', { max: 100 })}${F.input('categoryNo', { max: 10 })}${F.input('categoryText', { max: 200 })}${F.input('activityCount', { max: 3 })}${F.input('inKind', { max: 200, cls: 'wide' })}
    </div>${r ? '' : '<p class="hint">الحقول التي تتركها فارغة هنا تملأ بالقيم الافتراضية.</p>'}</section>
    ${Object.values(config).some((c) => c.hide) ? '<p><button type="button" class="linkbtn" data-all>إظهار الحقول المخفية</button></p>' : ''}
    ${r ? '' : '<section class="card"><h2>الصور</h2><input type="file" accept="image/*" multiple id="newPhotos"><p class="hint">صورتان كحد أعلى، ويمكن إضافتها لاحقا.</p></section>'}</div>
    <div class="dfoot"><button class="btn primary">حفظ</button><button type="button" class="btn" data-back>إلغاء</button></div></form>`;
  const form = dlg.querySelector('form');
  F.set(form, r || { ...F.defaults(config), year: new Date().getFullYear() });
  F.applyConfig(form, config);
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
  const touched = new Set();
  form.oninput = (e) => F.typed(e.target);
  form.onchange = (e) => {
    touched.add(e.target.name);
    F.toggle(form);
    const d = F.get(form), up = {};
    if (e.target.name === 'startDate' && d.startDate) { up.year = d.startDate.slice(0, 4); up.quarter = String(Math.ceil(Number(d.startDate.slice(5, 7)) / 3)); }
    if (e.target.name === 'field' && !touched.has('sector')) up.sector = FIELD_TO_SECTOR[d.field];
    if (/^categor(ies|yOther)$/.test(e.target.name) && !touched.has('categoryText')) up.categoryText = d.categories.map((c) => (c === 'أخرى' ? d.categoryOther : c)).filter(Boolean).join('، ');
    if (e.target.name === 'activities' && !touched.has('activityCount')) up.activityCount = d.activities.length || '';
    F.set(form, up);
  };
  dlg.onclick = (e) => {
    const all = e.target.closest('[data-all]');
    if (all) { F.applyConfig(form, Object.fromEntries(Object.keys(config).map((k) => [k, { hide: false }]))); all.remove(); }
    if (e.target.closest('[data-back]')) { if (r) openRecord(r.id); else dlg.close(); }
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    F.errors(form);
    busy(e.submitter, async () => {
      const data = F.get(form);
      let rec;
      if (r) { rec = await api('save', { id: r.id, rev: r.rev, data }); replaceRec(rec); } else {
        const photos = [];
        for (const f of [...$('newPhotos').files].slice(0, 2)) photos.push(await compressPhoto(f));
        rec = await api('create', { data, photos });
        records.push(rec);
      }
      render();
      openRecord(rec.id);
      toast('تم الحفظ.');
    });
  };
}

/* ---------- التقارير ---------- */
let repSel = null;
function renderReports() {
  repSel ||= { year: years()[0], period: String(Math.ceil((new Date().getMonth() + 1) / 3)) };
  view.innerHTML = `<h1>التقارير</h1><div class="bar">
    <label>السنة<select id="ry">${options(years().map((y) => [y, y]), repSel.year)}</select></label>
    <label>الفترة<select id="rp">${options(Object.entries(PERIODS).map(([k, p]) => [k, `${p.label} (${p.from} - ${p.to})`]), repSel.period)}</select></label></div><div id="rep"></div>`;
  const draw = () => {
    repSel = { year: Number($('ry').value), period: $('rp').value };
    const list = Report.select(records, repSel.year, repSel.period);
    const sum = (f) => fmtNum(list.reduce((a, r) => a + (f(r) || 0), 0));
    const noPhotos = list.filter((r) => r.photos.length < 2).length, noData = list.filter((r) => missingOf(r).length).length;
    const waiting = records.filter((r) => r.status === 'pending' && r.year === repSel.year && PERIODS[repSel.period].quarters.includes(r.quarter)).length;
    $('rep').innerHTML = `<div class="stats"><div><b>${list.length}</b><span>مبادرة معتمدة</span></div><div><b>${sum((r) => r.men)}</b><span>متطوع</span></div><div><b>${sum((r) => r.women)}</b><span>متطوعة</span></div><div><b>${sum((r) => r.beneficiaries)}</b><span>مستفيد</span></div><div><b>${sum((r) => r.hours)}</b><span>ساعة</span></div><div><b>${sum((r) => r.amount)}</b><span>دينار</span></div></div>
      ${noPhotos || noData || waiting ? `<div class="note">${[noPhotos && `${noPhotos} مبادرة ناقصة صور`, noData && `${noData} مبادرة ناقصة بيانات`, waiting && `${waiting} طلب ينتظر المراجعة ولن يدخل بالتقرير`].filter(Boolean).join('، ')}. ${noPhotos || noData ? 'التقرير يطلع ومكان النقص فارغ. <button class="linkbtn" id="seeMiss">عرض الناقصة</button>' : ''}</div>` : ''}
      <div class="row"><button class="btn primary" data-x="word" ${list.length ? '' : 'disabled'}>تنزيل Word</button><button class="btn primary" data-x="pdf" ${list.length ? '' : 'disabled'}>حفظ PDF</button><button class="btn primary" data-x="excel" ${list.length ? '' : 'disabled'}>تنزيل Excel</button></div>
      <p class="hint">زر PDF يفتح نافذة الطباعة. اختر منها "حفظ بتنسيق PDF".</p><div id="prog" role="status"></div>`;
    if ($('seeMiss')) $('seeMiss').onclick = () => { const q = PERIODS[repSel.period].quarters; filters = { q: '', year: String(repSel.year), quarter: q.length === 1 ? String(q[0]) : '', status: 'approved', miss: noPhotos ? 'photos' : 'data' }; tab = 'list'; render(); };
    $('rep').querySelectorAll('[data-x]').forEach((b) => { b.onclick = () => busy(b, () => exportReport(b.dataset.x, list)); });
  };
  $('ry').onchange = $('rp').onchange = draw;
  draw();
}
async function exportReport(kind, list) {
  const { year, period } = repSel, prog = $('prog');
  try {
    if (kind === 'excel') {
      await script('assets/vendor/exceljs.min.js');
      Report.save(await Report.excel(list, year, period), Report.fileName(year, period, 'xlsx'));
      return;
    }
    const ids = list.flatMap((r) => r.photos);
    prog.innerHTML = '<p class="hint">جاري تحميل الصور...</p><progress value="0" max="1"></progress>';
    await loadPhotos(ids, (a, b) => { const p = prog.querySelector('progress'); if (p) { p.max = b; p.value = a; } });
    const lost = ids.filter((id) => !photoCache[id]).length;
    if (lost) toast(`${lost} صورة غير موجودة في Drive، سيطلع مكانها فارغا.`, true);
    if (kind === 'word') {
      await script('assets/vendor/jszip.min.js');
      Report.save(await Report.word(list, photoCache, year, period), Report.fileName(year, period, 'docx'));
    } else await Report.print(list, photoCache, year, period);
  } finally { prog.innerHTML = ''; }
}

/* ---------- الاستيراد ---------- */
function renderImport() {
  view.innerHTML = `<h1>استيراد من إكسل</h1><p class="lead">يقرأ جدول الوزارة نفسه، حتى لو الملف فيه أكثر من فصل. تراجع الصفوف هنا قبل أن تنحفظ. ويقبل أيضا حزمة البيانات الجاهزة (zip) مع صورها.</p>
    <input type="file" id="xl" accept=".xlsx,.zip" aria-label="ملف إكسل أو حزمة جاهزة"><div id="imp"></div>`;
  $('xl').onchange = () => busy($('xl'), async () => {
    const file = $('xl').files[0], pack = /\.zip$/i.test(file.name);
    await script(pack ? 'assets/vendor/jszip.min.js' : 'assets/vendor/exceljs.min.js');
    let out;
    try { out = await (pack ? Importer.readPackage(await file.arrayBuffer()) : Importer.read(await file.arrayBuffer())); } catch (e) { console.error(e); throw new ApiError('تعذرت قراءة الملف. استخدم ملف xlsx أو حزمة البيانات الجاهزة.'); }
    if (!out.rows.length) throw new ApiError('لم نجد جدول مبادرات في هذا الملف.');
    const seen = new Set(records.map((r) => `${r.year}-${r.quarter}-${Importer.key(r)}`));
    out.rows.forEach((r) => { const k = `${r.year}-${r.quarter}-${Importer.key(r)}`; r.dup = seen.has(k); seen.add(k); r.use = !r.dup; });
    imported = out;
    if (tab === 'import') drawImport();
  });
  if (imported) drawImport();
}
function drawImport() {
  const { rows, empty } = imported;
  const used = rows.filter((r) => r.use), noPeriod = used.filter((r) => !r.quarter || !r.year).length, dups = rows.filter((r) => r.dup).length;
  $('imp').innerHTML = `<div class="note">${rows.length} مبادرة في الملف${empty ? `، وتجاهلنا ${empty} صف فارغ من القالب` : ''}${dups ? `، و${dups} مكررة غير محددة` : ''}${noPeriod ? `، و${noPeriod} بدون فصل محدد` : ''}.</div>
    <div class="bar"><label>من تسلسل<input id="iA" inputmode="numeric" value="1"></label><label>إلى<input id="iB" inputmode="numeric" value="${rows.length}"></label>
    <label>السنة<input id="iY" inputmode="numeric" value="${rows.find((r) => r.year)?.year || new Date().getFullYear()}"></label><label>الفصل<select id="iQ">${options([1, 2, 3, 4].map((q) => [q, QUARTERS[q]]))}</select></label><button class="btn" id="iSet">تطبيق على الصفوف</button>
    <button class="btn primary" id="iGo" ${used.length && !noPeriod ? '' : 'disabled'}>استيراد ${used.length} مبادرة</button></div>
    <div class="tablewrap"><table class="data"><thead><tr><th></th><th>ت</th><th>الفصل</th><th>المبادرة</th><th>المسؤول</th><th>القطاع</th><th>رجال</th><th>نساء</th><th>المستفيدون</th><th>المبلغ</th><th>الساعات</th><th>الصور</th><th>ملاحظة</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td><input type="checkbox" data-u="${i}" ${r.use ? 'checked' : ''} aria-label="تحديد الصف ${i + 1}"></td><td class="n">${i + 1}</td><td class="n">${r.quarter ? QUARTERS[r.quarter] + ' ' + (r.year || '؟') : '؟'}</td><td>${esc(r.title)}</td><td>${esc(r.managerName)}</td><td>${esc(r.sector)}</td><td class="n">${r.men ?? ''}</td><td class="n">${r.women ?? ''}</td><td class="n">${fmtNum(r.beneficiaries)}</td><td class="n">${fmtNum(r.amount)}</td><td class="n">${r.hours ?? ''}</td><td class="n">${r.photos?.length || ''}</td><td>${r.dup ? '<span class="tag miss">مكررة</span>' : ''}${r.warn.length ? `<span class="tag miss">للمراجعة: ${esc(r.warn.join('، '))}</span>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
  $('imp').querySelectorAll('[data-u]').forEach((c) => { c.onchange = () => { rows[c.dataset.u].use = c.checked; drawImport(); }; });
  $('iSet').onclick = () => {
    const [a, b, y] = ['iA', 'iB', 'iY'].map((id) => toNumber($(id).value)), q = Number($('iQ').value);
    if (!(a >= 1 && b >= a && y >= 2020)) { toast('تأكد من أرقام التسلسل والسنة.', true); return; }
    rows.slice(a - 1, b).forEach((r) => { r.quarter = q; r.year = y; });
    drawImport();
  };
  $('iGo').onclick = (e) => busy(e.target, async () => {
    // مع الصور نرسل 4 مبادرات بكل دفعة. إذا انقطع الاتصال، إعادة اختيار الملف تكمل الباقي فقط
    const size = used.some((r) => r.photos?.length) ? 4 : 200;
    let done = 0;
    try {
      for (let i = 0; i < used.length; i += size) {
        e.target.textContent = `جاري الاستيراد ${done} من ${used.length}...`;
        const rows = await Promise.all(used.slice(i, i + size).map(async ({ warn, where, dup, use, photos, ...d }) => ({ ...d, photos: await Promise.all((photos || []).map((p) => p.async('base64'))) })));
        done += (await api('importRows', { rows })).count;
      }
    } catch (err) {
      if (err.code !== 'auth' && done) { imported = null; await load(); throw new ApiError(`${err.message} تم استيراد ${done} من ${used.length}. اختر الملف مرة أخرى لإكمال الباقي.`); }
      throw err;
    }
    imported = null;
    tab = 'list';
    await load();
    toast(`تم استيراد ${done} مبادرة.`);
  });
}

/* ---------- الرابط و QR ---------- */
function renderLink() {
  const url = new URL('./', location.href).href;
  view.innerHTML = `<h1>رابط الاستمارة</h1><div class="card two"><div><p>أرسل هذا الرابط للمدارس، أو اطبع الرمز.</p><p><a href="${esc(url)}" target="_blank" dir="ltr" style="overflow-wrap:anywhere">${esc(url)}</a></p><div class="row"><button class="btn" id="cp">نسخ الرابط</button><button class="btn" id="dl">تنزيل الرمز صورة</button></div></div><div id="qrBox"></div></div>`;
  $('cp').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('تم نسخ الرابط.'); } catch (e) { toast('انسخ الرابط يدويا.', true); } };
  busy(null, async () => {
    await script('assets/vendor/qrcode.js');
    if (tab !== 'link') return;
    const qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    $('qrBox').innerHTML = qr.createSvgTag({ cellSize: 8, margin: 32, scalable: true });
    $('dl').onclick = () => {
      const n = qr.getModuleCount(), s = 24, c = document.createElement('canvas');
      c.width = c.height = (n + 8) * s;
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect((x + 4) * s, (y + 4) * s, s, s);
      c.toBlob((b) => Report.save(b, 'رمز استمارة العمل التطوعي.png'));
    };
  });
}

/* ---------- حقول الاستمارة ---------- */
function renderFields() {
  if (config === BASE_CONFIG) {
    view.innerHTML = '<h1>حقول الاستمارة</h1><p class="note">هذه الصفحة تحتاج النسخة الجديدة من الخادم. انشر ملف Code.gs الجديد ثم حدث الصفحة.</p>';
    return;
  }
  const other = (list) => list.filter((x) => x !== 'أخرى');
  const lists = { ...ADMIN_LISTS, district: DISTRICTS, hasBudget: ['لا'], field: other(FIELDS), categories: other(CATEGORIES) };
  const school = ['governorate', 'district', 'description', 'hasBudget', 'field', 'participants', 'categories', 'notes'];
  const row = (k) => {
    const c = config[k], name = esc(LABELS[k]), list = c.options || lists[k];
    const control = AUTO_FIELDS[k] ? `<span class="hint">تلقائي ${esc(AUTO_FIELDS[k])}</span>`
      : list ? `<select name="${k}" aria-label="القيمة الافتراضية: ${name}">${options([['', 'بدون'], ...[...new Set([...list, c.def])].filter(Boolean).map((x) => [x, x])], c.def)}</select>${c.options ? `<button type="button" class="linkbtn" data-list="${k}" aria-label="تعديل خيارات ${name}">تعديل الخيارات</button>` : ''}`
      : `<input name="${k}" maxlength="150" aria-label="القيمة الافتراضية: ${name}" value="${esc(c.def)}">`;
    return `<tr data-f="${k}"><td>${name}</td><td><label class="show"><input type="checkbox" data-show="${k}" ${c.hide ? '' : 'checked'} aria-label="إظهار ${name}"><span>${c.hide ? 'مخفي' : 'ظاهر'}</span></label></td><td>${control}<p class="err" id="e-${k}"></p></td></tr>`;
  };
  const block = (title, keys) => `<h2 style="margin-top:22px">${title}</h2><div class="tablewrap"><table class="data fields"><thead><tr><th>الحقل</th><th>الظهور</th><th>القيمة الافتراضية</th></tr></thead><tbody>${keys.map(row).join('')}</tbody></table></div>`;
  view.innerHTML = `<h1>حقول الاستمارة</h1><p class="lead">الحقل المخفي يأخذ قيمته الافتراضية، والحقل الظاهر تكون مكتوبة فيه مسبقا ويمكن تغييرها. التغيير يخص المبادرات الجديدة فقط.</p>
    <form id="cfg" novalidate>${block('استمارة المدرسة ولوحة الأدمن', school)}${block('لوحة الأدمن فقط (جدول الإكسل)', Object.keys(config).filter((k) => !school.includes(k)))}
    <p class="hint">باقي الحقول ظاهرة دائما لأنها تختلف من مبادرة لأخرى: المدرسة، المسؤول، الهاتف، اسم المبادرة، التواريخ، الساعات، الأنشطة، أعداد المتطوعين والمستفيدين، والصور.</p>
    <p><button class="btn primary">حفظ</button></p></form>`;
  const form = $('cfg');
  form.oninput = (e) => FieldKit.clearError(e.target);
  form.onclick = (e) => { const b = e.target.closest('[data-list]'); if (b) listForm(b.dataset.list, form.elements[b.dataset.list]); };
  form.onchange = (e) => { if (e.target.dataset.show) e.target.nextElementSibling.textContent = e.target.checked ? 'ظاهر' : 'مخفي'; };
  form.onsubmit = (e) => {
    e.preventDefault();
    FieldKit.errors(form);
    busy(e.submitter, async () => {
      const next = Object.fromEntries(Object.keys(config).map((k) => [k, { hide: !form.querySelector(`[data-show="${k}"]`).checked, def: form.elements[k]?.value.trim() || '' }]));
      try { config = await api('saveFormConfig', { config: next }); } catch (err) { if (err.fields) FieldKit.errors(form, err.fields); throw err; }
      toast('تم الحفظ.');
    });
  };
}

/** تعديل خيارات قائمة منسدلة. يحفظ وحده ولا يمس التغييرات غير المحفوظة في الجدول. */
function listForm(k, select) {
  dlg.innerHTML = `<form><div class="dhead"><h2>خيارات: ${esc(LABELS[k])}</h2></div><div class="dbody"><div class="f"><label for="opts">كل خيار بسطر</label><textarea id="opts" rows="${Math.min(14, config[k].options.length + 3)}">${esc(config[k].options.join('\n'))}</textarea><p class="hint">أضف سطرا أو عدله أو احذفه، والترتيب هنا هو ترتيب القائمة. المبادرات المسجلة تبقى قيمتها كما هي.</p></div></div>
    <div class="dfoot"><button class="btn primary">حفظ</button><button type="button" class="btn" data-back>إلغاء</button></div></form>`;
  dlg.showModal();
  dlg.onclick = (e) => { if (e.target.closest('[data-back]')) dlg.close(); };
  dlg.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    busy(e.submitter, async () => {
      config = await api('saveList', { key: k, options: $('opts').value.split('\n') });
      const chosen = config[k].options.includes(select.value) ? select.value : config[k].def;
      select.innerHTML = options([['', 'بدون'], ...config[k].options.map((x) => [x, x])], chosen);
      dlg.close();
      toast('تم حفظ القائمة.');
    });
  };
}

/* ---------- المستخدمون ---------- */
async function renderUsers() {
  view.innerHTML = '<p class="empty">جاري التحميل...</p>';
  await busy(null, async () => { const list = await api('users'); if (tab === 'users') drawUsers(list); });
}
function drawUsers(list) {
  view.innerHTML = `<div class="bar"><h1 style="margin:0;flex:1">المستخدمون</h1><button class="btn primary" id="nu">إضافة مستخدم</button></div>
    <div class="tablewrap"><table class="data"><thead><tr><th>الاسم</th><th>اسم المستخدم</th><th>الصلاحية</th><th>الحالة</th><th></th></tr></thead><tbody>${list.map((u, i) => `<tr><td>${esc(u.name)}</td><td><bdi>${esc(u.username)}</bdi></td><td>${u.role === 'owner' ? 'مدير النظام' : 'أدمن'}</td><td>${u.active ? 'فعال' : 'موقوف'}</td><td><button class="btn sm" data-e="${i}">تعديل</button></td></tr>`).join('')}</tbody></table></div>
    <p class="hint">الأدمن يراجع ويعدل ويطلع التقارير. مدير النظام يزيد عليه إدارة المستخدمين وحذف المبادرات.</p>`;
  $('nu').onclick = () => userForm(null);
  view.querySelectorAll('[data-e]').forEach((b) => { b.onclick = () => userForm(list[b.dataset.e]); });
}
function userForm(u) {
  dlg.innerHTML = `<form><div class="dhead"><h2>${u ? 'تعديل مستخدم' : 'مستخدم جديد'}</h2></div><div class="dbody"><div class="grid">
    <div class="f"><label for="uN">الاسم</label><input id="uN" maxlength="80" required value="${esc(u?.name)}"></div>
    <div class="f"><label for="uU">اسم المستخدم (إنكليزي)</label><input id="uU" dir="ltr" maxlength="40" required ${u ? 'readonly' : ''} value="${esc(u?.username)}"></div>
    <div class="f"><label for="uP">كلمة المرور${u ? ' <small>(اتركها فارغة لتبقى كما هي)</small>' : ''}</label><input id="uP" dir="ltr" autocomplete="new-password" minlength="8" ${u ? '' : 'required'}></div>
    <div class="f"><label for="uR">الصلاحية</label><select id="uR">${options([['admin', 'أدمن'], ['owner', 'مدير النظام']], u?.role)}</select></div>
    <div class="f"><label for="uA">الحالة</label><select id="uA">${options([['1', 'فعال'], ['0', 'موقوف']], u && !u.active ? '0' : '1')}</select></div>
    </div></div><div class="dfoot"><button class="btn primary">حفظ</button><button type="button" class="btn" data-back>إلغاء</button></div></form>`;
  dlg.showModal();
  dlg.onclick = (e) => { if (e.target.closest('[data-back]')) dlg.close(); };
  dlg.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    busy(e.submitter, async () => {
      const list = await api('saveUser', { isNew: !u, username: $('uU').value, name: $('uN').value, password: $('uP').value, role: $('uR').value, active: $('uA').value === '1' });
      dlg.close();
      drawUsers(list);
      toast('تم الحفظ.');
    });
  };
}
$('btnPass').addEventListener('click', () => {
  dlg.innerHTML = `<form><div class="dhead"><h2>تغيير كلمة المرور</h2></div><div class="dbody"><div class="grid">
    <div class="f"><label for="p1">الحالية</label><input id="p1" type="password" dir="ltr" autocomplete="current-password" required></div>
    <div class="f"><label for="p2">الجديدة (8 أحرف على الأقل)</label><input id="p2" type="password" dir="ltr" minlength="8" autocomplete="new-password" required></div>
    </div></div><div class="dfoot"><button class="btn primary">تغيير</button><button type="button" class="btn" data-back>إلغاء</button></div></form>`;
  dlg.showModal();
  dlg.onclick = (e) => { if (e.target.closest('[data-back]')) dlg.close(); };
  dlg.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    busy(e.submitter, async () => { await api('changePassword', { current: $('p1').value, password: $('p2').value }); dlg.close(); toast('تغيرت كلمة المرور.'); });
  };
});

/* ---------- البداية ---------- */
(async () => {
  if (!sessionStorage.getItem('token')) { signOut(); return; }
  try { await enter(await api('me')); } catch (e) { signOut(e.message); }
})();
