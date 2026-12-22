/* Aurelia Dine: app.js
- Shared restaurant data lives in localStorage. Each browser tab keeps its own
- table, cart and page in sessionStorage.
 *
- games.js hands a won code to the bill with either of these:
-   window.AureliaDine.applyReward('MEMORY15');
-   window.AureliaDine.applyPromo('MEMORY15');
-   window.dispatchEvent(new CustomEvent('aurelia:promo', { detail: { code: 'MEMORY15' } }));
 */
(() => {
  'use strict';

  const STATE_KEY = 'aureliaDineState';
  const SESSION_KEY = 'aureliaDineSession';
  const PIN_KEY = 'aureliaManagerPin';
  const GST_RATE = 0.05;
  const STAGES = ['Order Received', 'Preparing in Kitchen', 'Plating & Garnish', 'Served at Table'];
  const STAGE_HELP = ['We have your order.', 'The chef is cooking now.', 'Your dishes are being finished.', 'Enjoy your meal.'];
  const CALLS = { water: 'Bring Water', cutlery: 'Fresh Cutlery', tissue: 'Tissues / Napkins', help: 'Table Help / Issue' };
  const MODES = { upi: 'UPI / QR Code', card: 'Card Machine', cash: 'Cash' };
  const PROMOS = {
    AURELIA10: { percent: 10 },
    FEAST10: { percent: 10 },
    ROYAL15: { percent: 15 },
    MEMORY15: { percent: 15 },
    ROYAL20: { percent: 20 },
    DRINKFREE: { freeDrink: true },
    DESSERTFREE: { freeDessert: true }
  };

  const emptyRewards = () => ({ promo: '', freeDrink: false, freeDessert: false });

  /* ---------- Seed data ---------- */
  const dish = (id, name, category, description, ingredients, prep, flags, halfPrice, fullPrice, addOns, inStock = true) => ({
    id, name, category, description, ingredients, prepTime: `${prep} mins`,
    veg: flags.includes('veg'), spicy: flags.includes('spicy'), bestseller: flags.includes('best'),
    halfQty: '1/2 Plate', halfPrice, fullQty: '1 Full Plate', fullPrice, addOns, inStock
  });

  const defaults = () => ({
    restaurantName: 'The Royal Saffron',
    supportPhone: '+91 98765 43210',
    totalTables: 12,
    paymentModes: { upi: true, card: true, cash: true },
    special: {
      active: true,
      title: 'Nizami Saffron Biryani & Burani Raita',
      description: 'Slow-cooked aged basmati layered with royal saffron, caramelized shallots, and roasted nuts.',
      price: 420,
      veg: true
    },
    menu: [
      dish('paneer', 'Saffron Malai Paneer Tikka', 'Starters', 'Soft cottage cheese charred in the tandoor with a saffron cream marinade.', 'Paneer, cream, saffron, cardamom', 15, ['veg', 'best'], 240, 420, [{ name: 'Mint Chutney', price: 30 }]),
      dish('chicken65', 'Andhra Chilli Chicken', 'Starters', 'Crisp chicken tossed with curry leaves and green chilli.', 'Chicken, green chilli, curry leaf, curd', 18, ['spicy'], 260, 450, [{ name: 'Onion Salad', price: 20 }]),
      dish('butterchicken', 'Royal Butter Chicken', 'Main Course', 'Tandoori chicken in a silky tomato and butter gravy.', 'Chicken, tomato, butter, cream', 20, ['best'], 310, 540, [{ name: 'Extra Butter', price: 40 }, { name: 'Butter Naan', price: 60 }]),
      dish('dal', 'Dal Aurelia', 'Main Course', 'Black lentils simmered overnight until rich and creamy.', 'Black lentil, kidney bean, butter, cream', 12, ['veg', 'best'], 190, 330, [{ name: 'Extra Cream', price: 30 }]),
      dish('tacos', 'Tandoori Mushroom Tacos', 'Fusion', 'Smoky mushrooms, mint slaw and spiced yogurt in soft tacos.', 'Mushroom, tortilla, yogurt, cabbage, mint', 14, ['veg', 'spicy'], 180, 320, [{ name: 'Cheese', price: 50 }]),
      dish('jamun', 'Gulab Jamun Cheesecake', 'Dessert', 'Creamy baked cheesecake with cardamom gulab jamun.', 'Cream cheese, khoya, cardamom, biscuit', 8, ['veg'], 180, 340, [], false)
    ],
    tables: {},
    orders: [],
    sales: [],
    reviews: []
  });

  /* ---------- Storage ---------- */
  const memory = {};
  const read = (store, key) => {
    try { return JSON.parse(window[store].getItem(key)); } catch { return memory[key] || null; }
  };
  const write = (store, key, value) => {
    memory[key] = value;
    try { window[store].setItem(key, JSON.stringify(value)); }
    catch { toast('This browser could not save. Changes may be lost if you close the page.'); }
  };
  const loadState = () => {
    const saved = read('localStorage', STATE_KEY);
    return saved && Array.isArray(saved.menu) ? { ...defaults(), ...saved } : defaults();
  };
  const freshSession = (view = 'guest') => ({
    view, page: 1, table: null, sid: null, cart: {}, addons: {}, sizes: {},
    promo: '', note: '', filters: [], search: '', thanked: false
  });

  let state;
  let session;
  let managerUnlocked = false;

  const getSavedPassword = () => {
    const val = read('localStorage', PIN_KEY);
    return typeof val === 'string' && val.trim().length >= 4 ? val.trim() : '1234';
  };

  const saveSession = () => write('sessionStorage', SESSION_KEY, session);
  const update = (change) => {
    state = loadState();
    change(state);
    write('localStorage', STATE_KEY, state);
    render();
  };

  /* ---------- Helpers ---------- */
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 });
  const round = (n) => Math.round(n * 100) / 100;
  const pad = (n) => String(n).padStart(2, '0');
  const tableName = (n) => `Table ${pad(n)}`;
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const clock = (time) => new Date(time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  const isToday = (time) => new Date(time).toDateString() === new Date().toDateString();
  const minutes = (text) => parseInt(text, 10) || 0;

  const emptyTable = () => ({
    sid: uid(), occupied: false, call: null, bill: null,
    promo: '', rewards: emptyRewards()
  });

  const tableData = (n, s = state) => {
    const t = s.tables[n];
    if (!t) return { sid: '', occupied: false, call: null, bill: null, promo: '', rewards: emptyRewards() };
    return {
      ...t,
      rewards: { ...emptyRewards(), promo: t.promo || '', ...(t.rewards || {}) }
    };
  };

  const ensureTable = (s, n) => {
    const t = (s.tables[n] ||= emptyTable());
    t.rewards = { ...emptyRewards(), promo: t.promo || '', ...(t.rewards || {}) };
    return t;
  };

  const tableOrders = (n, s = state) => {
    const { sid } = tableData(n, s);
    return s.orders.filter((o) => o.table === n && o.sid === sid && !o.closed);
  };

  function clearPromoStorage() {
    try {
      localStorage.removeItem('aureliaAppliedPromo');
      localStorage.removeItem('aureliaFreeDrink');
      localStorage.removeItem('aureliaFreeDessert');
    } catch { /* ignore */ }
  }

  function sendWhatsappBill() {
    const phone = ($('#waBillPhone')?.value || '').replace(/[^\d]/g, '');
    if (!phone) return toast('Enter a WhatsApp number first.');
    const n = session.table;
    const lines = billLines();
    const code = currentPromo();
    const t = totals(lines, code);
    const text = encodeURIComponent(`${state.restaurantName} (${n ? tableName(n) : 'Guest'}) — Total: ${money(t.total)}${code ? ` (${code})` : ''}`);
    window.open(`https://wa.me/${phone}?text=${text}`, '_blank', 'noopener');
  }

  let toastTimer;
  function toast(message) {
    const box = $('#toast');
    if (!box) return;
    box.textContent = message;
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { box.hidden = true; }, 3500);
  }

  const painted = new WeakMap();
  function paint(el, html) {
    if (!el) return;
    if (painted.get(el) === html) return;
    const active = el.contains(document.activeElement) ? document.activeElement : null;
    const key = active?.dataset.key;
    const caret = active?.selectionStart;
    painted.set(el, html);
    el.innerHTML = html;
    if (!key) return;
    const next = $$('[data-key]', el).find((node) => node.dataset.key === key);
    next?.focus({ preventScroll: true });
    if (caret != null) next?.setSelectionRange(caret, caret);
  }

  /* ---------- Cart and money ---------- */
  const findDish = (id) => state.menu.find((d) => d.id === id);

  function cartLines() {
    return Object.entries(session.cart).flatMap(([key, qty]) => {
      if (key === 'special|one') {
        const s = state.special;
        return s.active ? [{ key, dishId: 'special', name: s.title, size: '', qty, unit: s.price, addOns: [], veg: s.veg, category: 'Special', prep: 25 }] : [];
      }
      const [id, size] = key.split('|');
      const d = findDish(id);
      if (!d || !d.inStock) return [];
      const chosen = d.addOns.filter((a) => (session.addons[key] || []).includes(a.name));
      const unit = (size === 'full' ? d.fullPrice : d.halfPrice) + chosen.reduce((sum, a) => sum + a.price, 0);
      return [{ key, dishId: id, name: d.name, size: size === 'full' ? d.fullQty : d.halfQty, qty, unit, addOns: chosen.map((a) => a.name), veg: d.veg, category: d.category, prep: minutes(d.prepTime) }];
    });
  }

  function totals(lines, code) {
    const norm = String(code || '').trim().toUpperCase();
    const subtotal = lines.reduce((sum, l) => sum + l.unit * l.qty, 0);
    const promo = PROMOS[norm];
    let discount = 0;
    if (promo?.percent) discount = subtotal * promo.percent / 100;
    if (promo?.freeDessert) {
      const prices = lines.filter((l) => l.category.toLowerCase() === 'dessert').map((l) => l.unit);
      discount = prices.length ? Math.min(...prices) : 0;
    }
    discount = round(discount);
    const gst = round((subtotal - discount) * GST_RATE);
    return { subtotal, discount, gst, total: round(subtotal - discount + gst) };
  }

  const billLines = () => (session.table ? tableOrders(session.table).flatMap((o) => o.items) : []);

  const currentPromo = () => {
    const n = session.table;
    const tData = n ? tableData(n) : null;
    const hasTableSession = Boolean(n && tData && tData.sid === session.sid);
    const raw = hasTableSession ? (tData.rewards.promo || tData.promo || '') : (session.promo || '');
    const norm = String(raw).trim().toUpperCase();
    return PROMOS[norm] ? norm : '';
  };

  function applyReward(rawCode, fromGame = false) {
    const code = String(rawCode || '').trim().toUpperCase();
    const message = $('#promoMsg');
    if (!PROMOS[code]) {
      if (message) message.textContent = code ? `"${code}" is not a valid code. Please check the spelling.` : 'Please type a code first.';
      return false;
    }

    const lines = [...billLines(), ...cartLines()];
    const old = currentPromo();
    if (fromGame && old && PROMOS[old]?.percent && PROMOS[code]?.percent && totals(lines, old).discount > totals(lines, code).discount) {
      toast(`You won ${code}. We kept ${old} because it saves you more.`);
      return true;
    }

    const n = session.table;
    const hasTableSession = Boolean(n && tableData(n).sid === session.sid);

    if (!hasTableSession) {
      if (PROMOS[code].percent || PROMOS[code].freeDessert) {
        session.promo = code;
        saveSession();
      }
      render();
      toast(`Saved ${code}. Tap your table to attach it to your bill.`);
      return true;
    }

    update((s) => {
      const t = ensureTable(s, n);
      if (PROMOS[code].freeDrink) t.rewards.freeDrink = true;
      else if (PROMOS[code].freeDessert) {
        t.rewards.freeDessert = true;
        t.rewards.promo = code;
        t.promo = code;
      } else {
        t.rewards.promo = code;
        t.promo = code;
      }
    });

    if (PROMOS[code].percent || PROMOS[code].freeDessert) {
      session.promo = code;
      saveSession();
    }

    if (PROMOS[code].freeDrink) toast('DRINKFREE added. Free Mint Cooler on your bill.');
    else if (PROMOS[code].freeDessert) toast('DESSERTFREE added. One dessert will be free.');
    else toast(`${code} added. You save ${PROMOS[code].percent}%.`);
    return true;
  }

  const applyPromo = (raw, fromGame = false) => applyReward(raw, fromGame);

  /* ---------- Navigation ---------- */
  function go(page) {
    session.page = page;
    saveSession();
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function joinTable(n) {
    const t = tableData(n);
    if (t.occupied && !(session.table === n && session.sid === t.sid) &&
        !window.confirm(`${tableName(n)} is already occupied. Are you sitting at this table?`)) {
      render();
      return;
    }
    if (session.table !== n) {
      Object.assign(session, { cart: {}, addons: {}, promo: '', note: '' });
      clearPromoStorage();
    }
    update((s) => { ensureTable(s, n); });
    Object.assign(session, { table: n, sid: state.tables[n].sid, thanked: false });
    go(2);
  }

  function checkSession() {
    if (!session.table) return;
    const gone = session.table > state.totalTables || tableData(session.table).sid !== session.sid;
    if (!gone || session.page === 4) return;
    session = freshSession(session.view);
    saveSession();
    toast('This table was reset. Please tap your table number again.');
  }

  /* ---------- Guest rendering ---------- */
  const diet = (veg) => `<i class="diet ${veg ? 'veg' : 'nonveg'}" role="img" aria-label="${veg ? 'Vegetarian' : 'Non-vegetarian'}"></i>`;

  function stepper(key, name) {
    return `<div class="stepper">
      <button type="button" data-step="-1" data-line="${esc(key)}" data-key="less-${esc(key)}" aria-label="Remove one ${esc(name)}">−</button>
      <output>${session.cart[key] || 0}</output>
      <button type="button" data-step="1" data-line="${esc(key)}" data-key="more-${esc(key)}" aria-label="Add one ${esc(name)}">+</button>
    </div>`;
  }

  function renderTables() {
    paint($('#tableGrid'), Array.from({ length: state.totalTables }, (_, i) => {
      const n = i + 1;
      const busy = tableData(n).occupied;
      return `<button type="button" class="table-tile${busy ? ' occupied' : ''}${session.table === n ? ' mine' : ''}" data-table="${n}" data-key="table-${n}">
        <b>${n}</b><span>${busy ? 'Occupied' : 'Available'}</span></button>`;
    }).join(''));
  }

  function renderSpecial() {
    const s = state.special;
    const box = $('#todaySpecial');
    if (!box) return;
    box.hidden = !s.active;
    paint(box, `<h2 class="heading-sm">TODAY'S SPECIAL</h2>
      <div class="dish-head">${diet(s.veg)}<h3>${esc(s.title)}</h3></div>
      <p class="desc">${esc(s.description)}</p>
      <div class="dish-foot"><b class="price">${money(s.price)}</b>
      ${session.cart['special|one'] ? stepper('special|one', s.title) : '<button type="button" class="btn btn-gold" data-step="1" data-line="special|one" data-key="more-special|one">Add Special</button>'}</div>`);
  }

  function matches(d) {
    const tests = { veg: d.veg, best: d.bestseller, spicy: d.spicy, under: d.halfPrice < 200 };
    const text = `${d.name} ${d.category} ${d.description} ${d.ingredients}`.toLowerCase();
    return session.filters.every((f) => tests[f]) && text.includes(session.search.trim().toLowerCase());
  }

  function renderMenu() {
    const list = state.menu.filter(matches);
    paint($('#dishList'), list.map((d) => {
      const size = session.sizes[d.id] || 'half';
      const key = `${d.id}|${size}`;
      const off = d.inStock ? '' : 'disabled';
      const plate = (value, label, price) => `<label class="plate">
        <input type="radio" name="size-${esc(d.id)}" value="${value}" data-size="${esc(d.id)}" data-key="size-${esc(d.id)}-${value}" ${size === value ? 'checked' : ''} ${off}>
        <i class="plate-art ${value}"></i><span>${esc(label)}</span><b>${money(price)}</b></label>`;
      return `<article class="card dish${d.inStock ? '' : ' sold-out'}">
        <header class="dish-head">${diet(d.veg)}<h3>${esc(d.name)}</h3>
          ${!d.inStock ? '<span class="tag out">Currently Unavailable</span>' : d.bestseller ? '<span class="tag">Bestseller</span>' : ''}
          ${d.inStock && d.spicy ? '<span class="tag spicy">Spicy</span>' : ''}</header>
        <p class="desc">${esc(d.description)}</p>
        <p class="meta">${esc(d.ingredients)} · Ready in ${esc(d.prepTime)}</p>
        <div class="plates">${plate('half', d.halfQty, d.halfPrice)}${plate('full', d.fullQty, d.fullPrice)}</div>
        ${d.inStock ? `<div class="dish-foot"><div class="addons">${d.addOns.map((a) => `<label class="addon">
            <input type="checkbox" data-addon="${esc(a.name)}" data-line="${esc(key)}" data-key="addon-${esc(key)}-${esc(a.name)}" ${(session.addons[key] || []).includes(a.name) ? 'checked' : ''}>${esc(a.name)} +${money(a.price)}</label>`).join('')}</div>
          ${stepper(key, d.name)}</div>` : '<p class="meta">Currently Unavailable. Please choose another dish.</p>'}
      </article>`;
    }).join('') || '<p class="card center">No dishes match. Tap "All" to see the full menu.</p>');
  }

  const lineLabel = (l) => `${esc(l.name)}${l.size ? ` <small>(${esc(l.size)})</small>` : ''}${l.addOns.length ? `<small> + ${esc(l.addOns.join(', '))}</small>` : ''}`;

  const totalRows = (t, code) => `
    <tr><td colspan="2">Subtotal</td><td>${money(t.subtotal)}</td></tr>
    ${t.discount ? `<tr><td colspan="2">Discount (${esc(code)})</td><td>−${money(t.discount)}</td></tr>` : ''}
    <tr><td colspan="2">GST (5%)</td><td>${money(t.gst)}</td></tr>
    <tr class="total"><td colspan="2">Total</td><td>${money(t.total)}</td></tr>`;

  function renderCart() {
    const lines = cartLines();
    const code = currentPromo();
    const t = totals(lines, code);
    const count = lines.reduce((sum, l) => sum + l.qty, 0);
    if ($('#cartCount')) $('#cartCount').textContent = count;
    if ($('#cartTotal')) $('#cartTotal').textContent = money(t.total);
    paint($('#cartSummary'), lines.length ? `<h2 class="heading-sm">Your Selection</h2><table class="bill"><tbody>
      ${lines.map((l) => `<tr><td>${lineLabel(l)}</td><td>${l.qty}</td><td>${money(l.unit * l.qty)}</td></tr>`).join('')}
      </tbody><tfoot>${totalRows(t, code)}</tfoot></table>` : '<p class="meta">Tap + on a dish to add it.</p>');

    const promoMsg = $('#promoMsg');
    if (promoMsg) {
      promoMsg.textContent = !code ? '' :
        code === 'DESSERTFREE' && !totals([...billLines(), ...lines], code).discount ? 'DESSERTFREE is saved. Add a dessert to use it.' : `Code ${code} is applied.`;
    }
  }

  function renderStatus() {
    const orders = session.table ? tableOrders(session.table) : [];
    const current = orders.find((o) => o.status < 3) || orders[orders.length - 1];
    paint($('#timeline'), STAGES.map((stage, i) => {
      const done = current && (i < current.status || current.status === 3);
      const active = current && i === current.status && !done;
      return `<li class="${done ? 'done' : active ? 'active' : ''}"${active ? ' aria-current="step"' : ''}><b>${stage}</b><span>${STAGE_HELP[i]}</span></li>`;
    }).join(''));
    if ($('#prepEstimate')) {
      $('#prepEstimate').textContent = !current ? 'You have not ordered yet.' :
        current.status === 3 ? 'All served. Enjoy your meal.' : `Usual preparation time: about ${current.prep} mins. Ordered at ${clock(current.time)}.`;
    }
    const note = current?.kitchenNote;
    if ($('#kitchenNote')) $('#kitchenNote').hidden = !note;
    if ($('#managerNoteOut')) $('#managerNoteOut').textContent = note || '';
    paint($('#orderList'), orders.length > 1 ? orders.map((o, i) => `<li>Order ${i + 1} (${clock(o.time)}): <b>${STAGES[o.status]}</b></li>`).join('') : '');
  }

  function renderBill() {
    const n = session.table;
    const orders = n ? tableOrders(n) : [];
    const lines = billLines();
    const tData = n ? tableData(n) : null;
    const rewards = tData && tData.sid === session.sid ? tData.rewards : emptyRewards();
    const code = currentPromo();
    const notes = orders.map((o) => o.note).filter(Boolean);

    const freeRows = [
      rewards.freeDrink
        ? '<tr><td>Free Mint Cooler <span class="muted">(DRINKFREE)</span></td><td>1</td><td>₹0</td></tr>'
        : '',
      rewards.freeDessert
        ? '<tr><td>Free Dessert <span class="muted">(DESSERTFREE)</span></td><td>1</td><td>₹0</td></tr>'
        : ''
    ].filter(Boolean);

    if ($('#billMeta')) {
      $('#billMeta').textContent = n ? `${tableName(n)} · ${new Date().toLocaleDateString('en-IN')}` : '';
    }

    const itemRows = lines.length
      ? lines.map((l) => `<tr><td>${lineLabel(l)}</td><td>${l.qty}</td><td>${money(l.unit * l.qty)}</td></tr>`)
      : (freeRows.length ? [] : ['<tr><td colspan="3">Nothing ordered yet.</td></tr>']);

    paint($('#billItems'), [...itemRows, ...freeRows].join(''));
    paint($('#billFoot'), totalRows(totals(lines, code), code));

    if ($('#billNote')) {
      const promoNote = code ? `Promo applied: ${code}` : '';
      const orderNote = notes.length ? `Your note: ${notes.join('; ')}` : '';
      $('#billNote').textContent = [promoNote, orderNote].filter(Boolean).join(' · ');
    }

    for (const mode of Object.keys(MODES)) {
      const input = $(`#pay-${mode}`);
      if (!input) continue;
      input.closest('label').hidden = !state.paymentModes[mode];
      if (!state.paymentModes[mode]) input.checked = false;
      else if (n && tableData(n).bill?.mode === mode && !$('input[name="pay"]:checked')) input.checked = true;
    }
  }

  function renderGuest() {
    renderTables();
    renderSpecial();
    renderMenu();
    renderCart();
    renderStatus();
    renderBill();
    $$('[data-filter]').forEach((el) => {
      el.checked = el.dataset.filter === 'all' ? !session.filters.length : session.filters.includes(el.dataset.filter);
    });
    if ($('#dishSearch') && document.activeElement !== $('#dishSearch')) $('#dishSearch').value = session.search;
    if ($('#note') && document.activeElement !== $('#note')) $('#note').value = session.note;
    $('.page-4')?.classList.toggle('sent', session.thanked);
  }

  /* ---------- Manager rendering ---------- */
  const dirty = new Set();
  const noteDrafts = {};

  function fillForms() {
    if (!dirty.has('settingsForm')) {
      const mName = $('#mName');
      const mPhone = $('#mPhone');
      const mTables = $('#mTables');
      const mPin = $('#mPin');

      if (mName && document.activeElement !== mName) mName.value = state.restaurantName;
      if (mPhone && document.activeElement !== mPhone) mPhone.value = state.supportPhone;
      if (mTables && document.activeElement !== mTables) mTables.value = state.totalTables;

      for (const mode of Object.keys(MODES)) {
        const el = $(`#mode-${mode}`);
        if (el) el.checked = Boolean(state.paymentModes[mode]);
      }

      if (mPin && document.activeElement !== mPin) mPin.value = getSavedPassword();
    }

    if (!dirty.has('specialForm')) {
      const s = state.special;
      const specialOn = $('#specialOn');
      const sName = $('#sName');
      const sDesc = $('#sDesc');
      const sPrice = $('#sPrice');
      const sType = $('#sType');

      if (specialOn) specialOn.checked = Boolean(s.active);
      if (sName && document.activeElement !== sName) sName.value = s.title;
      if (sDesc && document.activeElement !== sDesc) sDesc.value = s.description;
      if (sPrice && document.activeElement !== sPrice) sPrice.value = s.price;
      if (sType && document.activeElement !== sType) sType.value = s.veg ? 'veg' : 'nonveg';
    }
  }

  function renderManager() {
    fillForms();

    paint($('#menuAdmin'), state.menu.map((d) => `<li>
      <b>${diet(d.veg)} ${esc(d.name)}</b><span>${money(d.halfPrice)} / ${money(d.fullPrice)}</span>
      <label class="switch"><input type="checkbox" data-stock="${esc(d.id)}" data-key="stock-${esc(d.id)}" ${d.inStock ? 'checked' : ''}><span>${d.inStock ? 'In Stock' : 'Out of Stock'}</span></label>
      <button type="button" class="btn btn-line" data-edit="${esc(d.id)}">Edit</button>
      <button type="button" class="btn btn-burgundy" data-delete="${esc(d.id)}">Delete</button></li>`).join('') || '<li>No dishes yet. Add one above.</li>');

    paint($('#liveTables'), Array.from({ length: state.totalTables }, (_, i) => {
      const n = i + 1;
      const t = tableData(n);
      const billing = t.bill?.alert;
      const tone = billing ? 'billing' : t.call ? 'calling' : t.occupied ? 'busy' : 'free';
      return `<article class="live ${tone}"><b>${tableName(n)}</b><span>${t.occupied ? 'Occupied' : 'Available'}</span>
        ${t.call ? `<span>🔔 Call Waiter (${esc(t.call)})</span>` : ''}
        ${t.bill ? `<span>🧾 ${billing ? 'Bill Bell' : 'Bill asked'} (${MODES[t.bill.mode]})</span>` : ''}
        ${t.call || billing ? `<button type="button" class="btn btn-line" data-clear="${n}" data-key="clear-${n}">Clear Alert</button>` : ''}
        ${t.occupied || t.call || t.bill ? `<button type="button" class="btn btn-line" data-reset="${n}" data-key="reset-${n}">Reset / Free Table</button>` : ''}</article>`;
    }).join(''));

    const queue = state.orders.filter((o) => !o.closed);
    paint($('#orderQueue'), queue.map((o) => `<li class="order">
      <p><b>${tableName(o.table)}</b> · ${clock(o.time)} · ${money(o.total)} · <strong>${STAGES[o.status]}</strong></p>
      <ul>${o.items.map((l) => `<li>${l.qty} × ${lineLabel(l)}</li>`).join('')}</ul>
      ${o.note ? `<p class="note">Guest note: ${esc(o.note)}</p>` : ''}
      <div class="row">${['Received', 'Preparing', 'Plating', 'Served'].map((label, i) =>
        `<button type="button" class="btn ${o.status === i ? 'btn-gold' : 'btn-line'}" data-stage="${i}" data-order="${o.id}" data-key="stage-${o.id}-${i}" aria-pressed="${o.status === i}">${label}</button>`).join('')}</div>
      <div class="row"><input type="text" maxlength="120" aria-label="Note for the guest" placeholder="Note to guest, e.g. 10 more minutes" data-note="${o.id}" data-key="note-${o.id}" value="${esc(noteDrafts[o.id] ?? o.kitchenNote)}">
        <button type="button" class="btn btn-line" data-send="${o.id}" data-key="send-${o.id}">Send Note</button></div></li>`).join('') || '<li class="meta">No active orders.</li>');

    renderSummary();
  }

  function summary() {
    const sales = state.sales.filter((s) => isToday(s.time));
    const byMode = { cash: 0, upi: 0, card: 0 };
    sales.forEach((s) => { byMode[s.mode] = round(byMode[s.mode] + s.total); });
    const counts = {};
    state.orders.filter((o) => isToday(o.time) && !o.cancelled).forEach((o) => o.items.forEach((l) => { counts[l.name] = (counts[l.name] || 0) + l.qty; }));
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    return {
      completed: sales.reduce((sum, s) => sum + s.orders, 0),
      revenue: round(sales.reduce((sum, s) => sum + s.total, 0)),
      byMode,
      top: top ? `${top[0]} (${top[1]})` : 'No orders yet',
      reviews: state.reviews.filter((r) => isToday(r.time))
    };
  }

  const stars = (n) => (n ? '★'.repeat(n) + '☆'.repeat(5 - n) : 'not rated');

  function renderSummary() {
    const s = summary();
    const stat = (label, value) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`;
    paint($('#stats'), stat('Completed Orders', s.completed) + stat('Total Revenue', money(s.revenue)) +
      stat('Cash', money(s.byMode.cash)) + stat('UPI', money(s.byMode.upi)) + stat('Card', money(s.byMode.card)) + stat('Most Ordered', s.top));
    paint($('#commentList'), s.reviews.slice().reverse().map((r) => `<li><b>${r.table ? tableName(r.table) : 'Guest'}</b> · ${clock(r.time)}<br>
      Food ${stars(r.food)} · Service ${stars(r.service)} · Cleanliness ${stars(r.clean)}${r.comment ? `<br>“${esc(r.comment)}”` : ''}</li>`).join('') || '<li class="meta">No feedback yet today.</li>');
  }

  function render() {
    if (session.view === 'manager' && !managerUnlocked) {
      session.view = 'guest';
      saveSession();
    }
    checkSession();
    document.title = `${state.restaurantName} · Aurelia Dine`;
    $$('[data-restaurant-name]').forEach((el) => { el.textContent = state.restaurantName; });
    $$('[data-support-phone]').forEach((el) => { el.textContent = state.supportPhone; el.href = `tel:${state.supportPhone.replace(/[^\d+]/g, '')}`; });
    const viewEl = $(`#view-${session.view}`);
    const pageEl = $(`#page-${session.page}`);
    if (viewEl) viewEl.checked = true;
    if (pageEl) pageEl.checked = true;
    renderGuest();
    renderManager();
    if ($('#seatBadge')) $('#seatBadge').textContent = session.table ? tableName(session.table) : 'Table';
    if ($('#headerBadge')) {
      $('#headerBadge').textContent = session.table ? tableName(session.table) : '';
      $('#headerBadge').hidden = !session.table || session.view !== 'guest';
    }
    document.body.classList.toggle('seated', Boolean(session.table));
  }

  /* ---------- Guest actions ---------- */
  function changeQty(key, delta) {
    const qty = Math.max(0, Math.min(20, (session.cart[key] || 0) + delta));
    if (qty) session.cart[key] = qty;
    else delete session.cart[key];
    saveSession();
    renderSpecial();
    renderMenu();
    renderCart();
  }

  function needTable() {
    if (session.table) return false;
    toast('Please tap your table number first.');
    go(1);
    return true;
  }

  function placeOrder() {
    state = loadState();
    checkSession();
    if (needTable()) return;
    const items = cartLines();
    if (!items.length) { render(); toast('Please add at least one dish first.'); return; }
    const n = session.table;
    const code = currentPromo();
    const note = session.note.trim();
    update((s) => {
      const t = ensureTable(s, n);
      const r = t.rewards;
      t.occupied = true;
      t.bill = null;
      t.promo = code;
      t.rewards = {
        promo: code,
        freeDrink: Boolean(r.freeDrink || code === 'DRINKFREE'),
        freeDessert: Boolean(r.freeDessert || code === 'DESSERTFREE')
      };
      s.orders.push({
        id: uid(), table: n, sid: t.sid, items, note, ...totals(items, code),
        status: 0, kitchenNote: '', time: Date.now(), closed: false,
        prep: Math.max(...items.map((l) => l.prep))
      });
    });
    Object.assign(session, { cart: {}, addons: {}, note: '' });
    if ($('#hub-status')) $('#hub-status').checked = true;
    go(3);
    toast(`Order sent to the kitchen for ${tableName(n)}.`);
  }

  function callWaiter(type) {
    if (needTable()) return;
    const n = session.table;
    update((s) => { Object.assign(ensureTable(s, n), { occupied: true, call: CALLS[type] }); });
    if ($('#waiterMsg')) $('#waiterMsg').textContent = `Waiter notified for ${tableName(n)}: ${CALLS[type]}.`;
    toast(`Waiter notified for ${tableName(n)}`);
  }

  let audio;
  function chime() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    audio ||= new Context();
    audio.resume();
    [659.25, 830.61, 987.77].forEach((frequency, i) => {
      const start = audio.currentTime + i * 0.18;
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0.0001, start);
      volume.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + 1);
      tone.connect(volume).connect(audio.destination);
      tone.start(start);
      tone.stop(start + 1.05);
    });
  }

  function ringBill() {
    state = loadState();
    checkSession();
    if (needTable()) return;
    const n = session.table;
    if (!tableOrders(n).length) { toast('There is nothing to pay yet. Please order first.'); return; }
    const mode = $('input[name="pay"]:checked')?.value;
    if (!mode || !state.paymentModes[mode]) { toast('Please choose how you will pay.'); return; }
    chime();
    update((s) => { ensureTable(s, n).bill = { mode, alert: true }; });
    go(4);
    toast(`Bill bell rung for ${tableName(n)}. A waiter is coming.`);
  }

  function submitFeedback(form) {
    const rating = (name) => Number($(`input[name="${name}"]:checked`, form)?.value || 0);
    const review = { food: rating('food'), service: rating('service'), clean: rating('clean'), comment: $('#comment')?.value.trim() || '', table: session.table, time: Date.now() };
    if (!review.food || !review.service || !review.clean) { toast('Please tap the stars for Food, Service and Cleanliness.'); return; }
    session.thanked = true;
    saveSession();
    form.reset();
    update((s) => { s.reviews.push(review); });
  }

  function newSession() {
    session = freshSession('guest');
    saveSession();
    clearPromoStorage();
    $('#feedbackForm')?.reset();
    $$('input[name="pay"]').forEach((el) => { el.checked = false; });
    if ($('#waiterMsg')) $('#waiterMsg').textContent = '';
    go(1);
  }

  /* ---------- Manager actions ---------- */
  function saveSettings() {
    const name = $('#mName').value.trim();
    const count = Number($('#mTables').value);
    const paymentModes = Object.fromEntries(Object.keys(MODES).map((m) => [m, Boolean($(`#mode-${m}`)?.checked)]));
    const nextPin = $('#mPin')?.value.trim() || '';
    if (!name) return toast('Please enter the restaurant name.');
    if (!Number.isInteger(count) || count < 1 || count > 100) return toast('Total tables must be from 1 to 100.');
    if (!Object.values(paymentModes).some(Boolean)) return toast('Keep at least one payment mode on.');
    if (nextPin && nextPin.length < 4) return toast('Manager password must be at least 4 characters.');
    const busy = Object.entries(loadState().tables).some(([n, t]) => Number(n) > count && t.occupied);
    if (busy) return toast('Free the higher-numbered tables before reducing the total.');
    if (nextPin) write('localStorage', PIN_KEY, nextPin);
    dirty.delete('settingsForm');
    update((s) => Object.assign(s, { restaurantName: name, supportPhone: $('#mPhone').value.trim(), totalTables: count, paymentModes }));
    toast(nextPin ? 'Restaurant settings and password saved.' : 'Restaurant settings saved.');
  }

  function saveSpecial() {
    const title = $('#sName').value.trim();
    const price = Number($('#sPrice').value);
    if (!title || !(price > 0)) return toast('Please enter a name and a price for the special.');
    const special = { active: $('#specialOn').checked, title, description: $('#sDesc').value.trim(), price, veg: $('#sType').value === 'veg' };
    dirty.delete('specialForm');
    update((s) => { s.special = special; });
    toast("Today's Special saved.");
  }

  function parseAddOns(text) {
    const parts = text.split(',').map((p) => p.trim()).filter(Boolean);
    const list = parts.map((part) => {
      const [name, price] = part.split(':').map((v) => v.trim());
      return name && price !== undefined && price !== '' && Number(price) >= 0 ? { name, price: Number(price) } : null;
    });
    return list.includes(null) ? null : list;
  }

  function saveDish() {
    const value = (id) => $(`#${id}`)?.value.trim() || '';
    const addOns = parseAddOns(value('dAddons'));
    const halfPrice = Number(value('dHalf'));
    const fullPrice = Number(value('dFull'));
    if (!value('dName') || !(halfPrice > 0) || !(fullPrice > 0)) return toast('Please enter the dish name and both prices.');
    if (!addOns) return toast('Write add-ons like this: Extra Butter:40, Naan:60');
    const id = value('dishId');
    const item = {
      id: id || uid(), name: value('dName'), category: value('dCategory') || 'Main Course',
      description: value('dDesc'), ingredients: value('dIngredients'),
      prepTime: `${Math.max(1, Number(value('dTime')) || 15)} mins`,
      veg: value('dType') === 'veg', spicy: $('#dSpicy').checked, bestseller: $('#dBest').checked,
      halfQty: value('dHalfQty') || '1/2 Plate', halfPrice,
      fullQty: value('dFullQty') || '1 Full Plate', fullPrice,
      addOns, inStock: $('#dStock').checked
    };
    update((s) => {
      const index = s.menu.findIndex((d) => d.id === item.id);
      if (index < 0) s.menu.push(item);
      else s.menu[index] = item;
    });
    $('#dishForm').reset();
    toast(`${item.name} saved.`);
  }

  function editDish(id) {
    const d = findDish(id);
    if (!d) return;
    const fields = {
      dishId: d.id, dName: d.name, dCategory: d.category, dType: d.veg ? 'veg' : 'nonveg',
      dHalfQty: d.halfQty, dHalf: d.halfPrice, dFullQty: d.fullQty, dFull: d.fullPrice,
      dTime: minutes(d.prepTime), dAddons: d.addOns.map((a) => `${a.name}:${a.price}`).join(', '),
      dDesc: d.description, dIngredients: d.ingredients
    };
    Object.entries(fields).forEach(([key, v]) => { if ($(`#${key}`)) $(`#${key}`).value = v; });
    if ($('#dSpicy')) $('#dSpicy').checked = d.spicy;
    if ($('#dBest')) $('#dBest').checked = d.bestseller;
    if ($('#dStock')) $('#dStock').checked = d.inStock;
    $('#dishForm')?.scrollIntoView({ behavior: 'smooth' });
    $('#dName')?.focus({ preventScroll: true });
  }

  function resetTable(n) {
    state = loadState();
    const orders = tableOrders(n);
    const t = tableData(n);
    const lines = orders.flatMap((o) => o.items);
    const bill = totals(lines, t.rewards.promo || t.promo);
    const paid = Boolean(t.bill && orders.length);
    const question = paid
      ? `Has ${money(bill.total)} been received by ${MODES[t.bill.mode]} from ${tableName(n)}?\n\nOK records the sale and frees the table.`
      : orders.length
        ? `${tableName(n)} has not asked to pay. Freeing it cancels its ${orders.length} order(s) and records no sale. Continue?`
        : `Free ${tableName(n)}?`;
    if (!window.confirm(question)) return;
    const ids = new Set(orders.map((o) => o.id));
    update((s) => {
      s.orders.forEach((o) => { if (ids.has(o.id)) Object.assign(o, { closed: true, cancelled: !paid }); });
      if (paid) s.sales.push({ table: n, total: bill.total, mode: t.bill.mode, orders: ids.size, time: Date.now() });
      s.tables[n] = emptyTable();
    });
  }

  const changeOrder = (id, changes) => update((s) => Object.assign(s.orders.find((o) => o.id === id) || {}, changes));

  function downloadReport() {
    const s = summary();
    const text = [
      `${state.restaurantName}: End of Day, ${new Date().toLocaleDateString('en-IN')}`,
      `Completed orders: ${s.completed}`, `Total revenue: ${money(s.revenue)}`,
      `Cash: ${money(s.byMode.cash)}`, `UPI: ${money(s.byMode.upi)}`, `Card: ${money(s.byMode.card)}`,
      `Most ordered: ${s.top}`, '', 'Feedback:',
      ...s.reviews.map((r) => `${r.table ? tableName(r.table) : 'Guest'}: Food ${r.food}/5, Service ${r.service}/5, Cleanliness ${r.clean}/5 ${r.comment}`)
    ].join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    link.download = 'aurelia-dine-report.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  /* ---------- Events ---------- */
  function onClick(event) {
    const el = event.target.closest('button');
    if (!el) return;
    const d = el.dataset;
    if (d.table) joinTable(Number(d.table));
    else if (d.line && d.step) changeQty(d.line, Number(d.step));
    else if (d.go) go(Number(d.go));
    else if (d.call) callWaiter(d.call);
    else if (el.id === 'applyPromo') { if ($('#promo') && applyPromo($('#promo').value, false)) $('#promo').value = ''; }
    else if (el.id === 'placeOrder') placeOrder();
    else if (el.id === 'printBill') window.print();
    else if (el.id === 'billDone') ringBill();
    else if (el.id === 'newSession') newSession();
    else if (d.edit) editDish(d.edit);
    else if (d.delete) {
      const item = findDish(d.delete);
      if (item && window.confirm(`Delete ${item.name} from the menu?`)) {
        if ($('#dishId')?.value === d.delete) $('#dishForm')?.reset();
        update((s) => { s.menu = s.menu.filter((x) => x.id !== d.delete); });
      }
    }
    else if (d.clear) update((s) => {
      const t = s.tables[d.clear];
      if (!t) return;
      t.call = null;
      if (t.bill) t.bill.alert = false;
    });
    else if (d.reset) resetTable(Number(d.reset));
    else if (d.stage) changeOrder(d.order, { status: Number(d.stage) });
    else if (d.send) {
      const text = $$('[data-note]').find((i) => i.dataset.note === d.send)?.value.trim() || '';
      delete noteDrafts[d.send];
      changeOrder(d.send, { kitchenNote: text });
      toast(text ? 'Note sent to the guest.' : 'Guest note removed.');
    }
    else if (el.id === 'exportDay') downloadReport();
  }

  function onChange(event) {
    const el = event.target;
    const d = el.dataset;
    if (el.name === 'view') {
      const nextView = el.id.replace('view-', '');
      if (nextView === 'manager' && !managerUnlocked) return;
      if (nextView === 'guest') managerUnlocked = false;
      session.view = nextView;
      saveSession();
      render();
    }
    else if (el.name === 'page') go(Number(el.id.replace('page-', '')));
    else if (d.size) { session.sizes[d.size] = el.value; saveSession(); renderMenu(); }
    else if (d.addon) {
      const chosen = new Set(session.addons[d.line]);
      if (el.checked) chosen.add(d.addon); else chosen.delete(d.addon);
      session.addons[d.line] = [...chosen];
      saveSession();
      renderCart();
    }
    else if (d.filter) {
      const chosen = new Set(session.filters);
      if (d.filter === 'all') chosen.clear();
      else if (el.checked) chosen.add(d.filter);
      else chosen.delete(d.filter);
      session.filters = [...chosen];
      saveSession();
      renderGuest();
    }
    else if (d.stock) update((s) => {
      const item = s.menu.find((x) => x.id === d.stock);
      if (item) item.inStock = el.checked;
    });
  }

  function onInput(event) {
    const el = event.target;
    if (el.id === 'dishSearch') { session.search = el.value; saveSession(); renderMenu(); }
    else if (el.id === 'note') { session.note = el.value; saveSession(); }
    else if (el.dataset.note) noteDrafts[el.dataset.note] = el.value;
    const form = el.closest('#settingsForm, #specialForm');
    if (form) dirty.add(form.id);
  }

  function onSubmit(event) {
    event.preventDefault();
    const actions = { settingsForm: saveSettings, specialForm: saveSpecial, dishForm: saveDish, feedbackForm: () => submitFeedback(event.target) };
    actions[event.target.id]?.();
  }

  /* ---------- Manager PIN Gate ---------- */
  const pinModal = document.createElement('div');
  pinModal.id = 'managerPinModal';
  pinModal.hidden = true;
  pinModal.style.cssText = 'position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;padding:20px;background:rgba(13,11,18,0.88);backdrop-filter:blur(10px);';
  pinModal.innerHTML = `<div style="width:100%;max-width:360px;padding:24px;border-radius:16px;background:#1E192B;border:1px solid rgba(212,175,55,0.45);color:#F8F5EE;font-family:'Plus Jakarta Sans',sans-serif;text-align:center;">
    <h2 style="margin:0 0 6px;font-family:'Bodoni Moda',serif;color:#D4AF37;font-size:1.35rem;">MANAGER PIN</h2>
    <p style="margin:0 0 14px;color:#B8AE9C;font-size:0.9rem;">Enter PIN to open Manager Studio (default: 1234).</p>
    <input id="managerPinInput" type="password" maxlength="16" placeholder="••••" style="width:100%;box-sizing:border-box;padding:12px;border-radius:10px;border:1px solid rgba(212,175,55,0.4);background:#0D0B12;color:#F8F5EE;font-size:1.15rem;text-align:center;letter-spacing:0.25em;">
    <p id="managerPinErr" style="min-height:18px;margin:8px 0 12px;color:#ff7b8e;font-size:0.85rem;"></p>
    <div style="display:flex;gap:10px;">
      <button id="managerPinCancel" type="button" style="flex:1;min-height:44px;border-radius:10px;border:1px solid rgba(212,175,55,0.35);background:transparent;color:#F8F5EE;cursor:pointer;">Cancel</button>
      <button id="managerPinSubmit" type="button" style="flex:1;min-height:44px;border-radius:10px;border:none;background:linear-gradient(135deg,#D4AF37,#F3E5AB);color:#0D0B12;font-weight:700;cursor:pointer;">Unlock</button>
    </div>
  </div>`;

  document.addEventListener('DOMContentLoaded', () => {
    state = loadState();
    session = { ...freshSession(), ...read('sessionStorage', SESSION_KEY) };
    if (!read('localStorage', PIN_KEY)) write('localStorage', PIN_KEY, '1234');
    write('localStorage', STATE_KEY, state);

    document.body.appendChild(pinModal);
    const input = $('#managerPinInput');
    const err = $('#managerPinErr');
    const cancelBtn = $('#managerPinCancel');
    const submitBtn = $('#managerPinSubmit');
    const guestRadio = $('#view-guest');

    const showPin = () => {
      err.textContent = '';
      input.value = '';
      pinModal.hidden = false;
      pinModal.style.display = 'flex';
      if (guestRadio) guestRadio.checked = true;
      setTimeout(() => input.focus(), 40);
    };

    const hidePin = () => {
      pinModal.hidden = true;
      pinModal.style.display = 'none';
      err.textContent = '';
      input.value = '';
    };

    const unlock = () => {
      if (input.value.trim() === getSavedPassword()) {
        managerUnlocked = true;
        hidePin();
        session.view = 'manager';
        saveSession();
        render();
        toast('Manager Studio unlocked.');
      } else {
        err.textContent = 'Wrong PIN. Try again.';
        input.value = '';
        input.focus();
      }
    };

    document.addEventListener('click', (e) => {
      const target = e.target.closest('label[for="view-manager"], #view-manager');
      if (!target || managerUnlocked) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      showPin();
    }, true);

    document.addEventListener('change', (e) => {
      if (e.target?.id === 'view-manager' && !managerUnlocked) {
        e.preventDefault();
        e.stopImmediatePropagation();
        showPin();
      } else if (e.target?.id === 'view-guest') {
        managerUnlocked = false;
      }
    }, true);

    submitBtn.addEventListener('click', unlock);
    cancelBtn.addEventListener('click', () => {
      managerUnlocked = false;
      session.view = 'guest';
      saveSession();
      hidePin();
      render();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') unlock();
      if (e.key === 'Escape') cancelBtn.click();
    });

    const settingsForm = $('#settingsForm') || $('#mTables')?.closest('form');
    if (settingsForm && !$('#mPin')) {
      const saveBtn = settingsForm.querySelector('button[type="submit"], button');
      const wrap = document.createElement('label');
      wrap.style.cssText = 'display:block;margin-top:10px;';
      wrap.innerHTML = '<span>Manager Password (min 4 chars)</span><input id="mPin" type="text" maxlength="16" placeholder="Change manager password" style="display:block;width:100%;margin-top:4px;">';
      if (saveBtn) saveBtn.parentNode.insertBefore(wrap, saveBtn);
      else settingsForm.appendChild(wrap);
      $('#mPin').value = getSavedPassword();
    }

    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    document.addEventListener('input', onInput);
    document.addEventListener('submit', onSubmit);
    $('#dishForm')?.addEventListener('reset', () => { if ($('#dishId')) $('#dishId').value = ''; });
    $('#promo')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#applyPromo')?.click(); });
    $('#waBillPhone')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        sendWhatsappBill();
      }
    });

    window.addEventListener('storage', (e) => {
      if (e.key !== STATE_KEY && e.key !== PIN_KEY && e.key !== null) return;
      state = loadState();
      render();
    });

    const onPromo = (e) => applyReward(e.detail?.code ?? e.detail, true);
    window.addEventListener('aurelia:promo', onPromo);
    document.addEventListener('aurelia:promo', onPromo);

    window.renderBill = renderBill;
    window.AureliaDine = {
      applyPromo: (code) => applyReward(code, true),
      applyReward,
      renderBill,
      get session() { return session; }
    };

    const thankCard = $$('.page-4 .card, .page-4 section, .page-4 div')
      .find((el) => /thank\s*you/i.test(el.textContent) && /come\s*back\s*soon/i.test(el.textContent));

    if (thankCard && !$('#newSession')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'newSession';
      btn.className = 'btn btn-gold';
      btn.style.cssText = 'display:inline-block;margin-top:20px;';
      btn.textContent = 'Start New Session';
      thankCard.appendChild(btn);
    }

    render();
  });
})();
