/* Fashion Store — shipping labels for thermal printers (3 designs, any paper size) */
(function () {
  const C = window.STORE_CONFIG || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => Number(n || 0).toLocaleString('en-US');
  const PX_PER_MM = 96 / 25.4;

  const DESIGNS = {
    A: { name: 'A — بوليصة مندوب', w: 100, h: 150 },
    B: { name: 'B — مربعة مختصرة', w: 100, h: 100 },
    C: { name: 'C — فاتورة وبوليصة (رول)', w: 80, h: 0 }
  };
  const SIZES = {
    '100x150': { name: '100 × 150 مم (4×6 بوصة)', w: 100, h: 150 },
    '100x100': { name: '100 × 100 مم', w: 100, h: 100 },
    'a6': { name: 'A6 — 105 × 148 مم', w: 105, h: 148 },
    '76x130': { name: '76 × 130 مم', w: 76, h: 130 },
    '80roll': { name: 'رول 80 مم (طول حسب المحتوى)', w: 80, h: 0 },
    '58roll': { name: 'رول 58 مم (طول حسب المحتوى)', w: 58, h: 0 },
    'custom': { name: 'مقاس مخصص…', w: 100, h: 150 }
  };
  const DEFAULT_SIZE = { A: '100x150', B: '100x100', C: '80roll' };

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };

  /* ---------- data helpers ---------- */
  function parseItems(text) {
    return String(text || '').split('\n').map(s => s.trim()).filter(Boolean).map(line => {
      const m = line.match(/^\d+\)\s*(.+?)\s*\[(.+?)\]\s*—\s*مقاس:\s*(.*?)\s*\|\s*لون:\s*(.*?)\s*\|\s*(\d+)\s*×\s*([\d.]+)/);
      if (!m) return { raw: line.replace(/^\d+\)\s*/, ''), qty: 1, price: 0 };
      return { name: m[1], code: m[2], size: m[3], color: m[4], qty: +m[5], price: +m[6] };
    });
  }
  function prep(o) {
    const items = parseItems(o.items);
    let notes = String(o.notes || '');
    const m2 = notes.match(/رقم تاني:\s*(\d+)/);
    const phone2 = m2 ? m2[1] : '';
    notes = notes.replace(/\s*\|?\s*رقم تاني:\s*\d+\s*/, '').replace(/^\s*\|\s*/, '').trim();
    const total = Number(o.total) || 0;
    const subtotal = Number(o.subtotal) || items.reduce((s, i) => s + i.qty * i.price, 0);
    const shipping = o.shipping !== undefined && o.shipping !== '' ? Number(o.shipping) : Math.max(0, total - subtotal);
    const isCod = o.payment_status === 'عند الاستلام' || (!o.payment_status && /الاستلام/.test(o.payment || ''));
    const paidKnown = o.paid_amount !== '' && o.paid_amount != null && !isNaN(Number(o.paid_amount));
    let cod = { amount: total, label: 'المبلغ المطلوب تحصيله', sub: '', paid: false, warn: false };
    if (!isCod) {
      if (paidKnown) {
        const rem = total - Number(o.paid_amount);
        cod = rem <= 0 ? { amount: 0, label: 'مدفوع مسبقًا', sub: 'لا يُحصَّل أي مبلغ', paid: true }
          : { amount: rem, label: 'المتبقي للتحصيل', sub: `مدفوع ${money(o.paid_amount)} من ${money(total)}` };
      } else cod.warn = true;
    }
    const d = o.date ? new Date(o.date) : new Date();
    const date = isNaN(d) ? '' : `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
    const pieces = items.reduce((s, i) => s + (i.qty || 1), 0);
    const piecesTxt = pieces === 1 ? 'قطعة واحدة' : pieces === 2 ? 'قطعتين' : pieces <= 10 ? `${pieces} قطع` : `${pieces} قطعة`;
    return { ...o, items, phone2, notes, total, subtotal, shipping, cod, date, pieces, piecesTxt, phone: String(o.phone || '').replace(/^'/, '') };
  }

  /* ---------- graphics ---------- */
  function barcodeSvg(text) {
    try {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      JsBarcode(el, text, { format: 'CODE128', displayValue: false, margin: 0, height: 60, width: 2, background: '#ffffff', lineColor: '#000000' });
      const w = el.getAttribute('width'), h = el.getAttribute('height');
      el.setAttribute('viewBox', `0 0 ${parseFloat(w)} ${parseFloat(h)}`);
      el.setAttribute('preserveAspectRatio', 'none');
      el.removeAttribute('width'); el.removeAttribute('height'); el.removeAttribute('style');
      return el.outerHTML;
    } catch (e) { return ''; }
  }
  function qrSvg(text) {
    try {
      const q = qrcode(0, 'M'); q.addData(text); q.make();
      const n = q.getModuleCount(); let r = '';
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) r += `<rect x="${x}" y="${y}" width="1.02" height="1.02"/>`;
      return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" fill="#000">${r}</svg>`;
    } catch (e) { return ''; }
  }
  const waUrl = () => `https://wa.me/${C.WHATSAPP || ''}`;
  const phoneLine = o => esc(o.phone) + (o.phone2 ? ' · ' + esc(o.phone2) : '');
  const itemLine = i => i.raw ? esc(i.raw) : `${i.qty}× ${esc(i.name)} — ${esc(i.size)} — ${esc(i.color)}`;
  function itemsTable(o) {
    const rows = o.items.map(i => i.raw ? `<div class="li"><span>${esc(i.raw)}</span></div>` :
      `<div class="li"><span class="nmc"><b>${esc(i.name)}</b><small>${esc(i.code)} · مقاس: ${esc(i.size)} · لون: ${esc(i.color)}</small></span><span class="qp">${i.qty} × ${money(i.price)}</span><b class="lt">${money(i.qty * i.price)}</b></div>`).join('');
    return `<div class="tbl">${rows}</div>
      <div class="tot"><div><span>المجموع</span><span>${money(o.subtotal)} ج.م</span></div><div><span>الشحن (${esc(o.governorate)})</span><span>${money(o.shipping)} ج.م</span></div>
      <div class="gt"><span>الإجمالي</span><span>${money(o.total)} ج.م</span></div></div>`;
  }
  function codBox(o, cls) {
    return o.cod.paid
      ? `<div class="cod ${cls} paid"><span>${o.cod.label}</span><b>لا يُحصَّل أي مبلغ</b></div>`
      : `<div class="cod ${cls}"><span>${o.cod.label}</span><b>${money(o.cod.amount)} ج.م</b>${o.cod.sub ? `<em>${esc(o.cod.sub)}</em>` : ''}</div>`;
  }

  /* ---------- the 3 designs ---------- */
  const tpl = {
    A: o => `<div class="lbl A">
      <div class="hd"><img src="assets/logo-horizontal-black.svg" alt=""><div class="bcx"><div class="tt"><b>بوليصة شحن</b><span>${esc(o.date)}</span></div>${barcodeSvg(o.order_id)}<div class="oid">${esc(o.order_id)}</div></div></div>
      <div class="to"><small>المستلم</small><div class="nm">${esc(o.customer_name)}</div><div class="ph">${phoneLine(o)}</div>
        <div class="gr"><span class="gov">${esc(o.governorate)}</span><p class="ad">${esc(o.address)}</p></div></div>
      ${codBox(o, '')}
      <div class="it fit"><b class="cap">تفاصيل الشحنة (${o.piecesTxt})</b>${itemsTable(o)}
        <div class="nt">الدفع: ${esc(o.payment || '')}${o.notes ? ` · ملاحظات: ${esc(o.notes)}` : ''}</div></div>
      <div class="ft"><div><div class="chk">✔ المعاينة عند الاستلام مسموحة</div><div class="wa">Fashion Store · واتساب ${esc(C.WHATSAPP_DISPLAY || '')}</div></div>
        <div class="qr">${qrSvg(waUrl())}</div></div>
    </div>`,
    B: o => `<div class="lbl B">
      <div class="hd"><img src="assets/logo-horizontal-black.svg" alt=""><div><b dir="ltr">${esc(o.order_id)}</b><span>${esc(o.date)}</span></div></div>
      <div class="to"><div class="nm">${esc(o.customer_name)} <span class="ph">${phoneLine(o)}</span></div>
        <div class="gr"><span class="gov">${esc(o.governorate)}</span><p class="ad">${esc(o.address)}</p></div></div>
      <div class="it fit">${itemsTable(o)}</div>
      <div class="bt"><div class="qr">${qrSvg(o.order_id)}</div>
        <div class="cb">${o.cod.paid ? `<span>مدفوع مسبقًا</span><b class="sm">لا يُحصَّل</b>` : `<span>${o.cod.label === 'المبلغ المطلوب تحصيله' ? 'تحصيل' : o.cod.label}</span><b>${money(o.cod.amount)} ج.م</b>`}
          <div class="mt">${o.piecesTxt} · ${esc(o.payment || '')}</div></div><div class="chk2">✔ المعاينة<br>عند الاستلام</div></div>
    </div>`,
    C: o => `<div class="lbl C">
      <img class="lg" src="assets/logo-black.svg" alt="">
      <div class="ttl">فاتورة وبوليصة شحن</div><div class="sub" dir="ltr">${esc(o.order_id)} · ${esc(o.date)}</div>
      <hr><small>المستلم</small><div class="nm">${esc(o.customer_name)}</div><div class="ph">${phoneLine(o)}</div>
      <div class="gv">${esc(o.governorate)}</div><p class="ad">${esc(o.address)}</p>
      <hr>${itemsTable(o)}
      ${o.cod.paid ? `<div class="cod c paid"><span>مدفوع مسبقًا</span><b>لا يُحصَّل</b></div>` : `<div class="cod c"><span>${o.cod.label}</span><b>${money(o.cod.amount)} ج.م</b></div>`}
      <div class="mt">الدفع: ${esc(o.payment || '')}${o.cod.sub ? ' — ' + esc(o.cod.sub) : ''}</div>${o.notes ? `<div class="mt">ملاحظات: ${esc(o.notes)}</div>` : ''}
      <div class="bc">${barcodeSvg(o.order_id)}</div>
      <div class="chk3">✔ المعاينة عند الاستلام مسموحة</div><div class="thx">واتساب ${esc(C.WHATSAPP_DISPLAY || '')} · شكرًا لاختيارك Fashion Store</div>
    </div>`
  };

  /* ---------- styles ---------- */
  const css = `
  #lblModal{position:fixed;inset:0;background:rgba(31,26,27,.6);z-index:200;display:none;align-items:flex-start;justify-content:center;overflow:auto;padding:20px}
  #lblModal.open{display:flex}
  #lblModal .box{background:#fff;border-radius:16px;width:min(1100px,100%);padding:18px;font-family:Cairo,sans-serif}
  #lblModal .bar{display:flex;flex-wrap:wrap;gap:12px;align-items:end;border-bottom:1px solid #eee;padding-bottom:14px;margin-bottom:14px}
  #lblModal .bar label{display:flex;flex-direction:column;font-size:13px;font-weight:700;gap:4px}
  #lblModal select,#lblModal input{font-family:inherit;font-size:14px;padding:7px 9px;border:1.5px solid #E8DED4;border-radius:8px}
  #lblModal input{width:80px}
  #lblModal .dz{display:flex;gap:6px}
  #lblModal .dz button{border:1.5px solid #E8DED4;background:#fff;border-radius:8px;padding:7px 12px;font-family:inherit;font-weight:700;cursor:pointer}
  #lblModal .dz button.on{background:#6B1E2E;color:#fff;border-color:#6B1E2E}
  #lblModal .warn{background:#FFF4E5;border:1px solid #F5C98B;color:#7A4A00;border-radius:10px;padding:8px 12px;font-size:13px;margin-bottom:12px}
  #lblModal .hint{font-size:12px;color:#7A6E6A}
  #printArea{display:flex;flex-wrap:wrap;gap:18px;justify-content:center;background:#eee;padding:18px;border-radius:12px}
  .lpage{background:#fff;position:relative;overflow:hidden;box-shadow:0 2px 10px rgba(0,0,0,.15)}
  .lpage .lwrap{position:absolute;transform-origin:top left}
  .lbl{direction:rtl;font-family:Cairo,sans-serif;color:#000;background:#fff;box-sizing:border-box;line-height:1.3;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .lbl *{box-sizing:border-box}
  .lbl img{display:block}
  .lbl svg{display:block}
  .lbl .gov{background:#000;color:#fff;font-weight:800;border-radius:1.2mm;padding:.6mm 3mm;white-space:nowrap}
  .lbl .cod{background:#000;color:#fff;border-radius:1.5mm;text-align:center;display:flex;flex-direction:column;justify-content:center}
  .lbl .cod span{font-weight:700}.lbl .cod b{font-weight:800;line-height:1.1}.lbl .cod em{font-style:normal}
  .lbl .cod.paid{background:#fff;color:#000;border:.8mm solid #000}
  .lbl .tbl .li{display:flex;align-items:baseline;gap:1.5mm;padding:.5mm 0;border-bottom:.2mm dotted #000}
  .lbl .tbl .nmc{flex:1;min-width:0}.lbl .tbl .nmc b{display:block;font-weight:800}.lbl .tbl .nmc small{display:block;font-weight:600;font-size:.82em}
  .lbl .tbl .qp{white-space:nowrap;font-weight:600;font-size:.9em;direction:ltr}.lbl .tbl .lt{white-space:nowrap;min-width:10mm;text-align:left;font-family:Montserrat,sans-serif}
  .lbl .tot>div{display:flex;justify-content:space-between;font-weight:600}.lbl .tot{margin-top:.8mm}
  .lbl .tot .gt{font-weight:800;font-size:1.15em;border-top:.4mm solid #000;margin-top:.5mm;padding-top:.5mm}
  /* A */
  .A{width:100mm;height:150mm;border:.6mm solid #000;display:flex;flex-direction:column}
  .A>div{border-bottom:.5mm solid #000;padding:2mm 3mm}
  .A .hd{display:flex;justify-content:space-between;align-items:center;height:22mm}
  .A .hd img{height:9mm;order:2;width:38mm;object-fit:contain}.A .bcx{width:52mm;text-align:center}.A .bcx .tt{display:flex;justify-content:space-between;align-items:baseline}.A .bcx b{font-size:4mm}.A .bcx span{font-size:3mm;font-weight:600}.A .bcx svg{width:52mm;height:8.5mm;margin:.6mm 0}
  .A .oid{font-family:Montserrat,sans-serif;font-weight:700;font-size:3.3mm;letter-spacing:.4mm;direction:ltr}
  .A .to small{font-size:3mm;font-weight:600}.A .nm{font-size:5.4mm;font-weight:800;line-height:1.15}.A .ph{font-size:4.4mm;font-weight:700;direction:ltr;text-align:right}
  .A .gr{display:flex;gap:3mm;align-items:flex-start;margin-top:1.2mm}.A .gov{font-size:4.6mm}.A .ad{margin:0;font-size:3.5mm;font-weight:600;flex:1;max-height:13mm;overflow:hidden}
  .A .cod{margin:1.5mm 3mm;height:17mm;border:0;line-height:1.15}.A>.cod{border-bottom:0}.A .cod span{font-size:3.6mm}.A .cod b{font-size:7mm}.A .cod em{font-size:2.8mm}
  .A .it{flex:1;overflow:hidden;border-top:.5mm solid #000;font-size:3.3mm;padding-top:1.2mm!important}.A .it .cap{display:block;font-size:1.05em}
  .A .li{display:flex;justify-content:space-between;gap:2mm;font-weight:600}.A .li i{font-style:normal;font-family:Montserrat,sans-serif;font-size:3mm;direction:ltr}
  .A .nt{margin-top:.8mm;font-weight:600;font-size:.9em}
  .A .ft{display:flex;justify-content:space-between;align-items:center;gap:3mm;height:21mm;border-bottom:0}
  .A .chk{border:.5mm solid #000;border-radius:1.2mm;padding:1mm 2.5mm;font-weight:800;font-size:3.5mm}.A .wa{font-size:3mm;font-weight:600;margin-top:1.5mm}
  .A .qr svg{width:17mm;height:17mm}
  /* B */
  .B{width:100mm;height:100mm;border:.6mm solid #000;display:flex;flex-direction:column}
  .B .hd{display:flex;justify-content:space-between;align-items:center;height:12mm;padding:1.5mm 3mm;border-bottom:.5mm solid #000}
  .B .hd img{height:8mm;order:2}.B .hd b{display:block;font-family:Montserrat,sans-serif;font-size:3.4mm}.B .hd span{font-size:2.8mm;font-weight:600}
  .B .to{padding:1.5mm 3mm;border-bottom:.5mm solid #000}
  .B .nm{font-size:4.6mm;font-weight:800;line-height:1.2}.B .nm .ph{font-size:3.8mm;font-weight:700;direction:ltr;unicode-bidi:isolate}
  .B .gr{display:flex;gap:2.5mm;align-items:flex-start;margin-top:.8mm}.B .gov{font-size:3.6mm}.B .ad{margin:0;font-size:3.1mm;font-weight:600;flex:1;max-height:8.5mm;overflow:hidden}
  .B .it{flex:1;overflow:hidden;padding:1mm 3mm;font-size:2.9mm;border-bottom:.5mm solid #000}
  .B .bt{display:flex;align-items:center;gap:2.5mm;padding:1.5mm 3mm;height:22mm}.B .qr svg{width:18mm;height:18mm}
  .B .cb{flex:1;text-align:right}.B .cb span{font-size:3.2mm;font-weight:700}.B .cb b{display:block;font-size:6.5mm;font-weight:800;line-height:1.1}.B .cb b.sm{font-size:5mm}
  .B .mt{font-size:2.7mm;font-weight:600}.B .chk2{font-size:3mm;font-weight:800;border:.4mm solid #000;border-radius:1mm;padding:.8mm 1.5mm;text-align:center;line-height:1.25}
  /* C */
  .C{width:80mm;padding:3mm 3mm 5mm;font-size:3.4mm}
  .C .lg{width:30mm;margin:0 auto 1.5mm}.C .ttl{text-align:center;font-weight:800;font-size:4.2mm}.C .sub{text-align:center;font-family:Montserrat,sans-serif;font-size:3.2mm;font-weight:600}
  .C hr{border:0;border-top:.4mm dashed #000;margin:2.5mm 0}
  .C small{font-size:3mm;font-weight:600}.C .nm{font-size:5mm;font-weight:800}.C .ph{font-size:4mm;font-weight:700;direction:ltr;text-align:right}
  .C .gv{font-size:4.2mm;font-weight:800}.C .ad{margin:.5mm 0 0;font-weight:600}
  .C .tbl{font-size:3.3mm}.C .tot{font-size:3.4mm}
  .C .tr{display:flex;justify-content:space-between;font-weight:600}
  .C .cod.c{flex-direction:row;justify-content:space-between;align-items:center;padding:2.5mm 3mm;margin:2mm 0}.C .cod.c span{font-size:3.8mm}.C .cod.c b{font-size:5.5mm}
  .C .mt{font-weight:600;font-size:3.1mm}
  .C .bc svg{width:66mm;height:12mm;margin:3mm auto 2mm}
  .C .chk3{text-align:center;font-weight:800;font-size:3.6mm}.C .thx{text-align:center;font-size:2.9mm;font-weight:600;margin-top:1mm}
  @media print{
    body>*:not(#lblModal){display:none!important}
    #lblModal{position:static;background:none;padding:0;display:block!important;overflow:visible}
    #lblModal .box{padding:0;border-radius:0;width:auto}
    #lblModal .bar,#lblModal .warn,#lblModal .hint,#lblOver{display:none!important}
    #printArea{display:block;background:none;padding:0;gap:0;border-radius:0}
    .lpage{box-shadow:none;page-break-after:always;break-after:page;margin:0}
    .lpage:last-child{page-break-after:auto;break-after:auto}
  }`;

  /* ---------- UI ---------- */
  let current = [], design = store.get('fs_lbl_design', 'A'), sizeKey = store.get('fs_lbl_size', '100x150'), custom = store.get('fs_lbl_custom', { w: 100, h: 150 });
  function mount() {
    if (document.getElementById('lblModal')) return;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const pg = document.createElement('style'); pg.id = 'lblPage'; document.head.appendChild(pg);
    const m = document.createElement('div'); m.id = 'lblModal';
    m.innerHTML = `<div class="box">
      <div class="bar">
        <label>التصميم<div class="dz">${Object.keys(DESIGNS).map(k => `<button type="button" data-d="${k}">${DESIGNS[k].name}</button>`).join('')}</div></label>
        <label>مقاس الورق<select id="lblSize">${Object.keys(SIZES).map(k => `<option value="${k}">${SIZES[k].name}</option>`).join('')}</select></label>
        <label id="lblCustom">عرض × طول (مم)<span style="display:flex;gap:6px"><input id="lblW" type="number" min="30" max="300"><input id="lblH" type="number" min="0" max="400" title="0 = رول بطول حسب المحتوى"></span></label>
        <span style="flex:1"></span>
        <button type="button" class="btn btn-burg" id="lblPrint">🖨 طباعة</button>
        <button type="button" class="btn btn-ghost" id="lblClose">إغلاق</button>
      </div>
      <div id="lblWarn"></div><div id="lblOver"></div>
      <p class="hint">في نافذة الطباعة: اختار الطابعة الحرارية، و Margins: None، و Scale: 100% (أو Default)، وشيل علامة Headers and footers.</p>
      <div id="printArea"></div></div>`;
    document.body.appendChild(m);
    m.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { design = b.dataset.d; sizeKey = DEFAULT_SIZE[design]; save(); draw(); });
    m.querySelector('#lblSize').onchange = e => { sizeKey = e.target.value; save(); draw(); };
    m.querySelector('#lblW').oninput = m.querySelector('#lblH').oninput = () => { custom = { w: +document.getElementById('lblW').value || 100, h: +document.getElementById('lblH').value || 0 }; save(); draw(); };
    m.querySelector('#lblClose').onclick = () => m.classList.remove('open');
    m.querySelector('#lblPrint').onclick = () => { layout(); window.print(); };
  }
  function save() { store.set('fs_lbl_design', design); store.set('fs_lbl_size', sizeKey); store.set('fs_lbl_custom', custom); }
  function paper() { return sizeKey === 'custom' ? custom : SIZES[sizeKey] || SIZES['100x150']; }
  function draw() {
    const m = document.getElementById('lblModal');
    m.querySelectorAll('[data-d]').forEach(b => b.classList.toggle('on', b.dataset.d === design));
    m.querySelector('#lblSize').value = sizeKey;
    m.querySelector('#lblCustom').style.display = sizeKey === 'custom' ? '' : 'none';
    document.getElementById('lblW').value = custom.w; document.getElementById('lblH').value = custom.h;
    const warn = current.filter(o => o.cod.warn).map(o => o.order_id);
    document.getElementById('lblWarn').innerHTML = warn.length ? `<div class="warn">تنبيه: الدفع لسه ما اتأكدش في ${warn.map(esc).join('، ')} — البوليصة هتطلع بتحصيل المبلغ كامل. أكّد المبلغ اللي وصل من تبويب الطلبات الأول لو العميلة حوّلت.</div>` : '';
    const area = document.getElementById('printArea');
    area.innerHTML = current.map(o => `<div class="lpage"><div class="lwrap">${tpl[design](o)}</div></div>`).join('');
    area.querySelectorAll('img').forEach(im => { if (!im.complete) im.addEventListener('load', layout, { once: true }); });
    layout();
  }
  function layout() {
    const area = document.getElementById('printArea'); if (!area) return;
    const P = paper(), D = DESIGNS[design];
    let maxH = 0;
    area.querySelectorAll('.lpage').forEach(pg => {
      const lbl = pg.querySelector('.lbl'), wrap = pg.querySelector('.lwrap');
      const dh = D.h || lbl.offsetHeight / PX_PER_MM;
      let s, pw = P.w, ph = P.h;
      if (!ph) { s = pw / D.w; ph = dh * s; } else { s = Math.min(pw / D.w, ph / dh); }
      const left = (pw - D.w * s) / 2, top = P.h ? (ph - dh * s) / 2 : 0;
      pg.style.width = pw + 'mm'; pg.style.height = ph + 'mm';
      wrap.style.transform = `scale(${s})`; wrap.style.left = left + 'mm'; wrap.style.top = top + 'mm';
      maxH = Math.max(maxH, ph);
    });
    area.querySelectorAll('.fit').forEach(el => {
      el.style.fontSize = ''; let fs = parseFloat(getComputedStyle(el).fontSize), n = 0;
      while (el.scrollHeight > el.clientHeight + 1 && fs > 8.5 && n++ < 30) { fs -= .4; el.style.fontSize = fs + 'px'; }
      el.classList.toggle('overflow', el.scrollHeight > el.clientHeight + 1);
    });
    const over = area.querySelectorAll('.fit.overflow').length;
    const w = document.getElementById('lblOver'); if (w) w.innerHTML = over ? '<div class="warn">في طلبات منتجاتها كتير ومش هتكفي في التصميم ده — استخدم التصميم C (رول)، أو مقاس أكبر.</div>' : '';
    const pageH = P.h || Math.ceil(maxH + 1);
    document.getElementById('lblPage').textContent = `@page{size:${P.w}mm ${pageH}mm;margin:0}`;
    if (!P.h) area.querySelectorAll('.lpage').forEach(pg => pg.style.height = pageH + 'mm');
  }
  window.FSLabels = {
    open(orders) {
      mount(); current = orders.map(prep);
      if (!DESIGNS[design]) design = 'A';
      if (!SIZES[sizeKey]) sizeKey = DEFAULT_SIZE[design];
      document.getElementById('lblModal').classList.add('open');
      draw();
      // re-measure after logos/fonts load (roll height depends on content)
      setTimeout(layout, 400);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
    }
  };
})();
