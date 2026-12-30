'use strict';
/* KarobarSaathi Product Catalogue Generator — fully client-side, offline. */

/* ================= constants & state ================= */
var STORAGE_KEY = 'ks_catalogue_v1';
var DEFAULT_ACCENT = '#176B78';
var IMG_MAX = 800; // px, longest side after client-side resize

var state = {
  business: { name: '', phone: '', email: '', address: '', logo: '' },
  settings: {
    currency: 'INR', layout: 'cards',
    gst: 'off', gstRate: 18,
    accent: DEFAULT_ACCENT,
    showSku: true, showSpecs: true, showDesc: true
  },
  products: [] // {id,name,sku,category,price,compare,description,specs:[{k,v}],image}
};

var editingId = null;      // product id currently in the form, null = new
var editingImage = '';     // dataURL held while editing
var specDraft = [];        // [{k,v}] rows in the open form

/* ===================== PREMIUM / Razorpay unlock =====================
   Free tier: PREMIUM.limit counted actions per day (localStorage counter).
   Premium unlock requires a server-verified Razorpay payment via the
   karobarsaathi.co.in API. If the API/checkout is unavailable the tool
   fails safe — it never fakes a successful unlock. */
var PREMIUM = {
  tool: 'product-catalogue-generator', toolName: 'Product Catalogue Generator', planName: 'Premium',
  priceInr: 99, priceLabel: '₹99/month', limit: 3,
  apiBase: 'https://karobarsaathi.co.in/api/tools',
  lsKey: 'ks_premium_product-catalogue-generator', useKey: 'ks_premium_use_product-catalogue-generator',
  features: ['Unlimited catalogue exports (JSON)', 'Unlimited print / PDF & WhatsApp shares', 'Custom accent colour & branding', 'GST display options (incl. GST / add GST)', 'Printable flyer layout'],
  onUnlock: function () { try { renderAll(); } catch (e) {} }
};
var _premCss = '.ks-prem-fab{position:fixed;right:14px;bottom:14px;z-index:80;background:#176B78;color:#fff;border:0;border-radius:24px;padding:10px 16px;font:600 .85rem -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;cursor:pointer;box-shadow:0 4px 14px rgba(23,107,120,.35)}'
  + '.ks-prem-fab:hover{background:#0f5259}'
  + '.ks-prem-ov{position:fixed;inset:0;background:rgba(15,23,42,.5);display:flex;align-items:center;justify-content:center;padding:16px;z-index:90;overflow:auto}'
  + '.ks-prem-card{background:#fff;border-radius:16px;max-width:420px;width:100%;padding:26px 22px;position:relative;box-shadow:0 12px 40px rgba(15,60,70,.25);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#1e293b}'
  + '.ks-prem-x{position:absolute;top:10px;right:12px;border:0;background:none;font-size:1.2rem;color:#64748b;cursor:pointer;padding:4px}'
  + '.ks-prem-badge{display:inline-block;background:#eef6f7;color:#0f5259;border:1px solid #cfe8ea;font-size:.7rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;border-radius:20px;padding:3px 10px;margin-bottom:10px}'
  + '.ks-prem-card h2{font-size:1.2rem;color:#0f5259;margin:0 0 4px}'
  + '.ks-prem-plan{font-size:.95rem;color:#334155;margin-bottom:6px}'
  + '.ks-prem-plan b{color:#176B78}'
  + '.ks-prem-sub{font-size:.85rem;color:#64748b;margin:0 0 12px}'
  + '.ks-prem-feats{margin:0 0 16px;padding-left:18px;font-size:.86rem;color:#334155;line-height:1.7}'
  + '.ks-prem-pay{width:100%;background:#176B78;color:#fff;border:0;border-radius:10px;padding:13px;font-size:.95rem;font-weight:700;cursor:pointer}'
  + '.ks-prem-pay:hover{background:#0f5259}'
  + '.ks-prem-pay:disabled{opacity:.6;cursor:default}'
  + '.ks-prem-msg{display:none;margin-top:10px;font-size:.82rem;color:#991b1b;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:8px 10px}'
  + '.ks-prem-msg.on{display:block}'
  + '.ks-prem-note{margin-top:12px;font-size:.72rem;color:#94a3b8;line-height:1.5}'
  + '.ks-prem-active{background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;border-radius:10px;padding:10px 12px;font-size:.85rem;margin-bottom:14px}';
function premEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function premCss() { if (document.getElementById('ks-prem-css')) return; var s = document.createElement('style'); s.id = 'ks-prem-css'; s.textContent = _premCss; document.head.appendChild(s); }
function premLsGet(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
function premLsSet(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} }
function premToken() { return premLsGet(PREMIUM.lsKey); }
function premIsPremium() { return !!premToken(); }
function premToday() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function premUses() { var raw = premLsGet(PREMIUM.useKey); if (!raw) return 0; try { var o = JSON.parse(raw); if (o.d !== premToday()) return 0; return o.n || 0; } catch (e) { var n = parseInt(raw, 10); return isFinite(n) ? n : 0; } }
function premBump() { var n = premUses() + 1; premLsSet(PREMIUM.useKey, JSON.stringify({ d: premToday(), n: n })); }
function premRemaining() { return Math.max(0, PREMIUM.limit - premUses()); }
function premGate() { if (premIsPremium()) { premBump(); return true; } if (premUses() < PREMIUM.limit) { premBump(); return true; } premShowPanel(); return false; }
function premToast(msg) { var t = document.getElementById('ks-prem-toast'); if (!t) { t = document.createElement('div'); t.id = 'ks-prem-toast'; t.style.cssText = 'position:fixed;bottom:70px;left:50%;transform:translateX(-50%);background:#0f172a;color:#fff;padding:10px 18px;border-radius:10px;font-size:.85rem;z-index:120;display:none'; document.body.appendChild(t); } t.textContent = msg; t.style.display = 'block'; setTimeout(function () { t.style.display = 'none'; }, 3000); }
function premApi(path, body) { if (!window.fetch) return Promise.reject(new Error('no-fetch')); return fetch(PREMIUM.apiBase + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) { return r.json().catch(function () { return {}; }); }); }
function premLoadRazorpay() { if (window.Razorpay) return Promise.resolve(window.Razorpay); return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = function () { res(window.Razorpay); }; s.onerror = function () { rej(new Error('checkout-js-load-failed')); }; document.head.appendChild(s); }); }
function premShowPanel() {
  premCss();
  var old = document.getElementById('ks-prem-ov'); if (old && old.parentNode) old.parentNode.removeChild(old);
  var ov = document.createElement('div'); ov.id = 'ks-prem-ov'; ov.className = 'ks-prem-ov';
  var isPrem = premIsPremium();
  var feats = PREMIUM.features.map(function (f) { return '<li>' + premEsc(f) + '</li>'; }).join('');
  var body = isPrem
    ? '<div class="ks-prem-active">✓ Premium is active on this device.</div><p class="ks-prem-sub">Unlimited usage unlocked. Manage or renew your plan at <a href="https://karobarsaathi.co.in" target="_blank" rel="noopener" style="color:#176B78">karobarsaathi.co.in</a>.</p>'
    : '<div class="ks-prem-plan">' + premEsc(PREMIUM.planName) + ' — <b>' + premEsc(PREMIUM.priceLabel) + '</b></div>'
      + '<p class="ks-prem-sub">Free uses left today: <b>' + premRemaining() + ' of ' + PREMIUM.limit + '</b>. Unlock unlimited usage.</p>'
      + '<ul class="ks-prem-feats">' + feats + '</ul>'
      + '<button class="ks-prem-pay" id="ks-prem-pay" type="button">Pay Now — ' + premEsc(PREMIUM.priceLabel) + '</button>';
  ov.innerHTML = '<div class="ks-prem-card" role="dialog" aria-modal="true" aria-label="Unlock Premium">'
    + '<button class="ks-prem-x" id="ks-prem-x" type="button" aria-label="Close">✕</button>'
    + '<span class="ks-prem-badge">Premium</span>'
    + '<h2>' + premEsc(PREMIUM.toolName) + '</h2>'
    + body
    + '<div class="ks-prem-msg" id="ks-prem-msg"></div>'
    + '<p class="ks-prem-note">Secure payment via Razorpay · karobarsaathi.co.in · All your data stays in this browser. Free tier: ' + PREMIUM.limit + ' actions per day.</p>'
    + '</div>';
  document.body.appendChild(ov);
  document.getElementById('ks-prem-x').onclick = premHidePanel;
  ov.onclick = function (e) { if (e.target === ov) premHidePanel(); };
  var pay = document.getElementById('ks-prem-pay'); if (pay) pay.onclick = premPay;
}
function premHidePanel() { var o = document.getElementById('ks-prem-ov'); if (o && o.parentNode) o.parentNode.removeChild(o); }
function premPay() {
  var btn = document.getElementById('ks-prem-pay'), msg = document.getElementById('ks-prem-msg');
  function say(t) { if (msg) { msg.textContent = t; msg.className = 'ks-prem-msg on'; } }
  function resetBtn() { if (btn) { btn.disabled = false; btn.textContent = 'Pay Now — ' + PREMIUM.priceLabel; } }
  if (btn) { btn.disabled = true; btn.textContent = 'Preparing secure checkout…'; }
  say('');
  premApi('/order', { tool: PREMIUM.tool }).then(function (res) {
    res = res || {};
    var orderId = res.order_id || res.orderId || (res.order && (res.order.id || res.order.order_id)) || '';
    var keyId = res.key_id || res.keyId || res.razorpay_key_id || (res.order && res.order.key_id) || '';
    if (res.error || res.success === false || !orderId) { say('Premium checkout is being activated — please try again later or visit karobarsaathi.co.in'); resetBtn(); return null; }
    var amount = res.amount || (PREMIUM.priceInr * 100), currency = res.currency || 'INR';
    return premLoadRazorpay().then(function () {
      var opts = { key: keyId, order_id: orderId, amount: amount, currency: currency, name: 'KarobarSaathi', description: PREMIUM.toolName + ' — ' + PREMIUM.planName,
        handler: function (resp) { premVerify(resp); },
        modal: { ondismiss: function () { say('Payment window closed — no charge was made. You can try again anytime.'); resetBtn(); } } };
      try {
        var r = new window.Razorpay(opts);
        r.on('payment.failed', function () { say('Payment failed or was declined — no premium was activated. Please try again.'); resetBtn(); });
        r.open();
      } catch (e) { say('Could not open the payment window. Please try again.'); resetBtn(); }
    });
  }).catch(function () { say('Premium checkout is being activated — please try again later or visit karobarsaathi.co.in'); resetBtn(); });
}
function premVerify(resp) {
  var msg = document.getElementById('ks-prem-msg');
  function say(t) { if (msg) { msg.textContent = t; msg.className = 'ks-prem-msg on'; } }
  say('Verifying payment…');
  premApi('/verify', { razorpay_order_id: resp.razorpay_order_id, razorpay_payment_id: resp.razorpay_payment_id, razorpay_signature: resp.razorpay_signature, tool: PREMIUM.tool }).then(function (res) {
    res = res || {};
    var token = res.license_token || res.token || res.license || res.licenseKey || '';
    var ok = res.verified === true || res.success === true || !!token;
    if (ok) {
      premLsSet(PREMIUM.lsKey, token || ('verified:' + new Date().toISOString()));
      premHidePanel(); premToast('Premium unlocked — thank you!');
      premInit();
      if (typeof PREMIUM.onUnlock === 'function') { try { PREMIUM.onUnlock(); } catch (e) {} }
    } else {
      say(res.message || 'Payment received — verification is pending. Please try again in a moment or visit karobarsaathi.co.in');
    }
  }).catch(function () { say('Verification service unreachable — if your payment went through it will be reconciled automatically. Please try again later or visit karobarsaathi.co.in'); });
}
function premInit() {
  premCss();
  var b = document.getElementById('ks-prem-fab');
  if (!b) { b = document.createElement('button'); b.id = 'ks-prem-fab'; b.type = 'button'; b.className = 'ks-prem-fab'; document.body.appendChild(b); }
  b.textContent = premIsPremium() ? '✓ Premium' : '🔒 Unlock Premium';
  b.onclick = function () { premShowPanel(); };
}
/* =================== end PREMIUM / Razorpay =================== */

/* ================= helpers ================= */
function $(id) { return document.getElementById(id); }
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function uid() {
  return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
function debounce(fn, ms) {
  var t; return function () { clearTimeout(t); t = setTimeout(fn, ms); };
}

/* currency formatting — Intl only, no network */
function fmtMoney(v, cur) {
  var n = Number(v);
  if (!isFinite(n)) n = 0;
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: cur || 'INR' }).format(n);
  } catch (e) {
    return (cur === 'INR' ? '₹' : (cur === 'USD' ? '$' : '€')) + n.toFixed(2);
  }
}

/* price block incl. GST options */
function priceHTML(p) {
  var s = state.settings;
  var base = fmtMoney(p.price, s.currency);
  var cmp = (p.compare && Number(p.compare) > Number(p.price || 0))
    ? '<span class="compare">' + esc(fmtMoney(p.compare, s.currency)) + '</span>' : '';
  var gstNote = '';
  if (s.gst === 'incl') {
    gstNote = '<span class="gst">incl. GST ' + esc(s.gstRate) + '%</span>';
  } else if (s.gst === 'add') {
    var total = Number(p.price || 0) * (1 + Number(s.gstRate || 0) / 100);
    gstNote = '<span class="gst">+ GST ' + esc(s.gstRate) + '% = ' + esc(fmtMoney(total, s.currency)) + '</span>';
  }
  return '<span class="price">' + esc(base) + '</span>' + cmp + gstNote;
}

/* image file → resized dataURL (client-side only) */
function fileToDataURL(file, cb) {
  if (!file || !file.type || file.type.indexOf('image/') !== 0) { cb(''); return; }
  var reader = new FileReader();
  reader.onload = function () {
    var img = new Image();
    img.onload = function () {
      var w = img.width, h = img.height;
      if (Math.max(w, h) > IMG_MAX) {
        var r = IMG_MAX / Math.max(w, h);
        w = Math.round(w * r); h = Math.round(h * r);
      }
      var c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      cb(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = function () { cb(''); };
    img.src = reader.result;
  };
  reader.onerror = function () { cb(''); };
  reader.readAsDataURL(file);
}

/* ================= persistence ================= */
function save() {
  try {
    // guard against localStorage quota: drop images progressively if needed
    var payload = JSON.stringify(state);
    try { localStorage.setItem(STORAGE_KEY, payload); }
    catch (e1) {
      // retry without images
      var slim = JSON.parse(payload);
      slim.products.forEach(function (p) { p.image = ''; });
      slim.business.logo = '';
      localStorage.setItem(STORAGE_KEY, JSON.stringify(slim));
    }
    setStatus('Saved locally · ' + new Date().toLocaleTimeString());
  } catch (e) {
    setStatus('Could not save draft (storage full or unavailable).');
  }
  var autosave = debounce(save, 500);
  autosave();
}
function setStatus(t) { $('saveStatus').textContent = t; }

function load() {
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    var data = JSON.parse(raw);
    if (data && data.business) state.business = data.business;
    if (data && data.settings) {
      for (var k in data.settings) {
        if (Object.prototype.hasOwnProperty.call(state.settings, k)) state.settings[k] = data.settings[k];
      }
    }
    if (data && Array.isArray(data.products)) state.products = data.products;
  } catch (e) { /* corrupted draft — start fresh */ }
}

/* ================= binding helpers ================= */
function bind(id, key, isCheck) {
  var el = $(id);
  el.addEventListener('input', function () {
    var v = isCheck ? el.checked : el.value;
    state.settings[key] = v;
    if (key === 'accent') { $('optAccentHex').value = v; applyAccent(); }
    save(); renderPreview();
  });
}

function applyAccent() {
  var a = state.settings.accent || DEFAULT_ACCENT;
  document.documentElement.style.setProperty('--accent', a);
}

/* ================= render: product list ================= */
function renderProductList() {
  var wrap = $('productList');
  $('prodCount').textContent = state.products.length;
  if (!state.products.length) {
    wrap.innerHTML = '<p class="empty-note">No products yet — click “+ Add product”.</p>';
    return;
  }
  wrap.innerHTML = state.products.map(function (p, i) {
    var thumb = p.image
      ? '<img class="thumb" src="' + esc(p.image) + '" alt="">'
      : '<div class="thumb ph">no<br>img</div>';
    var sub = [p.sku, p.category, fmtMoney(p.price, state.settings.currency)].filter(Boolean).join(' · ');
    return '<div class="prod-item" data-id="' + esc(p.id) + '">' + thumb +
      '<div class="meta"><div class="n">' + esc(p.name || 'Untitled') + '</div>' +
      '<div class="s">' + esc(sub) + '</div></div>' +
      '<div class="ops">' +
      '<button type="button" data-act="up" title="Move up"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
      '<button type="button" data-act="down" title="Move down"' + (i === state.products.length - 1 ? ' disabled' : '') + '>↓</button>' +
      '<button type="button" data-act="edit" title="Edit">✎</button>' +
      '<button type="button" data-act="del" class="del" title="Delete">✕</button>' +
      '</div></div>';
  }).join('');
}

/* ================= render: datalist categories ================= */
function renderCatList() {
  var cats = uniqueCategories();
  $('catList').innerHTML = cats.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('');
}
function uniqueCategories() {
  var seen = {}, out = [];
  state.products.forEach(function (p) {
    var c = (p.category || '').trim();
    if (c && !seen[c.toLowerCase()]) { seen[c.toLowerCase()] = 1; out.push(c); }
  });
  return out.sort(function (a, b) { return a.localeCompare(b); });
}

/* ================= render: preview ================= */
function specListHTML(p, cls) {
  if (!state.settings.showSpecs || !p.specs || !p.specs.length) return '';
  return '<ul class="' + cls + '">' + p.specs.filter(function (s) { return s.k || s.v; }).map(function (s) {
    return '<li><b>' + esc(s.k) + '</b><span>' + esc(s.v) + '</span></li>';
  }).join('') + '</ul>';
}
function specInlineHTML(p) {
  if (!state.settings.showSpecs || !p.specs || !p.specs.length) return '';
  return p.specs.filter(function (s) { return s.k || s.v; }).map(function (s) {
    return '<span><b>' + esc(s.k) + ':</b> ' + esc(s.v) + '</span>';
  }).join(' ');
}
function productImageHTML(p, cls) {
  if (p.image) return '<img src="' + esc(p.image) + '" alt="' + esc(p.name) + '">';
  return '<span class="ph">No image</span>';
}

function renderPreview() {
  var pv = $('preview');
  if (!state.products.length) {
    pv.innerHTML = '<div class="preview-empty">Your catalogue preview will appear here.<br>Add products and business details to get started.</div>';
    return;
  }
  var b = state.business, s = state.settings;
  var header = '<div class="cat-head">';
  if (b.logo) header += '<img class="cat-logo" src="' + esc(b.logo) + '" alt="Logo">';
  header += '<div class="cat-title"><h1>' + esc(b.name || 'Product Catalogue') + '</h1>' +
    '<div class="sub">' + esc(new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })) + '</div></div>';
  var contactBits = [];
  if (b.phone) contactBits.push('📞 ' + esc(b.phone));
  if (b.email) contactBits.push('✉ ' + esc(b.email));
  if (b.address) contactBits.push('📍 ' + esc(b.address));
  if (contactBits.length) header += '<div class="cat-contact">' + contactBits.join('<br>') + '</div>';
  header += '</div>';

  var body = '';
  var L = s.layout;
  if (L === 'cards' || L === 'grid' || L === 'list') {
    var groups = {};
    var order = [];
    state.products.forEach(function (p) {
      var c = (p.category || '').trim() || 'General';
      if (!groups[c]) { groups[c] = []; order.push(c); }
      groups[c].push(p);
    });
    order.forEach(function (cat) {
      if (order.length > 1) body += '<h2 style="font-size:1.05rem;color:var(--accent);margin:1.4rem 0 .7rem;border-bottom:1px solid var(--line);padding-bottom:.3rem">' + esc(cat) + '</h2>';
      var items = groups[cat];
      if (L === 'cards') {
        body += '<div class="cards cols2">' + items.map(function (p) {
          return '<article class="pcard"><div class="imgwrap">' + productImageHTML(p) + '</div>' +
            '<div class="body">' +
            (s.showSku && p.sku ? '<div class="psku">SKU ' + esc(p.sku) + '</div>' : '') +
            '<h3 class="pname">' + esc(p.name || 'Untitled') + '</h3>' +
            '<span class="pcat">' + esc(cat) + '</span>' +
            (s.showDesc && p.description ? '<p class="pdesc">' + esc(p.description) + '</p>' : '') +
            specListHTML(p, 'pspecs') +
            '<div class="foot">' + priceHTML(p) + '</div>' +
            '</div></article>';
        }).join('') + '</div>';
      } else if (L === 'grid') {
        body += '<div class="gridview">' + items.map(function (p) {
          return '<article class="gcard"><div class="imgwrap">' + productImageHTML(p) + '</div>' +
            '<div class="body"><h3 class="pname">' + esc(p.name || 'Untitled') + '</h3>' +
            '<div class="price">' + priceHTML(p) + '</div>' +
            (s.showDesc && p.description ? '<p class="pdesc">' + esc(p.description) + '</p>' : '') +
            '</div></article>';
        }).join('') + '</div>';
      } else { // list
        body += '<div class="listview">' + items.map(function (p) {
          return '<article class="lcard"><div class="imgwrap">' + productImageHTML(p) + '</div>' +
            '<div class="body"><h3 class="pname">' + esc(p.name || 'Untitled') +
            (s.showSku && p.sku ? ' <span class="psku">· SKU ' + esc(p.sku) + '</span>' : '') + '</h3>' +
            '<span class="pcat">' + esc(cat) + '</span>' +
            (s.showDesc && p.description ? '<p class="pdesc">' + esc(p.description) + '</p>' : '') +
            '<div class="pspecs">' + specInlineHTML(p) + '</div>' +
            '<div class="foot">' + priceHTML(p) + '</div></div></article>';
        }).join('') + '</div>';
      }
    });
  } else { // print flyer
    body = '<div class="flyer"><h1>' + esc(b.name || 'Product Catalogue') + '</h1>' +
      '<div class="fmeta">' + contactBits.join(' · ') + '</div>' +
      '<div class="flyergrid">' + state.products.map(function (p) {
        return '<div class="fitem"><div class="imgwrap">' + productImageHTML(p) + '</div>' +
          '<div class="body"><h3 class="pname">' + esc(p.name || 'Untitled') + '</h3>' +
          (s.showSku && p.sku ? '<div class="psku">SKU ' + esc(p.sku) + '</div>' : '') +
          '<div class="price">' + priceHTML(p) + '</div>' +
          (s.showDesc && p.description ? '<p class="pdesc">' + esc(p.description) + '</p>' : '') +
          '</div></div>';
      }).join('') + '</div></div>';
  }

  var foot = '<div class="cat-foot"><span>Generated with <span class="made">KarobarSaathi</span> Product Catalogue Generator</span>' +
    '<span>' + esc(state.products.length) + ' product' + (state.products.length === 1 ? '' : 's') + '</span></div>';

  pv.innerHTML = header + body + foot;
}

/* ================= render: everything ================= */
function renderAll() {
  applyAccent();
  $('bizName').value = state.business.name || '';
  $('bizPhone').value = state.business.phone || '';
  $('bizEmail').value = state.business.email || '';
  $('bizAddress').value = state.business.address || '';
  $('optCurrency').value = state.settings.currency;
  $('optLayout').value = state.settings.layout;
  $('optGst').value = state.settings.gst;
  $('optGstRate').value = state.settings.gstRate;
  $('optAccent').value = state.settings.accent;
  $('optAccentHex').value = state.settings.accent;
  $('optShowSku').checked = !!state.settings.showSku;
  $('optShowSpecs').checked = !!state.settings.showSpecs;
  $('optShowDesc').checked = !!state.settings.showDesc;
  renderLogoPreview();
  renderProductList();
  renderCatList();
  renderPreview();
}

function renderLogoPreview() {
  $('bizLogoPreview').innerHTML = state.business.logo
    ? '<img src="' + esc(state.business.logo) + '" alt="Logo preview">' +
      '<button type="button" class="clear-img" id="btnClearLogo">remove</button>'
    : '';
  var c = $('btnClearLogo');
  if (c) c.addEventListener('click', function () {
    state.business.logo = ''; save(); renderAll();
  });
}

/* ================= product form ================= */
function openProductForm(p) {
  editingId = p ? p.id : null;
  editingImage = p ? (p.image || '') : '';
  specDraft = p && p.specs ? p.specs.map(function (s) { return { k: s.k || '', v: s.v || '' }; }) : [];
  $('productFormTitle').textContent = p ? 'Edit product' : 'Add product';
  $('btnSaveProduct').textContent = p ? 'Save changes' : 'Save product';
  $('fName').value = p ? p.name || '' : '';
  $('fSku').value = p ? p.sku || '' : '';
  $('fCategory').value = p ? p.category || '' : '';
  $('fPrice').value = p && p.price != null ? p.price : '';
  $('fCompare').value = p && p.compare != null ? p.compare : '';
  $('fDesc').value = p ? p.description || '' : '';
  renderSpecRows();
  renderFormImagePreview();
  var card = $('productFormCard');
  card.hidden = false;
  card.open = true;
  card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  $('fName').focus();
}
function closeProductForm() {
  $('productFormCard').hidden = true;
  editingId = null; editingImage = ''; specDraft = [];
}
function renderSpecRows() {
  $('specRows').innerHTML = specDraft.map(function (s, i) {
    return '<div class="spec-row"><input type="text" data-si="' + i + '" data-sk="k" placeholder="Spec (e.g. Material)" value="' + esc(s.k) + '">' +
      '<input type="text" data-si="' + i + '" data-sk="v" placeholder="Value (e.g. Cotton)" value="' + esc(s.v) + '">' +
      '<button type="button" data-sdel="' + i + '" title="Remove">✕</button></div>';
  }).join('');
}
function renderFormImagePreview() {
  $('fImagePreview').innerHTML = editingImage
    ? '<img src="' + esc(editingImage) + '" alt="Product preview">'
    : '';
}

function readSpecRows() {
  specDraft = [];
  document.querySelectorAll('#specRows .spec-row').forEach(function (row) {
    var k = row.querySelector('[data-sk="k"]').value.trim();
    var v = row.querySelector('[data-sk="v"]').value.trim();
    if (k || v) specDraft.push({ k: k, v: v });
  });
}

/* ================= description suggestion =================
   Rule-based ONLY: assembles text strictly from user-entered fields.
   Never invents specs, certifications, materials or claims. */
function suggestDescription() {
  readSpecRows();
  var name = $('fName').value.trim();
  var cat = $('fCategory').value.trim();
  var sku = $('fSku').value.trim();
  var lines = [];
  if (name) lines.push(name + (cat ? ' — ' + cat : ''));
  if (cat && name.toLowerCase().indexOf(cat.toLowerCase()) === -1) {
    lines.push('Category: ' + cat);
  }
  var specs = specDraft.filter(function (s) { return s.k && s.v; });
  if (specs.length) {
    lines.push('Specifications:');
    specs.forEach(function (s) { lines.push('• ' + s.k + ': ' + s.v); });
  }
  if (sku) lines.push('SKU: ' + sku);
  var biz = state.business.name || '';
  if (biz) lines.push('Available at ' + biz + '.');
  if (!lines.length) {
    lines.push('Enter product details first — suggestions are built only from fields you fill in.');
  }
  $('fDesc').value = lines.join('\n');
}

/* ================= share / export text ================= */
function catalogueText() {
  var b = state.business, s = state.settings;
  var L = [];
  L.push(b.name ? b.name.toUpperCase() : 'PRODUCT CATALOGUE');
  var meta = [];
  if (b.phone) meta.push('Phone/WhatsApp: ' + b.phone);
  if (b.email) meta.push('Email: ' + b.email);
  if (b.address) meta.push('Address: ' + b.address);
  if (meta.length) L.push(meta.join(' | '));
  L.push('');
  state.products.forEach(function (p, i) {
    L.push((i + 1) + '. ' + (p.name || 'Untitled'));
    var bits = [];
    if (s.showSku && p.sku) bits.push('SKU ' + p.sku);
    if (p.category) bits.push(p.category);
    if (bits.length) L.push('   ' + bits.join(' · '));
    L.push('   Price: ' + fmtMoney(p.price, s.currency));
    if (s.gst === 'incl') L[L.length - 1] += ' (incl. GST ' + s.gstRate + '%)';
    if (s.gst === 'add') {
      var t = Number(p.price || 0) * (1 + Number(s.gstRate || 0) / 100);
      L[L.length - 1] += ' + GST ' + s.gstRate + '% = ' + fmtMoney(t, s.currency);
    }
    if (p.compare) L.push('   Was: ' + fmtMoney(p.compare, s.currency));
    if (s.showDesc && p.description) L.push('   ' + p.description.replace(/\n/g, '\n   '));
    if (s.showSpecs && p.specs && p.specs.length) {
      p.specs.forEach(function (sp) { if (sp.k || sp.v) L.push('   - ' + (sp.k ? sp.k + ': ' : '') + sp.v); });
    }
    L.push('');
  });
  L.push('— Made with KarobarSaathi Product Catalogue Generator');
  return L.join('\n');
}

function copyText(t, msg) {
  function done() { setStatus(msg); }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(t).then(done, function () { fallbackCopy(t); done(); });
  } else { fallbackCopy(t); done(); }
}
function fallbackCopy(t) {
  var ta = document.createElement('textarea');
  ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } catch (e) {}
  document.body.removeChild(ta);
}

/* ================= events ================= */
function init() {
  premInit();
  load();
  renderAll();

  // business fields
  ['bizName', 'bizPhone', 'bizEmail', 'bizAddress'].forEach(function (id) {
    $(id).addEventListener('input', function () {
      var key = { bizName: 'name', bizPhone: 'phone', bizEmail: 'email', bizAddress: 'address' }[id];
      state.business[key] = $(id).value;
      save(); renderPreview();
    });
  });
  $('bizLogo').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    fileToDataURL(f, function (url) {
      state.business.logo = url; save(); renderAll();
    });
    e.target.value = '';
  });

  // premium-gated display options (accent colour, GST display, print layout)
  // These listeners are registered BEFORE the normal bind() handlers so they
  // can stopImmediatePropagation and keep free-tier users on the default look.
  function guardOpt(id, key) {
    var node = $(id); if (!node) return;
    node.addEventListener('input', function (e) {
      if (premIsPremium()) return;
      var v = node.value;
      var locked = false;
      if (key === 'accent') locked = (String(v).toLowerCase() !== String(state.settings.accent).toLowerCase());
      else if (key === 'gst') locked = (v !== 'off' && v !== state.settings.gst);
      else if (key === 'gstRate') locked = (String(v) !== String(state.settings.gstRate));
      else if (key === 'layout') locked = (v === 'print' && v !== state.settings.layout);
      if (locked) {
        e.stopImmediatePropagation();
        node.value = (key === 'accent' ? state.settings.accent : state.settings[key]);
        premShowPanel('feature');
      }
    });
  }
  guardOpt('optAccent', 'accent');
  guardOpt('optAccentHex', 'accent');
  guardOpt('optGst', 'gst');
  guardOpt('optGstRate', 'gstRate');
  guardOpt('optLayout', 'layout');

  // settings
  bind('optCurrency', 'currency');
  bind('optLayout', 'layout');
  bind('optGst', 'gst');
  bind('optGstRate', 'gstRate');
  bind('optAccent', 'accent');
  bind('optShowSku', 'showSku', true);
  bind('optShowSpecs', 'showSpecs', true);
  bind('optShowDesc', 'showDesc', true);
  $('optAccentHex').addEventListener('input', function () {
    var v = $(this).value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(v)) {
      state.settings.accent = v; $('optAccent').value = v;
      applyAccent(); save(); renderPreview();
    }
  });
  $('btnAccentReset').addEventListener('click', function () {
    if (!premIsPremium()) { premShowPanel('feature'); return; }
    state.settings.accent = DEFAULT_ACCENT;
    $('optAccent').value = DEFAULT_ACCENT; $('optAccentHex').value = DEFAULT_ACCENT;
    applyAccent(); save(); renderPreview();
  });

  // product list actions (delegated)
  $('productList').addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-act]');
    if (!btn) return;
    var id = btn.closest('.prod-item').getAttribute('data-id');
    var idx = state.products.findIndex(function (p) { return p.id === id; });
    if (idx < 0) return;
    var act = btn.getAttribute('data-act');
    if (act === 'up' && idx > 0) {
      var t = state.products[idx - 1]; state.products[idx - 1] = state.products[idx]; state.products[idx] = t;
      save(); renderAll();
    } else if (act === 'down' && idx < state.products.length - 1) {
      var t2 = state.products[idx + 1]; state.products[idx + 1] = state.products[idx]; state.products[idx] = t2;
      save(); renderAll();
    } else if (act === 'edit') {
      openProductForm(state.products[idx]);
    } else if (act === 'del') {
      if (confirm('Delete "' + (state.products[idx].name || 'this product') + '"?')) {
        state.products.splice(idx, 1); save(); renderAll();
      }
    }
  });

  $('btnAddProduct').addEventListener('click', function () { openProductForm(null); });
  $('btnCancelProduct').addEventListener('click', closeProductForm);
  $('btnSuggest').addEventListener('click', suggestDescription);

  $('btnAddSpec').addEventListener('click', function () { specDraft.push({ k: '', v: '' }); renderSpecRows(); });
  $('specRows').addEventListener('click', function (e) {
    var b = e.target.closest('[data-sdel]');
    if (!b) return;
    specDraft.splice(Number(b.getAttribute('data-sdel')), 1);
    readSpecRowsSafe(); renderSpecRows();
  });
  function readSpecRowsSafe() {
    // keep in-progress edits before removing a row
    document.querySelectorAll('#specRows .spec-row').forEach(function (row, i) {
      if (i < specDraft.length) {
        specDraft[i].k = row.querySelector('[data-sk="k"]').value;
        specDraft[i].v = row.querySelector('[data-sk="v"]').value;
      }
    });
  }

  $('fImage').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    fileToDataURL(f, function (url) {
      if (url) { editingImage = url; renderFormImagePreview(); }
    });
    e.target.value = '';
  });

  $('btnSaveProduct').addEventListener('click', function () {
    var name = $('fName').value.trim();
    if (!name) { $('fName').focus(); $('fName').style.outline = '2px solid #b42318'; setTimeout(function(){ $('fName').style.outline=''; },1200); return; }
    readSpecRows();
    var price = parseFloat($('fPrice').value);
    var compare = parseFloat($('fCompare').value);
    var rec = {
      id: editingId || uid(),
      name: name,
      sku: $('fSku').value.trim(),
      category: $('fCategory').value.trim(),
      price: isFinite(price) ? price : 0,
      compare: isFinite(compare) ? compare : null,
      description: $('fDesc').value.trim(),
      specs: specDraft.filter(function (s) { return s.k || s.v; }),
      image: editingImage
    };
    if (editingId) {
      var i = state.products.findIndex(function (p) { return p.id === editingId; });
      if (i >= 0) state.products[i] = rec;
    } else {
      state.products.push(rec);
    }
    save(); renderAll(); closeProductForm();
  });

  // tabs
  document.querySelectorAll('.tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      document.querySelectorAll('.tab').forEach(function (t) {
        t.classList.toggle('active', t === tab);
        t.setAttribute('aria-selected', t === tab ? 'true' : 'false');
      });
      $('panel-edit').classList.toggle('active', tab.dataset.tab === 'edit');
      $('panel-preview').classList.toggle('active', tab.dataset.tab === 'preview');
      if (tab.dataset.tab === 'preview') renderPreview();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  // top actions
  $('btnExport').addEventListener('click', function () {
    if (!premGate()) return; // free-tier daily limit reached → upgrade panel
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'catalogue-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    setStatus('Catalogue exported as JSON.');
  });
  $('btnImport').addEventListener('click', function () { $('fileImport').click(); });
  $('fileImport').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var data = JSON.parse(r.result);
        if (!data || typeof data !== 'object' || (!data.business && !data.products)) throw new Error('bad');
        if (data.business) state.business = data.business;
        if (data.settings) for (var k in data.settings) {
          if (Object.prototype.hasOwnProperty.call(state.settings, k)) state.settings[k] = data.settings[k];
        }
        if (Array.isArray(data.products)) state.products = data.products;
        save(); renderAll(); setStatus('Catalogue imported.');
      } catch (err) { alert('Import failed — please choose a valid catalogue JSON file.'); }
    };
    r.readAsText(f);
    e.target.value = '';
  });
  $('btnClear').addEventListener('click', function () {
    if (confirm('Clear ALL products and business details? This cannot be undone (export first if needed).')) {
      localStorage.removeItem(STORAGE_KEY);
      state = {
        business: { name: '', phone: '', email: '', address: '', logo: '' },
        settings: { currency: 'INR', layout: 'cards', gst: 'off', gstRate: 18, accent: DEFAULT_ACCENT, showSku: true, showSpecs: true, showDesc: true },
        products: []
      };
      renderAll(); setStatus('Cleared.');
    }
  });

  // share
  $('btnPrint').addEventListener('click', function () { if (!premGate()) return; window.print(); });
  $('btnCopy').addEventListener('click', function () {
    if (!premGate()) return;
    copyText(catalogueText(), 'Text summary copied to clipboard.');
  });
  $('btnWhatsapp').addEventListener('click', function () {
    if (!premGate()) return;
    var text = catalogueText();
    copyText(text, 'Catalogue text copied — paste it into WhatsApp.');
    window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
