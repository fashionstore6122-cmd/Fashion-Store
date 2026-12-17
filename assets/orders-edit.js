/* Fashion Store — edit and merge orders (admin) */
(function () {
  const C = window.STORE_CONFIG || {};
  let api, toast, getProducts, reload;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-US');
  const shipFor = g => !g ? 0 : ((C.SHIPPING_SPECIAL_AREAS || []).includes(g) ? C.SHIPPING_SPECIAL : C.SHIPPING_DEFAULT);

  const css = `
  .oe-modal{position:fixed;inset:0;background:rgba(31,26,27,.6);z-index:160;display:none;align-items:flex-start;justify-content:center;overflow:auto;padding:20px}
  .oe-modal.open{display:flex}
  .oe-box{background:#fff;border-radius:16px;width:min(760px,100%);padding:20px;position:relative}
  .oe-box h3{margin:0 0 4px;color:var(--burg)}
  .oe-items{width:100%;border-collapse:collapse;font-size:13px;margin:8px 0}
  .oe-items th{text-align:right;color:var(--muted);font-weight:600;padding:6px 4px;border-bottom:1px solid var(--line)}
  .oe-items td{padding:5px 4px;border-bottom:1px solid var(--line);vertical-align:middle}
  .oe-items select,.oe-items input{width:100%;font-family:inherit;font-size:13px;padding:6px;border:1.5px solid var(--line);border-radius:8px;background:#fff}
  .oe-items .q{width:60px}.oe-items .pr{width:80px}
  .oe-items .rm{border:0;background:none;color:#B42318;font-size:20px;cursor:pointer;width:30px}
  .oe-sum{background:var(--cream);border-radius:12px;padding:12px 14px;margin-top:10px;font-size:14px}
  .oe-sum .r{display:flex;justify-content:space-between;margin:3px 0}
  .oe-sum .t{font-weight:800;font-size:17px;border-top:1px dashed var(--sand);padding-top:6px;margin-top:6px;color:var(--burg)}
  .oe-info{background:#EEF4FB;border:1px solid #BFD4EE;color:#1B4C82;border-radius:10px;padding:9px 12px;font-size:13px;margin:8px 0}
  .oe-warn{background:#FFF4E5;border:1px solid #F5C98B;color:#7A4A00;border-radius:10px;padding:9px 12px;font-size:13px;margin:8px 0}
  @media(max-width:640px){.oe-items .hide-xs{display:none}}
  `;
  function mount() {
    if (document.getElementById('oeModal')) return;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const m = document.createElement('div'); m.className = 'oe-modal'; m.id = 'oeModal';
    m.innerHTML = '<div class="oe-box" id="oeBox"></div>';
    m.addEventListener('click', e => { if (e.target === m) m.classList.remove('open'); });
    document.body.appendChild(m);
  }
  function parseItems(text) {
    return String(text || '').split('\n').map(s => s.trim()).filter(Boolean).map(line => {
      const m = line.match(/^\d+\)\s*(.+?)\s*\[(.+?)\]\s*—\s*مقاس:\s*(.*?)\s*\|\s*لون:\s*(.*?)\s*\|\s*(\d+)\s*×\s*([\d.]+)/);
      return m ? { name: m[1], code: m[2], size: m[3] === '-' ? '' : m[3], color: m[4] === '-' ? '' : m[4], qty: +m[5], price: +m[6] } : null;
    }).filter(Boolean);
  }
  const combine = items => {
    const out = [];
    items.forEach(i => { const ex = out.find(x => x.code === i.code && x.size === i.size && x.color === i.color && x.price === i.price);
      if (ex) ex.qty += i.qty; else out.push({ ...i }); });
    return out;
  };

  /* state: { mode:'edit'|'merge', orders:[...], target, form:{...}, items:[...], shipAuto:true, ship } */
  let S = null;
  function open(state) { mount(); S = state; draw(); document.getElementById('oeModal').classList.add('open'); }
  function prodOpts(code) {
    const ps = getProducts() || [];
    const has = ps.some(p => String(p.code) === String(code));
    return (has ? '' : code ? `<option value="${esc(code)}" selected>${esc(code)} (مش في المنتجات)</option>` : '<option value="">اختار منتج</option>') +
      ps.map(p => `<option value="${esc(p.code)}" ${String(p.code) === String(code) ? 'selected' : ''}>${esc(p.name)} — ${esc(p.code)}${p.status !== 'متاح' ? ' (' + esc(p.status) + ')' : ''}</option>`).join('');
  }
  function listOpts(list, val) {
    const l = (list || []).slice(); if (val && !l.includes(val)) l.unshift(val);
    return l.length ? l.map(v => `<option ${v === val ? 'selected' : ''}>${esc(v)}</option>`).join('') : `<option value="">—</option>`;
  }
  const prod = code => (getProducts() || []).find(p => String(p.code) === String(code));
  function totals() {
    const sub = S.items.reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
    const ship = S.shipAuto ? shipFor(S.form.governorate) : Number(S.ship) || 0;
    return { sub, ship, total: sub + ship };
  }
  function draw() {
    const f = S.form, T = totals();
    const oldTotal = S.orders.reduce((s, o) => s + (Number(o.total) || 0), 0);
    const phones = [...new Set(S.orders.map(o => String(o.phone).replace(/\D/g, '')))];
    document.getElementById('oeBox').innerHTML = `
      <button class="close" data-oe="x" aria-label="إغلاق" style="position:absolute;top:10px;left:10px">×</button>
      <h3>${S.mode === 'merge' ? 'دمج الطلبات في طلب واحد' : 'تعديل الطلب ' + esc(S.orders[0].order_id)}</h3>
      ${S.mode === 'merge' ? `<div class="oe-info">الطلبات ${S.orders.filter(o => o.order_id !== S.target).map(o => esc(o.order_id)).join('، ')} هتتشال من الطلبات وكل منتجاتها هتتنقل للطلب الأساسي، والشحن هيتحسب مرة واحدة. (نسخة منها بتتحفظ في شيت Merged للرجوع لها)</div>
        <div class="field"><label>الطلب الأساسي (اللي هيفضل)</label><select data-oe="target">${S.orders.map(o => `<option value="${esc(o.order_id)}" ${o.order_id === S.target ? 'selected' : ''}>${esc(o.order_id)} — ${esc(o.customer_name)} — ${money(o.total)} ج.م</option>`).join('')}</select></div>
        ${phones.length > 1 ? '<div class="oe-warn">الطلبات دي بأرقام موبايل مختلفة — اتأكد إنها لنفس العميلة قبل الدمج.</div>' : ''}` : ''}
      ${S.orders.some(o => o.payment_status && o.payment_status !== 'عند الاستلام') ? '<div class="oe-warn">فيه دفع مقدم (InstaPay/محفظة) — حالة الدفع هتتحسب تاني على الإجمالي الجديد.</div>' : ''}
      <div class="fgrid" style="margin-top:8px">
        <div class="field"><label>اسم العميلة</label><input data-f="customer_name" value="${esc(f.customer_name)}"></div>
        <div class="field"><label>الموبايل</label><input data-f="phone" value="${esc(f.phone)}" dir="ltr" style="text-align:right"></div>
        <div class="field"><label>المحافظة</label><select data-f="governorate">${listOpts(C.GOVERNORATES, f.governorate)}</select></div>
        <div class="field"><label>طريقة الدفع</label><select data-f="payment">${listOpts(C.PAYMENTS, f.payment)}</select></div>
        <div class="field full"><label>العنوان</label><input data-f="address" value="${esc(f.address)}"></div>
        <div class="field full"><label>ملاحظات</label><input data-f="notes" value="${esc(f.notes)}"></div>
      </div>
      <div style="overflow:auto"><table class="oe-items"><tr><th>المنتج</th><th>المقاس</th><th>اللون</th><th>الكمية</th><th class="hide-xs">السعر</th><th class="hide-xs">الإجمالي</th><th></th></tr>
      ${S.items.map((i, n) => { const p = prod(i.code); return `<tr>
        <td><select data-i="${n}" data-k="code">${prodOpts(i.code)}</select></td>
        <td><select data-i="${n}" data-k="size">${listOpts(p ? p.sizes : [], i.size)}</select></td>
        <td><select data-i="${n}" data-k="color">${listOpts(p ? p.colors : [], i.color)}</select></td>
        <td><input class="q" type="number" min="1" max="50" data-i="${n}" data-k="qty" value="${i.qty}"></td>
        <td class="hide-xs"><input class="pr" type="number" min="0" data-i="${n}" data-k="price" value="${i.price}"></td>
        <td class="hide-xs">${money(i.qty * i.price)}</td>
        <td><button class="rm" data-oe="rm" data-n="${n}" aria-label="حذف">×</button></td></tr>`; }).join('')}
      </table></div>
      <button class="sbtn" data-oe="add">+ إضافة منتج</button>
      <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:10px;font-size:14px">
        <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-oe="shipAuto" ${S.shipAuto ? 'checked' : ''}> شحن حسب المحافظة (${money(shipFor(f.governorate))} ج.م)</label>
        ${S.shipAuto ? '' : `<span>شحن مخصوص: <input type="number" min="0" data-oe="ship" value="${S.ship}" style="width:90px;padding:6px;border:1.5px solid var(--line);border-radius:8px;font-family:inherit"></span>`}
      </div>
      <div class="oe-sum">
        <div class="r"><span>المنتجات (${S.items.reduce((s, i) => s + (Number(i.qty) || 0), 0)} قطعة)</span><span>${money(T.sub)}</span></div>
        <div class="r"><span>الشحن</span><span>${money(T.ship)}</span></div>
        <div class="r t"><span>الإجمالي الجديد</span><span>${money(T.total)} ج.م</span></div>
        <div class="r" style="color:var(--muted);font-size:13px"><span>${S.mode === 'merge' ? 'إجمالي الطلبات قبل الدمج' : 'الإجمالي القديم'}</span><span>${money(oldTotal)} ج.م (${T.total - oldTotal >= 0 ? '+' : '−'}${money(Math.abs(T.total - oldTotal))})</span></div>
      </div>
      <div class="err" id="oeErr"></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        <button class="btn btn-burg" data-oe="save">${S.mode === 'merge' ? 'دمج وحفظ' : 'حفظ التعديل'}</button>
        <button class="btn btn-ghost" data-oe="x">إلغاء</button>
      </div>
      <div id="oeDone"></div>`;
  }
  function waMsg(id, items, T, name) {
    const lines = items.map((i, n) => `${n + 1}) ${i.name}${i.size ? ' — ' + i.size : ''}${i.color ? ' — ' + i.color : ''} — ${i.qty} × ${i.price} = ${i.qty * i.price} ج.م`).join('\n');
    return `أهلاً ${name} 🌸\nتم تعديل طلبك رقم ${id} — Fashion Store\n\n${lines}\n\nالمجموع: ${T.sub} ج.م\nالشحن: ${T.ship} ج.م\n*الإجمالي: ${T.total} ج.م*\n\nلو فيه أي حاجة محتاجة تتغير ابعتيلنا 💙`;
  }
  async function save(btn) {
    const err = document.getElementById('oeErr'); err.textContent = '';
    const f = S.form;
    if (!f.customer_name.trim()) { err.textContent = 'اكتب اسم العميلة'; return; }
    if (!/^01[0125]\d{8}$/.test(String(f.phone).replace(/\D/g, ''))) { err.textContent = 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01'; return; }
    if (!S.items.length) { err.textContent = 'الطلب لازم يكون فيه منتج واحد على الأقل'; return; }
    for (const i of S.items) {
      const p = prod(i.code);
      if (!i.code) { err.textContent = 'اختار المنتج في كل سطر'; return; }
      if (p && p.sizes.length && !i.size) { err.textContent = `اختار مقاس ${p.name}`; return; }
      if (p && p.colors.length && !i.color) { err.textContent = `اختار لون ${p.name}`; return; }
      if (!(i.qty >= 1)) { err.textContent = 'الكمية لازم تكون 1 على الأقل'; return; }
    }
    const T = totals();
    const order = { ...f, phone: String(f.phone).replace(/\D/g, ''), items: S.items.map(i => ({ code: i.code, name: i.name, size: i.size, color: i.color, qty: Number(i.qty), price: Number(i.price) })), shipping: S.shipAuto ? '' : Number(S.ship) || 0 };
    btn.disabled = true; btn.textContent = 'جاري الحفظ...';
    try {
      const id = S.mode === 'merge' ? S.target : S.orders[0].order_id;
      if (S.mode === 'merge') await api('mergeOrders', { target: S.target, others: S.orders.filter(o => o.order_id !== S.target).map(o => o.order_id), order: { ...order, order_id: S.target } });
      else await api('updateOrder', { order: { ...order, order_id: id } });
      toast(S.mode === 'merge' ? 'اتدمجت الطلبات' : 'اتحفظ التعديل');
      const wa = `https://wa.me/2${order.phone}?text=${encodeURIComponent(waMsg(id, order.items, T, f.customer_name.trim()))}`;
      document.getElementById('oeDone').innerHTML = `<div class="oe-info" style="margin-top:12px">اتحفظ ✓ — تحب تبعت التعديل للعميلة؟
        <a class="btn btn-wa" style="margin-top:8px;display:inline-flex" href="${wa}" target="_blank" rel="noopener">ابعت تفاصيل الطلب الجديد على واتساب</a></div>`;
      btn.textContent = 'اتحفظ ✓';
      reload && reload();
    } catch (e) { err.textContent = e.message; btn.disabled = false; btn.textContent = S.mode === 'merge' ? 'دمج وحفظ' : 'حفظ التعديل'; }
  }
  function handlers() {
    const box = document.getElementById('oeBox');
    box.onclick = e => {
      const b = e.target.closest('[data-oe]'); if (!b) return;
      const a = b.dataset.oe;
      if (a === 'x') document.getElementById('oeModal').classList.remove('open');
      if (a === 'add') { const p = (getProducts() || []).find(x => x.status === 'متاح') || (getProducts() || [])[0];
        S.items.push(p ? { code: String(p.code), name: p.name, size: p.sizes.length === 1 ? p.sizes[0] : '', color: p.colors.length === 1 ? p.colors[0] : '', qty: 1, price: p.price } : { code: '', name: '', size: '', color: '', qty: 1, price: 0 }); draw(); }
      if (a === 'rm') { S.items.splice(+b.dataset.n, 1); draw(); }
      if (a === 'save') save(b);
    };
    box.onchange = e => {
      const t = e.target;
      if (t.dataset.oe === 'shipAuto') { S.shipAuto = t.checked; if (!S.shipAuto && S.ship === '') S.ship = shipFor(S.form.governorate); draw(); return; }
      if (t.dataset.oe === 'target') { S.target = t.value; const o = S.orders.find(x => x.order_id === S.target); Object.assign(S.form, formOf(o)); draw(); return; }
      if (t.dataset.f) { S.form[t.dataset.f] = t.value; if (t.dataset.f === 'governorate') draw(); return; }
      if (t.dataset.i !== undefined) {
        const i = S.items[+t.dataset.i], k = t.dataset.k;
        if (k === 'code') { const p = prod(t.value); i.code = t.value; if (p) { i.name = p.name; i.price = p.price; i.size = p.sizes.length === 1 ? p.sizes[0] : ''; i.color = p.colors.length === 1 ? p.colors[0] : ''; } }
        else if (k === 'qty' || k === 'price') i[k] = Math.max(k === 'qty' ? 1 : 0, Number(t.value) || 0);
        else i[k] = t.value;
        draw();
      }
    };
    box.oninput = e => { const t = e.target; if (t.dataset.f) S.form[t.dataset.f] = t.value; if (t.dataset.oe === 'ship') { S.ship = t.value; const pos = t.selectionStart; draw(); const n = document.querySelector('[data-oe="ship"]'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) {} } };
  }
  const formOf = o => ({ customer_name: o.customer_name || '', phone: String(o.phone || '').replace(/^'/, ''), governorate: o.governorate || '', address: o.address || '', payment: o.payment || '', notes: o.notes || '' });
  function editable(o) {
    if (o.outcome) return 'الطلب ده متقفل — الغي القفل الأول من "تعديل القفل"';
    if (o.status === 'ملغي') return 'الطلب ده ملغي';
    return '';
  }

  window.FSOrders = {
    init(o) { api = o.api; toast = o.toast; getProducts = o.getProducts; reload = o.reload; mount(); handlers(); },
    edit(o) {
      const why = editable(o); if (why) { toast(why); return; }
      const ship = Number(o.shipping) || 0;
      open({ mode: 'edit', orders: [o], form: formOf(o), items: parseItems(o.items), shipAuto: ship === shipFor(o.governorate), ship });
    },
    merge(list) {
      if (list.length < 2) { toast('حدد طلبين أو أكتر علشان تدمجهم'); return; }
      const bad = list.find(o => editable(o)); if (bad) { toast(`${bad.order_id}: ${editable(bad)}`); return; }
      const sorted = list.slice().sort((a, b) => new Date(a.date) - new Date(b.date));
      const t = sorted[0];
      open({ mode: 'merge', orders: sorted, target: t.order_id, form: formOf(t), items: combine(sorted.flatMap(o => parseItems(o.items))), shipAuto: true, ship: '' });
    }
  };
})();
