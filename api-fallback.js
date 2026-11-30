/**
 * Hybrid Cloud / Static Mode Adapter (GitHub Pages + Node.js Seamless Dual-Mode)
 * Supports Member Login, Saved Dietary Preferences, Order History Reordering,
 * and Live Member CRM & Purchase Preference Analytics across browser tabs!
 */
(() => {
  const DB_KEY = 'hiyori_shared_db_v3';
  const CHANNEL_NAME = 'hiyori_realtime_bus_v3';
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

  function daysAgoIso(days) {
    return new Date(Date.now() - days * 86400000).toISOString();
  }

  function createSeedDb() {
    return {
      schemaVersion: 3,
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
          lineBound: true,
          lineUserId: 'SIM-STU-CHEN',
          preferences: { rice: '免費加飯', flavors: ['加辣菜脯'] },
          lastOrder: {
            menuId: 'crispy-chicken',
            name: '脆皮椒鹽大雞腿木盒',
            rice: '免費加飯',
            flavors: ['加辣菜脯'],
            addons: []
          },
          orderHistory: [
            {
              id: 'A14',
              createdAt: daysAgoIso(1),
              total: 275,
              payLabel: 'LINE Pay 已付',
              items: [
                { menuId: 'crispy-chicken', name: '脆皮椒鹽大雞腿木盒', qty: 1, unitPrice: 145, rice: '免費加飯', flavors: ['加辣菜脯'], addons: ['香Q滷蛋'] },
                { menuId: 'crispy-chicken', name: '脆皮椒鹽大雞腿木盒', qty: 1, unitPrice: 130, rice: '免費加飯', flavors: ['加辣菜脯'], addons: [] }
              ]
            },
            {
              id: 'A09',
              createdAt: daysAgoIso(4),
              total: 240,
              payLabel: 'LINE Pay 已付',
              items: [
                { menuId: 'crispy-chicken', name: '脆皮椒鹽大雞腿木盒', qty: 1, unitPrice: 130, rice: '免費加飯', flavors: ['加辣菜脯'], addons: [] },
                { menuId: 'pork-chop', name: '招牌黃金滷排骨木盒', qty: 1, unitPrice: 110, rice: '免費加飯', flavors: [], addons: [] }
              ]
            },
            {
              id: 'A03',
              createdAt: daysAgoIso(8),
              total: 250,
              payLabel: '到店已收款',
              items: [
                { menuId: 'crispy-chicken', name: '脆皮椒鹽大雞腿木盒', qty: 1, unitPrice: 150, rice: '免費加飯', flavors: ['加辣菜脯'], addons: ['古早味紅茶'] },
                { menuId: 'braised-thigh', name: '醬燒去骨雞腿排木盒', qty: 1, unitPrice: 100, rice: '免費加飯', flavors: [], addons: [] }
              ]
            }
          ]
        },
        '0933701520': {
          phone: '0933701520',
          name: '林小姐',
          points: 10,
          otpVerified: true,
          votedPoll: true,
          lineBound: true,
          lineUserId: 'SIM-VIP-LIN',
          preferences: { rice: '飯少', flavors: ['不要滷汁'] },
          lastOrder: {
            menuId: 'grilled-mackerel',
            name: '挪威鹽烤鯖魚木盒',
            rice: '飯少',
            flavors: ['不要滷汁'],
            addons: []
          },
          orderHistory: [
            {
              id: 'A15',
              createdAt: daysAgoIso(2),
              total: 245,
              payLabel: 'LINE Pay 已付',
              items: [
                { menuId: 'grilled-mackerel', name: '挪威鹽烤鯖魚木盒', qty: 1, unitPrice: 125, rice: '飯少', flavors: ['不要滷汁'], addons: [] },
                { menuId: 'sousvide-chicken', name: '舒肥香草嫩雞胸木盒', qty: 1, unitPrice: 120, rice: '飯少', flavors: ['不要滷汁'], addons: [] }
              ]
            },
            {
              id: 'A10',
              createdAt: daysAgoIso(5),
              total: 275,
              payLabel: 'LINE Pay 已付',
              items: [
                { menuId: 'grilled-mackerel', name: '挪威鹽烤鯖魚木盒', qty: 1, unitPrice: 150, rice: '飯少', flavors: ['不要滷汁'], addons: ['主廚例湯'] },
                { menuId: 'grilled-mackerel', name: '挪威鹽烤鯖魚木盒', qty: 1, unitPrice: 125, rice: '飯少', flavors: ['不要滷汁'], addons: [] }
              ]
            },
            {
              id: 'A04',
              createdAt: daysAgoIso(9),
              total: 235,
              payLabel: 'LINE Pay 已付',
              items: [
                { menuId: 'grilled-mackerel', name: '挪威鹽烤鯖魚木盒', qty: 1, unitPrice: 125, rice: '飯少', flavors: ['不要滷汁'], addons: [] },
                { menuId: 'pork-chop', name: '招牌黃金滷排骨木盒', qty: 1, unitPrice: 110, rice: '正常飯量', flavors: [], addons: [] }
              ]
            }
          ]
        },
        '0955204688': {
          phone: '0955204688',
          name: '吳先生',
          points: 6,
          otpVerified: true,
          votedPoll: false,
          lineBound: true,
          lineUserId: 'SIM-WORK-WU',
          nudgedAt: null,
          preferences: { rice: '正常飯量', flavors: ['加辣菜脯', '主菜分裝'] },
          lastOrder: {
            menuId: 'pork-chop',
            name: '招牌黃金滷排骨木盒',
            rice: '正常飯量',
            flavors: ['加辣菜脯'],
            addons: ['香Q滷蛋']
          },
          orderHistory: [
            {
              id: 'A02',
              createdAt: daysAgoIso(18),
              total: 250,
              payLabel: 'LINE Pay 已付',
              items: [
                { menuId: 'pork-chop', name: '招牌黃金滷排骨木盒', qty: 2, unitPrice: 125, rice: '正常飯量', flavors: ['加辣菜脯'], addons: ['香Q滷蛋'] }
              ]
            },
            {
              id: 'A01',
              createdAt: daysAgoIso(25),
              total: 235,
              payLabel: '到店已收款',
              items: [
                { menuId: 'pork-chop', name: '招牌黃金滷排骨木盒', qty: 1, unitPrice: 120, rice: '正常飯量', flavors: ['主菜分裝'], addons: [] },
                { menuId: 'braised-pork', name: '古早味秘製控肉木盒', qty: 1, unitPrice: 115, rice: '正常飯量', flavors: ['加辣菜脯'], addons: [] }
              ]
            }
          ]
        },
        '0918302116': {
          phone: '0918302116',
          name: '許同學',
          points: 7,
          otpVerified: true,
          votedPoll: true,
          lineBound: true,
          lineUserId: 'SIM-STU-HSU',
          preferences: { rice: '免費加飯', flavors: [] },
          lastOrder: {
            menuId: 'pork-chop',
            name: '招牌黃金滷排骨木盒',
            rice: '免費加飯',
            flavors: [],
            addons: ['香Q滷蛋']
          },
          orderHistory: [
            {
              id: 'A18',
              createdAt: new Date(Date.now() - 360000).toISOString(),
              total: 240,
              payLabel: 'LINE Pay 已付',
              items: [
                { menuId: 'pork-chop', name: '招牌黃金滷排骨木盒', qty: 1, unitPrice: 125, rice: '免費加飯', flavors: [], addons: ['香Q滷蛋'] },
                { menuId: 'braised-pork', name: '古早味秘製控肉木盒', qty: 1, unitPrice: 115, rice: '正常飯量', flavors: ['不要滷汁'], addons: [] }
              ]
            },
            {
              id: 'A11',
              createdAt: daysAgoIso(3),
              total: 230,
              payLabel: 'LINE Pay 已付',
              items: [
                { menuId: 'braised-pork', name: '古早味秘製控肉木盒', qty: 2, unitPrice: 115, rice: '免費加飯', flavors: [], addons: [] }
              ]
            }
          ]
        },
        '0922418409': {
          phone: '0922418409',
          name: '張先生',
          points: 2,
          otpVerified: true,
          votedPoll: false,
          lineBound: false,
          lineUserId: '',
          preferences: { rice: '正常飯量', flavors: [] },
          lastOrder: {
            menuId: 'crispy-chicken',
            name: '脆皮椒鹽大雞腿木盒',
            rice: '免費加飯',
            flavors: ['加辣菜脯'],
            addons: []
          },
          orderHistory: [
            {
              id: 'A19',
              createdAt: new Date().toISOString(),
              total: 230,
              payLabel: '到店付款',
              items: [
                { menuId: 'crispy-chicken', name: '脆皮椒鹽大雞腿木盒', qty: 1, unitPrice: 130, rice: '免費加飯', flavors: ['加辣菜脯'], addons: [] },
                { menuId: 'braised-thigh', name: '醬燒去骨雞腿排木盒', qty: 1, unitPrice: 100, rice: '正常飯量', flavors: [], addons: [] }
              ]
            }
          ]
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
            { menuId: 'braised-pork', name: '古早味秘製控肉木盒', qty: 1, unitPrice: 115, rice: '正常飯量', flavors: ['不要滷汁'], addons: [] }
          ]
        }
      ]
    };
  }

  function computeAnalytics(db) {
    const dishCounts = {};
    const dishRevenue = {};
    db.menu.forEach(m => { dishCounts[m.id] = 0; dishRevenue[m.id] = 0; });

    const riceCounts = { '免費加飯': 0, '正常飯量': 0, '飯少': 0 };
    const flavorCounts = {
      '加辣菜脯': 0,
      '不要滷汁': 0,
      '主菜分裝': 0,
      '加購：香Q滷蛋': 0,
      '加購：古早味紅茶': 0,
      '加購：主廚例湯': 0
    };

    let totalOrdersCount = 0;
    let totalBentosSold = 0;
    let totalRevenue = 0;
    let repeatMembers = 0;
    let lineBoundCount = 0;
    let dormantCount = 0;

    const memberProfiles = [];
    const allCusts = Object.values(db.customers || {});

    for (const c of allCusts) {
      if (c.lineBound) lineBoundCount += 1;
      const history = Array.isArray(c.orderHistory) ? c.orderHistory : [];
      const orderCount = history.length;
      if (orderCount >= 2) repeatMembers += 1;

      let memberSpent = 0;
      let latestTs = 0;
      const perMemberDish = {};
      const perMemberHabits = {};

      for (const ord of history) {
        totalOrdersCount += 1;
        memberSpent += Number(ord.total) || 0;
        totalRevenue += Number(ord.total) || 0;
        const t = new Date(ord.createdAt || 0).getTime();
        if (t > latestTs) latestTs = t;

        for (const it of (ord.items || [])) {
          const q = Number(it.qty) || 1;
          totalBentosSold += q;
          if (it.menuId && dishCounts[it.menuId] !== undefined) {
            dishCounts[it.menuId] += q;
            dishRevenue[it.menuId] += (Number(it.unitPrice) || 0) * q;
          }
          perMemberDish[it.menuId] = (perMemberDish[it.menuId] || 0) + q;

          const r = it.rice || '正常飯量';
          if (riceCounts[r] !== undefined) riceCounts[r] += q;
          if (r !== '正常飯量') perMemberHabits[r] = (perMemberHabits[r] || 0) + q;

          for (const fl of (it.flavors || [])) {
            if (flavorCounts[fl] !== undefined) flavorCounts[fl] += q;
            perMemberHabits[fl] = (perMemberHabits[fl] || 0) + q;
          }
          for (const ad of (it.addons || [])) {
            const key = `加購：${ad}`;
            if (flavorCounts[key] !== undefined) flavorCounts[key] += q;
            perMemberHabits[`常配${ad}`] = (perMemberHabits[`常配${ad}`] || 0) + q;
          }
        }
      }

      const daysSince = latestTs > 0 ? Math.max(0, Math.floor((Date.now() - latestTs) / 86400000)) : 0;
      const isDormant = orderCount >= 2 && daysSince >= 14;
      if (isDormant) dormantCount += 1;

      let favMenuId = '', favCount = 0, memberBentoTotal = 0;
      for (const [mId, cnt] of Object.entries(perMemberDish)) {
        memberBentoTotal += cnt;
        if (cnt > favCount) { favCount = cnt; favMenuId = mId; }
      }
      const favMenuObj = db.menu.find(m => m.id === favMenuId);
      const favPct = memberBentoTotal > 0 ? Math.round((favCount / memberBentoTotal) * 100) : 0;

      const habitSet = new Set();
      if (c.preferences?.rice && c.preferences.rice !== '正常飯量') habitSet.add(c.preferences.rice);
      (c.preferences?.flavors || []).forEach(f => habitSet.add(f));
      Object.entries(perMemberHabits)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .forEach(([tag]) => habitSet.add(tag));

      const phoneStr = String(c.phone || '');
      const phoneMasked = phoneStr.length >= 10
        ? `${phoneStr.slice(0, 4)}-***-${phoneStr.slice(-3)}`
        : phoneStr;

      memberProfiles.push({
        phone: phoneStr,
        phoneMasked,
        name: c.name || '貴賓',
        points: c.points || 0,
        lineBound: Boolean(c.lineBound),
        nudgedAt: c.nudgedAt || null,
        orderCount,
        totalSpent: memberSpent,
        daysSinceLastOrder: daysSince,
        isDormant,
        favoriteDishName: favMenuObj ? favMenuObj.name : '尚無紀錄',
        favoriteDishCount: favCount,
        favoriteDishPct: favPct,
        habitTags: Array.from(habitSet).slice(0, 4)
      });
    }

    memberProfiles.sort((a, b) => b.totalSpent - a.totalSpent);

    const safeBentoTotal = Math.max(1, totalBentosSold);
    const dishRanking = db.menu
      .map(m => ({
        id: m.id,
        name: m.name,
        count: dishCounts[m.id] || 0,
        revenue: dishRevenue[m.id] || 0,
        pct: Math.round(((dishCounts[m.id] || 0) / safeBentoTotal) * 100)
      }))
      .sort((a, b) => b.count - a.count);

    const riceBreakdown = Object.entries(riceCounts).map(([label, count]) => ({
      label, count, pct: Math.round((count / safeBentoTotal) * 100)
    }));

    const flavorBreakdown = Object.entries(flavorCounts)
      .map(([label, count]) => ({
        label, count, pct: Math.round((count / safeBentoTotal) * 100)
      }))
      .sort((a, b) => b.count - a.count);

    return {
      summary: {
        totalMembers: allCusts.length,
        lineBoundCount,
        repeatMemberRate: allCusts.length > 0 ? Math.round((repeatMembers / allCusts.length) * 100) : 0,
        avgOrderValue: totalOrdersCount > 0 ? Math.round(totalRevenue / totalOrdersCount) : 0,
        totalOrdersCount,
        totalBentosSold,
        totalRevenue,
        dormantCount
      },
      dishRanking,
      riceBreakdown,
      flavorBreakdown,
      memberProfiles
    };
  }

  function getDb() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.schemaVersion === 3) return parsed;
      }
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
        preferences: { rice: '正常飯量', flavors: [] },
        lastOrder: null,
        orderHistory: []
      };
    } else {
      if (name && name.trim()) db.customers[phone].name = name.trim();
      if (!db.customers[phone].preferences) db.customers[phone].preferences = { rice: '正常飯量', flavors: [] };
      if (!Array.isArray(db.customers[phone].orderHistory)) db.customers[phone].orderHistory = [];
    }
    return db.customers[phone];
  }

  function recordOrderToMemberHistory(cust, order) {
    if (!cust) return;
    if (!Array.isArray(cust.orderHistory)) cust.orderHistory = [];
    if (cust.orderHistory.some(h => h.id === order.id)) return;
    cust.orderHistory.unshift({
      id: order.id,
      createdAt: order.createdAt,
      total: order.total,
      payLabel: order.payLabel,
      items: order.items.map(it => ({
        menuId: it.menuId,
        name: it.name,
        qty: it.qty,
        unitPrice: it.unitPrice,
        rice: it.rice,
        flavors: it.flavors || [],
        addons: it.addons || []
      }))
    });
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
        phone, name: '', points: 0, otpVerified: false, votedPoll: false, lineBound: false,
        preferences: { rice: '正常飯量', flavors: [] }, lastOrder: null, orderHistory: []
      };
      return makeJsonResponse(200, { customer });
    }

    if (method === 'POST' && route === '/api/customer/preferences') {
      const phone = normPhone(body.phone || '');
      if (phone.length < 9) return makeJsonResponse(400, { error: '請先登入會員門號' });
      const cust = ensureCust(db, phone, body.name || '');
      cust.preferences = {
        rice: body.rice || '正常飯量',
        flavors: Array.isArray(body.flavors) ? body.flavors : []
      };
      saveDb(db);
      emitLocalSse('customer_updated', { phone });
      return makeJsonResponse(200, { ok: true, customer: cust });
    }

    if (method === 'POST' && route === '/api/line/bind') {
      const phone = normPhone(body.phone || '') || '0912558829';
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
      emitLocalSse('customer_updated', { phone: cust?.phone });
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
      recordOrderToMemberHistory(cust, order);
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
        analytics: computeAnalytics(db),
        lineOaStatus: db.lineOaStatus,
        linePayStatus: db.linePayStatus
      });
    }

    if (method === 'POST' && route.startsWith('/api/kitchen/members/') && route.endsWith('/nudge')) {
      const parts = route.split('/');
      const phone = normPhone(decodeURIComponent(parts[4]));
      const cust = db.customers[phone];
      if (!cust) return makeJsonResponse(404, { error: '找不到此會員' });
      cust.nudgedAt = new Date().toISOString();
      saveDb(db);
      emitLocalSse('customer_updated', { phone });
      return makeJsonResponse(200, { ok: true, pushRes: { sent: true, mode: 'simulated' } });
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
        recordOrderToMemberHistory(cust, order);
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
