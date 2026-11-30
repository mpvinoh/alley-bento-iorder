(() => {
  const CATEGORIES = [
    { id: 'all', label: '全部餐點' },
    { id: 'popular', label: '人氣推薦' },
    { id: 'fried', label: '現炸酥脆' },
    { id: 'braised', label: '經典滷香' },
    { id: 'healthy', label: '清爽少油' }
  ];

  const RICE_CHOICES = [
    { id: '正常飯量', label: '正常飯量', sub: '台梗九號香米' },
    { id: '免費加飯', label: '免費加飯', sub: '線上預訂專屬' },
    { id: '飯少', label: '飯少', sub: '輕盈少負擔' }
  ];

  const FLAVOR_CHOICES = ['不要滷汁', '加辣菜脯', '主菜分裝'];

  const ADDON_CHOICES = [
    { name: '香Q滷蛋', price: 15 },
    { name: '古早味紅茶', price: 20 },
    { name: '主廚例湯', price: 25 }
  ];

  const STORAGE_KEYS = {
    phone: 'hiyori_customer_phone',
    name: 'hiyori_customer_name',
    activeOrder: 'hiyori_active_order_id',
    source: 'hiyori_traffic_source'
  };

  const state = {
    store: {
      name: '日和木盒便當',
      dailySideDishes: '',
      slotCapacity: 10,
      freeRewardMenuId: 'pork-chop',
      freeRewardName: '招牌黃金滷排骨木盒'
    },
    menu: [],
    timeSlots: [],
    pollOptions: [],
    customer: {
      phone: localStorage.getItem(STORAGE_KEYS.phone) || '0912558829',
      name: localStorage.getItem(STORAGE_KEYS.name) || '陳同學',
      points: 0,
      otpVerified: false,
      votedPoll: false,
      lastOrder: null
    },
    source: 'Google搜尋/地圖',
    activeView: 'menu', // 'menu' | 'tracking'
    selectedCategory: 'all',
    searchOpen: false,
    searchQuery: '',
    cart: [],
    customizing: null,
    checkout: {
      slot: '',
      payMethod: 'linepay', // 'linepay' | 'cash'
      otpSent: false,
      otpCode: '',
      submitting: false
    },
    activeOrder: null,
    selectedPollIds: [],
    lineOa: { liffId: '', addFriendUrl: '', pushEnabled: false }
  };

  // ==================== UTILITIES ====================
  function showToast(msg) {
    const stack = document.getElementById('toast-stack');
    const el = document.createElement('div');
    el.className = 'toast-pill';
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 2800);
  }

  function showLinePushBanner(orderId, customerName) {
    const stack = document.getElementById('toast-stack');
    const el = document.createElement('div');
    el.className = 'line-push-banner';
    el.innerHTML = `
      <div style="display:flex;align-items:center;gap:6px;font-size:0.78rem;font-weight:800;color:#06C755;">
        <span>💬 LINE 官方帳號通知</span>
      </div>
      <div style="font-size:0.9rem;font-weight:700;margin-top:4px;">
        ${customerName || '貴賓'}您好，您的 #${orderId} 便當已裝盒完成！
      </div>
      <div style="font-size:0.78rem;color:var(--text-secondary);margin-top:2px;">
        請至復興南路 7-11 旁巷內 30m 快取窗報單號領取。
      </div>
    `;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 6000);
  }

  function normalizePhone(v = '') {
    return String(v).replace(/\D/g, '');
  }

  function getCartTotalBentos() {
    return state.cart.reduce((s, i) => s + i.qty, 0);
  }

  function getCartPaidBentos() {
    return state.cart.reduce((s, i) => s + (i.isReward ? 0 : i.qty), 0);
  }

  function getCartRewardCount() {
    return state.cart.reduce((s, i) => s + (i.isReward ? i.qty : 0), 0);
  }

  function getCartTotalAmount() {
    return state.cart.reduce((s, i) => s + i.unitPrice * i.qty, 0);
  }

  function getEarliestSlot(needed = 1) {
    for (const s of state.timeSlots) {
      if (s.booked + needed <= state.store.slotCapacity) return s;
    }
    return state.timeSlots[state.timeSlots.length - 1] || { label: '12:10–12:20', short: '12:10', booked: 0 };
  }

  async function bindLineAccount(lineUserId = '', displayName = '') {
    const res = await fetch('/api/line/bind', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: state.customer.phone,
        lineUserId,
        displayName: displayName || state.customer.name
      })
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'LINE 綁定失敗');
      return false;
    }
    if (data.customer) {
      state.customer = { ...state.customer, ...data.customer };
    }
    if (state.lineOa.addFriendUrl) {
      window.open(state.lineOa.addFriendUrl, '_blank', 'noopener');
    }
    showToast(data.bonusGranted ? '💬 已開啟 LINE 出餐通知！首次綁定贈送 +1 點熟客章' : '💬 已開啟 LINE 官方帳號出餐通知');
    renderAll();
    return true;
  }

  function initLineLiffIfConfigured(liffId) {
    if (!liffId || window.__liffLoaded) return;
    window.__liffLoaded = true;
    const script = document.createElement('script');
    script.src = 'https://static.line-scdn.net/liff/edge/2/sdk.js';
    script.onload = async () => {
      try {
        await window.liff.init({ liffId });
        if (window.liff.isInClient() || window.liff.isLoggedIn()) {
          state.source = 'LINE官方帳號選單';
          localStorage.setItem(STORAGE_KEYS.source, state.source);
          const profile = await window.liff.getProfile();
          if (profile?.displayName && !localStorage.getItem(STORAGE_KEYS.name)) {
            state.customer.name = profile.displayName;
            localStorage.setItem(STORAGE_KEYS.name, profile.displayName);
          }
          if (profile?.userId && state.customer.phone.length >= 9 && !state.customer.lineBound) {
            await bindLineAccount(profile.userId, profile.displayName);
          }
          renderAll();
        }
      } catch (e) {
        console.warn('LIFF init skipped:', e);
      }
    };
    document.head.appendChild(script);
  }

  // ==================== API CALLS ====================
  async function loadBootstrap() {
    const urlParams = new URLSearchParams(window.location.search);
    const srcFromUrl = urlParams.get('src');
    if (srcFromUrl) {
      state.source = srcFromUrl;
      localStorage.setItem(STORAGE_KEYS.source, srcFromUrl);
    } else {
      state.source = localStorage.getItem(STORAGE_KEYS.source) || 'Google搜尋/地圖';
    }

    const phone = normalizePhone(state.customer.phone);
    const res = await fetch(`/api/bootstrap?phone=${encodeURIComponent(phone)}&src=${encodeURIComponent(state.source)}`);
    const data = await res.json();

    state.store = data.store;
    state.menu = data.menu;
    state.timeSlots = data.timeSlots;
    state.pollOptions = data.pollOptions;
    if (data.lineOa) {
      state.lineOa = data.lineOa;
      if (data.lineOa.liffId) initLineLiffIfConfigured(data.lineOa.liffId);
    }
    if (data.customer) {
      state.customer = {
        ...state.customer,
        ...data.customer
      };
    }

    // Handle redirect back from LINE Pay confirm or cancel
    const returnedOrderId = urlParams.get('orderId');
    const paidFlag = urlParams.get('paid');
    const linepayFlag = urlParams.get('linepay');

    if (returnedOrderId && paidFlag === '1') {
      localStorage.setItem(STORAGE_KEYS.activeOrder, returnedOrderId);
      window.history.replaceState({}, '', window.location.pathname);
      await fetchActiveOrder(returnedOrderId);
      state.activeView = 'tracking';
      showToast('✅ LINE Pay 付款完成！廚房已開始準備餐點');
    } else if (linepayFlag === 'cancel') {
      window.history.replaceState({}, '', window.location.pathname);
      showToast('已取消 LINE Pay 付款，您可重新選擇結帳方式');
    } else {
      const savedOrderId = localStorage.getItem(STORAGE_KEYS.activeOrder);
      if (savedOrderId) {
        await fetchActiveOrder(savedOrderId);
      }
    }

    renderAll();
  }

  async function fetchActiveOrder(orderId) {
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.order && data.order.status !== 'pending_payment') {
        state.activeOrder = data.order;
      }
      if (data.customer) {
        state.customer = { ...state.customer, ...data.customer };
      }
    } catch (_) {}
  }

  async function lookupCustomerByPhone(phoneRaw) {
    const clean = normalizePhone(phoneRaw);
    state.customer.phone = clean;
    if (clean.length < 9) return;
    localStorage.setItem(STORAGE_KEYS.phone, clean);
    try {
      const res = await fetch(`/api/customer?phone=${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (data.customer) {
        state.customer = {
          ...state.customer,
          points: data.customer.points || 0,
          otpVerified: Boolean(data.customer.otpVerified),
          votedPoll: Boolean(data.customer.votedPoll),
          lineBound: Boolean(data.customer.lineBound),
          lastOrder: data.customer.lastOrder || null,
          name: data.customer.name || state.customer.name
        };
        if (state.customer.name) {
          localStorage.setItem(STORAGE_KEYS.name, state.customer.name);
        }
      }
      renderAll();
    } catch (_) {}
  }

  // ==================== SSE LIVE STREAM ====================
  function connectSse() {
    const es = new EventSource('/api/events');
    es.onmessage = async (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'connected') return;

        if (
          msg.type === 'order_updated' &&
          msg.payload?.status === 'ready' &&
          msg.payload?.lineNotified &&
          state.activeOrder &&
          msg.payload.orderId === state.activeOrder.id
        ) {
          showLinePushBanner(msg.payload.orderId, msg.payload.customerName);
        }

        const phone = normalizePhone(state.customer.phone);
        const res = await fetch(`/api/bootstrap?phone=${encodeURIComponent(phone)}`);
        const data = await res.json();
        state.store = data.store;
        state.menu = data.menu;
        state.timeSlots = data.timeSlots;
        state.pollOptions = data.pollOptions;
        if (data.lineOa) state.lineOa = data.lineOa;
        if (data.customer) {
          state.customer = { ...state.customer, ...data.customer };
        }
        if (state.activeOrder) {
          await fetchActiveOrder(state.activeOrder.id);
        }
        renderAll();
      } catch (_) {}
    };
  }

  // ==================== RENDERING ====================
  function renderHeader() {
    document.getElementById('store-title').textContent = state.store.name;
    const earliest = getEarliestSlot(Math.max(1, getCartTotalBentos()));
    document.getElementById('header-earliest-time').textContent = `${earliest.short} 取餐`;

    const pts = state.customer.points || 0;
    const loyaltyBtn = document.getElementById('btn-open-loyalty');
    const loyaltyLbl = document.getElementById('header-loyalty-label');
    if (pts >= 10) {
      loyaltyBtn.classList.add('has-reward');
      loyaltyLbl.textContent = `🎁 可換免費排骨 (${pts}點)`;
    } else {
      loyaltyBtn.classList.remove('has-reward');
      loyaltyLbl.textContent = `🎁 集點 ${pts}/10`;
    }

    const vegNote = document.getElementById('daily-veg-note');
    if (state.store.dailySideDishes) {
      vegNote.textContent = `今日現炒配菜：${state.store.dailySideDishes}（每日更換，統一搭配出餐更迅速）`;
    }

    // Active Order Banner
    const banner = document.getElementById('active-order-banner');
    if (state.activeOrder && state.activeOrder.status !== 'completed') {
      banner.classList.remove('hidden');
      const statusMap = {
        received: '廚房已接單',
        packing: '正在裝盒中',
        ready: '餐點已備妥・請取餐'
      };
      document.getElementById('banner-order-title').textContent =
        `取餐單號 #${state.activeOrder.id}・${statusMap[state.activeOrder.status] || '處理中'}`;
      document.getElementById('banner-order-sub').textContent =
        `預計 ${state.activeOrder.slot} 取餐`;
      document.getElementById('btn-toggle-order-view').textContent =
        state.activeView === 'menu' ? '查看取餐單' : '返回看菜單';
    } else if (state.activeView === 'tracking' && state.activeOrder) {
      banner.classList.remove('hidden');
      document.getElementById('banner-order-title').textContent = `取餐單號 #${state.activeOrder.id}・已完成取餐`;
      document.getElementById('banner-order-sub').textContent = '感謝光臨日和木盒便當！';
      document.getElementById('btn-toggle-order-view').textContent = '返回看菜單';
    } else {
      banner.classList.add('hidden');
    }

    document.getElementById('section-menu-view').classList.toggle('hidden', state.activeView !== 'menu');
    document.getElementById('section-tracking-view').classList.toggle('hidden', state.activeView !== 'tracking');
  }

  function renderLoyaltyAndReorder() {
    const pts = state.customer.points || 0;
    const maxRewards = Math.floor(pts / 10);
    const canRedeem = maxRewards > getCartRewardCount();
    const filledCount = pts >= 10 ? 10 : (pts % 10);

    let dots = '';
    for (let i = 1; i <= 10; i++) {
      dots += `<span class="stamp-dot ${i <= filledCount ? 'filled' : ''}"></span>`;
    }

    const strip = document.getElementById('loyalty-strip');
    strip.innerHTML = `
      <div class="loyalty-info">
        <div class="loyalty-icon">${pts >= 10 ? '🎁' : `${pts}`}</div>
        <div>
          <div class="loyalty-title">熟客買 10 送 1・${state.customer.name || '貴賓'}</div>
          <div class="loyalty-sub">
            ${pts >= 10
              ? '已集滿 10 點！可免費兌換「招牌黃金滷排骨木盒」一份'
              : `已累積 ${pts} 點，再買 ${10 - filledCount} 個便當免費送黃金滷排骨木盒`}
          </div>
        </div>
      </div>
      ${canRedeem
        ? `<button type="button" class="btn-redeem" id="btn-strip-redeem">免費換排骨便當</button>`
        : `<div class="stamp-dots" title="已集 ${pts}/10 點">${dots}</div>`
      }
    `;

    const btnRedeem = document.getElementById('btn-strip-redeem');
    if (btnRedeem) {
      btnRedeem.onclick = redeemRewardPorkChop;
    }

    // Returning customer 1-tap reorder
    const reorderRow = document.getElementById('quick-reorder-row');
    const last = state.customer.lastOrder;
    const matchedItem = last ? state.menu.find(m => m.id === last.menuId && !m.soldOut) : null;
    if (matchedItem) {
      reorderRow.classList.remove('hidden');
      const detail = [last.rice, ...(last.flavors || [])].filter(Boolean).join('・');
      reorderRow.innerHTML = `
        <div class="reorder-text">上次點過：<strong>${matchedItem.name}</strong>（${detail}）</div>
        <button type="button" class="btn-soft-brand" id="btn-quick-reorder">+ 再訂一次</button>
      `;
      document.getElementById('btn-quick-reorder').onclick = () => {
        addItemToCart({
          menuId: matchedItem.id,
          name: matchedItem.name,
          rice: last.rice || '正常飯量',
          flavors: [...(last.flavors || [])],
          addons: [],
          unitPrice: matchedItem.price,
          qty: 1,
          isReward: false
        });
        showToast(`已加入購物袋：${matchedItem.name}`);
      };
    } else {
      reorderRow.classList.add('hidden');
    }
  }

  function renderCategories() {
    const nav = document.getElementById('category-tabs');
    nav.innerHTML = CATEGORIES.map(c => `
      <button type="button" class="cat-tab ${state.selectedCategory === c.id ? 'active' : ''}" data-cat="${c.id}">
        ${c.label}
      </button>
    `).join('');

    nav.querySelectorAll('.cat-tab').forEach(btn => {
      btn.onclick = () => {
        state.selectedCategory = btn.dataset.cat;
        renderCategories();
        renderMenuGrid();
      };
    });
  }

  function renderMenuGrid() {
    const q = state.searchQuery.trim().toLowerCase();
    const list = state.menu.filter(m => {
      const catOk =
        state.selectedCategory === 'all' ||
        (state.selectedCategory === 'popular' && m.popular) ||
        m.category === state.selectedCategory;
      const qOk =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.desc.toLowerCase().includes(q) ||
        (q.includes('百元') && m.price <= 100);
      return catOk && qOk;
    });

    const grid = document.getElementById('menu-grid');
    if (list.length === 0) {
      grid.innerHTML = `
        <div style="grid-column:1/-1;text-align:center;padding:36px 20px;background:var(--bg-surface);border-radius:var(--radius-lg);border:1px solid var(--border-soft);">
          <p style="font-weight:700;">找不到符合條件的餐點</p>
          <button type="button" id="btn-reset-filter" class="btn-soft-brand" style="margin-top:12px;">顯示全部餐點</button>
        </div>
      `;
      document.getElementById('btn-reset-filter').onclick = () => {
        state.selectedCategory = 'all';
        state.searchQuery = '';
        document.getElementById('search-input').value = '';
        renderCategories();
        renderMenuGrid();
      };
      return;
    }

    grid.innerHTML = list.map(m => {
      const inBagQty = state.cart
        .filter(c => c.menuId === m.id && !c.isReward)
        .reduce((s, c) => s + c.qty, 0);
      const isHighlight = m.id === state.store.freeRewardMenuId || m.badge.includes('No.1');

      return `
        <article class="dish-card ${m.soldOut ? 'sold-out' : ''}" data-dish="${m.id}">
          <div class="dish-thumb-wrap">
            <img src="${m.image}" alt="${m.name}" loading="lazy" />
          </div>
          <div class="dish-info">
            <div>
              <span class="dish-badge ${isHighlight && !m.soldOut ? 'highlight' : ''}">
                ${m.soldOut ? '今日已售完' : m.badge}
              </span>
              <h2 class="dish-title">${m.name}</h2>
              <p class="dish-desc">${m.desc}</p>
            </div>
            <div class="dish-footer">
              <div class="dish-price"><small>NT$</small>${m.price}</div>
              ${m.soldOut
                ? `<span class="soldout-label">明日請早</span>`
                : `<button type="button" class="btn-add-dish" data-open-dish="${m.id}">
                    ${inBagQty > 0 ? `已選 ${inBagQty}・再加` : '+ 選購'}
                  </button>`
              }
            </div>
          </div>
        </article>
      `;
    }).join('');

    grid.querySelectorAll('[data-open-dish]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        openCustomizeSheet(btn.dataset.openDish);
      };
    });

    grid.querySelectorAll('.dish-card:not(.sold-out)').forEach(card => {
      card.onclick = () => openCustomizeSheet(card.dataset.dish);
    });
  }

  function renderFloatingBag() {
    const wrap = document.getElementById('floating-cart-wrap');
    const count = getCartTotalBentos();
    if (count === 0 || state.activeView !== 'menu') {
      wrap.classList.add('hidden');
      return;
    }
    wrap.classList.remove('hidden');
    document.getElementById('cart-badge-count').textContent = count;
    document.getElementById('cart-total-text').textContent = `NT$ ${getCartTotalAmount()} ➔`;
  }

  // ==================== CUSTOMIZE BOTTOM SHEET ====================
  function openCustomizeSheet(menuId) {
    const dish = state.menu.find(m => m.id === menuId);
    if (!dish || dish.soldOut) return;

    state.customizing = {
      menuId: dish.id,
      name: dish.name,
      image: dish.image,
      desc: dish.desc,
      basePrice: dish.price,
      rice: '正常飯量',
      flavors: [],
      addons: [],
      qty: 1
    };
    renderCustomizeSheet();
    document.getElementById('modal-customize').classList.remove('hidden');
  }

  function closeCustomizeSheet() {
    state.customizing = null;
    document.getElementById('modal-customize').classList.add('hidden');
  }

  function renderCustomizeSheet() {
    const c = state.customizing;
    if (!c) return;
    const addonSum = ADDON_CHOICES.filter(a => c.addons.includes(a.name)).reduce((s, a) => s + a.price, 0);
    const total = (c.basePrice + addonSum) * c.qty;

    const panel = document.getElementById('customize-panel');
    panel.innerHTML = `
      <div class="sheet-header">
        <div style="display:flex;align-items:center;gap:12px;">
          <img src="${c.image}" alt="${c.name}" style="width:64px;height:64px;border-radius:12px;object-fit:cover;" />
          <div>
            <h3 style="font-size:1.1rem;font-weight:700;">${c.name}</h3>
            <p style="font-size:0.8rem;color:var(--text-secondary);margin-top:2px;">單手點選即可，每日搭配四樣現炒配菜</p>
          </div>
        </div>
        <button type="button" class="btn-close-circle" id="btn-close-cust">✕</button>
      </div>

      <div class="option-section">
        <div class="option-label">選擇飯量 <span>必選</span></div>
        <div class="choice-grid">
          ${RICE_CHOICES.map(r => `
            <button type="button" class="choice-btn ${c.rice === r.id ? 'active' : ''}" data-rice="${r.id}">
              ${r.label}
              <span class="choice-sub">${r.sub}</span>
            </button>
          `).join('')}
        </div>
      </div>

      <div class="option-section">
        <div class="option-label">口味微調 <span>可複選・不選即正常</span></div>
        <div class="choice-grid">
          ${FLAVOR_CHOICES.map(f => `
            <button type="button" class="choice-btn ${c.flavors.includes(f) ? 'active' : ''}" data-flavor="${f}">
              ${c.flavors.includes(f) ? '✓ ' : ''}${f}
            </button>
          `).join('')}
        </div>
      </div>

      <div class="option-section">
        <div class="option-label">順手單點加購 <span>選填</span></div>
        <div class="choice-grid">
          ${ADDON_CHOICES.map(a => `
            <button type="button" class="choice-btn ${c.addons.includes(a.name) ? 'active' : ''}" data-addon="${a.name}">
              ${a.name}
              <span class="choice-sub">+NT$ ${a.price}</span>
            </button>
          `).join('')}
        </div>
      </div>

      <div class="sheet-cta-row">
        <div class="qty-stepper">
          <button type="button" id="btn-cust-minus">−</button>
          <span style="min-width:22px;text-align:center;font-weight:800;">${c.qty}</span>
          <button type="button" id="btn-cust-plus">+</button>
        </div>
        <button type="button" class="btn-primary-full" id="btn-cust-submit">
          加入購物袋・NT$ ${total}
        </button>
      </div>
    `;

    document.getElementById('btn-close-cust').onclick = closeCustomizeSheet;
    panel.querySelectorAll('[data-rice]').forEach(b => {
      b.onclick = () => { c.rice = b.dataset.rice; renderCustomizeSheet(); };
    });
    panel.querySelectorAll('[data-flavor]').forEach(b => {
      b.onclick = () => {
        const f = b.dataset.flavor;
        const i = c.flavors.indexOf(f);
        if (i >= 0) c.flavors.splice(i, 1);
        else c.flavors.push(f);
        renderCustomizeSheet();
      };
    });
    panel.querySelectorAll('[data-addon]').forEach(b => {
      b.onclick = () => {
        const a = b.dataset.addon;
        const i = c.addons.indexOf(a);
        if (i >= 0) c.addons.splice(i, 1);
        else c.addons.push(a);
        renderCustomizeSheet();
      };
    });
    document.getElementById('btn-cust-minus').onclick = () => {
      c.qty = Math.max(1, c.qty - 1);
      renderCustomizeSheet();
    };
    document.getElementById('btn-cust-plus').onclick = () => {
      c.qty = Math.min(15, c.qty + 1);
      renderCustomizeSheet();
    };
    document.getElementById('btn-cust-submit').onclick = () => {
      addItemToCart({
        menuId: c.menuId,
        name: c.name,
        rice: c.rice,
        flavors: [...c.flavors],
        addons: [...c.addons],
        unitPrice: c.basePrice + addonSum,
        qty: c.qty,
        isReward: false
      });
      closeCustomizeSheet();
      showToast(`已加入購物袋：${c.name}`);
    };
  }

  function addItemToCart(item) {
    state.cart.push({
      cartId: 'c-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      ...item
    });
    renderAll();
  }

  function redeemRewardPorkChop() {
    const rewardDish = state.menu.find(m => m.id === state.store.freeRewardMenuId);
    if (!rewardDish || rewardDish.soldOut) {
      showToast('抱歉，黃金滷排骨今日已售完，請下次兌換！');
      return;
    }
    const maxRedeem = Math.floor((state.customer.points || 0) / 10);
    if (getCartRewardCount() >= maxRedeem) {
      showToast('免費兌換的排骨木盒已在購物袋內囉');
      return;
    }
    addItemToCart({
      menuId: rewardDish.id,
      name: `${rewardDish.name}（10點免費換）`,
      rice: '正常飯量',
      flavors: [],
      addons: [],
      unitPrice: 0,
      qty: 1,
      isReward: true
    });
    showToast('🎁 已將 0 元「招牌黃金滷排骨木盒」放入購物袋！');
  }

  // ==================== CHECKOUT & LINE PAY SHEET ====================
  function openCheckoutSheet() {
    if (state.cart.length === 0) return;
    const needed = getCartTotalBentos();
    const earliest = getEarliestSlot(needed);
    state.checkout.slot = earliest.label;

    if (needed >= 3 || getCartTotalAmount() >= 350) {
      state.checkout.payMethod = 'linepay';
    }
    renderCheckoutSheet();
    document.getElementById('modal-checkout').classList.remove('hidden');
  }

  function closeCheckoutSheet() {
    document.getElementById('modal-checkout').classList.add('hidden');
  }

  function renderCheckoutSheet() {
    const totalBentos = getCartTotalBentos();
    const paidBentos = getCartPaidBentos();
    const totalAmount = getCartTotalAmount();
    const forceLinePay = totalBentos >= 3 || totalAmount >= 350;
    const isLinePay = state.checkout.payMethod === 'linepay';
    const pts = state.customer.points || 0;
    const canRedeemInBag = Math.floor(pts / 10) > getCartRewardCount();

    const panel = document.getElementById('checkout-panel');
    panel.innerHTML = `
      <div class="sheet-header">
        <div>
          <h3 style="font-size:1.15rem;font-weight:700;">確認餐點與結帳</h3>
          <p style="font-size:0.8rem;color:var(--text-secondary);margin-top:2px;">預訂完成免排隊，到店報單號直接取餐</p>
        </div>
        <button type="button" class="btn-close-circle" id="btn-close-checkout">✕</button>
      </div>

      <!-- Bag Items -->
      <div style="display:flex;flex-direction:column;gap:8px;max-height:190px;overflow-y:auto;">
        ${state.cart.map(it => {
          const specs = [it.rice, ...it.flavors, ...it.addons.map(a => '+' + a)].join(' · ');
          return `
            <div style="padding:11px 13px;border-radius:var(--radius-md);background:var(--bg-subtle);display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <div style="min-width:0;">
                <div style="font-size:0.9rem;font-weight:700;">${it.name} × ${it.qty}</div>
                <div style="font-size:0.76rem;color:var(--text-secondary);">${specs}</div>
              </div>
              <div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">
                <span style="font-weight:800;font-size:0.9rem;">NT$ ${it.unitPrice * it.qty}</span>
                <button type="button" data-del-cart="${it.cartId}" style="font-size:0.78rem;color:var(--danger);font-weight:700;padding:4px 6px;">移除</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      ${canRedeemInBag ? `
        <div style="margin-top:10px;padding:10px 13px;border-radius:var(--radius-md);background:var(--brand-soft);display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <span style="font-size:0.82rem;font-weight:700;color:var(--brand);">🎁 您有 ${pts} 點，可免費加換排骨便當</span>
          <button type="button" id="btn-bag-redeem" class="btn-redeem" style="padding:5px 11px;font-size:0.78rem;">+ 0元兌換</button>
        </div>
      ` : ''}

      <!-- Customer Info -->
      <div class="option-section">
        <div class="option-label">1. 取餐稱呼與手機 <span>自動綁定熟客集點</span></div>
        <div class="field-row">
          <input id="chk-name" class="input-clean" type="text" placeholder="稱呼 (如 陳同學)" value="${state.customer.name || ''}" />
          <input id="chk-phone" class="input-clean" type="tel" placeholder="手機號碼 (如 0912558829)" value="${state.customer.phone || ''}" />
        </div>
      </div>

      <!-- Pickup Slot -->
      <div class="option-section">
        <div class="option-label">2. 選擇取餐時段 <span>每10分鐘自動控單不排隊</span></div>
        <div class="choice-grid two-col">
          ${state.timeSlots.slice(0, 4).map(s => {
            const remain = state.store.slotCapacity - s.booked;
            const fits = remain >= totalBentos;
            return `
              <button type="button" class="choice-btn ${state.checkout.slot === s.label ? 'active' : ''}" ${!fits ? 'disabled' : ''} data-slot="${s.label}">
                ${s.label}
                <span class="choice-sub">${!fits ? '此時段已滿' : `可接 ${remain} 份`}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <!-- Payment Method -->
      <div class="option-section">
        <div class="option-label">3. 選擇付款方式 <span>${paidBentos > 0 ? `完成可得 +${paidBentos} 點` : '點數兌換單'}</span></div>
        ${forceLinePay ? `
          <div class="notice-banner">
            單筆滿 3 個便當（或滿 NT$ 350）僅開放 LINE Pay 線上付款，確保廚房新鮮現做不浪費。
          </div>
        ` : ''}

        ${totalAmount === 0 ? `
          <div style="padding:12px 14px;border-radius:var(--radius-md);background:var(--linepay-soft);color:var(--success);font-size:0.86rem;font-weight:700;">
            ✨ 本單為 10 點免費兌換（應付 NT$ 0），直接送出即可安排製作！
          </div>
        ` : `
          <div class="choice-grid two-col">
            <button type="button" id="pay-opt-linepay" class="pay-method-card ${isLinePay ? 'active-linepay' : ''}">
              <div style="font-weight:800;font-size:0.92rem;color:#059642;">LINE Pay 付款</div>
              <div style="font-size:0.76rem;color:var(--text-secondary);margin-top:3px;">免驗證秒接單・快取免找零</div>
            </button>
            <button type="button" id="pay-opt-cash" class="pay-method-card ${!isLinePay ? 'active-cash' : ''}" ${forceLinePay ? 'disabled style="opacity:0.42;cursor:not-allowed;"' : ''}>
              <div style="font-weight:700;font-size:0.92rem;">到店取餐付款</div>
              <div style="font-size:0.76rem;color:var(--text-secondary);margin-top:3px;">
                ${state.customer.otpVerified ? '手機已驗證・取餐核銷入點' : '首次須驗證手機號碼'}
              </div>
            </button>
          </div>
        `}

        ${!isLinePay && totalAmount > 0 && !state.customer.otpVerified ? `
          <div style="margin-top:10px;padding:12px 14px;border-radius:var(--radius-md);background:var(--bg-subtle);display:flex;flex-direction:column;gap:8px;">
            <div style="font-size:0.8rem;font-weight:600;">📱 新客首次到店付款簡訊驗證（驗過一次永久記住）</div>
            <div style="display:flex;gap:8px;">
              <input id="otp-code-input" class="input-clean" style="flex:1;padding:8px 12px;" type="text" placeholder="驗證碼 (測試碼 8888)" value="${state.checkout.otpCode}" />
              <button type="button" id="btn-send-otp" class="btn-soft-brand">${state.checkout.otpSent ? '重發驗證碼' : '取得驗證碼'}</button>
              <button type="button" id="btn-verify-otp" class="btn-redeem">確認</button>
            </div>
          </div>
        ` : ''}
      </div>

      <!-- Submit CTA -->
      <div style="margin-top:22px;padding-top:16px;border-top:1px solid var(--border-soft);">
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:12px;">
          <span style="font-size:0.86rem;color:var(--text-secondary);">共 ${totalBentos} 份餐點</span>
          <span style="font-size:1.25rem;font-weight:800;">應付 NT$ ${totalAmount}</span>
        </div>
        ${totalAmount > 0 && isLinePay ? `
          <button type="button" id="btn-submit-order" class="btn-linepay-full" ${state.checkout.submitting ? 'disabled' : ''}>
            ${state.checkout.submitting ? '正在前往 LINE Pay...' : `使用 LINE Pay 付款・NT$ ${totalAmount}`}
          </button>
        ` : `
          <button type="button" id="btn-submit-order" class="btn-primary-full" ${state.checkout.submitting ? 'disabled' : ''}>
            ${state.checkout.submitting ? '送出訂單中...' : `確認預訂・NT$ ${totalAmount}`}
          </button>
        `}
      </div>
    `;

    document.getElementById('btn-close-checkout').onclick = closeCheckoutSheet;

    panel.querySelectorAll('[data-del-cart]').forEach(btn => {
      btn.onclick = () => {
        state.cart = state.cart.filter(i => i.cartId !== btn.dataset.delCart);
        if (state.cart.length === 0) closeCheckoutSheet();
        else renderCheckoutSheet();
        renderAll();
      };
    });

    const bagRedeemBtn = document.getElementById('btn-bag-redeem');
    if (bagRedeemBtn) {
      bagRedeemBtn.onclick = () => {
        redeemRewardPorkChop();
        renderCheckoutSheet();
      };
    }

    const nameInput = document.getElementById('chk-name');
    const phoneInput = document.getElementById('chk-phone');
    nameInput.oninput = () => {
      state.customer.name = nameInput.value;
      localStorage.setItem(STORAGE_KEYS.name, nameInput.value);
    };
    phoneInput.onchange = async () => {
      await lookupCustomerByPhone(phoneInput.value);
      renderCheckoutSheet();
    };

    panel.querySelectorAll('[data-slot]').forEach(b => {
      b.onclick = () => {
        state.checkout.slot = b.dataset.slot;
        renderCheckoutSheet();
      };
    });

    const btnLp = document.getElementById('pay-opt-linepay');
    const btnCash = document.getElementById('pay-opt-cash');
    if (btnLp) btnLp.onclick = () => { state.checkout.payMethod = 'linepay'; renderCheckoutSheet(); };
    if (btnCash) btnCash.onclick = () => {
      if (forceLinePay) return;
      state.checkout.payMethod = 'cash';
      renderCheckoutSheet();
    };

    const btnSendOtp = document.getElementById('btn-send-otp');
    if (btnSendOtp) {
      btnSendOtp.onclick = async () => {
        const phone = normalizePhone(phoneInput.value);
        const res = await fetch('/api/otp/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone })
        });
        const data = await res.json();
        if (!res.ok) return showToast(data.error || '發送失敗');
        state.checkout.otpSent = true;
        state.checkout.otpCode = data.demoCode || '8888';
        showToast(data.message);
        renderCheckoutSheet();
      };
    }

    const btnVerifyOtp = document.getElementById('btn-verify-otp');
    if (btnVerifyOtp) {
      btnVerifyOtp.onclick = async () => {
        const codeEl = document.getElementById('otp-code-input');
        const code = codeEl ? codeEl.value : state.checkout.otpCode;
        const res = await fetch('/api/otp/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: phoneInput.value,
            name: nameInput.value,
            code
          })
        });
        const data = await res.json();
        if (!res.ok) return showToast(data.error || '驗證失敗');
        state.customer.otpVerified = true;
        showToast('✅ 手機號碼驗證成功！');
        renderCheckoutSheet();
      };
    }

    document.getElementById('btn-submit-order').onclick = submitOrderNow;
  }

  async function submitOrderNow() {
    const nameEl = document.getElementById('chk-name');
    const phoneEl = document.getElementById('chk-phone');
    if (nameEl) state.customer.name = nameEl.value.trim();
    if (phoneEl) state.customer.phone = normalizePhone(phoneEl.value);

    if (state.customer.phone.length < 9) {
      showToast('請輸入正確的 10 碼手機號碼');
      return;
    }

    localStorage.setItem(STORAGE_KEYS.name, state.customer.name || '貴賓');
    localStorage.setItem(STORAGE_KEYS.phone, state.customer.phone);

    state.checkout.submitting = true;
    renderCheckoutSheet();

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: state.customer.name || '貴賓',
          phone: state.customer.phone,
          slot: state.checkout.slot,
          payMethod: state.checkout.payMethod,
          source: state.source,
          items: state.cart
        })
      });
      const data = await res.json();
      state.checkout.submitting = false;

      if (!res.ok) {
        renderCheckoutSheet();
        return showToast(data.error || '下單失敗，請檢查欄位');
      }

      // Redirect to LINE Pay authorization if paymentRequired
      if (data.paymentRequired && data.paymentUrl) {
        state.cart = [];
        window.location.href = data.paymentUrl;
        return;
      }

      // Otherwise order is immediately placed (Cash or 0-TWD reward)
      state.cart = [];
      state.activeOrder = data.order;
      if (data.customer) state.customer = { ...state.customer, ...data.customer };
      localStorage.setItem(STORAGE_KEYS.activeOrder, data.order.id);
      closeCheckoutSheet();
      state.activeView = 'tracking';
      showToast(`🎉 預訂成功！取餐單號 #${data.order.id}`);
      renderAll();
    } catch (err) {
      state.checkout.submitting = false;
      renderCheckoutSheet();
      showToast('網路連線異常，請稍後再試');
    }
  }

  // ==================== TRACKING & POLL VIEW ====================
  function renderTrackingView() {
    const wrap = document.getElementById('section-tracking-view');
    const o = state.activeOrder;
    if (!o) {
      wrap.innerHTML = '';
      return;
    }

    const steps = [
      { key: 'received', label: '已接單' },
      { key: 'packing', label: '裝盒中' },
      { key: 'ready', label: '可取餐' },
      { key: 'completed', label: '已完成' }
    ];
    const curIdx = steps.findIndex(s => s.key === o.status);
    const isPaid = o.paymentStatus === 'paid';

    wrap.innerHTML = `
      <div class="pass-card">
        <div class="pass-top">
          <div>
            <div style="font-size:0.8rem;font-weight:700;color:var(--brand);">線上快取憑證（報單號或手機末三碼 ${o.phoneTail}）</div>
            <div class="pass-number">#${o.id}</div>
            <div style="font-size:0.9rem;color:var(--text-secondary);margin-top:4px;">預計 <strong>${o.slot}</strong> 取餐 · ${o.customerName}</div>
          </div>
          <span class="pay-tag ${isPaid ? 'paid' : 'unpaid'}">${o.payLabel}</span>
        </div>

        <div class="stepper">
          ${steps.map((st, idx) => {
            const cls = idx < curIdx ? 'done' : idx === curIdx ? 'current' : '';
            return `<div class="step-item ${cls}">${idx < curIdx ? '✓ ' : ''}${st.label}</div>`;
          }).join('')}
        </div>

        <div class="pass-items">
          ${o.items.map(it => {
            const detail = [it.rice, ...(it.flavors || []), ...(it.addons || []).map(a => '+' + a)].join(' · ');
            return `<div><strong>${it.name} × ${it.qty}</strong>（${detail}）</div>`;
          }).join('')}
          <div style="margin-top:8px;display:flex;justify-content:space-between;align-items:center;color:var(--text-main);font-weight:700;">
            <span>${o.pointsCredited ? `🎁 已入帳熟客點數 +${o.earnedPoints} 點` : `⏳ 取餐收款後將入帳 +${o.earnedPoints} 點`}</span>
            <span>總計 NT$ ${o.total}</span>
          </div>

          <div style="margin-top:12px;">
            ${state.customer.lineBound
              ? `<div style="padding:10px 14px;border-radius:var(--radius-md);background:var(--linepay-soft);color:var(--success);font-size:0.84rem;font-weight:700;text-align:center;">
                  💬 已開啟 LINE 官方帳號通知・餐點備妥時自動推播提醒
                </div>`
              : `<button type="button" id="btn-bind-line-pass" class="btn-linepay-full" style="padding:12px 16px;font-size:0.88rem;">
                  💬 綁定 LINE 接收餐點完成通知（首次送 +1 點）
                </button>`
            }
          </div>
        </div>
      </div>

      <!-- Alley Photo Guide Card -->
      <div class="info-card">
        <h3 style="font-size:1.02rem;font-weight:700;">📍 巷口怎麼走進來？</h3>
        <p style="font-size:0.84rem;color:var(--text-secondary);margin-top:2px;">認明復興南路轉角 7-ELEVEN 旁巷子轉入，右手邊暖光木盒店面即達</p>
        <img src="./images/alley_guide.jpg" alt="巷口轉角指引實景照" class="alley-photo" />
      </div>

      <!-- Side Dish Wish Micro-Survey -->
      <div class="info-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <h3 style="font-size:1.02rem;font-weight:700;">🗳️ 明日配菜許願池</h3>
          ${!state.customer.votedPoll ? `<span class="dish-badge highlight" style="margin:0;">首次投票送 +1 點</span>` : ''}
        </div>
        <p style="font-size:0.84rem;color:var(--text-secondary);margin-top:3px;">
          我們每天更換新鮮現炒配菜！點選 1～3 樣你最喜歡的家常菜色：
        </p>

        <div class="poll-grid">
          ${state.pollOptions.map(opt => {
            const active = state.selectedPollIds.includes(opt.id);
            return `
              <button type="button" class="poll-chip ${active ? 'selected' : ''}" data-poll="${opt.id}" ${state.customer.votedPoll ? 'disabled' : ''}>
                ${active ? '✓ ' : ''}${opt.name} <span style="opacity:0.65;font-size:0.76rem;">(${opt.votes})</span>
              </button>
            `;
          }).join('')}
        </div>

        ${state.customer.votedPoll
          ? `<div style="font-size:0.84rem;font-weight:600;color:var(--success);">✓ 感謝分享喜好！主廚會依大家票選準備明日配菜。</div>`
          : `<button type="button" id="btn-submit-poll" class="btn-primary-full">送出配菜許願</button>`
        }
      </div>

      <button type="button" id="btn-back-to-menu" class="pill-action" style="justify-content:center;padding:13px;">
        ← 返回菜單繼續逛逛
      </button>
    `;

    wrap.querySelectorAll('[data-poll]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.poll;
        const i = state.selectedPollIds.indexOf(id);
        if (i >= 0) state.selectedPollIds.splice(i, 1);
        else {
          if (state.selectedPollIds.length >= 3) return showToast('最多選 3 樣配菜喔');
          state.selectedPollIds.push(id);
        }
        renderTrackingView();
      };
    });

    const submitPollBtn = document.getElementById('btn-submit-poll');
    if (submitPollBtn) {
      submitPollBtn.onclick = async () => {
        if (state.selectedPollIds.length === 0) return showToast('請先點選至少 1 樣配菜');
        const res = await fetch('/api/poll/vote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: state.customer.phone,
            name: state.customer.name,
            choices: state.selectedPollIds
          })
        });
        const data = await res.json();
        if (!res.ok) return showToast(data.error || '投票失敗');
        state.pollOptions = data.pollOptions;
        if (data.customer) state.customer = { ...state.customer, ...data.customer };
        showToast(data.bonusGranted ? '🎉 感謝首次投票！已贈送 +1 點熟客章' : '🗳️ 已收到您的配菜許願！');
        renderAll();
      };
    }

    const bindLineBtn = document.getElementById('btn-bind-line-pass');
    if (bindLineBtn) {
      bindLineBtn.onclick = () => bindLineAccount('', state.customer.name);
    }

    document.getElementById('btn-back-to-menu').onclick = () => {
      state.activeView = 'menu';
      renderAll();
    };
  }

  // ==================== LOYALTY MODAL ====================
  function openLoyaltyModal() {
    const pts = state.customer.points || 0;
    const panel = document.getElementById('loyalty-panel');
    panel.innerHTML = `
      <div class="sheet-header">
        <div>
          <h3 style="font-size:1.15rem;font-weight:700;">🎁 熟客買 10 送 1 集點卡</h3>
          <p style="font-size:0.82rem;color:var(--text-secondary);margin-top:2px;">免下載 App・輸入手機號碼自動累計便當數</p>
        </div>
        <button type="button" class="btn-close-circle" id="btn-close-loyalty">✕</button>
      </div>

      <div style="padding:18px;border-radius:var(--radius-lg);background:var(--bg-subtle);text-align:center;">
        <div style="font-size:0.84rem;color:var(--text-secondary);">目前累積點數</div>
        <div style="font-size:2.2rem;font-weight:800;color:var(--brand);line-height:1.2;margin-top:4px;">${pts} <span style="font-size:1rem;color:var(--text-secondary);">/ 10 點</span></div>
        <div style="font-size:0.82rem;color:var(--text-main);margin-top:6px;">
          每購買 1 個便當累積 1 點，集滿 10 點免費送「招牌黃金滷排骨木盒」1 份！
        </div>
      </div>

      <div class="option-section">
        <div class="option-label">查詢／切換手機門號</div>
        <div style="display:flex;gap:8px;">
          <input id="loyalty-phone-input" class="input-clean" type="tel" value="${state.customer.phone || ''}" placeholder="輸入手機號碼查詢點數" />
          <button type="button" id="btn-lookup-phone" class="btn-redeem" style="flex-shrink:0;padding:0 18px;border-radius:var(--radius-md);">查詢</button>
        </div>
      </div>

      <div class="option-section">
        <div class="option-label">快速體驗測試身分 <span>方便預覽不同集點狀態</span></div>
        <div class="choice-grid">
          <button type="button" class="choice-btn" data-demo-phone="0912558829" data-demo-name="陳同學">
            大學生熟客
            <span class="choice-sub">已集 8/10 點</span>
          </button>
          <button type="button" class="choice-btn" data-demo-phone="0933701520" data-demo-name="林小姐">
            集滿10點VIP
            <span class="choice-sub">可免費換排骨</span>
          </button>
          <button type="button" class="choice-btn" data-demo-phone="0928168392" data-demo-name="王先生">
            巷口過路新客
            <span class="choice-sub">0 點・首次驗證</span>
          </button>
        </div>
      </div>
    `;

    document.getElementById('modal-loyalty').classList.remove('hidden');
    document.getElementById('btn-close-loyalty').onclick = () => {
      document.getElementById('modal-loyalty').classList.add('hidden');
    };
    document.getElementById('btn-lookup-phone').onclick = async () => {
      const val = document.getElementById('loyalty-phone-input').value;
      await lookupCustomerByPhone(val);
      document.getElementById('modal-loyalty').classList.add('hidden');
      showToast(`已載入門號點數：目前 ${state.customer.points} 點`);
    };
    panel.querySelectorAll('[data-demo-phone]').forEach(btn => {
      btn.onclick = async () => {
        state.customer.name = btn.dataset.demoName;
        localStorage.setItem(STORAGE_KEYS.name, state.customer.name);
        state.cart = [];
        await lookupCustomerByPhone(btn.dataset.demoPhone);
        document.getElementById('modal-loyalty').classList.add('hidden');
        showToast(`已切換為：${state.customer.name}（${state.customer.points}/10 點）`);
      };
    });
  }

  function renderAll() {
    renderHeader();
    renderLoyaltyAndReorder();
    renderCategories();
    renderMenuGrid();
    renderFloatingBag();
    renderTrackingView();
  }

  // ==================== GLOBAL EVENT BINDINGS ====================
  function bindStaticEvents() {
    document.getElementById('btn-open-alley').onclick = () => {
      document.getElementById('modal-alley').classList.remove('hidden');
    };
    document.getElementById('btn-close-alley').onclick = () => {
      document.getElementById('modal-alley').classList.add('hidden');
    };
    document.getElementById('btn-confirm-alley').onclick = () => {
      document.getElementById('modal-alley').classList.add('hidden');
    };

    document.getElementById('btn-open-loyalty').onclick = openLoyaltyModal;
    document.getElementById('btn-open-checkout').onclick = openCheckoutSheet;

    document.getElementById('btn-toggle-order-view').onclick = () => {
      state.activeView = state.activeView === 'menu' ? 'tracking' : 'menu';
      renderAll();
    };

    const searchBtn = document.getElementById('btn-search-toggle');
    const searchWrap = document.getElementById('search-box-wrap');
    const searchInput = document.getElementById('search-input');
    const searchClear = document.getElementById('btn-search-clear');

    searchBtn.onclick = () => {
      state.searchOpen = !state.searchOpen;
      searchBtn.classList.toggle('active', state.searchOpen);
      searchWrap.classList.toggle('hidden', !state.searchOpen);
      if (state.searchOpen) searchInput.focus();
    };

    searchInput.oninput = () => {
      state.searchQuery = searchInput.value;
      searchClear.classList.toggle('hidden', !state.searchQuery);
      renderMenuGrid();
    };

    searchClear.onclick = () => {
      state.searchQuery = '';
      searchInput.value = '';
      searchClear.classList.add('hidden');
      renderMenuGrid();
    };

    // Close modals when clicking backdrop
    ['modal-customize', 'modal-checkout', 'modal-alley', 'modal-loyalty'].forEach(id => {
      const el = document.getElementById(id);
      el.addEventListener('click', (e) => {
        if (e.target === el) el.classList.add('hidden');
      });
    });
  }

  bindStaticEvents();
  loadBootstrap();
  connectSse();
})();
