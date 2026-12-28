// رسم حقول الاستمارة وقراءتها. تستخدمها صفحة المتقدم ونافذة التعديل عند الأدمن.
const FieldKit = {
  input(k, o = {}) {
    const num = NUMERIC.includes(k);
    const attrs = `id="f-${k}" name="${k}" ${o.max ? `maxlength="${o.max}"` : ''} ${num ? `inputmode="${k === 'amount' ? 'numeric' : 'decimal'}" dir="ltr" autocomplete="off"` : ''} ${o.attrs || ''}`;
    const control = o.area ? `<textarea ${attrs} rows="${o.area}"></textarea>`
      : o.options ? `<select ${attrs}><option value=""></option>${o.options.map((x) => `<option>${esc(x)}</option>`).join('')}</select>`
      : `<input type="${o.type || 'text'}" ${attrs}>`;
    return `<div class="f ${o.cls || ''}" data-f="${k}"><label for="f-${k}">${esc(o.label || LABELS[k])}${o.optional ? ' <small>(اختياري)</small>' : ''}</label>${control}${o.hint ? `<p class="hint">${esc(o.hint)}</p>` : ''}<p class="err" id="e-${k}"></p></div>`;
  },
  choices(k, type, options, hint) {
    return `<fieldset class="f wide" data-f="${k}"><legend>${esc(LABELS[k])}${hint ? ` <small>(${esc(hint)})</small>` : ''}</legend><div class="chips">${options.map((x) =>
      `<label><input type="${type}" name="${k}" value="${esc(x)}"><span>${esc(x)}</span></label>`).join('')}</div><p class="err" id="e-${k}"></p></fieldset>`;
  },
  main(admin) {
    const F = this, opt = admin;
    return `
    <section class="card"><h2>البيانات العامة</h2><div class="grid">
      ${F.input('orgName', { max: 120, cls: 'wide' })}
      ${F.input('governorate', { max: 40 })}
      ${F.input('district', { options: DISTRICTS })}
      ${F.input('managerName', { max: 80, label: 'اسم مسؤول المبادرة الثلاثي' })}
      ${F.input('phone', { max: 16, attrs: 'inputmode="tel" dir="ltr"', hint: admin ? '' : 'مثال: 07801234567' })}
    </div></section>
    <section class="card"><h2>بيانات المبادرة</h2><div class="grid">
      ${F.input('title', { max: 120, cls: 'wide' })}
      ${F.input('description', { max: 1000, area: 2, cls: 'wide' })}
      ${F.choices('hasBudget', 'radio', ['نعم', 'لا'])}
      ${F.input('amount', { max: 12, cls: 'wide', hint: 'أرقام فقط، مثال: 250000' })}
      ${F.input('startDate', { type: 'date' })}
      ${F.input('endDate', { type: 'date' })}
      ${F.input('hours', { max: 7, hint: 'أرقام فقط، مثال: 3' })}
      ${F.choices('field', 'radio', FIELDS, 'اختيار واحد')}
      ${F.input('fieldOther', { max: 60, cls: 'wide' })}
      <fieldset class="f wide" data-f="activities"><legend>أنشطة المبادرة <small>(من نشاط إلى 3 أنشطة)</small></legend>
        ${[1, 2, 3].map((i) => `<input type="text" name="activities" maxlength="120" aria-label="النشاط ${i}" placeholder="النشاط ${i}${i > 1 ? ' (اختياري)' : ''}">`).join('')}
        <p class="err" id="e-activities"></p></fieldset>
      ${F.input('men', { max: 6 })}
      ${F.input('women', { max: 6 })}
      ${F.input('participants', { max: 4000, area: 4, cls: 'wide', optional: opt, label: 'أسماء المشاركين وعناوينهم الوظيفية', hint: 'كل شخص بسطر، مثل: علي حسن محمد - مدرس' })}
    </div></section>
    <section class="card"><h2>المستفيدون</h2><div class="grid">
      ${F.input('beneficiaries', { max: 9 })}
      ${F.choices('categories', 'checkbox', CATEGORIES, 'يمكن اختيار أكثر من فئة')}
      ${F.input('categoryOther', { max: 60, cls: 'wide' })}
    </div></section>
    <section class="card"><h2>ملاحظات ومقترحات</h2>${F.input('notes', { max: 500, area: 3, optional: true, label: 'ملاحظات ومقترحات' })}</section>`;
  },
  set(form, data) {
    for (const [k, v] of Object.entries(data)) {
      const els = [...form.querySelectorAll(`[name="${k}"]`)];
      if (!els.length) continue;
      if (k === 'activities') els.forEach((e, i) => { e.value = v[i] || ''; });
      else if (els[0].type === 'radio') els.forEach((e) => { e.checked = e.value === v; });
      else if (els[0].type === 'checkbox') els.forEach((e) => { e.checked = v.includes(e.value); });
      else {
        const e = els[0];
        if (e.tagName === 'SELECT' && v && ![...e.options].some((o) => o.value === String(v))) e.add(new Option(v, v));
        e.value = v ?? '';
      }
    }
    this.toggle(form);
  },
  get(form) {
    const d = {};
    for (const e of form.querySelectorAll('[name]')) {
      const k = e.name;
      if (k === 'activities') { (d[k] ||= []); if (e.value.trim()) d[k].push(e.value.trim()); }
      else if (e.type === 'checkbox') { (d[k] ||= []); if (e.checked) d[k].push(e.value); }
      else if (e.type === 'radio') { d[k] ??= ''; if (e.checked) d[k] = e.value; }
      else d[k] = NUMERIC.includes(k) ? latinDigits(e.value).trim() : e.value.trim();
    }
    return d;
  },
  /** القيم الافتراضية بالشكل الذي تفهمه set. */
  defaults(cfg) {
    return Object.fromEntries(Object.entries(cfg).filter(([, c]) => c.def).map(([k, c]) => [k, k === 'categories' ? [c.def] : c.def]));
  },
  /** يبدل خيارات قائمة منسدلة ويحافظ على القيمة المختارة. */
  setOptions(select, list) {
    const v = select.value, all = v && !list.includes(v) ? [...list, v] : list;
    select.innerHTML = '<option value=""></option>' + all.map((x) => `<option>${esc(x)}</option>`).join('');
    select.value = v;
  },
  /** يخفي الحقول ويحدث القوائم حسب إعداد الأدمن. تبقى في الصفحة حتى لا تضيع قيمتها عند التعديل. */
  applyConfig(form, cfg) {
    for (const [k, c] of Object.entries(cfg)) {
      const el = form.querySelector(`[data-f="${k}"]`);
      if (!el) continue;
      el.hidden = c.hide;
      if (c.options) this.setOptions(el.querySelector('select'), c.options);
    }
    form.querySelectorAll('.card').forEach((card) => {
      const all = [...card.querySelectorAll('[data-f]')];
      if (all.length) card.hidden = all.every((el) => el.hidden);
    });
  },
  /** عند الكتابة: يمسح الخطأ، ويبقي الأرقام فقط في المبلغ والساعات (والساعات تقبل كسرا مثل 2.5). */
  typed(target) {
    this.clearError(target);
    if (!['amount', 'hours'].includes(target.name)) return;
    const raw = latinDigits(target.value).trim().replace(/٫/g, '.');
    const v = target.name === 'amount' ? raw.replace(/\.\d{1,2}$/, '').replace(/\D/g, '')
      : raw.replace(/[^\d.]/g, '').replace(/^\.+/, '').replace(/(\..*)\./g, '$1');
    if (v !== target.value) target.value = v;
  },
  /** إظهار الحقول المرتبطة باختيار آخر. */
  toggle(form) {
    const d = this.get(form);
    const show = (k, on) => { const el = form.querySelector(`[data-f="${k}"]`); if (el) el.hidden = !on; };
    show('amount', d.hasBudget === 'نعم');
    show('fieldOther', d.field === 'أخرى');
    show('categoryOther', (d.categories || []).includes('أخرى'));
  },
  errors(form, map = {}) {
    form.querySelectorAll('[data-f]').forEach((el) => {
      const msg = map[el.dataset.f] || '';
      el.classList.toggle('bad', !!msg);
      if (msg) { el.hidden = false; const card = el.closest('.card'); if (card) card.hidden = false; } // لا يبقى خطأ في حقل مخفي
      const p = el.querySelector('.err');
      if (p) p.textContent = msg;
      el.querySelectorAll('input,select,textarea').forEach((i) => {
        if (msg) { i.setAttribute('aria-invalid', 'true'); i.setAttribute('aria-describedby', p.id); } else i.removeAttribute('aria-invalid');
      });
    });
    const first = form.querySelector('.bad');
    if (first) {
      first.scrollIntoView({ block: 'center' });
      first.querySelector('input,select,textarea')?.focus({ preventScroll: true });
    }
  },
  /** يمسح خطأ الحقل عندما يبدأ المستخدم بتصحيحه. */
  clearError(target) {
    const el = target.closest('[data-f]');
    if (!el || !el.classList.contains('bad')) return;
    el.classList.remove('bad');
    el.querySelector('.err').textContent = '';
    el.querySelectorAll('[aria-invalid]').forEach((i) => i.removeAttribute('aria-invalid'));
  },
  /** تحقق فوري في المتصفح. الخادم يعيد التحقق نفسه ولا يعتمد على هذا. */
  validate(d, photoCount) {
    const e = {}, req = 'هذا الحقل مطلوب.';
    for (const k of ['orgName', 'governorate', 'district', 'managerName', 'phone', 'title', 'description', 'hasBudget', 'startDate', 'endDate', 'hours', 'field', 'participants', 'beneficiaries']) if (!d[k]) e[k] = req;
    for (const k of ['men', 'women']) if (d[k] === '') e[k] = 'اكتب 0 إذا لا يوجد.';
    const numeric = ['hours', 'men', 'women', 'beneficiaries', ...(d.hasBudget === 'نعم' ? ['amount'] : [])];
    for (const k of numeric) if (d[k] !== '' && !(toNumber(d[k]) >= 0)) e[k] = 'اكتب رقما صحيحا.';
    if (d.managerName && d.managerName.split(/\s+/).length < 3) e.managerName = 'اكتب الاسم الثلاثي.';
    if (d.phone && !/^(07|(00|\+)?9647)\d{9}$/.test(latinDigits(d.phone).replace(/[\s-]/g, ''))) e.phone = 'رقم الهاتف 11 رقما ويبدأ بـ 07.';
    if (d.hasBudget === 'نعم' && !e.amount && !(toNumber(d.amount) > 0)) e.amount = 'اكتب المبلغ بالدينار.';
    for (const k of ['hours', 'beneficiaries']) if (!e[k] && !(toNumber(d[k]) > 0)) e[k] = 'اكتب رقما أكبر من صفر.';
    if (!e.men && !e.women && toNumber(d.men) + toNumber(d.women) < 1) e.men = 'يجب أن يكون هناك متطوع واحد على الأقل.';
    if (d.startDate && d.endDate && d.endDate < d.startDate) e.endDate = 'تاريخ النهاية قبل تاريخ البداية.';
    if (!d.activities.length) e.activities = 'اكتب نشاطا واحدا على الأقل.';
    if (!d.categories.length) e.categories = 'اختر فئة واحدة على الأقل.';
    if (d.field === 'أخرى' && !d.fieldOther) e.fieldOther = req;
    if (d.categories.includes('أخرى') && !d.categoryOther) e.categoryOther = req;
    if (photoCount !== 2) e.photos = 'أرفق صورتين.';
    return e;
  },
};
