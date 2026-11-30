/**
 * Hybrid Cloud / Static Mode Adapter (GitHub Pages + Node.js Seamless Dual-Mode)
 * When hosted on GitHub Pages (or static hosting without Node backend), intercepts /api/*
 * and EventSource('/api/events') using persistent localStorage + BroadcastChannel sync
 * so Customer Ordering & Store Kitchen KDS work 100% live across browser tabs!
 */
(() => {
  const DB_KEY = 'hiyori_shared_db_v2';
  const CHANNEL_NAME = 'hiyori_realtime_bus_v2';
  const isStaticHost =
    window.location.hostname.endsWith('github.io') ||
    window.location.protocol === 'file:';

  const bus = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;
  const localSseListeners = new Set();

  function emitLocalSse(type, payload = {}) {
    const packet = { type, payload, ts: Date.now() };
    const evObj = { data: JSON.stringify(packet) };
    localSseListeners.forEach(fn => {
      try { fn(evObj); } catch (_) {}
    });
    if (bus) {
      try { bus.postMessage(packet); } catch (_) {}
    }
  }

  if (bus) {
    bus.onmessage = (e) => {
      const evObj = { data: JSON.stringify(e.data) };
      localSseListeners.forEach(fn => {
        try { fn(evObj); } catch (_) {}
      });
    };
  }

  window.addEventListener('storage', (e) => {
    if (e.key === DB_KEY) {
      const evObj = { data: JSON.stringify({ type: 'storage_sync', ts: Date.now() }) };
      localSseListeners.forEach(fn => {
        try { fn(evObj); } catch (_) {}
      });
    }
  });

  function createSeedDb() {
    return {
      storeId: 'hiyori-alley-01',
      store: {
        name: '日和木盒便當',
        subtitle: '復興南路巷內 30m・現做溫潤木片便當',
        dailySideDishes: '蒜炒脆高麗菜、番茄滑蛋、清炒時蔬、香滷豆干',
        slotCapacity: 10,
        freeRewardMenuId: 'pork-chop',
        freeRewardName: '招牌黃金滷排骨便當',
        alleyHint: '看到復興南路轉角 7-ELEVEN 旁小巷轉入，步行 30 公尺右手邊木質暖光店面即達。'
      },
      menu: [
        {
          id: 'crispy-chicken',
          name: '脆皮椒鹽大雞腿木盒',
          price: 130,
          category: 'fried',
          popular: true,
          badge: '人氣 No.1',
          soldOut: false,
          image: './images/chicken_leg.jpg',
          desc: '現炸薄脆金黃外皮鎖住鮮嫩肉汁，附椒鹽與每日四樣現炒時蔬'
        },
        {
          id: 'pork-chop',
          name: '招牌黃金滷排骨木盒',
          price: 110,
          category: 'braised',
          popular: true,
          badge: '集滿10點免費換',
          soldOut: false,
          image: './images/pork_chop.jpg',
          desc: '厚切帶骨里肌先炸後滷、蔥花提香，鹹甜入味的鎮店經典'
        },
        {
          id: 'braised-pork',
          name: '古早味秘製控肉木盒',
          price: 115,
          category: 'braised',
          popular: true,
          badge: '人氣推薦',
          soldOut: false,
          image: './images/pork_belly.jpg',
          desc: '慢火細燉琥珀色三層五花肉配入味筍絲，入口即化不膩口'
        },
        {
          id: 'grilled-mackerel',
          name: '挪威鹽烤鯖魚木盒',
          price: 125,
          category: 'healthy',
          popular: false,
          badge: '清爽少油',
          soldOut: false,
          image: './images/grilled_mackerel.jpg',
          desc: '慢火乾煎逼出魚皮迷人香氣，附新鮮黃檸檬角清爽解膩'
        },
        {
          id: 'sousvide-chicken',
          name: '舒肥香草嫩雞胸木盒',
          price: 120,
          category: 'healthy',
          popular: false,
          badge: '高蛋白輕食',
          soldOut: false,
          image: './images/chicken_breast.jpg',
          desc: '迷迭香低溫舒肥雞胸搭配烤紫薯與青花菜，低脂飽足首選'
        },
        {
          id: 'braised-thigh',
          name: '醬燒去骨雞腿排木盒',
          price: 100,
          category: 'braised',
          popular: false,
          badge: '百元超值',
          soldOut: false,
          image: './images/braised_thigh.jpg',
          desc: '陳年老滷慢燒去骨嫩雞腿排撒白芝麻，附近學生與住家最愛'
        }
      ],
      timeSlots: [
        { id: 's1', label: '12:00–12:10', short: '12:00', booked: 10 },
        { id: 's2', label: '12:10–12:20', short: '12:10', booked: 5 },
        { id: 's3', label: '12:20–12:30', short: '12:20', booked: 2 },
        { id: 's4', label: '12:30–12:40', short: '12:30', booked: 0 },
        { id: 's5', label: '12:40–12:50', short: '12:40', booked: 0 }
      ],
      customers: {
        '0912558829': {
          phone: '0912558829',
          name: '陳同學',
          points: 8,
          otpVerified: true,
          votedPoll: false,
          lineBound: false,
          lineUserId: '',
          lastOrder: {
            menuId: 'crispy-chicken',
            name: '脆皮椒鹽大雞腿木盒',
            rice: '免費加飯',
            flavors: ['加辣菜脯'],
            addons: []
          }
        },
        '0933701520': {
          phone: '0933701520',
          name: '林小姐',
          points: 10,
          otpVerified: true,
          votedPoll: false,
          lineBound: true,
          lineUserId: 'SIM-VIP-LIN',
          lastOrder: {
            menuId: 'grilled-mackerel',
            name: '挪威鹽烤鯖魚木盒',
            rice: '飯少',
            flavors: ['不要滷汁'],
            addons: []
          }
        }
      },
      pollOptions: [
        { id: 'tomato-egg', name: '番茄滑蛋', votes: 46 },
        { id: 'garlic-cabbage', name: '蒜炒脆高麗菜', votes: 41 },
        { id: 'mapo-tofu', name: '家常麻婆豆腐', votes: 32 },
        { id: 'braised-cabbage', name: '開陽滷白菜', votes: 25 },
        { id: 'vermicelli', name: '螞蟻上樹冬粉', votes: 21 },
        { id: 'salted-egg-melon', name: '金沙鹹蛋苦瓜', votes: 16 }
      ],
      sourceStats: {
        'LINE官方帳號選單': 31,
        'Google搜尋/地圖': 24,
        '巷口立牌掃碼': 17
      },
      lineOaStatus: { liffId: '', addFriendUrl: '', pushConfigured: false },
      linePayStatus: { configured: false, env: 'sandbox', channelIdMasked: '' },
      orderSeq: 20,
      orders: [
        {
          id: 'A19',
          createdAt: new Date().toISOString(),
          slot: '12:10–12:20',
          customerName: '張先生',
          phone: '0922418409',
          phoneTail: '409',
          source: '巷口立牌掃碼',
          payMethod: 'cash',
          payLabel: '到店付款',
          paymentStatus: 'unpaid_pickup',
          lineNotified: false,
          total: 230,
          earnedPoints: 2,
          usedRewards: 0,
          pointsCredited: false,
          status: 'received',
          items: [
            { menuId: 'crispy-chicken', name: '脆皮椒鹽大雞腿木盒', qty: 1, unitPrice: 130, rice: '免費加飯', flavors: ['加辣菜脯'], addons: [], isReward: false },
            { menuId: 'braised-thigh', name: '醬燒去骨雞腿排木盒', qty: 1, unitPrice: 100, rice: '正常飯量', flavors: [], addons: [], isReward: false }
          ]
        },
        {
          id: 'A18',
          createdAt: new Date(Date.now() - 360000).toISOString(),
          slot: '12:00–12:10',
          customerName: '許同學',
          phone: '0918302116',
          phoneTail: '116',
          source: 'LINE官方帳號選單',
          payMethod: 'linepay',
          payLabel: 'LINE Pay 已付',
          paymentStatus: 'paid',
          lineNotified: true,
          total: 240,
          earnedPoints: 2,
          usedRewards: 0,
          pointsCredited: true,
          status: 'ready',
          items: [
            { menuId: 'pork-chop', name: '招牌黃金滷排骨木盒', qty: 1, unitPrice: 125, rice: '免費加飯', flavors: [], addons: ['香Q滷蛋'], isReward: false },
            { menuId: 'braised-pork', name: '古早味秘製控肉木盒', qty: 1, unitPrice: 115, rice: '正常飯量', flavors: ['不要滷汁'], addons: [], isReward: false }
          ]
        }
      ]
    };
  }

  function getDb() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    const fresh = createSeedDb();
    saveDb(fresh);
    return fresh;
  }

  function saveDb(db) {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  }

  function normPhone(p = '') {
    return String(p).replace(/\D/g, '');
  }

  function ensureCust(db, rawPhone, name = '') {
    const phone = normPhone(rawPhone);
    if (!phone || phone.length < 8) return null;
    if (!db.customers[phone]) {
      db.customers[phone] = {
        phone,
        name: name || '貴賓',
        points: 0,
        otpVerified: false,
        votedPoll: false,
        lineBound: false,
        lineUserId: '',
        lastOrder: null
      };
    } else if (name && name.trim()) {
      db.customers[phone].name = name.trim();
    }
    return db.customers[phone];
  }

  function makeJsonResponse(status, obj) {
    return new Response(JSON.stringify(obj), {
      status,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  async function handleLocalApi(urlStr, options = {}) {
    const u = new URL(urlStr, window.location.origin);
    const p = u.pathname;
    const method = (options.method || 'GET').toUpperCase();
    const body = options.body ? JSON.parse(options.body) : {};
    const db = getDb();

    const apiIdx = p.indexOf('/api/');
    const route = apiIdx >= 0 ? p.slice(apiIdx) : p;

    if (method === 'GET' && route === '/api/bootstrap') {
      const phone = normPhone(u.searchParams.get('phone') || '');
      const srcParam = u.searchParams.get('src') || '';
      return makeJsonResponse(200, {
        storeId: db.storeId,
        store: db.store,
        menu: db.menu,
        timeSlots: db.timeSlots,
        pollOptions: db.pollOptions,
        customer: phone && db.customers[phone] ? db.customers[phone] : null,
        srcParam,
        lineOa: {
          liffId: db.lineOaStatus.liffId,
          addFriendUrl: db.lineOaStatus.addFriendUrl,
          pushEnabled: false
        },
        linePayMode: 'built_in_sandbox'
      });
    }

    if (method === 'GET' && route === '/api/customer') {
      const phone = normPhone(u.searchParams.get('phone') || '');
      const customer = phone && db.customers[phone] ? db.customers[phone] : {
        phone, name: '', points: 0, otpVerified: false, votedPoll: false, lineBound: false, lastOrder: null
      };
      return makeJsonResponse(200, { customer });
    }

    if (method === 'POST' && route === '/api/line/bind') {
      const phone = normPhone(body.phone || '');
      if (phone.length < 9) return makeJsonResponse(400, { error: '請先提供手機號碼' });
      const cust = ensureCust(db, phone, body.displayName || '');
      const bonus = !cust.lineBound;
      cust.lineBound = true;
      cust.otpVerified = true;
      if (bonus) cust.points += 1;
      saveDb(db);
      emitLocalSse('customer_updated', { phone });
      return makeJsonResponse(200, { ok: true, bonusGranted: bonus, customer: cust });
    }

    if (method === 'POST' && route === '/api/otp/send') {
      const phone = normPhone(body.phone);
      if (phone.length < 9) return makeJsonResponse(400, { error: '請輸入有效手機號碼' });
      return makeJsonResponse(200, { ok: true, demoCode: '8888', message: '驗證碼已發送（測試碼：8888）' });
    }

    if (method === 'POST' && route === '/api/otp/verify') {
      if (String(body.code || '').trim() !== '8888') {
        return makeJsonResponse(400, { error: '驗證碼不正確，請輸入 8888' });
      }
      const cust = ensureCust(db, body.phone, body.name);
      if (cust) cust.otpVerified = true;
      saveDb(db);
      return makeJsonResponse(200, { ok: true, customer: cust });
    }

    if (method === 'POST' && route === '/api/orders') {
      const phone = normPhone(body.phone);
      const customerName = String(body.customerName || '').trim() || '貴賓';
      const payMethod = body.payMethod === 'cash' ? 'cash' : 'linepay';
      const source = String(body.source || 'Google搜尋/地圖');
      const rawItems = Array.isArray(body.items) ? body.items : [];

      if (phone.length < 9) return makeJsonResponse(400, { error: '請輸入正確的手機號碼' });
      if (rawItems.length === 0) return makeJsonResponse(400, { error: '購物袋內沒有餐點' });

      const cust = ensureCust(db, phone, customerName);
      const ADDON_PRICES = { '香Q滷蛋': 15, '古早味紅茶': 20, '主廚例湯': 25 };

      let totalBentos = 0, paidBentos = 0, usedRewards = 0, totalAmount = 0;
      const validatedItems = [];

      for (const item of rawItems) {
        const menuObj = db.menu.find(m => m.id === item.menuId);
        if (!menuObj) return makeJsonResponse(400, { error: '餐點不存在' });
        if (menuObj.soldOut) return makeJsonResponse(400, { error: `抱歉，「${menuObj.name}」已售完` });
        const qty = Math.max(1, Number(item.qty) || 1);
        const isReward = Boolean(item.isReward) && menuObj.id === db.store.freeRewardMenuId;
        const addons = Array.isArray(item.addons) ? item.addons.filter(a => ADDON_PRICES[a]) : [];
        const addonSum = addons.reduce((s, a) => s + ADDON_PRICES[a], 0);
        const unitPrice = (isReward ? 0 : menuObj.price) + addonSum;
        totalBentos += qty;
        if (isReward) usedRewards += qty;
        else paidBentos += qty;
        totalAmount += unitPrice * qty;
        validatedItems.push({
          menuId: menuObj.id,
          name: isReward ? `${menuObj.name}（10點兌換）` : menuObj.name,
          qty, unitPrice,
          rice: item.rice || '正常飯量',
          flavors: Array.isArray(item.flavors) ? item.flavors : [],
          addons, isReward
        });
      }

      if (usedRewards > 0 && cust.points < usedRewards * 10) {
        return makeJsonResponse(400, { error: '集點數不足兌換免費排骨便當' });
      }
      if (payMethod === 'cash' && (totalBentos >= 3 || totalAmount >= 350)) {
        return makeJsonResponse(400, { error: '滿 3 個便當或滿 350 元僅開放 LINE Pay 線上付款' });
      }
      if (payMethod === 'cash' && !cust.otpVerified) {
        return makeJsonResponse(400, { error: '首次到店付款請先完成手機驗證' });
      }

      const slotObj = db.timeSlots.find(s => s.label === body.slot) ||
        db.timeSlots.find(s => s.booked + totalBentos <= db.store.slotCapacity) ||
        db.timeSlots[db.timeSlots.length - 1];

      const orderId = 'A' + (db.orderSeq++);
      const firstItem = validatedItems.find(i => !i.isReward) || validatedItems[0];
      if (firstItem) {
        const bm = db.menu.find(m => m.id === firstItem.menuId);
        cust.lastOrder = { menuId: firstItem.menuId, name: bm ? bm.name : firstItem.name, rice: firstItem.rice, flavors: firstItem.flavors, addons: firstItem.addons };
      }

      if (payMethod === 'linepay' && totalAmount > 0) {
        const order = {
          id: orderId, createdAt: new Date().toISOString(), slot: slotObj.label, totalBentos,
          customerName, phone, phoneTail: phone.slice(-3), source,
          payMethod: 'linepay', payLabel: 'LINE Pay 付款中', paymentStatus: 'pending',
          lineNotified: false, total: totalAmount, earnedPoints: paidBentos, usedRewards,
          pointsCredited: false, status: 'pending_payment', items: validatedItems
        };
        db.orders.unshift(order);
        saveDb(db);
        return makeJsonResponse(200, {
          ok: true,
          paymentRequired: true,
          paymentUrl: `./linepay-sandbox.html?orderId=${encodeURIComponent(orderId)}`,
          order
        });
      }

      if (usedRewards > 0) cust.points = Math.max(0, cust.points - usedRewards * 10);
      slotObj.booked += totalBentos;
      db.sourceStats[source] = (db.sourceStats[source] || 0) + 1;
      const isZeroPaid = totalAmount === 0;
      if (isZeroPaid && paidBentos > 0) cust.points += paidBentos;

      const order = {
        id: orderId, createdAt: new Date().toISOString(), slot: slotObj.label, totalBentos,
        customerName, phone, phoneTail: phone.slice(-3), source,
        payMethod: isZeroPaid ? 'reward' : 'cash',
        payLabel: isZeroPaid ? '集點全額兌換' : '到店付款',
        paymentStatus: isZeroPaid ? 'paid' : 'unpaid_pickup',
        lineNotified: false, total: totalAmount, earnedPoints: paidBentos, usedRewards,
        pointsCredited: isZeroPaid, status: 'received', items: validatedItems
      };
      db.orders.unshift(order);
      saveDb(db);
      emitLocalSse('order_created', { orderId });
      return makeJsonResponse(200, { ok: true, paymentRequired: false, order, customer: cust });
    }

    if (method === 'GET' && route.startsWith('/api/orders/')) {
      const id = decodeURIComponent(route.slice('/api/orders/'.length));
      const order = db.orders.find(o => o.id === id);
      if (!order) return makeJsonResponse(404, { error: '找不到訂單' });
      return makeJsonResponse(200, { order, customer: db.customers[order.phone] || null });
    }

    if (method === 'POST' && route === '/api/poll/vote') {
      const choices = Array.isArray(body.choices) ? body.choices.slice(0, 3) : [];
      choices.forEach(id => {
        const opt = db.pollOptions.find(o => o.id === id);
        if (opt) opt.votes += 1;
      });
      const phone = normPhone(body.phone || '');
      let bonusGranted = false, cust = null;
      if (phone.length >= 9) {
        cust = ensureCust(db, phone, body.name || '');
        if (cust && !cust.votedPoll) {
          cust.votedPoll = true;
          cust.points += 1;
          bonusGranted = true;
        }
      }
      saveDb(db);
      emitLocalSse('poll_updated', {});
      return makeJsonResponse(200, { ok: true, bonusGranted, pollOptions: db.pollOptions, customer: cust });
    }

    if (method === 'GET' && route === '/api/kitchen/state') {
      const baseOrigin = window.location.origin + window.location.pathname.replace(/\/[^/]*$/, '');
      return makeJsonResponse(200, {
        origin: baseOrigin,
        store: db.store,
        menu: db.menu,
        timeSlots: db.timeSlots,
        orders: db.orders.filter(o => o.status !== 'pending_payment'),
        pollOptions: db.pollOptions,
        sourceStats: db.sourceStats,
        lineOaStatus: db.lineOaStatus,
        linePayStatus: db.linePayStatus
      });
    }

    if (method === 'POST' && route.startsWith('/api/kitchen/orders/') && route.endsWith('/advance')) {
      const parts = route.split('/');
      const id = decodeURIComponent(parts[4]);
      const order = db.orders.find(o => o.id === id);
      if (!order) return makeJsonResponse(404, { error: '找不到訂單' });

      let lineSent = false;
      if (order.status === 'received') {
        order.status = 'packing';
      } else if (order.status === 'packing') {
        order.status = 'ready';
        const cust = db.customers[order.phone];
        if (cust && cust.lineBound) {
          order.lineNotified = true;
          lineSent = true;
        }
      } else if (order.status === 'ready') {
        order.status = 'completed';
        if (order.paymentStatus === 'unpaid_pickup') {
          order.paymentStatus = 'paid';
          order.payLabel = '到店已收款';
        }
        if (!order.pointsCredited && order.earnedPoints > 0) {
          const cust = ensureCust(db, order.phone, order.customerName);
          if (cust) cust.points += order.earnedPoints;
          order.pointsCredited = true;
        }
      }
      saveDb(db);
      emitLocalSse('order_updated', {
        orderId: order.id,
        status: order.status,
        phone: order.phone,
        customerName: order.customerName,
        lineNotified: Boolean(order.lineNotified)
      });
      return makeJsonResponse(200, { ok: true, order, linePushResult: { sent: lineSent } });
    }

    if (method === 'POST' && route.startsWith('/api/kitchen/menu/') && route.endsWith('/toggle')) {
      const parts = route.split('/');
      const menuId = decodeURIComponent(parts[4]);
      const item = db.menu.find(m => m.id === menuId);
      if (item) item.soldOut = !item.soldOut;
      saveDb(db);
      emitLocalSse('menu_updated', {});
      return makeJsonResponse(200, { ok: true, item });
    }

    if (method === 'POST' && route === '/api/kitchen/settings') {
      if (body.slotCapacity !== undefined) db.store.slotCapacity = Number(body.slotCapacity) || 10;
      if (body.dailySideDishes) db.store.dailySideDishes = body.dailySideDishes;
      if (body.resetSlots) db.timeSlots.forEach(s => { s.booked = 0; });
      if (typeof body.lineLiffId === 'string') db.lineOaStatus.liffId = body.lineLiffId.trim();
      if (typeof body.lineAddFriendUrl === 'string') db.lineOaStatus.addFriendUrl = body.lineAddFriendUrl.trim();
      if (typeof body.lineChannelAccessToken === 'string') db.lineOaStatus.pushConfigured = Boolean(body.lineChannelAccessToken.trim());
      if (typeof body.linePayChannelId === 'string') {
        db.linePayStatus.configured = Boolean(body.linePayChannelId.trim() && body.linePayChannelSecret?.trim());
        db.linePayStatus.env = body.linePayEnv || 'sandbox';
        db.linePayStatus.channelIdMasked = body.linePayChannelId ? body.linePayChannelId.slice(0, 4) + '****' : '';
      }
      saveDb(db);
      emitLocalSse('settings_updated', {});
      return makeJsonResponse(200, { ok: true, store: db.store });
    }

    return makeJsonResponse(404, { error: 'Not Found' });
  }

  // Expose helper for linepay-sandbox.html
  window.__hiyoriConfirmLinePayOrder = function (orderId) {
    const db = getDb();
    const order = db.orders.find(o => o.id === orderId);
    if (!order) return null;
    if (order.paymentStatus !== 'paid') {
      order.paymentStatus = 'paid';
      order.payLabel = 'LINE Pay 已付';
      order.status = 'received';
      const cust = ensureCust(db, order.phone, order.customerName);
      if (cust) {
        if (order.usedRewards > 0) cust.points = Math.max(0, cust.points - order.usedRewards * 10);
        if (!order.pointsCredited && order.earnedPoints > 0) {
          cust.points += order.earnedPoints;
          order.pointsCredited = true;
        }
      }
      const slotObj = db.timeSlots.find(s => s.label === order.slot);
      if (slotObj) slotObj.booked += (order.totalBentos || 1);
      db.sourceStats[order.source] = (db.sourceStats[order.source] || 0) + 1;
      saveDb(db);
      emitLocalSse('order_created', { orderId: order.id });
    }
    return order;
  };

  window.__hiyoriGetOrder = function (orderId) {
    const db = getDb();
    return db.orders.find(o => o.id === orderId) || null;
  };

  // Intercept fetch & EventSource when in static mode (or if backend unreachable)
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const urlStr = typeof input === 'string' ? input : input.url;
    if (urlStr.includes('/api/')) {
      if (isStaticHost) {
        return handleLocalApi(urlStr, init);
      }
      try {
        const res = await nativeFetch(input, init);
        const ct = res.headers.get('content-type') || '';
        if (res.status === 404 && !ct.includes('application/json')) {
          return handleLocalApi(urlStr, init);
        }
        return res;
      } catch (_) {
        return handleLocalApi(urlStr, init);
      }
    }
    return nativeFetch(input, init);
  };

  if (isStaticHost) {
    window.__HIYORI_STATIC_HOST = true;
    window.EventSource = class LocalEventSource {
      constructor() {
        this._handler = (ev) => {
          if (typeof this.onmessage === 'function') this.onmessage(ev);
        };
        localSseListeners.add(this._handler);
        setTimeout(() => {
          if (typeof this.onmessage === 'function') {
            this.onmessage({ data: JSON.stringify({ type: 'connected', ts: Date.now() }) });
          }
        }, 20);
      }
      close() {
        localSseListeners.delete(this._handler);
      }
    };
  }
})();
