/**
 * Hybrid Cloud / Static Mode Adapter (GitHub Pages + Node.js Seamless Dual-Mode)
 * Synced with 政大排骨王 (NCCU Pork King) Official 12-Item Menu, Counter POS & Receipt Engine (schemaVersion 6)
 */
(() => {
  const DB_KEY = 'porkking_shared_db_v6';
  const CHANNEL_NAME = 'porkking_realtime_bus_v6';
  const isStaticHost =
    window.location.hostname.endsWith('github.io') ||
    window.location.protocol === 'file:';

  const ADDON_PRICES = {
    '單點白飯': 15,
    '單點青菜': 20,
    '單點排骨': 65,
    '單點滷雞腿': 65,
    '單點燒肉': 70,
    '單點炸雞腿': 80
  };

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
      schemaVersion: 6,
      storeId: 'nccu-porkking-01',
      store: {
        name: '政大排骨王',
        subtitle: '每日新鮮現點現做・營養均衡 料好又衛生',
        address: '台北市文山區指南路二段119巷8號',
        phone: '(02) 2937-5022',
        hours: '週一至週五 10:00–13:00、16:00–19:00｜週六 10:00–13:00（週日公休）',
        dailySideDishes: '涼拌豆干絲、清炒高麗菜、季節鮮蔬、附香腸片與半顆滷蛋',
        slotCapacity: 10,
        onlinePaused: false,
        freeRewardMenuId: 'pork-chop',
        freeRewardName: '排骨飯',
        alleyHint: '由政大指南路二段轉入 119 巷步行約 30 秒，8 號即達政大排骨王。'
      },
      menu: [
        {
          id: 'pork-chop',
          name: '排骨飯',
          price: 110,
          category: 'fried',
          popular: true,
          badge: '鎮店招牌・10點免費換',
          soldOut: false,
          image: './images/porkchop_real.jpg',
          desc: '現點現炸金黃厚實大排骨，附香腸片、滷蛋與三樣新鮮現炒配菜'
        },
        {
          id: 'shaorou',
          name: '燒肉飯',
          price: 120,
          category: 'fried',
          popular: true,
          badge: '超人氣必點',
          soldOut: false,
          image: './images/shaorou_real.jpg',
          desc: '獨門醃製酥炸切片燒肉，外酥內嫩鹹香下飯，搭配豐盛四配菜'
        },
        {
          id: 'chicken-cutlet',
          name: '雞排飯',
          price: 130,
          category: 'fried',
          popular: true,
          badge: '人氣 No.1 巨無霸',
          soldOut: false,
          image: './images/chickencutlet_real.jpg',
          desc: '蓋滿整個便當盒的超大片金黃香酥雞排，政大學生飽足首選'
        },
        {
          id: 'fish-nuggets',
          name: '土魠魚塊飯',
          price: 110,
          category: 'seafood',
          popular: true,
          badge: '香酥海味',
          soldOut: false,
          image: './images/fishnugget_real.jpg',
          desc: '現炸金黃香酥無刺土魠魚塊四塊，鮮甜不油膩、營養滿分'
        },
        {
          id: 'fried-leg',
          name: '炸雞腿飯',
          price: 130,
          category: 'fried',
          popular: true,
          badge: '現炸酥脆',
          soldOut: false,
          image: './images/fried_leg.jpg',
          desc: '外皮金黃酥脆、肉汁飽滿的現炸大雞腿，搭配每日新鮮配菜'
        },
        {
          id: 'pork-fried-rice',
          name: '排骨蛋炒飯',
          price: 130,
          category: 'friedrice',
          popular: true,
          badge: '老饕激推',
          soldOut: false,
          image: './images/pork_fried_rice.jpg',
          desc: '大火快炒粒粒分明蔥花蛋炒飯，鋪上整片現炸厚切大排骨'
        },
        {
          id: 'braised-leg',
          name: '滷雞腿飯',
          price: 110,
          category: 'braised',
          popular: false,
          badge: '經典老滷',
          soldOut: false,
          image: './images/braised_leg.jpg',
          desc: '陳年滷汁慢火燉煮入味大雞腿，肉質軟嫩多汁、鹹香回甘'
        },
        {
          id: 'kongrou',
          name: '控肉飯',
          price: 110,
          category: 'braised',
          popular: false,
          badge: '古早味滷香',
          soldOut: false,
          image: './images/kongrou.jpg',
          desc: '嚴選肥瘦相間豬五花慢滷至軟嫩入味，淋上滷汁超下飯'
        },
        {
          id: 'lemon-chicken',
          name: '檸檬雞柳飯',
          price: 110,
          category: 'fried',
          popular: false,
          badge: '清爽開胃',
          soldOut: false,
          image: './images/lemon_chicken.jpg',
          desc: '金黃酥炸鮮嫩雞柳條佐清新檸檬香，清爽順口不膩口'
        },
        {
          id: 'shrimp-roll',
          name: '蝦捲飯',
          price: 110,
          category: 'seafood',
          popular: false,
          badge: '鮮甜酥脆',
          soldOut: false,
          image: './images/shrimp_roll.jpg',
          desc: '外皮金黃酥脆、內餡飽滿彈牙的鮮蝦捲，搭配均衡配菜'
        },
        {
          id: 'shishamo',
          name: '柳葉魚飯',
          price: 110,
          category: 'seafood',
          popular: false,
          badge: '香酥爆卵',
          soldOut: false,
          image: './images/shishamo.jpg',
          desc: '現炸香酥飽滿柳葉魚四尾撒椒鹽，口口香脆鮮美'
        },
        {
          id: 'veggie-rice',
          name: '菜飯',
          price: 85,
          category: 'friedrice',
          popular: false,
          badge: '85元營養輕食',
          soldOut: false,
          image: './images/veggie_rice.jpg',
          desc: '豐盛現炒時蔬配菜＋香腸片與半顆滷蛋，百元內均衡飽足'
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
            menuId: 'chicken-cutlet',
            name: '雞排飯',
            rice: '免費加飯',
            flavors: ['加辣菜脯'],
            addons: []
          },
          orderHistory: [
            {
              id: 'A14',
              createdAt: daysAgoIso(1),
              total: 260,
              payLabel: 'LINE Pay 已付',
              items: [
                { menuId: 'chicken-cutlet', name: '雞排飯', qty: 1, unitPrice: 130, rice: '免費加飯', flavors: ['加辣菜脯'], addons: [] },
                { menuId: 'pork-fried-rice', name: '排骨蛋炒飯', qty: 1, unitPrice: 130, rice: '正常飯量', flavors: ['加辣菜脯'], addons: [] }
              ]
            },
            {
              id: 'A09',
              createdAt: daysAgoIso(4),
              total: 260,
              payLabel: 'LINE Pay 已付',
              items: [
                { menuId: 'chicken-cutlet', name: '雞排飯', qty: 1, unitPrice: 150, rice: '免費加飯', flavors: ['加辣菜脯'], addons: ['單點青菜'] },
                { menuId: 'pork-chop', name: '排骨飯', qty: 1, unitPrice: 110, rice: '免費加飯', flavors: [], addons: [] }
              ]
            },
            {
              id: 'A03',
              createdAt: daysAgoIso(8),
              total: 260,
              payLabel: '到店已收款',
              items: [
                { menuId: 'chicken-cutlet', name: '雞排飯', qty: 1, unitPrice: 130, rice: '免費加飯', flavors: ['加辣菜脯'], addons: [] },
                { menuId: 'fried-leg', name: '炸雞腿飯', qty: 1, unitPrice: 130, rice: '免費加飯', flavors: [], addons: [] }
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
            menuId: 'shaorou',
            name: '燒肉飯',
            rice: '飯少',
            flavors: ['不要滷汁'],
            addons: []
          },
          orderHistory: [
            {
              id: 'A15',
              createdAt: daysAgoIso(2),
              total: 230,
              payLabel: 'LINE Pay 已付',
              items: [
                { menuId: 'shaorou', name: '燒肉飯', qty: 1, unitPrice: 120, rice: '飯少', flavors: ['不要滷汁'], addons: [] },
                { menuId: 'fish-nuggets', name: '土魠魚塊飯', qty: 1, unitPrice: 110, rice: '飯少', flavors: ['不要滷汁'], addons: [] }
              ]
            },
            {
              id: 'A10',
              createdAt: daysAgoIso(5),
              total: 225,
              payLabel: 'LINE Pay 已付',
              items: [
                { menuId: 'shaorou', name: '燒肉飯', qty: 1, unitPrice: 140, rice: '飯少', flavors: ['不要滷汁'], addons: ['單點青菜'] },
                { menuId: 'veggie-rice', name: '菜飯', qty: 1, unitPrice: 85, rice: '飯少', flavors: ['不要滷汁'], addons: [] }
              ]
            },
            {
              id: 'A04',
              createdAt: daysAgoIso(9),
              total: 230,
              payLabel: 'LINE Pay 已付',
              items: [
                { menuId: 'shaorou', name: '燒肉飯', qty: 1, unitPrice: 120, rice: '飯少', flavors: ['不要滷汁'], addons: [] },
                { menuId: 'lemon-chicken', name: '檸檬雞柳飯', qty: 1, unitPrice: 110, rice: '正常飯量', flavors: [], addons: [] }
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
            name: '排骨飯',
            rice: '正常飯量',
            flavors: ['加辣菜脯'],
            addons: []
          },
          orderHistory: [
            {
              id: 'A02',
              createdAt: daysAgoIso(18),
              total: 285,
              payLabel: 'LINE Pay 已付',
              items: [
                { menuId: 'pork-chop', name: '排骨飯', qty: 2, unitPrice: 110, rice: '正常飯量', flavors: ['加辣菜脯'], addons: [] },
                { menuId: 'pork-chop', name: '排骨飯', qty: 1, unitPrice: 65, rice: '正常飯量', flavors: [], addons: ['單點排骨'] }
              ]
            },
            {
              id: 'A01',
              createdAt: daysAgoIso(25),
              total: 220,
              payLabel: '到店已收款',
              items: [
                { menuId: 'pork-chop', name: '排骨飯', qty: 1, unitPrice: 110, rice: '正常飯量', flavors: ['主菜分裝'], addons: [] },
                { menuId: 'kongrou', name: '控肉飯', qty: 1, unitPrice: 110, rice: '正常飯量', flavors: ['加辣菜脯'], addons: [] }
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
            name: '排骨飯',
            rice: '免費加飯',
            flavors: [],
            addons: []
          },
          orderHistory: [
            {
              id: 'A18',
              createdAt: new Date(Date.now() - 360000).toISOString(),
              total: 230,
              payLabel: 'LINE Pay 已付',
              items: [
                { menuId: 'pork-chop', name: '排骨飯', qty: 1, unitPrice: 110, rice: '免費加飯', flavors: [], addons: [] },
                { menuId: 'shaorou', name: '燒肉飯', qty: 1, unitPrice: 120, rice: '正常飯量', flavors: ['不要滷汁'], addons: [] }
              ]
            },
            {
              id: 'A11',
              createdAt: daysAgoIso(3),
              total: 240,
              payLabel: 'LINE Pay 已付',
              items: [
                { menuId: 'pork-fried-rice', name: '排骨蛋炒飯', qty: 1, unitPrice: 130, rice: '正常飯量', flavors: [], addons: [] },
                { menuId: 'braised-leg', name: '滷雞腿飯', qty: 1, unitPrice: 110, rice: '免費加飯', flavors: [], addons: [] }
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
            menuId: 'fried-leg',
            name: '炸雞腿飯',
            rice: '免費加飯',
            flavors: ['加辣菜脯'],
            addons: []
          },
          orderHistory: [
            {
              id: 'A19',
              createdAt: new Date().toISOString(),
              total: 240,
              payLabel: '到店付款',
              items: [
                { menuId: 'fried-leg', name: '炸雞腿飯', qty: 1, unitPrice: 130, rice: '免費加飯', flavors: ['加辣菜脯'], addons: [] },
                { menuId: 'fish-nuggets', name: '土魠魚塊飯', qty: 1, unitPrice: 110, rice: '正常飯量', flavors: [], addons: [] }
              ]
            }
          ]
        }
      },
      pollOptions: [
        { id: 'tofu-strips', name: '涼拌香芹豆干絲', votes: 52 },
        { id: 'garlic-cabbage', name: '清炒脆高麗菜', votes: 48 },
        { id: 'zucchini-stir', name: '家常炒絲瓜／櫛瓜', votes: 36 },
        { id: 'tomato-egg', name: '番茄滑蛋', votes: 33 },
        { id: 'mapo-tofu', name: '香辣麻婆豆腐', votes: 24 },
        { id: 'bok-choy', name: '蒜炒青江菜', votes: 19 }
      ],
      sourceStats: {
        '門市櫃檯POS': 42,
        'LINE官方帳號選單': 34,
        'Google搜尋/地圖': 26,
        '119巷口立牌掃碼': 19
      },
      lineOaStatus: { liffId: '', addFriendUrl: '', pushConfigured: false },
      linePayStatus: { configured: false, env: 'sandbox', channelIdMasked: '' },
      orderSeq: 20,
      posSeq: 26,
      orders: [
        {
          id: 'A25',
          orderChannel: 'pos',
          dineType: '現場外帶',
          createdAt: new Date(Date.now() - 120000).toISOString(),
          slot: '現場現做',
          customerName: '現場外帶客',
          phone: '',
          phoneTail: '現場',
          source: '門市櫃檯POS',
          payMethod: 'cash',
          payLabel: '現場現金已收',
          paymentStatus: 'paid',
          cashReceived: 500,
          changeAmount: 270,
          lineNotified: false,
          total: 230,
          earnedPoints: 0,
          usedRewards: 0,
          pointsCredited: true,
          status: 'received',
          items: [
            { menuId: 'pork-chop', name: '排骨飯', qty: 1, unitPrice: 110, rice: '飯少', flavors: ['加辣菜脯'], addons: [], isReward: false },
            { menuId: 'shaorou', name: '燒肉飯', qty: 1, unitPrice: 120, rice: '正常飯量', flavors: [], addons: [], isReward: false }
          ]
        },
        {
          id: 'W19',
          orderChannel: 'online',
          dineType: '網路預訂',
          createdAt: new Date().toISOString(),
          slot: '12:10–12:20',
          customerName: '張先生',
          phone: '0922418409',
          phoneTail: '409',
          source: '119巷口立牌掃碼',
          payMethod: 'cash',
          payLabel: '到店付款',
          paymentStatus: 'unpaid_pickup',
          lineNotified: false,
          total: 240,
          earnedPoints: 2,
          usedRewards: 0,
          pointsCredited: false,
          status: 'received',
          items: [
            { menuId: 'fried-leg', name: '炸雞腿飯', qty: 1, unitPrice: 130, rice: '免費加飯', flavors: ['加辣菜脯'], addons: [], isReward: false },
            { menuId: 'fish-nuggets', name: '土魠魚塊飯', qty: 1, unitPrice: 110, rice: '正常飯量', flavors: [], addons: [], isReward: false }
          ]
        },
        {
          id: 'W18',
          orderChannel: 'online',
          dineType: '網路預訂',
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
          total: 230,
          earnedPoints: 2,
          usedRewards: 0,
          pointsCredited: true,
          status: 'ready',
          items: [
            { menuId: 'pork-chop', name: '排骨飯', qty: 1, unitPrice: 110, rice: '免費加飯', flavors: [], addons: [], isReward: false },
            { menuId: 'shaorou', name: '燒肉飯', qty: 1, unitPrice: 120, rice: '正常飯量', flavors: ['不要滷汁'], addons: [], isReward: false }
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
      '加購：單點青菜': 0,
      '加購：單點排骨': 0,
      '加購：單點白飯': 0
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
            flavorCounts[key] = (flavorCounts[key] || 0) + q;
            perMemberHabits[ad] = (perMemberHabits[ad] || 0) + q;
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
        if (parsed.schemaVersion === 6) return parsed;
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
      if (db.store.onlinePaused) {
        return makeJsonResponse(400, { error: '目前店內現場排隊滿載，暫停線上預訂，歡迎直接至 119 巷 8 號現場點餐或稍後再試！' });
      }
      const phone = normPhone(body.phone);
      const customerName = String(body.customerName || '').trim() || '貴賓';
      const payMethod = body.payMethod === 'cash' ? 'cash' : 'linepay';
      const source = String(body.source || 'Google搜尋/地圖');
      const rawItems = Array.isArray(body.items) ? body.items : [];

      if (phone.length < 9) return makeJsonResponse(400, { error: '請輸入正確的手機號碼' });
      if (rawItems.length === 0) return makeJsonResponse(400, { error: '購物袋內沒有餐點' });

      const cust = ensureCust(db, phone, customerName);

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
        return makeJsonResponse(400, { error: '集點數不足兌換免費排骨飯' });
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

      const orderId = 'W' + (db.orderSeq++);
      const firstItem = validatedItems.find(i => !i.isReward) || validatedItems[0];
      if (firstItem) {
        const bm = db.menu.find(m => m.id === firstItem.menuId);
        cust.lastOrder = { menuId: firstItem.menuId, name: bm ? bm.name : firstItem.name, rice: firstItem.rice, flavors: firstItem.flavors, addons: firstItem.addons };
      }

      if (payMethod === 'linepay' && totalAmount > 0) {
        const order = {
          id: orderId, orderChannel: 'online', dineType: '網路預訂',
          createdAt: new Date().toISOString(), slot: slotObj.label, totalBentos,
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
        id: orderId, orderChannel: 'online', dineType: '網路預訂',
        createdAt: new Date().toISOString(), slot: slotObj.label, totalBentos,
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
      emitLocalSse('order_created', { orderId, orderChannel: 'online' });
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

    if (method === 'POST' && route === '/api/kitchen/pos/orders') {
      const dineType = ['現場外帶', '現場內用', '電話自取'].includes(body.dineType) ? body.dineType : '現場外帶';
      const payMethod = body.payMethod === 'linepay' ? 'linepay' : 'cash';
      const phone = normPhone(body.phone || '');
      const rawItems = Array.isArray(body.items) ? body.items : [];

      if (rawItems.length === 0) return makeJsonResponse(400, { error: '請先點選至少一樣餐點' });

      let totalBentos = 0;
      let totalAmount = 0;
      const validatedItems = [];

      for (const item of rawItems) {
        const qty = Math.max(1, Math.min(50, Number(item.qty) || 1));
        if (item.isStandaloneAddon && ADDON_PRICES[item.addonName]) {
          const unitPrice = ADDON_PRICES[item.addonName];
          totalAmount += unitPrice * qty;
          validatedItems.push({
            menuId: `addon:${item.addonName}`,
            name: item.addonName,
            qty,
            unitPrice,
            rice: '單點無飯',
            flavors: Array.isArray(item.flavors) ? item.flavors : [],
            addons: [],
            isReward: false,
            isStandaloneAddon: true
          });
        } else {
          const menuObj = db.menu.find(m => m.id === item.menuId);
          if (!menuObj) return makeJsonResponse(400, { error: '部分餐點不存在' });
          if (menuObj.soldOut) return makeJsonResponse(400, { error: `「${menuObj.name}」目前已設為售完` });

          const addons = Array.isArray(item.addons) ? item.addons.filter(a => ADDON_PRICES[a]) : [];
          const addonSum = addons.reduce((s, a) => s + ADDON_PRICES[a], 0);
          const unitPrice = menuObj.price + addonSum;
          totalBentos += qty;
          totalAmount += unitPrice * qty;

          validatedItems.push({
            menuId: menuObj.id,
            name: menuObj.name,
            qty,
            unitPrice,
            rice: item.rice || '正常飯量',
            flavors: Array.isArray(item.flavors) ? item.flavors : [],
            addons,
            isReward: false
          });
        }
      }

      if (!db.posSeq) db.posSeq = 26;
      const orderId = 'A' + (db.posSeq++);
      const cashReceived = payMethod === 'cash'
        ? Math.max(totalAmount, Number(body.cashReceived) || totalAmount)
        : totalAmount;
      const changeAmount = payMethod === 'cash' ? Math.max(0, cashReceived - totalAmount) : 0;

      let cust = null;
      if (phone.length >= 9) {
        cust = ensureCust(db, phone, body.customerName || '');
      }
      const customerName = String(body.customerName || '').trim() || (cust ? cust.name : `${dineType}客`);
      const phoneTail = phone.length >= 3 ? phone.slice(-3) : '現場';

      const order = {
        id: orderId,
        orderChannel: 'pos',
        dineType,
        createdAt: new Date().toISOString(),
        slot: dineType === '電話自取' ? '電話約定快取' : '現場現做',
        totalBentos,
        customerName,
        phone,
        phoneTail,
        source: '門市櫃檯POS',
        payMethod,
        payLabel: payMethod === 'linepay' ? '現場 LINE Pay 已收' : '現場現金已收',
        paymentStatus: 'paid',
        cashReceived,
        changeAmount,
        lineNotified: false,
        total: totalAmount,
        earnedPoints: cust ? totalBentos : 0,
        usedRewards: 0,
        pointsCredited: true,
        status: 'received',
        items: validatedItems
      };

      if (cust) {
        if (totalBentos > 0) cust.points += totalBentos;
        recordOrderToMemberHistory(cust, order);
      }

      db.orders.unshift(order);
      db.sourceStats['門市櫃檯POS'] = (db.sourceStats['門市櫃檯POS'] || 0) + 1;
      saveDb(db);
      emitLocalSse('order_created', { orderId: order.id, orderChannel: 'pos' });
      return makeJsonResponse(200, { ok: true, order, customer: cust });
    }

    if (method === 'POST' && route === '/api/kitchen/settings') {
      if (body.slotCapacity !== undefined) db.store.slotCapacity = Number(body.slotCapacity) || 10;
      if (typeof body.onlinePaused === 'boolean') db.store.onlinePaused = body.onlinePaused;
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
      emitLocalSse('order_created', { orderId: order.id, orderChannel: 'online' });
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
