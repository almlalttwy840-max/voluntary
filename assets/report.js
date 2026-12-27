// توليد تقارير Word و Excel و PDF من المبادرات المعتمدة
const Report = {
  /** المبادرات المعتمدة لفترة، مع رقم التسلسل داخل التقرير. */
  select(all, year, period) {
    const { quarters } = PERIODS[period];
    const list = all.filter((r) => r.status === 'approved' && r.year === year && quarters.includes(r.quarter))
      .sort((a, b) => a.quarter - b.quarter || a.num - b.num);
    // تقرير الفصل يحتفظ برقم المبادرة الثابت، وتقرير النصف يحتاج تسلسلا واحدا
    return list.map((r, i) => ({ ...r, no: quarters.length > 1 ? i + 1 : r.num }));
  },
  fileName: (year, period, ext) => `تقرير المبادرات التطوعية - ${PERIODS[period].label} ${year}.${ext}`,

  save(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  },

  amountText(r) {
    if (r.amount) return `${fmtNum(r.amount)} (${numberToArabic(r.amount)})`;
    return r.hasBudget === 'لا' ? 'لا يوجد مبلغ' : '';
  },

  /**
   * محتوى الاستمارة صفا صفا، مصدر واحد يستخدمه Word و PDF.
   * الجزء: نص أسود، {c} نص أحمر، {box} مربع اختيار، {tick} علامة صح، {fill} إجابة وسط نقاط.
   */
  rows(r) {
    const box = (label, on) => [label + ' ', { box: on }, '     '];
    const dots = (v, n) => ({ fill: v, n });
    const list = (items) => [0, 1, 2].map((i) => [{ c: `${i + 1}. ` }, dots(items[i], 55)]);
    const notes = r.notes ? r.notes.split('\n').map((s) => s.trim()).filter(Boolean) : [];
    if (notes.length > 3) notes.splice(2, notes.length, notes.slice(2).join('، '));
    return [
      { h: 1023, p: [['تهديكم اللجنة الدائمة للعمل التطوعي اطيب تحياتها، ونأمل منكم الاستجابة لمليء هذه الاستمارة بدقة بغية معرفة المبادرات التطوعية التي تنظم من قبلكم، ', { c: 'وتقبلوا منا فائق الشكر والتقدير' }, '.']] },
      { h: 620, p: [[{ c: 'ملاحظة: ' }, 'لابد ان ترفق لكل مبادرة صور على ان لا تزيد عن صورتين']] },
      { h: 440, p: [[{ c: 'الأسئلة:' }]] },
      { h: 620, p: [[{ c: 'المحور الأول: البيانات العامة' }]] },
      { h: 647, p: [[{ c: 'س 1.' }, ' اسم الجهة المنظمة للمبادرة', dots(r.orgName, 45)]] },
      { h: 710, p: [[{ c: 'س 2.' }, 'مكان تنفيذ المبادرة: ', { c: 'المحافظة' }, dots(r.governorate, 24), '     ', { c: 'القضاء' }, dots(r.district, 24)]] },
      { h: 620, p: [[{ c: 'س 3.' }, 'هاتف رئيس الجهة المنظمة', dots(r.phone, 26)]] },
      { h: 647, p: [[{ c: 'المحور الثاني-بيانات المبادرة' }]] },
      { h: 593, p: [[{ c: 'س1.' }, ' رقم المبادرة', dots(r.no, 26)]] },
      { h: 620, p: [[{ c: 'س2.' }, ' اسم المبادرة', dots(r.title, 26)]] },
      { h: 710, p: [[{ c: 'س3. ' }, 'هل رصد مبلغ مالي للمبادرة؟      نعم ', { c: '(الانتقال الى السؤال رقم 4) ' }, { tick: r.hasBudget === 'نعم' }, '               لا ', { tick: r.hasBudget === 'لا' }]] },
      { h: 530, p: [[{ c: 'س4.' }, ' المبلغ المرصود للمبادرة ', dots(this.amountText(r), 30), ' دينار عراقي ', { c: '(يكتب رقما وكتابة)' }]] },
      { h: 530, p: [[{ c: 'س5.' }, ' فترة تنفيذ المبادرة: ', { c: 'بدأت بتاريخ' }, dots(fmtDate(r.startDate), 18), '   ', { c: 'انتهت بتاريخ' }, dots(fmtDate(r.endDate), 18)]] },
      { h: 530, p: [[{ c: 'س6.' }, ' عدد الساعات الفعلية للمبادرة: ', dots(r.hours, 18)]] },
      { h: 530, p: [
        [{ c: 'س7:' }, ' مجال المبادرة ', { c: '(اختيار إجابة واحدة)' }, ': ', ...FIELDS.slice(0, 5).flatMap((f) => box(f, r.field === f))],
        FIELDS.slice(5, 8).flatMap((f) => box(f, r.field === f)),
        [{ c: 'أخرى تذكر' }, ' (', dots(r.field === 'أخرى' ? r.fieldOther : '', 26), ')'],
      ] },
      { h: 530, p: [[{ c: 'س8.' }, ' عدد أنشطة المبادرة مع ذكرها (', { c: 'على ان لا يزيد عن 3 أنشطة لكل مبادرة' }, ')'], ...list(r.activities)] },
      { h: 530, p: [[{ c: 'س9.' }, ' عدد المتطوعين: ', { c: 'رجال' }, ' (', dots(r.men || '', 8), ')             ', { c: 'نساء' }, ' (', dots(r.women || '', 8), ')']] },
      { h: 530, p: [[{ c: 'المحور الثالث -بيانات المستفيدين' }]] },
      { h: 530, p: [[{ c: 'س1.' }, ' عدد المستفيدين: ', dots(r.beneficiaries, 30), ' مستفيد']] },
      { h: 530, p: [
        [{ c: 'س2.' }, ' فئات المستفيدين ', { c: '(يمكن اختيار أكثر من إجابة)' }, ': ', ...CATEGORIES.slice(0, 5).flatMap((f) => box(f, r.categories.includes(f)))],
        CATEGORIES.slice(5, 12).flatMap((f) => box(f, r.categories.includes(f))),
        CATEGORIES.slice(12, 15).flatMap((f) => box(f, r.categories.includes(f))),
        [{ c: 'أخرى تذكر' }, ' (', dots(r.categories.includes('أخرى') ? r.categoryOther : '', 26), ')'],
      ] },
      { h: 530, p: [[{ c: 'المحور الرابع –ملاحظات ومقترحات' }], ...list(notes)] },
    ];
  },
  PAGE1_ROWS: 15,
  heading(year, period, first) {
    const p = PERIODS[period];
    return [
      ...(first ? ['التقرير السنوي للمبادرات التطوعية في العراق'] : []),
      `استمارة تنظيم المبادرات التطوعية الفصلية لعام (${year})`,
      'للوزارات والجهات غير المرتبطة بوزارة والمحافظات',
      `للفترة من ${p.from}/${year} ولغاية ${p.to}/${year}`,
    ];
  },
  /** الإجابة وسط نقاط. عدد النقاط يقل كلما طال النص. */
  fillText(part) {
    const v = part.fill == null ? '' : String(part.fill);
    if (!v) return '.'.repeat(part.n);
    const rest = Math.max(6, part.n - v.length);
    return '.'.repeat(Math.min(8, Math.ceil(rest / 3))) + v + '.'.repeat(Math.ceil(rest * 2 / 3));
  },

  /* ---------- Word ---------- */
  async word(records, photos, year, period) {
    const zip = await JSZip.loadAsync(await (await fetch('assets/template.docx')).arrayBuffer());
    const xml = (s) => esc(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '');
    const rpr = (red, size = 28) => `<w:rPr><w:rFonts w:cs="Traditional Arabic" w:hint="cs"/><w:b/><w:bCs/><w:color w:val="${red ? 'C00000' : '000000'}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/><w:rtl/><w:lang w:bidi="ar-IQ"/></w:rPr>`;
    const text = (s, red, size) => `<w:r>${rpr(red, size)}<w:t xml:space="preserve">${xml(s)}</w:t></w:r>`;
    const sym = (code, red) => `<w:r>${rpr(red)}<w:sym w:font="Wingdings" w:char="${code}"/></w:r>`;
    const part = (x) => {
      if (typeof x === 'string') return text(x);
      if ('c' in x) return text(x.c, true);
      if ('box' in x) return x.box ? sym('F0FE', true) : sym('F0A8');
      if ('tick' in x) return x.tick ? sym('F0FC', true) : '';
      return text(this.fillText(x));
    };
    const para = (parts) => `<w:p><w:pPr><w:bidi/></w:pPr>${parts.map(part).join('')}</w:p>`;
    const row = ({ h, p }) => `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="${h}"/></w:trPr><w:tc><w:tcPr><w:tcW w:w="10704" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${p.map(para).join('')}</w:tc></w:tr>`;
    const edge = (s) => `<w:${s} w:val="double" w:sz="4" w:space="0" w:color="auto"/>`;
    const table = (r) => `<w:tbl><w:tblPr><w:tblStyle w:val="ab"/><w:bidiVisual/><w:tblW w:w="10704" w:type="dxa"/><w:tblInd w:w="-1000" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right'].map(edge).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid><w:gridCol w:w="10704"/></w:tblGrid>${this.rows(r).map(row).join('')}</w:tbl>`;
    const heads = (i) => this.heading(year, period, i === 0).map((t, k) => `<w:p><w:pPr>${i && !k ? '<w:pageBreakBefore/>' : ''}<w:bidi/><w:jc w:val="center"/></w:pPr>${text(t, false, 32)}</w:p>`).join('');

    let n = 0;
    const rels = [];
    const picture = async (b64) => {
      const id = ++n;
      const size = await this.imageSize(b64);
      const k = Math.min(2650000 / size.w, 2500000 / size.h);
      const cx = Math.round(size.w * k), cy = Math.round(size.h * k);
      zip.file(`word/media/photo${id}.jpg`, b64, { base64: true });
      rels.push(`<Relationship Id="rIdPhoto${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/photo${id}.jpg"/>`);
      return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${1000 + id}" name="photo${id}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${1000 + id}" name="photo${id}.jpg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdPhoto${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:ln w="6350"><a:solidFill><a:srgbClr val="000000"/></a:solidFill></a:ln></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
    };
    let body = '';
    for (const [i, r] of records.entries()) {
      const pics = [];
      for (const id of r.photos) if (photos[id]) pics.push(await picture(photos[id]));
      body += heads(i) + table(r) + `<w:p><w:pPr><w:bidi/><w:spacing w:before="240"/><w:jc w:val="center"/></w:pPr>${pics.join(text('   '))}</w:p>`;
    }
    const doc = await zip.file('word/document.xml').async('string');
    zip.file('word/document.xml', doc.replace('<!--BODY-->', () => body));
    const relFile = 'word/_rels/document.xml.rels';
    zip.file(relFile, (await zip.file(relFile).async('string')).replace('</Relationships>', () => rels.join('') + '</Relationships>'));
    const ct = await zip.file('[Content_Types].xml').async('string');
    if (!/Extension="jpg"/i.test(ct)) zip.file('[Content_Types].xml', ct.replace(/(<Types[^>]*>)/, '$1<Default Extension="jpg" ContentType="image/jpeg"/>'));
    return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  },
  async imageSize(b64) {
    const img = new Image();
    img.src = jpegUrl(b64);
    await img.decode();
    return { w: img.naturalWidth, h: img.naturalHeight };
  },

  /* ---------- PDF: صفحات للطباعة بنفس محتوى Word ---------- */
  html(records, photos, year, period) {
    const part = (x) => {
      if (typeof x === 'string') return esc(x);
      if ('c' in x) return `<i>${esc(x.c)}</i>`;
      if ('box' in x) return `<b class="bx">${x.box ? '✓' : ''}</b>`;
      if ('tick' in x) return x.tick ? '<i class="tk">✓</i>' : '';
      return `<bdi>${esc(this.fillText(x))}</bdi>`;
    };
    const table = (rows) => `<table>${rows.map((r) => `<tr><td style="height:${r.h / 20}pt">${r.p.map((p) => `<p>${p.map(part).join('')}</p>`).join('')}</td></tr>`).join('')}</table>`;
    const head = `<header><div>الأمانة العامة لمجلس الوزراء<br>دائرة التنسيق الحكومي وشؤون المواطنين</div><img src="assets/logo.png" alt=""><div>اللجنة الدائمة للعمل التطوعي<br>لتنفيذ قرار مجلس الوزراء رقم (70) لسنة (2020)</div></header>`;
    let page = 0;
    const sheet = (inner) => `<section class="sheet">${head}${inner}<footer dir="ltr">Page | ${++page}</footer></section>`;
    return records.map((r, i) => {
      const rows = this.rows(r);
      const pics = r.photos.filter((id) => photos[id]).map((id) => `<img src="${jpegUrl(photos[id])}" alt="">`).join('');
      return sheet(this.heading(year, period, i === 0).map((t) => `<h3>${esc(t)}</h3>`).join('') + table(rows.slice(0, this.PAGE1_ROWS)))
        + sheet(table(rows.slice(this.PAGE1_ROWS)) + `<div class="pics">${pics}</div>`);
    }).join('');
  },
  async print(records, photos, year, period) {
    const root = document.getElementById('print');
    root.innerHTML = this.html(records, photos, year, period);
    await Promise.all([...root.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
    const title = document.title;
    document.title = this.fileName(year, period, 'pdf').replace(/\.pdf$/, '');
    addEventListener('afterprint', () => { document.title = title; root.innerHTML = ''; }, { once: true });
    window.print();
  },

  /* ---------- Excel: نفس أعمدة جدول الوزارة ---------- */
  async excel(records, year, period) {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('الاستمارة', { views: [{ rightToLeft: true, state: 'frozen', ySplit: 5 }], pageSetup: { orientation: 'landscape', paperSize: 8, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    const p = PERIODS[period];
    const flip = (d) => d.split('/').reverse().join('/');
    const last = 26;
    ws.getCell('A1').value = `استمارة المبادرات والأنشطة التطوعية ${p.label} من ${flip(p.from)} لغاية ${year}/${flip(p.to)}`;
    ws.getRow(2).values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, , , 14, 15, 16, 17, 18, , , , , 19, 20];
    ws.getRow(3).values = ['اسم الجهة الراعية للمبادرة', 'التشكيل الفرعي القائم بالمبادرة', 'اسم مسؤول القائم بالمبادرة الثلاثي', 'صفة القائم بالمبادرة',
      'مكان تنفيذ المبادرة (المحافظة)', 'رقم المبادرة', 'اسم المبادرة', 'مجال المبادرة (القطاعات)', 'ارتباط المبادرة بالمهام الرسمية للجهة المنفذة',
      'فكرة المبادرة وتنفيذها', 'الجهات المشتركة بتنفيذ المبادرة', 'الشراكات والتعاون مع الجهات الأخرى', 'مستوى المشاركة المجتمعية', , ,
      'مستوى التنظيم والتوثيق', 'التغطية الإعلامية ورفع مستوى الوعي', 'فئة المستفيدين', 'نوع الفئات المستفيدة', 'الأثر الشامل للمبادرة', , , , ,
      'عدد الساعات الفعلية', 'الملاحظات والمقترحات'];
    Object.entries({ M4: 'المتطوعون من الرجال', N4: 'المتطوعون من النساء', O4: 'مجموع المتطوعين', T4: 'عدد الأنشطة', U4: 'الانتشار الجغرافي',
      V4: 'عدد المستفيدين', W4: 'الموارد المستخدمة في المبادرة', W5: 'مبالغ مالية (ذكر المبلغ)', X5: 'مواد عينية / لوجستية (ذكرها)' })
      .forEach(([a, v]) => { ws.getCell(a).value = v; });
    ['A1:Z1', 'M2:O2', 'T2:X2', 'M3:O3', 'T3:X3', 'M4:M5', 'N4:N5', 'O4:O5', 'T4:T5', 'U4:U5', 'V4:V5', 'W4:X4',
      ...'ABCDEFGHIJKLPQRSYZ'.split('').map((c) => `${c}3:${c}5`)].forEach((m) => ws.mergeCells(m));
    for (const r of records) {
      ws.addRow([r.sponsor, r.subEntity, r.managerName, r.managerRole, r.governorate, r.no, r.title, r.sector, r.relation, r.idea, r.partners, r.partnership,
        r.men, r.women, (r.men || 0) + (r.women || 0) || null, r.documentation, r.media, r.categoryNo, r.categoryText, r.activityCount, r.spread,
        r.beneficiaries, r.amount, r.inKind, r.hours, r.notes]);
    }
    const line = { style: 'thin' };
    const height = { 1: 30, 2: 21.6, 3: 24.6, 4: 24.6, 5: 73.8 };
    ws.eachRow({ includeEmpty: true }, (row, i) => {
      if (height[i]) row.height = height[i];
      const color = i === 1 ? 'FFFFD966' : i === 2 ? 'FFFFE699' : i <= 5 ? 'FFFFF2CC' : (i % 2 ? 'FFFFF2CC' : 'FFFFFFFF');
      for (let c = 1; c <= last; c++) {
        const cell = row.getCell(c);
        cell.font = { name: 'Sakkal Majalla', bold: true, size: i === 1 ? 20 : i > 2 && i <= 5 ? 16 : 14 };
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        cell.border = { top: line, left: line, bottom: line, right: line };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } };
        if (i > 5) cell.numFmt = c === 25 ? 'General' : '#,##0';
      }
    });
    [29, 34, 24, 16, 16, 10, 24, 24, 18, 17, 17, 17, 13, 13, 13, 18, 18, 14, 24, 13, 18, 16, 15, 18, 14, 30].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    return new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  },
};
