// صفحة المتقدم: إرسال استمارة، متابعة طلب، وتصحيح طلب مرجع
const $ = (id) => document.getElementById(id);
const form = $('form');
let photos = [null, null];
let editing = null; // {id, phone, photoCount} عند تصحيح طلب مرجع
let clientKey = newId();
let config = BASE_CONFIG;
try { config = JSON.parse(localStorage.getItem('formConfig')) || config; } catch (e) { /* نسخة محفوظة تالفة */ }

form.innerHTML = FieldKit.main(false) + `
  <section class="card"><h2>صور النشاط</h2>
    <div data-f="photos"><p class="hint" id="photoHint">صورتان توثقان العمل.</p>
      <div class="photos">${[0, 1].map((i) => `<label class="photo" data-i="${i}"><input type="file" accept="image/*" aria-label="الصورة ${i + 1}"><span>اختر الصورة ${i + 1}</span></label>`).join('')}</div>
      <p class="err" id="e-photos"></p></div>
  </section>
  <div class="trap" aria-hidden="true"><label>لا تملأ هذا الحقل<input name="website" tabindex="-1" autocomplete="off"></label></div>
  <p class="formmsg" id="formMsg" role="alert"></p>
  <button class="btn primary big" id="send">إرسال الاستمارة</button>`;
resetForm();
loadConfig();

/** أول زيارة تنتظر إعداد الحقول قليلا، وبعدها تستخدم النسخة المحفوظة وتحدثها. */
async function loadConfig() {
  const first = config === BASE_CONFIG;
  const show = () => { form.hidden = false; $('formLoading').hidden = true; };
  if (first) { form.hidden = true; $('formLoading').hidden = false; }
  const timer = setTimeout(show, 8000);
  try {
    config = await api('publicFormConfig');
    try { localStorage.setItem('formConfig', JSON.stringify(config)); } catch (e) { /* التخزين مغلق */ }
    FieldKit.applyConfig(form, config);
    if (!editing) {
      const now = FieldKit.get(form);
      FieldKit.set(form, Object.fromEntries(Object.entries(FieldKit.defaults(config)).filter(([k]) => config[k].hide || !now[k]?.length)));
    }
  } catch (e) { /* تبقى الحقول كما هي، والخادم يطبق الإعداد عند الإرسال */ }
  clearTimeout(timer);
  show();
}

function resetForm() {
  form.reset();
  photos = [null, null];
  editing = null;
  clientKey = newId();
  FieldKit.set(form, FieldKit.defaults(config));
  FieldKit.errors(form);
  FieldKit.applyConfig(form, config);
  drawPhotos();
  $('formTitle').textContent = 'توثيق مبادرة تطوعية';
  $('photoHint').textContent = 'صورتان توثقان العمل.';
  $('formMsg').textContent = '';
  $('send').textContent = 'إرسال الاستمارة';
}

function drawPhotos() {
  form.querySelectorAll('.photo').forEach((el, i) => {
    el.style.backgroundImage = photos[i] ? `url(${jpegUrl(photos[i])})` : '';
    el.classList.toggle('has', !!photos[i]);
    el.querySelector('span').textContent = photos[i] ? 'تغيير الصورة' : `اختر الصورة ${i + 1}`;
  });
}

function showTab(name) {
  $('tab-new').hidden = name !== 'new';
  $('tab-track').hidden = name !== 'track';
  $('done').hidden = name !== 'done';
  document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === name)));
  scrollTo(0, 0);
}
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.tab === 'new' && (editing || !$('done').hidden)) resetForm();
  showTab(b.dataset.tab);
}));

form.addEventListener('input', (e) => FieldKit.typed(e.target));
form.addEventListener('change', async (e) => {
  FieldKit.toggle(form);
  if (e.target.type !== 'file') return;
  const i = Number(e.target.closest('.photo').dataset.i);
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try { photos[i] = await compressPhoto(file); $('e-photos').textContent = ''; } catch (err) { $('e-photos').textContent = err.message; }
  drawPhotos();
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = FieldKit.get(form);
  const website = data.website;
  delete data.website;
  const chosen = photos.filter(Boolean);
  const keepOld = editing && editing.photoCount === 2 && !chosen.length;
  const errs = FieldKit.validate(data, keepOld ? 2 : chosen.length);
  for (const k in config) if (config[k].hide) delete errs[k];
  FieldKit.errors(form, errs);
  if (Object.keys(errs).length) { $('formMsg').textContent = `بقي ${Object.keys(errs).length} من الحقول يحتاج إكمالا أو تصحيحا.`; return; }
  const btn = $('send');
  btn.disabled = true;
  btn.textContent = 'جاري الإرسال...';
  $('formMsg').textContent = '';
  try {
    const out = editing
      ? await api('resubmit', { id: editing.id, phone: editing.phone, data, photos: chosen })
      : await api('submit', { data, photos: chosen, clientKey, website });
    resetForm();
    $('doneId').textContent = out.id;
    showTab('done');
  } catch (err) {
    if (err.fields) FieldKit.errors(form, err.fields);
    $('formMsg').textContent = err.message;
    btn.textContent = 'إعادة الإرسال';
  } finally { btn.disabled = false; }
});

$('copyId').addEventListener('click', async (e) => {
  try { await navigator.clipboard.writeText($('doneId').textContent); e.target.textContent = 'تم النسخ'; } catch (err) { e.target.textContent = 'انسخ الرقم يدويا'; }
  setTimeout(() => { e.target.textContent = 'نسخ الرقم'; }, 2000);
});
$('again').addEventListener('click', () => { resetForm(); showTab('new'); });

$('trackForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = $('trackOut'), id = $('tId').value.trim(), phone = $('tPhone').value.trim();
  if (!id || !phone) { out.innerHTML = '<p class="err">اكتب رقم المتابعة ورقم الهاتف.</p>'; return; }
  const btn = e.submitter || e.target.querySelector('button');
  btn.disabled = true;
  out.innerHTML = '<p class="hint">جاري البحث...</p>';
  try {
    const r = await api('track', { id, phone });
    const text = {
      pending: 'قيد المراجعة', approved: `تمت الموافقة، رقم المبادرة ${r.num} في الفصل ${QUARTERS[r.quarter]} لسنة ${r.year}`,
      returned: 'تحتاج تصحيحا', rejected: 'لم تتم الموافقة',
    }[r.status];
    out.innerHTML = `<div class="status ${r.status}"><strong>${esc(text)}</strong><span>${esc(r.title)} - ${esc(r.orgName)}</span>${r.reviewNote ? `<p>${esc(r.reviewNote)}</p>` : ''}</div>`;
    if (r.data) {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'btn primary', textContent: 'تصحيح الاستمارة' });
      b.addEventListener('click', () => {
        resetForm();
        editing = { id: r.id, phone, photoCount: r.photoCount };
        FieldKit.set(form, r.data);
        $('formTitle').textContent = 'تصحيح الاستمارة ' + r.id;
        if (r.photoCount === 2) $('photoHint').textContent = 'الصورتان السابقتان محفوظتان. اختر صورتين جديدتين فقط إذا تريد تبديلهما.';
        $('formMsg').textContent = r.reviewNote ? 'المطلوب تصحيحه: ' + r.reviewNote : '';
        showTab('new');
      });
      out.append(b);
    }
  } catch (err) { out.innerHTML = `<p class="err">${esc(err.message)}</p>`; } finally { btn.disabled = false; }
});
