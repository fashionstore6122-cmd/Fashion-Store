(function () {
  const C = window.STORE_CONFIG;
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => Number(n || 0).toLocaleString('en-US') + ' ' + C.CURRENCY;
  const waLink = txt => `https://wa.me/${C.WHATSAPP}` + (txt ? `?text=${encodeURIComponent(txt)}` : '');
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };

  /* ---------- Meta Pixel ---------- */
  const PIX = String(C.META_PIXEL_ID || '').replace(/\D/g, '');
  if (PIX) {
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};
    if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
    t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
    fbq('init', PIX); fbq('track', 'PageView');
  }
  const track = (ev, data, opts) => { try { if (PIX && window.fbq) fbq('track', ev, data || {}, opts || {}); } catch (e) {} };
  const viewed = new Set();
  const pingWa = id => { if (!C.APPS_SCRIPT_URL || !id) return; try { fetch(C.APPS_SCRIPT_URL, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'waSent', order_id: id }) }); } catch (e) {} };
  let pendingPay = null; // order id while the payment screen is open and WhatsApp not sent yet
  window.addEventListener('beforeunload', e => { if (pendingPay) { e.preventDefault(); e.returnValue = 'لسه ما بعتيش الطلب على واتساب'; return e.returnValue; } });

  let products = [];
  let cat = 'الكل';
  let query = '';
  let cart = store.get('fs_cart', []);
  const customer = store.get('fs_customer', {});

  /* ---------- static bits from config ---------- */
  const shipText = `${C.SHIPPING_DEFAULT} ج.م لأي مكان في مصر`;
  $('#perkShip').textContent = shipText;
  $('#topbar').textContent = `شحن ${C.SHIPPING_DEFAULT} ج.م لكل محافظات مصر · المعاينة عند الاستلام`;
  $('#shipInfo').innerHTML = `<li>${esc(shipText)}</li><li>${C.SHIPPING_SPECIAL} ج.م: أسوان، الأقصر، شرم الشيخ، الغردقة</li>`;
  $('#policyInfo').textContent = C.POLICY;
  $('#payInfo').innerHTML = C.PAYMENTS.map(p => `<li>${esc(p)}</li>`).join('');
  $('#yr').textContent = new Date().getFullYear();
  $('#fab').href = waLink('أهلاً Fashion Store، عندي استفسار');
  $('#hdrWa').href = $('#fab').href;
  let contacts = `<a href="${waLink()}" target="_blank" rel="noopener"><svg><use href="#i-wa"/></svg>${esc(C.WHATSAPP_DISPLAY)}</a>`;
  if (C.FACEBOOK) contacts += `<a href="${esc(C.FACEBOOK)}" target="_blank" rel="noopener"><svg><use href="#i-fb"/></svg>Facebook</a>`;
  if (C.INSTAGRAM) contacts += `<a href="${esc(C.INSTAGRAM)}" target="_blank" rel="noopener">Instagram</a>`;
  if (C.TIKTOK) contacts += `<a href="${esc(C.TIKTOK)}" target="_blank" rel="noopener">TikTok</a>`;
  $('#contactLinks').innerHTML = contacts;
  $('#footCats').innerHTML = C.CATEGORIES.map(c => `<a href="#shop" data-cat="${esc(c)}">${esc(c)}</a>`).join('');
  $('#fGov').innerHTML += C.GOVERNORATES.map(g => `<option>${esc(g)}</option>`).join('');
  $('#payOpts').innerHTML = C.PAYMENTS.map((p, i) => `<label><input type="radio" name="pay" value="${esc(p)}" ${i === 0 ? 'checked' : ''}> ${esc(p)}</label>`).join('');

  /* ---------- load products ---------- */
  $('#grid').innerHTML = Array(8).fill('<div class="skeleton"></div>').join('');
  const norm = p => ({
    ...p, code: String(p.code),
    price: Number(p.price) || 0, old_price: Number(p.old_price) || 0,
    sizes: Array.isArray(p.sizes) ? p.sizes : String(p.sizes || '').split(',').map(s => s.trim()).filter(Boolean),
    colors: Array.isArray(p.colors) ? p.colors : String(p.colors || '').split(',').map(s => s.trim()).filter(Boolean),
    images: Array.isArray(p.images) ? p.images : String(p.images || '').split(',').map(s => s.trim()).filter(Boolean),
    img_colors: Array.isArray(p.img_colors) ? p.img_colors : String(p.img_colors || '').split(',').map(s => s.trim())
  });
  async function load() {
    try {
      let list;
      if (C.APPS_SCRIPT_URL) {
        const r = await fetch(C.APPS_SCRIPT_URL + '?action=products');
        const j = await r.json(); if (!j.ok) throw new Error(j.error);
        list = j.products;
        store.set('fs_products_cache', list);
      } else {
        list = window.LOCAL_PRODUCTS || [];
      }
      products = list.map(norm).filter(p => p.status !== 'مخفي');
    } catch (e) {
      products = (store.get('fs_products_cache', []) || []).map(norm);
      if (!products.length) { $('#grid').innerHTML = '<p class="empty">حصلت مشكلة في تحميل المنتجات. جربي تعملي تحديث للصفحة.</p>'; return; }
    }
    // drop cart lines for products that no longer exist, refresh prices
    cart = cart.filter(l => products.find(p => p.code === l.code && p.status !== 'نفد'))
      .map(l => { const p = products.find(x => x.code === l.code); return { ...l, name: p.name, price: p.price }; });
    saveCart();
    renderChips(); renderGrid(); openFromHash();
  }

  /* ---------- catalog ---------- */
  const inCat = c => products.filter(p => p.category === c);
  const teaserCard = c => `<article class="card teaser"><div class="media"><img src="assets/icon-white.svg" alt=""><span class="soon">قريبًا</span></div><div class="body"><span class="cat">${esc(c)}</span><h3>تشكيلة ال${esc(c)} جاية قريب</h3><a class="btn btn-ghost" target="_blank" rel="noopener" href="${waLink(`أهلاً Fashion Store، عايزة أعرف أول ما تشكيلة ال${c} تنزل`)}">بلّغيني أول ما تنزل</a></div></article>`;
  function renderChips() {
    const cats = ['الكل', ...C.CATEGORIES];
    $('#chips').innerHTML = cats.map(c => `<button class="chip ${c === cat ? 'active' : ''}" data-cat="${esc(c)}" role="tab">${esc(c)}${c !== 'الكل' && !inCat(c).length ? ' <span class="soon-dot">قريبًا</span>' : ''}</button>`).join('');
  }
  function renderGrid() {
    const q = query.trim().toLowerCase();
    const list = products.filter(p => (cat === 'الكل' || p.category === cat) &&
      (!q || p.name.toLowerCase().includes(q) || String(p.code).toLowerCase().includes(q)));
    if (cat !== 'الكل' && !inCat(cat).length) {
      $('#grid').innerHTML = `<div class="soon-panel"><div class="soon-arch"><img src="assets/icon-white.svg" alt=""></div>
        <div><div class="kicker">COMING SOON</div><h3>تشكيلة ال${esc(cat)} — قريبًا</h3><p>بنجهّز لك موديلات جديدة هتعجبك. سيبي لنا رسالة ونبلّغك أول ما تنزل.</p>
        <a class="btn btn-wa" target="_blank" rel="noopener" href="${waLink(`أهلاً Fashion Store، عايزة أعرف أول ما تشكيلة ال${cat} تنزل`)}"><svg><use href="#i-wa"/></svg> بلّغيني أول ما تنزل</a></div></div>`;
      return;
    }
    const teasers = cat === 'الكل' && !q ? C.CATEGORIES.filter(c => !inCat(c).length).map(teaserCard).join('') : '';
    if (!list.length && !teasers) { $('#grid').innerHTML = '<p class="empty" style="grid-column:1/-1">مفيش نتائج للبحث ده.</p>'; return; }
    $('#grid').innerHTML = list.map(p => {
      const out = p.status === 'نفد';
      const off = p.old_price > p.price ? Math.round((1 - p.price / p.old_price) * 100) : 0;
      return `<article class="card">
        <div class="media" data-open="${esc(p.code)}">
          <img loading="lazy" src="${esc(p.images[0] || 'assets/icon-color.svg')}" alt="${esc(p.name)}">
          ${out ? '<span class="tag out">نفدت الكمية</span>' : off ? `<span class="tag">خصم ${off}%</span>` : ''}
          ${p.featured && !out ? '<span class="tag new">مميز</span>' : ''}
        </div>
        <div class="body">
          <span class="cat">${esc(p.category)}${p.colors.length > 1 ? ` · ${p.colors.length} ألوان` : ''}</span>
          <h3 data-open="${esc(p.code)}">${esc(p.name)}</h3>
          <div class="price"><span class="now">${money(p.price)}</span>${p.old_price > p.price ? `<span class="old">${money(p.old_price)}</span>` : ''}</div>
          <button class="btn ${out ? 'btn-ghost' : 'btn-burg'}" data-open="${esc(p.code)}" ${out ? 'disabled' : ''}>${out ? 'غير متاح حالياً' : 'اطلبي الآن'}</button>
        </div></article>`;
    }).join('') + teasers;
  }

  /* ---------- product modal ---------- */
  let sel = {};
  function openProduct(code) {
    const p = products.find(x => String(x.code) === String(code)); if (!p) return;
    sel = { code: p.code, size: p.sizes.length === 1 ? p.sizes[0] : '', color: p.colors.length === 1 ? p.colors[0] : '', qty: 1 };
    const out = p.status === 'نفد';
    const imgs = p.images.length ? p.images : ['assets/icon-color.svg'];
    $('#pBox').innerHTML = `<button class="close" data-close aria-label="إغلاق">×</button>
      <div class="pd">
        <div class="gallery"><img class="main" id="pMain" src="${esc(imgs[0])}" alt="${esc(p.name)}">
          ${imgs.length > 1 ? `<div class="thumbs">${imgs.map((u, i) => `<img src="${esc(u)}" data-thumb="${esc(u)}" class="${i ? '' : 'on'}" alt="">`).join('')}</div>` : ''}</div>
        <div class="pd-info">
          <div class="code">كود المنتج: ${esc(p.code)} · ${esc(p.category)}</div>
          <h2>${esc(p.name)}</h2>
          <div class="price" style="margin:0 0 10px"><span class="now" style="font-size:24px">${money(p.price)}</span>${p.old_price > p.price ? `<span class="old">${money(p.old_price)}</span>` : ''}</div>
          ${p.description ? `<p class="desc">${esc(p.description)}</p>` : ''}
          ${p.sizes.length ? `<div class="opt-label">المقاس</div><div class="opts" data-group="size">${p.sizes.map(s => `<button class="opt ${sel.size === s ? 'on' : ''}" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
          ${p.colors.length ? `<div class="opt-label">اللون</div><div class="opts" data-group="color">${p.colors.map(s => `<button class="opt ${sel.color === s ? 'on' : ''}" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
          <div class="opt-label">الكمية</div>
          <div class="qty"><button data-q="1" aria-label="زيادة">+</button><span id="pQty">1</span><button data-q="-1" aria-label="نقص">−</button></div>
          <div class="err" id="pErr"></div>
          <div class="pd-actions">
            <button class="btn btn-burg" id="addCart" ${out ? 'disabled' : ''}>${out ? 'نفدت الكمية' : 'أضيفي للسلة'}</button>
            <button class="btn btn-wa" id="buyNow" ${out ? 'disabled' : ''}><svg><use href="#i-wa"/></svg> اطلبي الآن على واتساب</button>
          </div>
          <p class="note">${esc(C.POLICY)}</p>
        </div></div>`;
    open('#pModal');
    history.replaceState(null, '', '#p=' + encodeURIComponent(p.code));
    if (!viewed.has(p.code)) { viewed.add(p.code); track('ViewContent', { content_ids: [p.code], content_name: p.name, content_category: p.category, content_type: 'product', value: p.price, currency: 'EGP' }); }
  }
  function showImg(u) { $('#pMain').src = u; document.querySelectorAll('.thumbs img').forEach(i => i.classList.toggle('on', i.dataset.thumb === u)); }
  function validSel() {
    const p = products.find(x => x.code === sel.code);
    if (p.sizes.length && !sel.size) return 'اختاري المقاس الأول';
    if (p.colors.length && !sel.color) return 'اختاري اللون الأول';
    return '';
  }
  function addSel() {
    const e = validSel(); if (e) { $('#pErr').textContent = e; return false; }
    const p = products.find(x => x.code === sel.code);
    const key = `${p.code}|${sel.size}|${sel.color}`;
    const ex = cart.find(l => l.key === key);
    const ci = (p.img_colors || []).indexOf(sel.color); const img = p.images[ci > -1 ? ci : 0] || '';
    if (ex) ex.qty += sel.qty; else cart.push({ key, code: p.code, name: p.name, price: p.price, size: sel.size, color: sel.color, qty: sel.qty, img });
    saveCart();
    track('AddToCart', { content_ids: [p.code], content_name: p.name, content_type: 'product', value: p.price * sel.qty, currency: 'EGP' });
    return true;
  }
  function openFromHash() {
    const m = location.hash.match(/^#p=(.+)$/); if (m) openProduct(decodeURIComponent(m[1]));
  }

  /* ---------- cart ---------- */
  const subtotal = () => cart.reduce((s, l) => s + l.price * l.qty, 0);
  const count = () => cart.reduce((s, l) => s + l.qty, 0);
  function saveCart() {
    store.set('fs_cart', cart);
    const n = count(); $('#cartCount').textContent = n; $('#cartCount').dataset.n = n;
    renderCart();
  }
  function renderCart() {
    $('#cartItems').innerHTML = cart.length ? cart.map((l, i) => `<div class="line-item">
        <img src="${esc(l.img || 'assets/icon-color.svg')}" alt="">
        <div><div class="t">${esc(l.name)}</div>
          <div class="m">${l.size ? 'مقاس ' + esc(l.size) : ''}${l.size && l.color ? ' · ' : ''}${l.color ? 'لون ' + esc(l.color) : ''}</div>
          <div class="qty"><button data-cq="${i}" data-d="1" aria-label="زيادة">+</button><span>${l.qty}</span><button data-cq="${i}" data-d="-1" aria-label="نقص">−</button></div></div>
        <div style="text-align:left"><b>${money(l.price * l.qty)}</b><br><button class="remove" data-rm="${i}">حذف</button></div>
      </div>`).join('') : '<p class="empty">السلة فاضية — يلا نختار حاجة حلوة</p>';
    $('#cartSub').textContent = money(subtotal());
    $('#toCheckout').disabled = !cart.length;
  }

  /* ---------- checkout ---------- */
  const shippingFor = g => !g ? 0 : (C.SHIPPING_SPECIAL_AREAS.includes(g) ? C.SHIPPING_SPECIAL : C.SHIPPING_DEFAULT);
  function renderSummary() {
    const g = $('#fGov').value, sh = shippingFor(g), sub = subtotal();
    $('#coSummary').innerHTML = cart.map(l => `<div class="row" style="font-size:14px"><span>${esc(l.name)} × ${l.qty}</span><span>${money(l.price * l.qty)}</span></div>`).join('') +
      `<div class="row"><span>المجموع</span><b>${money(sub)}</b></div>
       <div class="row"><span>الشحن</span><b>${g ? money(sh) : 'اختاري المحافظة'}</b></div>
       <div class="row total"><span>الإجمالي</span><span>${money(sub + sh)}</span></div>`;
  }
  function openCheckout() {
    if (!cart.length) return;
    ['fName', 'fPhone', 'fPhone2', 'fAddr'].forEach(id => { const k = { fName: 'name', fPhone: 'phone', fPhone2: 'phone2', fAddr: 'address' }[id]; if (customer[k]) $('#' + id).value = customer[k]; });
    if (customer.gov) $('#fGov').value = customer.gov;
    renderSummary(); close(); open('#coModal');
    track('InitiateCheckout', { content_ids: cart.map(l => l.code), num_items: count(), value: subtotal(), currency: 'EGP', content_type: 'product' });
  }
  const toEnDigits = s => String(s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/\D/g, '');
  function setErr(id, msg) { const f = $('#' + id).closest('.field'); f.classList.toggle('bad', !!msg); f.querySelector('.ferr').textContent = msg || ''; return !msg; }
  function validate() {
    let ok = true;
    const name = $('#fName').value.trim(), phone = toEnDigits($('#fPhone').value), phone2 = toEnDigits($('#fPhone2').value);
    ok = setErr('fName', name.length < 3 ? 'اكتبي الاسم بالكامل' : '') && ok;
    ok = setErr('fPhone', /^01[0125]\d{8}$/.test(phone) ? '' : 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01') && ok;
    ok = setErr('fPhone2', !phone2 || /^01[0125]\d{8}$/.test(phone2) ? '' : 'الرقم ده مش صحيح') && ok;
    ok = setErr('fGov', $('#fGov').value ? '' : 'اختاري المحافظة') && ok;
    ok = setErr('fAddr', $('#fAddr').value.trim().length < 8 ? 'اكتبي العنوان بالتفصيل' : '') && ok;
    return ok;
  }
  function orderId() {
    const d = new Date(), p = n => String(n).padStart(2, '0');
    return `FS-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${Math.floor(1000 + Math.random() * 9000)}`;
  }
  function submitOrder(ev) {
    ev.preventDefault();
    if (!validate()) { const b = document.querySelector('.field.bad input,.field.bad select'); b && b.focus(); return; }
    const o = {
      order_id: orderId(),
      customer_name: $('#fName').value.trim(),
      phone: toEnDigits($('#fPhone').value),
      phone2: toEnDigits($('#fPhone2').value),
      governorate: $('#fGov').value,
      address: $('#fAddr').value.trim(),
      payment: (document.querySelector('input[name=pay]:checked') || {}).value || C.PAYMENTS[0],
      notes: $('#fNotes').value.trim(),
      items: cart.map(l => ({ code: l.code, name: l.name, size: l.size, color: l.color, qty: l.qty, price: l.price }))
    };
    o.payment_status = payKind(o.payment) === 'cod' ? 'عند الاستلام' : 'في انتظار سكرين التحويل';
    if (o.phone2) o.notes = (o.notes ? o.notes + ' | ' : '') + 'رقم تاني: ' + o.phone2;
    const sub = subtotal(), sh = shippingFor(o.governorate), total = sub + sh;
    const lines = cart.map((l, i) => `${i + 1}) ${l.name}\n   الكود: ${l.code}${l.size ? ' | المقاس: ' + l.size : ''}${l.color ? ' | اللون: ' + l.color : ''}\n   الكمية: ${l.qty} × ${l.price} = ${l.price * l.qty} ج.م`).join('\n\n');
    const msg = `🛍️ *طلب جديد — Fashion Store*\nرقم الطلب: ${o.order_id}\n\n${lines}\n\n━━━━━━━━━━\nالمجموع: ${sub} ج.م\nالشحن (${o.governorate}): ${sh} ج.م\n*الإجمالي: ${total} ج.م*\n━━━━━━━━━━\n👤 الاسم: ${o.customer_name}\n📱 الموبايل: ${o.phone}${o.phone2 ? '\n📱 رقم تاني: ' + o.phone2 : ''}\n📍 المحافظة: ${o.governorate}\n🏠 العنوان: ${o.address}\n💳 الدفع: ${o.payment}${$('#fNotes').value.trim() ? '\n📝 ملاحظات: ' + $('#fNotes').value.trim() : ''}`;

    // save customer info on this device for next time
    store.set('fs_customer', { name: o.customer_name, phone: o.phone, phone2: o.phone2, gov: o.governorate, address: o.address });
    // log the order to the Google Sheet (fire-and-forget, survives page navigation)
    o.wa_redirect = payKind(o.payment) === 'cod' || !payReady(payKind(o.payment)); // WhatsApp opens immediately
    if (C.APPS_SCRIPT_URL) {
      try { fetch(C.APPS_SCRIPT_URL, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'order', order: o }) }); } catch (e) {}
    }
    track('Purchase', { content_ids: cart.map(l => l.code), contents: cart.map(l => ({ id: l.code, quantity: l.qty, item_price: l.price })), content_type: 'product', num_items: count(), value: total, currency: 'EGP' }, { eventID: o.order_id });
    cart = []; saveCart(); close();
    const kind = payKind(o.payment);
    if (kind === 'cod' || !payReady(kind)) {
      toast('تمام! هيتفتح الواتساب دلوقتي — دوسي إرسال');
      pingWa(o.order_id);
      setTimeout(() => { location.href = waLink(msg); }, 350);
      return;
    }
    showPayStep(kind, o, total, msg);
  }

  /* ---------- InstaPay / wallet payment step ---------- */
  function payKind(p) { const i = C.PAYMENTS.indexOf(p); return i === 1 ? 'instapay' : i === 2 ? 'wallet' : 'cod'; }
  function payReady(k) { return k === 'instapay' ? !!(C.INSTAPAY_IPA || C.INSTAPAY_LINK) : k === 'wallet' ? !!C.WALLET_NUMBER : true; }
  function copyRow(label, value, big) {
    return `<div class="copy-row ${big ? 'big' : ''}"><div><small>${esc(label)}</small><b dir="ltr">${esc(value)}</b></div><button type="button" class="btn btn-ghost copy-btn" data-copy="${esc(value)}">نسخ</button></div>`;
  }
  function showPayStep(kind, o, total, msg) {
    const isIP = kind === 'instapay';
    const head = isIP ? 'ادفعي بـ InstaPay' : `ادفعي بـ${esc(C.WALLET_NAME || 'المحفظة')}`;
    let rows = copyRow('المبلغ المطلوب تحويله (ج.م)', String(total), true);
    if (isIP && C.INSTAPAY_IPA) rows += copyRow('عنوان InstaPay', C.INSTAPAY_IPA);
    if (!isIP) rows += copyRow(`رقم ${C.WALLET_NAME || 'المحفظة'}`, C.WALLET_NUMBER);
    if (C.PAY_HOLDER_NAME) rows += `<p class="holder">باسم: <b>${esc(C.PAY_HOLDER_NAME)}</b></p>`;
    const open = isIP && C.INSTAPAY_LINK ? `<a class="btn btn-coral btn-block" href="${esc(C.INSTAPAY_LINK)}" target="_blank" rel="noopener">افتحي InstaPay وحوّلي</a>` : '';
    const steps = isIP
      ? ['دوسي "افتحي InstaPay" — هيفتح التطبيق على حسابنا مباشرةً', `حطي المبلغ <b>${total} ج.م</b> وأكدي التحويل`, 'خدي سكرين شوت لرسالة نجاح التحويل', 'ارجعي هنا وابعتي الطلب على واتساب، وبعدها ابعتي السكرين']
      : [`افتحي تطبيق المحفظة وحوّلي على الرقم ده`, `حطي المبلغ <b>${total} ج.م</b> وأكدي التحويل`, 'خدي سكرين شوت لرسالة نجاح التحويل', 'ارجعي هنا وابعتي الطلب على واتساب، وبعدها ابعتي السكرين'];
    const paidMsg = msg + `\n\n━━━━━━━━━━\n💰 المبلغ المطلوب: ${total} ج.م\n⏳ حالة الدفع: في انتظار تأكيد المتجر\n📎 مرفق سكرين التحويل في الرسالة الجاية\n(الطلب بيتأكد بعد ما المبلغ يوصل حساب المتجر)`;
    const laterMsg = msg + `\n\n━━━━━━━━━━\n💰 المبلغ المطلوب: ${total} ج.م\n⏳ حالة الدفع: لم يتم التحويل بعد`;
    $('#payBox').innerHTML = `<div class="form">
      <div class="kicker-s">رقم الطلب ${esc(o.order_id)}</div>
      <h2>${head}</h2>
      <p class="sub">طلبك اتسجل. فاضل خطوة التحويل وبعدها ابعتي لنا سكرين التحويل على واتساب علشان نأكد الطلب ونشحنه.</p>
      ${rows}
      ${open}
      <ol class="steps">${steps.map(s => `<li>${s}</li>`).join('')}</ol>
      <div class="must">⚠️ مهم: طلبك مش هيتأكد غير لما تبعتيه لنا على واتساب من الزرار ده</div>
      <a class="btn btn-wa btn-block" href="${waLink(paidMsg)}" id="paidBtn" data-wa="${esc(o.order_id)}"><svg><use href="#i-wa"/></svg> حوّلت — ابعتي الطلب والسكرين على واتساب</a>
      <a class="btn btn-ghost btn-block" style="margin-top:10px" href="${waLink(laterMsg)}" data-wa="${esc(o.order_id)}">هحوّل بعدين — ابعتي الطلب دلوقتي</a>
      <p class="note">بعد ما الواتساب يفتح: دوسي إرسال، وبعدها دوسي 📎 وابعتي صورة السكرين. الطلب بيتأكد ويتشحن بعد ما المبلغ كامل (${total} ج.م) يوصل حسابنا.</p>
    </div>`;
    open_('#payModal');
    pendingPay = o.order_id;
  }

  /* ---------- overlays ---------- */
  function open_(s) { open(s); }
  function open(sel) { $(sel).classList.add('open'); $('#overlay').classList.add('open'); document.body.style.overflow = 'hidden'; }
  function close() {
    if (pendingPay && document.querySelector('#payModal.open') && !confirm('لسه ما بعتيش الطلب على واتساب — طلبك مش هيتأكد غير لما يوصلنا. تقفلي برضه؟')) return;
    if (document.querySelector('#payModal.open')) pendingPay = null;
    document.querySelectorAll('.modal.open,.drawer.open').forEach(e => e.classList.remove('open'));
    $('#overlay').classList.remove('open'); document.body.style.overflow = '';
    if (location.hash.startsWith('#p=')) history.replaceState(null, '', location.pathname + location.search);
  }
  let tt; function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('show'), 2200); }

  function fallbackCopy(v) { const x = document.createElement('textarea'); x.value = v; document.body.appendChild(x); x.select(); try { document.execCommand('copy'); } catch (e) {} x.remove(); }

  /* ---------- events ---------- */
  document.addEventListener('click', e => {
    const t = e.target.closest('button,a,[data-open],[data-thumb]'); if (!t) return;
    if (t.dataset.cat !== undefined && t.dataset.cat) { cat = t.dataset.cat; renderChips(); renderGrid(); if (t.tagName === 'A') { /* footer link */ } return; }
    if (t.dataset.open) { openProduct(t.dataset.open); return; }
    if (t.dataset.thumb) { showImg(t.dataset.thumb); const p = products.find(x => x.code === sel.code); const c = p && (p.img_colors || [])[p.images.indexOf(t.dataset.thumb)]; if (c && p.colors.includes(c)) { sel.color = c; document.querySelectorAll('[data-group=color] .opt').forEach(o => o.classList.toggle('on', o.dataset.v === c)); } return; }
    if (t.matches('.opt')) { const g = t.parentElement.dataset.group; sel[g] = t.dataset.v; t.parentElement.querySelectorAll('.opt').forEach(o => o.classList.toggle('on', o === t)); $('#pErr').textContent = '';
      if (g === 'color') { const p = products.find(x => x.code === sel.code); const i = (p.img_colors || []).indexOf(sel.color); if (i > -1 && p.images[i]) showImg(p.images[i]); }
      return; }
    if (t.dataset.q) { sel.qty = Math.max(1, Math.min(20, sel.qty + Number(t.dataset.q))); $('#pQty').textContent = sel.qty; return; }
    if (t.id === 'addCart') { if (addSel()) { close(); toast('اتضافت للسلة'); setTimeout(() => open('#cart'), 250); } return; }
    if (t.id === 'buyNow') { if (addSel()) openCheckout(); return; }
    if (t.dataset.cq !== undefined) { const l = cart[t.dataset.cq]; l.qty = Math.max(1, Math.min(20, l.qty + Number(t.dataset.d))); saveCart(); return; }
    if (t.dataset.rm !== undefined) { cart.splice(Number(t.dataset.rm), 1); saveCart(); return; }
    if (t.id === 'cartBtn') { renderCart(); open('#cart'); return; }
    if (t.id === 'toCheckout') { openCheckout(); return; }
    if (t.dataset.copy !== undefined) { const v = t.dataset.copy; const done = () => { t.textContent = 'اتنسخ ✓'; setTimeout(() => t.textContent = 'نسخ', 1800); };
      try { navigator.clipboard.writeText(v).then(done, () => { fallbackCopy(v); done(); }); } catch (err) { fallbackCopy(v); done(); } return; }
    if (t.hasAttribute('data-close')) { close(); return; }
  });
  ['#fab', '#hdrWa'].forEach(s => $(s).addEventListener('click', () => track('Contact')));
  document.addEventListener('click', e => { const w = e.target.closest('[data-wa]'); if (w) { pingWa(w.dataset.wa); pendingPay = null; } }, true);
  $('#overlay').addEventListener('click', close);
  document.querySelectorAll('.modal').forEach(m => m.addEventListener('click', e => { if (e.target === m) close(); }));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  $('#search').addEventListener('input', e => { query = e.target.value; renderGrid(); });
  $('#fGov').addEventListener('change', renderSummary);
  $('#coForm').addEventListener('input', e => { const f = e.target.closest('.field'); if (f) { f.classList.remove('bad'); const fe = f.querySelector('.ferr'); if (fe) fe.textContent = ''; } });
  $('#coForm').addEventListener('submit', submitOrder);
  window.addEventListener('hashchange', openFromHash);

  saveCart();
  load();
})();
