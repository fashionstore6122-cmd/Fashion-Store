/* Fashion Store — order closing, expenses and profit reports (admin) */
(function () {
  let api, toast;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
  const money = n => r2(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const sgn = n => (n > 0 ? '+' : n < 0 ? '−' : '') + money(Math.abs(n));
  const pad = n => String(n).padStart(2, '0');
  const dkey = d => { d = new Date(d); return isNaN(d) ? '' : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const today = () => dkey(new Date());
  const OUTCOMES = ['تسليم كامل', 'تسليم جزئي', 'رفض بدون معاينة', 'رفض بعد المعاينة - الشحن اتحصل', 'رفض بعد المعاينة - الشحن ما اتحصلش'];
  const OUT_SHORT = ['تسليم كامل', 'تسليم جزئي', 'رفض بدون معاينة', 'رفض بعد المعاينة (الشحن اتحصّل)', 'رفض بعد المعاينة (الشحن ما اتحصّلش)'];
  let ratesCache = null;

  const css = `
  .fin-modal{position:fixed;inset:0;background:rgba(31,26,27,.6);z-index:150;display:none;align-items:flex-start;justify-content:center;overflow:auto;padding:20px}
  .fin-modal.open{display:flex}
  .fin-box{background:#fff;border-radius:16px;width:min(640px,100%);padding:20px;position:relative}
  .fin-box h3{margin:0 0 4px;color:var(--burg)}
  .oc{display:grid;gap:6px;margin:10px 0}
  .oc label{display:flex;align-items:center;gap:8px;border:1.5px solid var(--line);border-radius:10px;padding:9px 12px;font-weight:600;font-size:14px;cursor:pointer}
  .oc label.on{border-color:var(--burg);background:#FBF3F3}
  .oc input{accent-color:var(--burg)}
  .itq{width:100%;border-collapse:collapse;font-size:13px;margin:6px 0}
  .itq td,.itq th{padding:6px;border-bottom:1px solid var(--line);text-align:right}
  .itq th{color:var(--muted);font-weight:600}
  .itq input{width:64px;padding:5px;border:1.5px solid var(--line);border-radius:8px;font-family:inherit}
  .fgrid3{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
  .calc{background:var(--cream);border-radius:12px;padding:12px 14px;margin-top:12px;font-size:14px}
  .calc .r{display:flex;justify-content:space-between;margin:3px 0}
  .calc .t{font-weight:800;font-size:17px;border-top:1px dashed var(--sand);padding-top:6px;margin-top:6px}
  .pos{color:#1D7A46}.neg{color:#B42318}
  .hint2{font-size:12px;color:var(--muted)}
  .warn2{background:#FFF4E5;border:1px solid #F5C98B;color:#7A4A00;padding:8px 12px;border-radius:10px;font-size:13px;margin:8px 0}
  .chips2{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:14px}
  .chips2 button{border:1.5px solid var(--line);background:#fff;border-radius:999px;padding:6px 14px;font-family:inherit;font-weight:700;font-size:13px;color:var(--burg);cursor:pointer}
  .chips2 button.on{background:var(--burg);border-color:var(--burg);color:#fff}
  .chips2 input{padding:6px 8px;border:1.5px solid var(--line);border-radius:8px;font-family:inherit}
  .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px}
  .kpi{background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px}
  .kpi small{display:block;color:var(--muted);font-size:12px}
  .kpi b{font-size:22px;color:var(--ink)}
  .kpi.main{background:var(--burg);border-color:var(--burg)}.kpi.main small{color:#F3DCD3}.kpi.main b{color:#fff}
  .grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px}
  .hb{display:grid;grid-template-columns:120px 1fr 80px;gap:8px;align-items:center;font-size:13px;margin:6px 0}
  .hb .bar{height:12px;border-radius:4px;background:var(--burg)}
  .tbl2{width:100%;border-collapse:collapse;font-size:13px}
  .tbl2 th{text-align:right;color:var(--muted);font-weight:600;padding:6px;border-bottom:1px solid var(--line)}
  .tbl2 td{padding:6px;border-bottom:1px solid var(--line)}
  .chart{width:100%;height:220px;display:block}
  .closed-box{margin-top:10px;padding:10px;border-radius:10px;background:#F2F7F3;font-size:13px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;align-items:center}
  `;
  function mount() {
    if (document.getElementById('finStyle')) return;
    const st = document.createElement('style'); st.id = 'finStyle'; st.textContent = css; document.head.appendChild(st);
    const m = document.createElement('div'); m.className = 'fin-modal'; m.id = 'closeModal';
    m.innerHTML = '<div class="fin-box" id="closeBox"></div>';
    m.addEventListener('click', e => { if (e.target === m) m.classList.remove('open'); });
    document.body.appendChild(m);
  }
  async function rates() {
    if (!ratesCache) ratesCache = await api('rates');
    return ratesCache;
  }

  /* ---------- items ---------- */
  function parseItems(o) {
    if (o.delivered) { try { const a = JSON.parse(o.delivered); if (Array.isArray(a) && a.length) return a; } catch (e) {} }
    return String(o.items || '').split('\n').map(s => s.trim()).filter(Boolean).map(line => {
      const m = line.match(/^\d+\)\s*(.+?)\s*\[(.+?)\]\s*—\s*مقاس:\s*(.*?)\s*\|\s*لون:\s*(.*?)\s*\|\s*(\d+)\s*×\s*([\d.]+)/);
      return m ? { name: m[1], code: m[2], size: m[3], color: m[4], qty: +m[5], price: +m[6] } : { name: line, code: '', size: '', color: '', qty: 1, price: 0 };
    });
  }

  /* ---------- close order ---------- */
  async function openClose(o, onDone) {
    mount();
    const box = document.getElementById('closeBox');
    box.innerHTML = 'جاري التحميل...'; document.getElementById('closeModal').classList.add('open');
    let R; try { R = await rates(); } catch (e) { box.textContent = e.message; return; }
    const zone = R.rates.find(z => z.governorates.includes(o.governorate));
    const items = parseItems(o).map(i => ({ ...i, cost: R.costs[i.code] || 0, delivered: i.delivered != null ? i.delivered : i.qty }));
    const total = Number(o.total) || 0, shipping = Number(o.shipping) || 0;
    const prepaid = !!o.payment_status && o.payment_status !== 'عند الاستلام';
    const paidPre = prepaid ? (Number(o.paid_amount) || 0) : 0;
    const fwd = zone ? r2(zone.forward * (1 + zone.markup / 100)) : null;
    const feeFor = k => !zone ? '' : k <= 1 ? fwd : k === 2 ? zone.rto : zone.ret;
    const was = OUTCOMES.indexOf(o.outcome);
    let st = { k: was, fee: o.carrier_fee !== '' && o.carrier_fee != null && was > -1 ? Number(o.carrier_fee) : '', paid: was > -1 ? Number(o.customer_paid) || 0 : null, refund: was > -1 ? Number(o.refund) || 0 : null, touched: was > -1 };
    const noCost = items.filter(i => !i.cost && i.code).map(i => i.name);

    function expected() { // what the customer should end up paying, net
      const goods = items.reduce((s, i) => s + i.delivered * i.price, 0);
      return st.k === 0 ? total : st.k === 1 ? goods + shipping : st.k === 3 ? shipping : 0;
    }
    function setDefaults() {
      if (st.k === 0) items.forEach(i => i.delivered = i.qty);
      if (st.k >= 2) items.forEach(i => i.delivered = 0);
      st.fee = feeFor(st.k);
      const E = expected();
      st.paid = prepaid ? paidPre + Math.max(0, E - paidPre) : E;
      st.refund = prepaid ? Math.max(0, paidPre - E) : 0;
    }
    function calc() {
      const goods = items.reduce((s, i) => s + i.delivered * i.price, 0);
      const cogs = items.reduce((s, i) => s + i.delivered * i.cost, 0);
      const net = (Number(st.paid) || 0) - (Number(st.refund) || 0);
      const shipInc = net - goods, fee = Number(st.fee) || 0;
      return { goods, cogs, shipInc, fee, shipDiff: fee - shipInc, profit: goods - cogs + shipInc - fee };
    }
    function draw() {
      const c = calc();
      box.innerHTML = `<button class="close" data-x aria-label="إغلاق" style="position:absolute;top:10px;left:10px">×</button>
        <h3>قفل الطلب ${esc(o.order_id)}</h3>
        <div class="hint2">${esc(o.customer_name)} · ${esc(o.governorate)} · الإجمالي ${money(total)} ج.م (منهم شحن ${money(shipping)}) · ${esc(o.payment || '')}${prepaid ? ` · مدفوع مقدمًا ${money(paidPre)}` : ''}</div>
        ${!zone ? `<div class="warn2">محافظة "${esc(o.governorate)}" مش موجودة في جدول أسعار الشحن (شيت ShippingRates) — اكتب رسوم شركة الشحن بإيدك، أو ضيف المحافظة للزون بتاعها في الشيت.</div>` : `<div class="hint2">زون ${zone.zone} — ${esc(zone.zone_name)} · توصيل ${money(fwd)} (شامل +${zone.markup}%) · مرتجع ${money(zone.rto)} · مرتجع بعد المعاينة ${money(zone.ret)}</div>`}
        ${noCost.length ? `<div class="warn2">المنتجات دي مالهاش سعر تكلفة: ${noCost.map(esc).join('، ')} — حطه من تبويب المنتجات علشان الربح يتحسب صح.</div>` : ''}
        <div class="oc">${OUTCOMES.map((x, i) => `<label class="${st.k === i ? 'on' : ''}"><input type="radio" name="oc" value="${i}" ${st.k === i ? 'checked' : ''}> ${OUT_SHORT[i]}</label>`).join('')}</div>
        ${st.k === 1 ? `<table class="itq"><tr><th>المنتج</th><th>الكمية</th><th>اتسلّم</th></tr>${items.map((i, n) => `<tr><td>${esc(i.name)}<br><small>${esc(i.size)} · ${esc(i.color)} · ${money(i.price)}</small></td><td>${i.qty}</td><td><input type="number" min="0" max="${i.qty}" data-del="${n}" value="${i.delivered}"></td></tr>`).join('')}</table>` : ''}
        ${st.k > -1 ? `<div class="fgrid3">
          <div class="field"><label>رسوم شركة الشحن</label><input type="number" min="0" step="0.5" id="fFee" value="${st.fee}"></div>
          <div class="field"><label>المحصّل من العميلة (إجمالي)</label><input type="number" min="0" id="fPaid" value="${st.paid}"></div>
          ${prepaid ? `<div class="field"><label>مبلغ اتردّ للعميلة</label><input type="number" min="0" id="fRef" value="${st.refund}"></div>` : ''}
          <div class="field"><label>تاريخ القفل</label><input type="date" id="fDate" value="${o.closed_at ? dkey(o.closed_at) : today()}"></div>
        </div>
        <div class="field" style="margin-top:8px"><label>ملاحظات (اختياري)</label><input id="fNote" value="${esc(o.close_notes || '')}"></div>
        <div class="calc">
          <div class="r"><span>مبيعات القطع اللي اتسلمت</span><span>${money(c.goods)}</span></div>
          <div class="r"><span>تكلفة البضاعة</span><span>${c.cogs ? '−' + money(c.cogs) : 0}</span></div>
          <div class="r"><span>شحن اتحصّل من العميلة</span><span>${money(c.shipInc)}</span></div>
          <div class="r"><span>رسوم شركة الشحن</span><span>${c.fee ? '−' + money(c.fee) : 0}</span></div>
          <div class="r hint2"><span>فرق الشحن (بيتحسب مصروف)</span><span>${money(c.shipDiff)}</span></div>
          <div class="r t ${c.profit >= 0 ? 'pos' : 'neg'}"><span>ربح الطلب</span><span>${sgn(c.profit)} ج.م</span></div>
        </div>
        <div class="err" id="fErr"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
          <button class="btn btn-burg" id="fSave">حفظ وقفل الطلب</button>
          ${was > -1 ? '<button class="btn btn-ghost" id="fReopen">إلغاء القفل</button>' : ''}
        </div>` : '<p class="hint2">اختار نتيجة التسليم.</p>'}`;
    }
    if (st.k > -1 && st.fee === '') st.fee = feeFor(st.k);
    draw();
    box.onclick = async e => {
      if (e.target.closest('[data-x]')) { document.getElementById('closeModal').classList.remove('open'); return; }
      if (e.target.id === 'fSave') {
        const date = (document.getElementById('fDate') || {}).value;
        if (st.fee === '' || isNaN(Number(st.fee))) { document.getElementById('fErr').textContent = 'اكتب رسوم شركة الشحن'; return; }
        e.target.disabled = true; e.target.textContent = 'جاري الحفظ...';
        try {
          const res = await api('closeOrder', { close: { order_id: o.order_id, outcome: OUTCOMES[st.k], items, carrier_fee: Number(st.fee), customer_paid: Number(st.paid) || 0, refund: Number(st.refund) || 0, zone: zone ? zone.zone : '', closed_at: date, notes: (document.getElementById('fNote') || {}).value || '' } });
          toast(`اتقفل — ربح الطلب ${sgn(res.order_profit)} ج.م`);
          document.getElementById('closeModal').classList.remove('open'); onDone && onDone();
        } catch (err) { document.getElementById('fErr').textContent = err.message; e.target.disabled = false; e.target.textContent = 'حفظ وقفل الطلب'; }
      }
      if (e.target.id === 'fReopen') {
        if (!confirm('إلغاء قفل الطلب؟ الأرباح بتاعته هتتشال من التقارير لحد ما تقفله تاني.')) return;
        try { await api('reopenOrder', { order_id: o.order_id }); toast('اتلغى القفل'); document.getElementById('closeModal').classList.remove('open'); onDone && onDone(); } catch (err) { toast(err.message); }
      }
    };
    box.onchange = e => {
      if (e.target.name === 'oc') { st.k = +e.target.value; setDefaults(); draw(); }
    };
    box.oninput = e => {
      const t = e.target;
      if (t.dataset.del !== undefined) { const i = items[+t.dataset.del]; i.delivered = Math.max(0, Math.min(i.qty, +t.value || 0)); const E = expected(); st.paid = prepaid ? paidPre + Math.max(0, E - paidPre) : E; st.refund = prepaid ? Math.max(0, paidPre - E) : 0; redrawKeep(t); return; }
      if (t.id === 'fFee') st.fee = t.value; if (t.id === 'fPaid') st.paid = t.value; if (t.id === 'fRef') st.refund = t.value;
      if (['fFee', 'fPaid', 'fRef'].includes(t.id)) redrawKeep(t);
    };
    function redrawKeep(t) { const id = t.id, dl = t.dataset.del, pos = t.selectionStart; const note = (document.getElementById('fNote') || {}).value, date = (document.getElementById('fDate') || {}).value;
      draw(); if (note != null && document.getElementById('fNote')) document.getElementById('fNote').value = note; if (date && document.getElementById('fDate')) document.getElementById('fDate').value = date;
      const el = id ? document.getElementById(id) : box.querySelector(`[data-del="${dl}"]`); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) {} } }
  }

  /* ---------- periods ---------- */
  const PERIODS = [['m', 'الشهر ده'], ['pm', 'الشهر اللي فات'], ['7', 'آخر 7 أيام'], ['30', 'آخر 30 يوم'], ['y', 'السنة دي'], ['all', 'الكل'], ['c', 'من — إلى']];
  function range(p, from, to) {
    const n = new Date(); const s = d => dkey(d);
    if (p === 'm') return [s(new Date(n.getFullYear(), n.getMonth(), 1)), s(n)];
    if (p === 'pm') return [s(new Date(n.getFullYear(), n.getMonth() - 1, 1)), s(new Date(n.getFullYear(), n.getMonth(), 0))];
    if (p === '7') return [s(new Date(n - 6 * 864e5)), s(n)];
    if (p === '30') return [s(new Date(n - 29 * 864e5)), s(n)];
    if (p === 'y') return [s(new Date(n.getFullYear(), 0, 1)), s(n)];
    if (p === 'c') return [from || s(n), to || s(n)];
    return ['0000-01-01', '9999-12-31'];
  }
  const inR = (d, r) => { const k = dkey(d); return k && k >= r[0] && k <= r[1]; };
  function periodBar(state, id) {
    return `<div class="chips2" id="${id}">${PERIODS.map(([k, t]) => `<button data-p="${k}" class="${state.p === k ? 'on' : ''}">${t}</button>`).join('')}
      ${state.p === 'c' ? `<input type="date" data-f value="${state.from || ''}"> — <input type="date" data-t value="${state.to || ''}">` : ''}</div>`;
  }
  function bindPeriod(el, state, redraw) {
    el.onclick = e => { const b = e.target.closest('[data-p]'); if (b) { state.p = b.dataset.p; redraw(); } };
    el.onchange = e => { if (e.target.dataset.f !== undefined) { state.from = e.target.value; redraw(); } if (e.target.dataset.t !== undefined) { state.to = e.target.value; redraw(); } };
  }

  /* ---------- expenses tab ---------- */
  const ex = { p: 'm', list: [], cats: [] };
  async function loadExpenses(el) {
    el.innerHTML = 'جاري التحميل...';
    try { const r = await api('expenses'); ex.list = r.expenses; ex.cats = r.categories; drawExpenses(el); } catch (e) { el.textContent = e.message; }
  }
  function drawExpenses(el) {
    const rg = range(ex.p, ex.from, ex.to);
    const list = ex.list.filter(x => inR(x.date, rg)).sort((a, b) => new Date(b.date) - new Date(a.date));
    const sum = list.reduce((s, x) => s + x.amount, 0);
    el.innerHTML = `<div class="panel"><h2 style="margin:0 0 12px;color:var(--burg)">إضافة مصروف</h2>
      <div class="fgrid3">
        <div class="field"><label>التاريخ</label><input type="date" id="xDate" value="${today()}"></div>
        <div class="field"><label>التصنيف</label><select id="xCat">${ex.cats.map(c => `<option>${esc(c)}</option>`).join('')}<option value="__new">+ تصنيف جديد…</option></select>
          <input id="xNewCat" placeholder="اسم التصنيف الجديد" class="hidden" style="margin-top:6px"></div>
        <div class="field"><label>المبلغ (ج.م)</label><input type="number" min="0" step="0.5" id="xAmt" inputmode="decimal"></div>
        <div class="field"><label>الوصف (اختياري)</label><input id="xDesc" placeholder="مثال: إعلان سوت قطيفة"></div>
      </div><div class="err" id="xErr"></div>
      <button class="btn btn-burg" id="xSave" style="margin-top:8px">حفظ المصروف</button></div>
      <div class="panel"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h2 style="margin:0;color:var(--burg)">المصروفات</h2><b>الإجمالي: ${money(sum)} ج.م</b></div>
      ${periodBar(ex, 'xPer')}
      <div style="overflow:auto"><table class="tbl2"><tr><th>التاريخ</th><th>التصنيف</th><th>المبلغ</th><th>الوصف</th><th></th></tr>
      ${list.map(x => `<tr><td>${esc(dkey(x.date))}</td><td>${esc(x.category)}</td><td><b>${money(x.amount)}</b></td><td>${esc(x.description)}</td><td><button class="sbtn danger" data-xdel="${esc(x.expense_id)}">حذف</button></td></tr>`).join('') || '<tr><td colspan="5">مفيش مصروفات في الفترة دي.</td></tr>'}
      </table></div><p class="hint2">مصاريف الشحن والمرتجعات بتاعة الطلبات بتتحسب لوحدها من "قفل الطلب" — ما تسجلهاش هنا تاني.</p></div>`;
    bindPeriod(el.querySelector('#xPer'), ex, () => drawExpenses(el));
    el.querySelector('#xCat').onchange = e => el.querySelector('#xNewCat').classList.toggle('hidden', e.target.value !== '__new');
    el.querySelector('#xSave').onclick = async () => {
      const cat = el.querySelector('#xCat').value === '__new' ? el.querySelector('#xNewCat').value.trim() : el.querySelector('#xCat').value;
      const amt = Number(el.querySelector('#xAmt').value);
      const err = el.querySelector('#xErr'); err.textContent = '';
      if (!cat) { err.textContent = 'اكتب اسم التصنيف'; return; }
      if (!(amt > 0)) { err.textContent = 'اكتب المبلغ'; return; }
      const b = el.querySelector('#xSave'); b.disabled = true;
      try { await api('saveExpense', { expense: { date: el.querySelector('#xDate').value, category: cat, amount: amt, description: el.querySelector('#xDesc').value.trim() } }); toast('اتسجل المصروف'); loadExpenses(el); }
      catch (e) { err.textContent = e.message; b.disabled = false; }
    };
    el.querySelectorAll('[data-xdel]').forEach(b => b.onclick = async () => {
      if (!confirm('حذف المصروف ده؟')) return;
      try { await api('deleteExpense', { expense_id: b.dataset.xdel }); toast('اتحذف'); loadExpenses(el); } catch (e) { toast(e.message); }
    });
  }

  /* ---------- reports tab ---------- */
  const rp = { p: 'm', data: null };
  async function loadReports(el) {
    el.innerHTML = 'جاري التحميل...';
    try { rp.data = await api('report'); drawReports(el); } catch (e) { el.textContent = e.message; }
  }
  function compute() {
    const rg = range(rp.p, rp.from, rp.to), D = rp.data;
    const closed = D.orders.filter(o => o.outcome && inR(o.closed_at, rg));
    const exps = D.expenses.filter(x => inR(x.date, rg));
    const sum = (a, f) => a.reduce((s, x) => s + (Number(f(x)) || 0), 0);
    const goods = sum(closed, o => o.goods_revenue), cogs = sum(closed, o => o.cogs);
    const shipNet = sum(closed, o => o.carrier_fee - o.shipping_income);
    const manual = sum(exps, x => x.amount);
    const orderProfit = sum(closed, o => o.order_profit);
    const net = orderProfit - manual;
    const deliveredOrders = closed.filter(o => o.outcome === OUTCOMES[0] || o.outcome === OUTCOMES[1]);
    const ads = sum(exps.filter(x => x.category === 'إعلانات'), x => x.amount);
    const byCat = {}; exps.forEach(x => byCat[x.category] = (byCat[x.category] || 0) + x.amount);
    if (shipNet) byCat['شحن ومرتجعات (من الطلبات)'] = (byCat['شحن ومرتجعات (من الطلبات)'] || 0) + shipNet;
    const byOut = OUTCOMES.map((k, i) => { const a = closed.filter(o => o.outcome === k); return { name: OUT_SHORT[i], n: a.length, profit: sum(a, o => o.order_profit) }; });
    const prods = {};
    closed.forEach(o => { let a = []; try { a = JSON.parse(o.delivered || '[]'); } catch (e) {}
      a.forEach(i => { if (!i.delivered) return; const p = prods[i.code] = prods[i.code] || { code: i.code, name: i.name, qty: 0, rev: 0, profit: 0 };
        p.qty += i.delivered; p.rev += i.delivered * i.price; p.profit += i.delivered * (i.price - (i.cost || 0)); }); });
    const days = {}; const addDay = (k, v) => { if (k) days[k] = (days[k] || 0) + v; };
    closed.forEach(o => addDay(dkey(o.closed_at), o.order_profit)); exps.forEach(x => addDay(dkey(x.date), -x.amount));
    const open = D.orders.filter(o => !o.outcome && !['ملغي'].includes(o.status));
    return { rg, closed, exps, goods, cogs, gross: goods - cogs, shipNet, manual, net, orderProfit, deliveredOrders, ads, byCat, byOut,
      prods: Object.values(prods).sort((a, b) => b.profit - a.profit), days, open };
  }
  function chart(days, rg) {
    let keys = Object.keys(days).sort();
    if (rg[0] !== '0000-01-01') { keys = []; for (let d = new Date(rg[0] + 'T12:00'); dkey(d) <= rg[1] && keys.length < 400; d = new Date(d.getTime() + 864e5)) keys.push(dkey(d)); }
    if (!keys.length) return '<p class="hint2">مفيش بيانات في الفترة دي.</p>';
    const vals = keys.map(k => days[k] || 0), mx = Math.max(1, ...vals.map(Math.abs));
    const W = 600, H = 200, pad = 22, bw = (W - pad) / keys.length, zero = vals.some(v => v < 0) ? H / 2 : H - 20, sc = (zero - 10) / mx;
    const bars = vals.map((v, i) => { const h = Math.abs(v) * sc, x = pad + i * bw + bw * .15, y = v >= 0 ? zero - h : zero;
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(1, bw * .7).toFixed(1)}" height="${Math.max(v ? 1 : 0, h).toFixed(1)}" fill="${v >= 0 ? '#6B1E2E' : '#E8735A'}"><title>${keys[i]}: ${sgn(v)} ج.م</title></rect>`; }).join('');
    const step = Math.ceil(keys.length / 8);
    const labels = keys.map((k, i) => i % step ? '' : `<text x="${(pad + i * bw + bw / 2).toFixed(1)}" y="${H - 4}" font-size="10" text-anchor="middle" fill="#7A6E6A">${k.slice(5).replace('-', '/')}</text>`).join('');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><line x1="${pad}" x2="${W}" y1="${zero}" y2="${zero}" stroke="#D9C7B4"/>${bars}${labels}</svg>`;
  }
  function drawReports(el) {
    const c = compute();
    const delivered = c.deliveredOrders.length, closedN = c.closed.length;
    const catMax = Math.max(1, ...Object.values(c.byCat));
    el.innerHTML = `<div class="panel">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:6px"><h2 style="margin:0;color:var(--burg)">الأرباح والخسائر</h2>
        <div style="display:flex;gap:6px"><button class="sbtn" id="rRef">تحديث</button><button class="sbtn" id="rXls">⬇ تصدير Excel</button></div></div>
      ${periodBar(rp, 'rPer')}
      <div class="kpis">
        <div class="kpi"><small>المبيعات</small><b>${money(c.goods)}</b></div>
        <div class="kpi"><small>تكلفة البضاعة</small><b>${money(c.cogs)}</b></div>
        <div class="kpi"><small>إجمالي الربح</small><b>${money(c.gross)}</b></div>
        <div class="kpi"><small>صافي مصاريف الشحن والمرتجع</small><b>${money(c.shipNet)}</b></div>
        <div class="kpi"><small>المصروفات (إعلانات، خامات...)</small><b>${money(c.manual)}</b></div>
        <div class="kpi main"><small>صافي الربح</small><b>${sgn(c.net)}</b></div>
        <div class="kpi"><small>طلبات اتسلمت / اتقفلت</small><b>${delivered} / ${closedN}</b></div>
        <div class="kpi"><small>نسبة التسليم</small><b>${closedN ? Math.round(delivered / closedN * 100) : 0}%</b></div>
        <div class="kpi"><small>تكلفة الإعلان لكل طلب مسلّم</small><b>${delivered ? money(c.ads / delivered) : '—'}</b></div>
        <div class="kpi"><small>متوسط ربح الطلب المسلّم</small><b>${delivered ? money(c.deliveredOrders.reduce((s, o) => s + o.order_profit, 0) / delivered) : '—'}</b></div>
      </div>
      ${c.open.length ? `<div class="warn2">فيه ${c.open.length} طلب لسه ما اتقفلش (قيمتهم ${money(c.open.reduce((s, o) => s + o.total, 0))} ج.م) — مش داخلين في الأرقام دي لحد ما تقفلهم من تبويب الطلبات.</div>` : ''}
      <h3 style="margin:14px 0 4px;font-size:15px">صافي الربح يوم بيوم</h3>${chart(c.days, c.rg)}
      </div>
      <div class="grid2">
        <div class="panel"><h3 style="margin:0 0 8px;color:var(--burg);font-size:16px">المصروفات حسب التصنيف</h3>
          ${Object.entries(c.byCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="hb"><span>${esc(k)}</span><div class="bar" style="width:${Math.max(2, Math.abs(v) / catMax * 100)}%;${k.startsWith('شحن') ? 'background:#E8735A' : ''}"></div><b>${money(v)}</b></div>`).join('') || '<p class="hint2">مفيش مصروفات.</p>'}</div>
        <div class="panel"><h3 style="margin:0 0 8px;color:var(--burg);font-size:16px">نتائج الطلبات</h3>
          <table class="tbl2"><tr><th>النتيجة</th><th>عدد</th><th>الربح/الخسارة</th></tr>${c.byOut.map(o => `<tr><td>${o.name}</td><td>${o.n}</td><td class="${o.profit >= 0 ? 'pos' : 'neg'}">${sgn(o.profit)}</td></tr>`).join('')}</table></div>
        <div class="panel"><h3 style="margin:0 0 8px;color:var(--burg);font-size:16px">المنتجات</h3>
          <table class="tbl2"><tr><th>المنتج</th><th>قطع اتسلمت</th><th>مبيعات</th><th>ربح القطع</th></tr>${c.prods.map(p => `<tr><td>${esc(p.name)}<br><small>${esc(p.code)}</small></td><td>${p.qty}</td><td>${money(p.rev)}</td><td>${money(p.profit)}</td></tr>`).join('') || '<tr><td colspan="4">مفيش.</td></tr>'}</table></div>
      </div>`;
    bindPeriod(el.querySelector('#rPer'), rp, () => drawReports(el));
    el.querySelector('#rRef').onclick = () => loadReports(el);
    el.querySelector('#rXls').onclick = () => exportXls(c);
  }
  function exportXls(c) {
    if (!window.XLSX) { toast('ملف التصدير ما اتحمّلش — اعمل تحديث للصفحة'); return; }
    const wb = XLSX.utils.book_new();
    const summary = [['الفترة', c.rg[0] === '0000-01-01' ? 'كل الفترات' : `${c.rg[0]} إلى ${c.rg[1]}`], [], ['المبيعات', r2(c.goods)], ['تكلفة البضاعة', r2(c.cogs)], ['إجمالي الربح', r2(c.gross)],
      ['صافي مصاريف الشحن والمرتجع', r2(c.shipNet)], ['المصروفات', r2(c.manual)], ['صافي الربح', r2(c.net)], [],
      ['طلبات اتقفلت', c.closed.length], ['طلبات اتسلمت', c.deliveredOrders.length], ['تكلفة الإعلان لكل طلب مسلّم', c.deliveredOrders.length ? r2(c.ads / c.deliveredOrders.length) : ''], [],
      ['المصروفات حسب التصنيف', ''], ...Object.entries(c.byCat).map(([k, v]) => [k, r2(v)])];
    const add = (rows, name) => { const ws = XLSX.utils.aoa_to_sheet(rows); ws['!views'] = [{ RTL: true }]; if (!wb.Workbook) wb.Workbook = { Views: [{ RTL: true }] }; XLSX.utils.book_append_sheet(wb, ws, name); };
    add(summary, 'الملخص');
    add([['رقم الطلب', 'تاريخ الطلب', 'تاريخ القفل', 'العميلة', 'المحافظة', 'النتيجة', 'المبيعات', 'تكلفة البضاعة', 'شحن اتحصّل', 'رسوم شركة الشحن', 'مبلغ اتردّ', 'ربح الطلب'],
      ...c.closed.map(o => [o.order_id, dkey(o.date), dkey(o.closed_at), o.customer_name, o.governorate, o.outcome, o.goods_revenue, o.cogs, o.shipping_income, o.carrier_fee, o.refund, o.order_profit])], 'الطلبات');
    add([['التاريخ', 'التصنيف', 'المبلغ', 'الوصف'], ...c.exps.map(x => [dkey(x.date), x.category, x.amount, x.description])], 'المصروفات');
    add([['الكود', 'المنتج', 'قطع اتسلمت', 'المبيعات', 'ربح القطع'], ...c.prods.map(p => [p.code, p.name, p.qty, r2(p.rev), r2(p.profit)])], 'المنتجات');
    XLSX.writeFile(wb, `Fashion-Store-Report-${c.rg[0] === '0000-01-01' ? 'all' : c.rg[0] + '_' + c.rg[1]}.xlsx`);
  }

  window.FSFinance = {
    init(o) { api = o.api; toast = o.toast; mount(); },
    openClose, loadExpenses, loadReports,
    resetRates() { ratesCache = null; },
    summary(o) { // one line for a closed order card
      if (!o.outcome) return '';
      const p = Number(o.order_profit) || 0;
      return `<div class="closed-box"><span>✔ ${esc(o.outcome)} · ${esc(dkey(o.closed_at))}</span><b class="${p >= 0 ? 'pos' : 'neg'}">ربح الطلب ${sgn(p)} ج.م</b></div>`;
    }
  };
})();
