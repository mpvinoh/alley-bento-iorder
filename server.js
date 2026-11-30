const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const QRCode = require('qrcode');

// Load .env if present
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx > 0) {
      const k = trimmed.slice(0, eqIdx).trim();
      const v = trimmed.slice(eqIdx + 1).trim();
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DB_PATH = path.join(__dirname, 'data', 'store-db.json');

// Runtime LINE Pay config
const linePayRuntime = {
  channelId: process.env.LINE_PAY_CHANNEL_ID || '',
  channelSecret: process.env.LINE_PAY_CHANNEL_SECRET || '',
  env: process.env.LINE_PAY_ENV === 'production' ? 'production' : 'sandbox'
};

// Runtime LINE Official Account (LIFF + Messaging API) config
const lineOaRuntime = {
  liffId: process.env.LINE_LIFF_ID || '',
  channelAccessToken: process.env.LINE_CHANNEL_ACCESS_TOKEN || '',
  addFriendUrl: process.env.LINE_OA_ADD_FRIEND_URL || ''
};

function getLinePayBaseUrl() {
  return linePayRuntime.env === 'production'
    ? 'https://api-pay.line.me'
    : 'https://sandbox-api-pay.line.me';
}

function isRealLinePayConfigured() {
  return Boolean(linePayRuntime.channelId && linePayRuntime.channelSecret);
}

function isLinePushConfigured() {
  return Boolean(lineOaRuntime.channelAccessToken);
}

function signLinePayV3(uri, bodyStr, nonce, channelSecret) {
  const message = channelSecret + uri + bodyStr + nonce;
  return crypto.createHmac('sha256', channelSecret).update(message).digest('base64');
}

async function callLinePayApi(uri, payloadObj) {
  const nonce = crypto.randomUUID();
  const bodyStr = JSON.stringify(payloadObj);
  const signature = signLinePayV3(uri, bodyStr, nonce, linePayRuntime.channelSecret);

  const response = await fetch(`${getLinePayBaseUrl()}${uri}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-LINE-ChannelId': linePayRuntime.channelId,
      'X-LINE-Authorization-Nonce': nonce,
      'X-LINE-Authorization': signature
    },
    body: bodyStr
  });

  return response.json();
}

async function sendLineMessagingPush(order, cust) {
  if (!cust || !cust.lineBound) return { sent: false, mode: 'unbound' };
  const itemsText = order.items.map(i => `${i.name} x${i.qty}`).join('、');

  if (isLinePushConfigured() && cust.lineUserId && !String(cust.lineUserId).startsWith('SIM-')) {
    try {
      const flexPayload = {
        to: cust.lineUserId,
        messages: [
          {
            type: 'flex',
            altText: `🍱 日和木盒便當：您的 #${order.id} 餐點已裝盒完成，請至快取窗領取！`,
            contents: {
              type: 'bubble',
              header: {
                type: 'box',
                layout: 'vertical',
                backgroundColor: '#06C755',
                contents: [
                  { type: 'text', text: '餐點已完成・請取餐', color: '#FFFFFF', weight: 'bold', size: 'sm' },
                  { type: 'text', text: `單號 #${order.id}`, color: '#FFFFFF', weight: 'bold', size: 'xxl', margin: 'xs' }
                ]
              },
              body: {
                type: 'box',
                layout: 'vertical',
                spacing: 'sm',
                contents: [
                  { type: 'text', text: `${order.customerName} 您好，現做木盒便當已備妥！`, weight: 'bold', size: 'md', wrap: true },
                  { type: 'text', text: `餐點：${itemsText}`, size: 'sm', color: '#555555', wrap: true },
                  { type: 'text', text: `狀態：${order.payLabel}（復興南路7-11旁巷內30m）`, size: 'xs', color: '#888888', wrap: true, margin: 'md' }
                ]
              }
            }
          }
        ]
      };

      const resp = await fetch('https://api.line.me/v2/bot/message/push', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${lineOaRuntime.channelAccessToken}`
        },
        body: JSON.stringify(flexPayload)
      });

      if (resp.ok) return { sent: true, mode: 'official_line_api' };
    } catch (err) {
      console.error('LINE Push error:', err);
    }
  }

  return { sent: true, mode: 'simulated_line_push' };
}

async function sendLineCareCouponPush(cust) {
  if (!cust || !cust.lineBound) return { sent: false };
  if (isLinePushConfigured() && cust.lineUserId && !String(cust.lineUserId).startsWith('SIM-')) {
    try {
      await fetch('https://api.line.me/v2/bot/message/push', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${lineOaRuntime.channelAccessToken}`
        },
        body: JSON.stringify({
          to: cust.lineUserId,
          messages: [
            {
              type: 'text',
              text: `🍱 ${cust.name}您好！好一陣子沒見到您了，本週透過 LINE 預訂您最愛的便當，免費招待「香Q滷蛋」乙顆喔！`
            }
          ]
        })
      });
      return { sent: true, mode: 'official_line_api' };
    } catch (_) {}
  }
  return { sent: true, mode: 'simulated_line_push' };
}

// ==================== INITIAL SEED DATABASE ====================
function daysAgoIso(days) {
  return new Date(Date.now() - days * 86400000).toISOString();
}

function createInitialDb() {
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

// ==================== MEMBER CRM & PREFERENCE ANALYTICS ENGINE ====================
function computeAnalytics(db) {
  const dishCounts = {};
  const dishRevenue = {};
  db.menu.forEach(m => {
    dishCounts[m.id] = 0;
    dishRevenue[m.id] = 0;
  });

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

    const daysSince = latestTs > 0
      ? Math.max(0, Math.floor((Date.now() - latestTs) / 86400000))
      : 0;
    const isDormant = orderCount >= 2 && daysSince >= 14;
    if (isDormant) dormantCount += 1;

    // Favorite dish
    let favMenuId = '';
    let favCount = 0;
    let memberBentoTotal = 0;
    for (const [mId, cnt] of Object.entries(perMemberDish)) {
      memberBentoTotal += cnt;
      if (cnt > favCount) {
        favCount = cnt;
        favMenuId = mId;
      }
    }
    const favMenuObj = db.menu.find(m => m.id === favMenuId);
    const favPct = memberBentoTotal > 0 ? Math.round((favCount / memberBentoTotal) * 100) : 0;

    // Habit tags (combine saved preferences + top ordered habits)
    const habitSet = new Set();
    if (c.preferences?.rice && c.preferences.rice !== '正常飯量') {
      habitSet.add(c.preferences.rice);
    }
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
    label,
    count,
    pct: Math.round((count / safeBentoTotal) * 100)
  }));

  const flavorBreakdown = Object.entries(flavorCounts)
    .map(([label, count]) => ({
      label,
      count,
      pct: Math.round((count / safeBentoTotal) * 100)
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

function loadDb() {
  try {
    if (fs.existsSync(DB_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
      if (parsed.schemaVersion === 3) return parsed;
    }
  } catch (err) {
    console.error('Failed loading DB, creating fresh copy:', err);
  }
  const initial = createInitialDb();
  saveDb(initial);
  return initial;
}

function saveDb(data) {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const tmp = DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, DB_PATH);
}

const db = loadDb();
const pendingOtps = new Map();
const sseClients = new Set();

function broadcastEvent(eventType, payload = {}) {
  const msg = `data: ${JSON.stringify({ type: eventType, payload, ts: Date.now() })}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(msg);
    } catch (_) {
      sseClients.delete(res);
    }
  }
}

function normalizePhone(raw = '') {
  return String(raw).replace(/\D/g, '');
}

function getOrCreateCustomer(rawPhone, name = '') {
  const phone = normalizePhone(rawPhone);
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
    if (!db.customers[phone].preferences) {
      db.customers[phone].preferences = { rice: '正常飯量', flavors: [] };
    }
    if (!Array.isArray(db.customers[phone].orderHistory)) {
      db.customers[phone].orderHistory = [];
    }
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

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 1e6) req.destroy();
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

function getRequestOrigin(req) {
  if (process.env.PUBLIC_BASE_URL) {
    return process.env.PUBLIC_BASE_URL.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = (req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`).split(',')[0].trim();
  return `${proto}://${host}`;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function renderLinePaySandboxHtml(order, transactionId) {
  const itemsHtml = order.items.map(it => `
    <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #f1f5f9;font-size:14px;color:#334155;">
      <span>${it.name} × ${it.qty}</span>
      <span style="font-weight:600;">NT$ ${it.unitPrice * it.qty}</span>
    </div>
  `).join('');

  const confirmHref = `/api/linepay/confirm?transactionId=${encodeURIComponent(transactionId)}&orderId=${encodeURIComponent(order.id)}`;
  const cancelHref = `/?linepay=cancel&orderId=${encodeURIComponent(order.id)}`;

  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>LINE Pay 付款授權｜日和木盒便當</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "PingFang TC", "Noto Sans TC", sans-serif; }
    body { background: #f4f6f8; color: #1e293b; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 20px; }
    .card { width: 100%; max-width: 400px; background: #fff; border-radius: 24px; overflow: hidden; box-shadow: 0 16px 40px rgba(15, 23, 42, 0.08); }
    .top { background: #06C755; color: #fff; padding: 24px 24px 20px; text-align: center; }
    .brand { font-size: 24px; font-weight: 800; letter-spacing: -0.02em; }
    .tag { display: inline-block; margin-top: 6px; padding: 3px 10px; border-radius: 999px; background: rgba(255,255,255,0.22); font-size: 12px; font-weight: 600; }
    .body { padding: 24px; }
    .merchant { font-size: 13px; color: #64748b; }
    .merchant strong { display: block; font-size: 18px; color: #0f172a; margin-top: 2px; }
    .amount-box { margin: 18px 0; padding: 16px; background: #f8fafc; border-radius: 16px; display: flex; justify-content: space-between; align-items: baseline; }
    .amount-box .lbl { font-size: 14px; color: #475569; font-weight: 600; }
    .amount-box .val { font-size: 28px; font-weight: 800; color: #06C755; }
    .btn-pay { display: block; width: 100%; padding: 15px; border-radius: 14px; background: #06C755; color: #fff; text-align: center; text-decoration: none; font-size: 16px; font-weight: 700; margin-top: 20px; transition: opacity 0.15s; }
    .btn-pay:hover { opacity: 0.92; }
    .btn-cancel { display: block; width: 100%; padding: 12px; text-align: center; text-decoration: none; font-size: 14px; color: #64748b; margin-top: 8px; }
    .note { margin-top: 16px; font-size: 12px; color: #94a3b8; line-height: 1.5; text-align: center; }
  </style>
</head>
<body>
  <div class="card">
    <div class="top">
      <div class="brand">LINE Pay</div>
      <div class="tag">Sandbox 線上付款確認</div>
    </div>
    <div class="body">
      <div class="merchant">
        特約商店
        <strong>${db.store.name}（單號 #${order.id}）</strong>
      </div>
      <div class="amount-box">
        <span class="lbl">應付總額</span>
        <span class="val">NT$ ${order.total}</span>
      </div>
      <div>${itemsHtml}</div>
      <a class="btn-pay" href="${confirmHref}">確認使用 LINE Pay 付款</a>
      <a class="btn-cancel" href="${cancelHref}">取消並返回商店</a>
      <p class="note">正式環境填入商店 Channel ID 與 Secret 後，將直接跳轉官方 LINE App 授權頁。</p>
    </div>
  </div>
</body>
</html>`;
}

// ==================== HTTP SERVER ====================
const server = http.createServer(async (req, res) => {
  try {
    const parsedUrl = new URL(req.url, 'http://localhost');
    const pathname = parsedUrl.pathname;

    // 1. SSE Endpoint
    if (req.method === 'GET' && pathname === '/api/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive'
      });
      res.write(`data: ${JSON.stringify({ type: 'connected', ts: Date.now() })}\n\n`);
      sseClients.add(res);
      req.on('close', () => sseClients.delete(res));
      return;
    }

    // 2. Vector SVG QR Code Endpoint
    if (req.method === 'GET' && pathname === '/api/qrcode') {
      const targetText = parsedUrl.searchParams.get('text') || getRequestOrigin(req);
      const svg = await QRCode.toString(targetText, {
        type: 'svg',
        margin: 1,
        width: 260,
        color: { dark: '#231E1A', light: '#FFFFFF' }
      });
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'no-cache'
      });
      return res.end(svg);
    }

    // 3. Customer Bootstrap
    if (req.method === 'GET' && pathname === '/api/bootstrap') {
      const phone = normalizePhone(parsedUrl.searchParams.get('phone') || '');
      const srcParam = parsedUrl.searchParams.get('src') || '';
      const customer = phone && db.customers[phone] ? db.customers[phone] : null;
      return sendJson(res, 200, {
        storeId: db.storeId,
        store: db.store,
        menu: db.menu,
        timeSlots: db.timeSlots,
        pollOptions: db.pollOptions,
        customer,
        srcParam,
        lineOa: {
          liffId: lineOaRuntime.liffId,
          addFriendUrl: lineOaRuntime.addFriendUrl,
          pushEnabled: isLinePushConfigured()
        },
        linePayMode: isRealLinePayConfigured() ? `official_${linePayRuntime.env}` : 'built_in_sandbox'
      });
    }

    // 4. Lookup Customer Profile & Order History
    if (req.method === 'GET' && pathname === '/api/customer') {
      const phone = normalizePhone(parsedUrl.searchParams.get('phone') || '');
      const customer = phone && db.customers[phone] ? db.customers[phone] : {
        phone,
        name: '',
        points: 0,
        otpVerified: false,
        votedPoll: false,
        lineBound: false,
        lineUserId: '',
        preferences: { rice: '正常飯量', flavors: [] },
        lastOrder: null,
        orderHistory: []
      };
      return sendJson(res, 200, { customer });
    }

    // 5. Save Member Dietary Preferences
    if (req.method === 'POST' && pathname === '/api/customer/preferences') {
      const body = await readJsonBody(req);
      const phone = normalizePhone(body.phone || '');
      if (phone.length < 9) {
        return sendJson(res, 400, { error: '請先登入會員門號' });
      }
      const cust = getOrCreateCustomer(phone, body.name || '');
      cust.preferences = {
        rice: body.rice || '正常飯量',
        flavors: Array.isArray(body.flavors) ? body.flavors : []
      };
      saveDb(db);
      broadcastEvent('customer_updated', { phone });
      return sendJson(res, 200, { ok: true, customer: cust });
    }

    // 6. Bind / 1-Tap Login with LINE Account
    if (req.method === 'POST' && pathname === '/api/line/bind') {
      const body = await readJsonBody(req);
      const phone = normalizePhone(body.phone || '') || '0912558829';
      const cust = getOrCreateCustomer(phone, body.displayName || '');
      const firstTimeBind = !cust.lineBound;
      cust.lineBound = true;
      cust.otpVerified = true;
      cust.lineUserId = body.lineUserId || cust.lineUserId || ('SIM-LINE-' + phone.slice(-4));
      if (firstTimeBind) {
        cust.points += 1;
      }
      saveDb(db);
      broadcastEvent('customer_updated', { phone });
      return sendJson(res, 200, {
        ok: true,
        bonusGranted: firstTimeBind,
        customer: cust
      });
    }

    // 7. Send OTP (Member Login & Cash Verification)
    if (req.method === 'POST' && pathname === '/api/otp/send') {
      const body = await readJsonBody(req);
      const phone = normalizePhone(body.phone);
      if (phone.length < 9) {
        return sendJson(res, 400, { error: '請輸入有效的 10 碼手機號碼' });
      }
      const code = '8888';
      pendingOtps.set(phone, code);
      return sendJson(res, 200, {
        ok: true,
        demoCode: code,
        message: '驗證碼已發送（測試驗證碼：8888）'
      });
    }

    // 8. Verify OTP (Completes Member Login)
    if (req.method === 'POST' && pathname === '/api/otp/verify') {
      const body = await readJsonBody(req);
      const phone = normalizePhone(body.phone);
      const code = String(body.code || '').trim();
      const expected = pendingOtps.get(phone) || '8888';
      if (code !== expected) {
        return sendJson(res, 400, { error: '驗證碼不正確，請輸入 8888' });
      }
      const cust = getOrCreateCustomer(phone, body.name);
      if (cust) {
        cust.otpVerified = true;
        saveDb(db);
      }
      pendingOtps.delete(phone);
      broadcastEvent('customer_updated', { phone });
      return sendJson(res, 200, { ok: true, customer: cust });
    }

    // 9. Create Order
    if (req.method === 'POST' && pathname === '/api/orders') {
      const body = await readJsonBody(req);
      const phone = normalizePhone(body.phone);
      const customerName = String(body.customerName || '').trim() || '貴賓';
      const payMethod = body.payMethod === 'cash' ? 'cash' : 'linepay';
      const slotLabel = String(body.slot || '');
      const source = String(body.source || 'Google搜尋/地圖');
      const rawItems = Array.isArray(body.items) ? body.items : [];

      if (phone.length < 9) {
        return sendJson(res, 400, { error: '請填寫正確的手機號碼以便取餐核對與累積會員點數' });
      }
      if (rawItems.length === 0) {
        return sendJson(res, 400, { error: '購物袋內還沒有餐點喔' });
      }

      const cust = getOrCreateCustomer(phone, customerName);

      if (source.includes('LINE') && !cust.lineBound) {
        cust.lineBound = true;
        cust.otpVerified = true;
        cust.lineUserId = cust.lineUserId || ('SIM-LINE-' + phone.slice(-4));
      }

      let totalBentos = 0;
      let paidBentos = 0;
      let usedRewards = 0;
      let totalAmount = 0;
      const validatedItems = [];

      const ADDON_PRICES = { '香Q滷蛋': 15, '古早味紅茶': 20, '主廚例湯': 25 };

      for (const item of rawItems) {
        const menuObj = db.menu.find(m => m.id === item.menuId);
        if (!menuObj) return sendJson(res, 400, { error: '部分餐點不存在，請重新整理頁面' });
        if (menuObj.soldOut) return sendJson(res, 400, { error: `抱歉，「${menuObj.name}」剛剛售完了` });

        const qty = Math.max(1, Math.min(20, Number(item.qty) || 1));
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
          qty,
          unitPrice,
          rice: item.rice || '正常飯量',
          flavors: Array.isArray(item.flavors) ? item.flavors : [],
          addons,
          isReward
        });
      }

      if (usedRewards > 0 && cust.points < usedRewards * 10) {
        return sendJson(res, 400, { error: '目前集點數不足以兌換免費排骨便當' });
      }

      if (payMethod === 'cash' && (totalBentos >= 3 || totalAmount >= 350)) {
        return sendJson(res, 400, { error: '單筆滿 3 個便當或滿 350 元僅開放 LINE Pay 線上付款喔！' });
      }

      if (payMethod === 'cash' && !cust.otpVerified) {
        return sendJson(res, 400, { error: '首次使用到店付款請先完成手機驗證（或使用 LINE 一鍵登入免驗證）' });
      }

      const slotObj = db.timeSlots.find(s => s.label === slotLabel) ||
        db.timeSlots.find(s => s.booked + totalBentos <= db.store.slotCapacity) ||
        db.timeSlots[db.timeSlots.length - 1];

      if (slotObj.booked + totalBentos > db.store.slotCapacity) {
        return sendJson(res, 400, { error: `${slotObj.label} 名額已滿，請改選下一個取餐時段` });
      }

      const orderId = 'A' + (db.orderSeq++);
      const phoneTail = phone.slice(-3);

      const firstPaidItem = validatedItems.find(i => !i.isReward) || validatedItems[0];
      if (firstPaidItem) {
        const baseMenu = db.menu.find(m => m.id === firstPaidItem.menuId);
        cust.lastOrder = {
          menuId: firstPaidItem.menuId,
          name: baseMenu ? baseMenu.name : firstPaidItem.name,
          rice: firstPaidItem.rice,
          flavors: firstPaidItem.flavors,
          addons: firstPaidItem.addons
        };
      }

      if (payMethod === 'linepay' && totalAmount > 0) {
        const order = {
          id: orderId,
          createdAt: new Date().toISOString(),
          slot: slotObj.label,
          totalBentos,
          customerName,
          phone,
          phoneTail,
          source,
          payMethod: 'linepay',
          payLabel: 'LINE Pay 付款中',
          paymentStatus: 'pending',
          lineNotified: false,
          total: totalAmount,
          earnedPoints: paidBentos,
          usedRewards,
          pointsCredited: false,
          status: 'pending_payment',
          items: validatedItems
        };

        if (isRealLinePayConfigured()) {
          const origin = getRequestOrigin(req);
          const linePayload = {
            amount: totalAmount,
            currency: 'TWD',
            orderId: `${db.storeId}-${orderId}-${Date.now()}`,
            packages: [
              {
                id: 'bento-pkg-1',
                amount: totalAmount,
                name: db.store.name,
                products: validatedItems.map(it => ({
                  name: it.name,
                  quantity: it.qty,
                  price: it.unitPrice
                }))
              }
            ],
            redirectUrls: {
              confirmUrl: `${origin}/api/linepay/confirm?orderId=${encodeURIComponent(orderId)}`,
              cancelUrl: `${origin}/?linepay=cancel&orderId=${encodeURIComponent(orderId)}`
            }
          };

          const lpRes = await callLinePayApi('/v3/payments/request', linePayload);
          if (lpRes.returnCode !== '0000' || !lpRes.info?.paymentUrl?.web) {
            return sendJson(res, 502, {
              error: `LINE Pay 請求失敗 (${lpRes.returnCode || 'ERR'}): ${lpRes.returnMessage || '請檢查商店金鑰設定'}`
            });
          }

          order.lineTransactionId = String(lpRes.info.transactionId);
          db.orders.unshift(order);
          saveDb(db);
          return sendJson(res, 200, {
            ok: true,
            paymentRequired: true,
            paymentUrl: lpRes.info.paymentUrl.web,
            order
          });
        } else {
          const simTxId = 'SIM-' + Date.now();
          order.lineTransactionId = simTxId;
          db.orders.unshift(order);
          saveDb(db);
          return sendJson(res, 200, {
            ok: true,
            paymentRequired: true,
            paymentUrl: `/linepay-sandbox?orderId=${encodeURIComponent(orderId)}&transactionId=${encodeURIComponent(simTxId)}`,
            order
          });
        }
      }

      if (usedRewards > 0) {
        cust.points = Math.max(0, cust.points - usedRewards * 10);
      }
      slotObj.booked += totalBentos;
      db.sourceStats[source] = (db.sourceStats[source] || 0) + 1;

      const isZeroPaid = totalAmount === 0;
      if (isZeroPaid && paidBentos > 0) {
        cust.points += paidBentos;
      }

      const order = {
        id: orderId,
        createdAt: new Date().toISOString(),
        slot: slotObj.label,
        totalBentos,
        customerName,
        phone,
        phoneTail,
        source,
        payMethod: isZeroPaid ? 'reward' : 'cash',
        payLabel: isZeroPaid ? '集點全額兌換' : '到店付款',
        paymentStatus: isZeroPaid ? 'paid' : 'unpaid_pickup',
        lineNotified: false,
        total: totalAmount,
        earnedPoints: paidBentos,
        usedRewards,
        pointsCredited: isZeroPaid,
        status: 'received',
        items: validatedItems
      };

      db.orders.unshift(order);
      recordOrderToMemberHistory(cust, order);
      saveDb(db);
      broadcastEvent('order_created', { orderId: order.id });

      return sendJson(res, 200, {
        ok: true,
        paymentRequired: false,
        order,
        customer: cust
      });
    }

    // 10. Built-in LINE Pay Sandbox Screen
    if (req.method === 'GET' && pathname === '/linepay-sandbox') {
      const orderId = parsedUrl.searchParams.get('orderId') || '';
      const txId = parsedUrl.searchParams.get('transactionId') || '';
      const order = db.orders.find(o => o.id === orderId);
      if (!order) {
        res.writeHead(302, { Location: '/' });
        return res.end();
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(renderLinePaySandboxHtml(order, txId));
    }

    // 11. LINE Pay Confirm Callback
    if (req.method === 'GET' && pathname === '/api/linepay/confirm') {
      const orderId = parsedUrl.searchParams.get('orderId') || '';
      const transactionId = parsedUrl.searchParams.get('transactionId') || '';
      const order = db.orders.find(o => o.id === orderId);

      if (!order) {
        res.writeHead(302, { Location: '/' });
        return res.end();
      }

      if (order.paymentStatus !== 'paid') {
        if (isRealLinePayConfigured() && !String(transactionId).startsWith('SIM-')) {
          const confirmRes = await callLinePayApi(`/v3/payments/${transactionId}/confirm`, {
            amount: order.total,
            currency: 'TWD'
          });
          if (confirmRes.returnCode !== '0000') {
            res.writeHead(302, { Location: `/?linepay=error&msg=${encodeURIComponent(confirmRes.returnMessage || '付款確認失敗')}` });
            return res.end();
          }
        }

        order.paymentStatus = 'paid';
        order.payLabel = 'LINE Pay 已付';
        order.status = 'received';
        order.lineTransactionId = transactionId || order.lineTransactionId;

        const cust = getOrCreateCustomer(order.phone, order.customerName);
        if (cust) {
          if (order.usedRewards > 0) {
            cust.points = Math.max(0, cust.points - order.usedRewards * 10);
          }
          if (!order.pointsCredited && order.earnedPoints > 0) {
            cust.points += order.earnedPoints;
            order.pointsCredited = true;
          }
          recordOrderToMemberHistory(cust, order);
        }

        const slotObj = db.timeSlots.find(s => s.label === order.slot);
        if (slotObj) {
          slotObj.booked += (order.totalBentos || order.items.reduce((s, i) => s + i.qty, 0));
        }
        db.sourceStats[order.source] = (db.sourceStats[order.source] || 0) + 1;

        saveDb(db);
        broadcastEvent('order_created', { orderId: order.id });
      }

      res.writeHead(302, { Location: `/?orderId=${encodeURIComponent(order.id)}&paid=1` });
      return res.end();
    }

    // 12. Get Single Order Status
    if (req.method === 'GET' && pathname.startsWith('/api/orders/')) {
      const id = decodeURIComponent(pathname.slice('/api/orders/'.length));
      const order = db.orders.find(o => o.id === id);
      if (!order) return sendJson(res, 404, { error: '找不到此筆訂單' });
      const cust = db.customers[order.phone] || null;
      return sendJson(res, 200, { order, customer: cust });
    }

    // 13. Side Dish Wish Poll Vote
    if (req.method === 'POST' && pathname === '/api/poll/vote') {
      const body = await readJsonBody(req);
      const phone = normalizePhone(body.phone || '');
      const choices = Array.isArray(body.choices) ? body.choices.slice(0, 3) : [];
      if (choices.length === 0) {
        return sendJson(res, 400, { error: '請至少選擇 1 樣喜歡的配菜' });
      }
      for (const id of choices) {
        const opt = db.pollOptions.find(o => o.id === id);
        if (opt) opt.votes += 1;
      }
      let bonusGranted = false;
      let cust = null;
      if (phone.length >= 9) {
        cust = getOrCreateCustomer(phone, body.name || '');
        if (cust && !cust.votedPoll) {
          cust.votedPoll = true;
          cust.points += 1;
          bonusGranted = true;
        }
      }
      saveDb(db);
      broadcastEvent('poll_updated', {});
      return sendJson(res, 200, {
        ok: true,
        bonusGranted,
        pollOptions: db.pollOptions,
        customer: cust
      });
    }

    // 14. Kitchen State (Includes Full Member CRM & Preference Analytics!)
    if (req.method === 'GET' && pathname === '/api/kitchen/state') {
      const visibleOrders = db.orders.filter(o => o.status !== 'pending_payment');
      return sendJson(res, 200, {
        origin: getRequestOrigin(req),
        store: db.store,
        menu: db.menu,
        timeSlots: db.timeSlots,
        orders: visibleOrders,
        pollOptions: db.pollOptions,
        sourceStats: db.sourceStats,
        analytics: computeAnalytics(db),
        lineOaStatus: {
          liffId: lineOaRuntime.liffId,
          addFriendUrl: lineOaRuntime.addFriendUrl,
          pushConfigured: isLinePushConfigured()
        },
        linePayStatus: {
          configured: isRealLinePayConfigured(),
          env: linePayRuntime.env,
          channelIdMasked: linePayRuntime.channelId
            ? linePayRuntime.channelId.slice(0, 4) + '****'
            : ''
        }
      });
    }

    // 15. Kitchen Send Dormant Member Care Coupon Push
    if (req.method === 'POST' && pathname.startsWith('/api/kitchen/members/') && pathname.endsWith('/nudge')) {
      const parts = pathname.split('/');
      const phone = normalizePhone(decodeURIComponent(parts[4]));
      const cust = db.customers[phone];
      if (!cust) return sendJson(res, 404, { error: '找不到此會員' });
      const pushRes = await sendLineCareCouponPush(cust);
      cust.nudgedAt = new Date().toISOString();
      saveDb(db);
      broadcastEvent('customer_updated', { phone });
      return sendJson(res, 200, { ok: true, pushRes });
    }

    // 16. Kitchen Advance Order Status
    if (req.method === 'POST' && pathname.startsWith('/api/kitchen/orders/') && pathname.endsWith('/advance')) {
      const parts = pathname.split('/');
      const orderId = decodeURIComponent(parts[4]);
      const order = db.orders.find(o => o.id === orderId);
      if (!order) return sendJson(res, 404, { error: '找不到訂單' });

      let linePushResult = null;

      if (order.status === 'received') {
        order.status = 'packing';
      } else if (order.status === 'packing') {
        order.status = 'ready';
        const cust = db.customers[order.phone];
        linePushResult = await sendLineMessagingPush(order, cust);
        if (linePushResult.sent) {
          order.lineNotified = true;
        }
      } else if (order.status === 'ready') {
        order.status = 'completed';
        if (order.paymentStatus === 'unpaid_pickup') {
          order.paymentStatus = 'paid';
          order.payLabel = '到店已收款';
        }
        if (!order.pointsCredited && order.earnedPoints > 0) {
          const cust = getOrCreateCustomer(order.phone, order.customerName);
          if (cust) cust.points += order.earnedPoints;
          order.pointsCredited = true;
        }
      }

      saveDb(db);
      broadcastEvent('order_updated', {
        orderId: order.id,
        status: order.status,
        phone: order.phone,
        customerName: order.customerName,
        lineNotified: Boolean(order.lineNotified)
      });
      return sendJson(res, 200, { ok: true, order, linePushResult });
    }

    // 17. Kitchen Toggle Menu Sold-Out
    if (req.method === 'POST' && pathname.startsWith('/api/kitchen/menu/') && pathname.endsWith('/toggle')) {
      const parts = pathname.split('/');
      const menuId = decodeURIComponent(parts[4]);
      const item = db.menu.find(m => m.id === menuId);
      if (!item) return sendJson(res, 404, { error: '找不到餐點' });

      item.soldOut = !item.soldOut;
      saveDb(db);
      broadcastEvent('menu_updated', { menuId: item.id, soldOut: item.soldOut });
      return sendJson(res, 200, { ok: true, item });
    }

    // 18. Kitchen Update Settings
    if (req.method === 'POST' && pathname === '/api/kitchen/settings') {
      const body = await readJsonBody(req);
      if (body.slotCapacity !== undefined) {
        db.store.slotCapacity = Math.max(4, Math.min(50, Number(body.slotCapacity) || 10));
      }
      if (typeof body.dailySideDishes === 'string' && body.dailySideDishes.trim()) {
        db.store.dailySideDishes = body.dailySideDishes.trim();
      }
      if (body.resetSlots === true) {
        db.timeSlots.forEach(s => { s.booked = 0; });
      }
      if (typeof body.lineLiffId === 'string') {
        lineOaRuntime.liffId = body.lineLiffId.trim();
      }
      if (typeof body.lineChannelAccessToken === 'string') {
        lineOaRuntime.channelAccessToken = body.lineChannelAccessToken.trim();
      }
      if (typeof body.lineAddFriendUrl === 'string') {
        lineOaRuntime.addFriendUrl = body.lineAddFriendUrl.trim();
      }
      if (typeof body.linePayChannelId === 'string' && typeof body.linePayChannelSecret === 'string') {
        linePayRuntime.channelId = body.linePayChannelId.trim();
        linePayRuntime.channelSecret = body.linePayChannelSecret.trim();
        if (body.linePayEnv === 'production' || body.linePayEnv === 'sandbox') {
          linePayRuntime.env = body.linePayEnv;
        }
      }
      saveDb(db);
      broadcastEvent('settings_updated', {});
      return sendJson(res, 200, {
        ok: true,
        store: db.store,
        linePayConfigured: isRealLinePayConfigured(),
        linePushConfigured: isLinePushConfigured()
      });
    }

    // 19. Static Files Serving
    let relPath = pathname === '/' ? '/index.html' : pathname;
    const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
    const filePath = path.join(PUBLIC_DIR, safePath);

    if (filePath.startsWith(PUBLIC_DIR) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': ext === '.jpg' ? 'public, max-age=3600' : 'no-cache'
      });
      return fs.createReadStream(filePath).pipe(res);
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
  } catch (err) {
    console.error('Server error:', err);
    sendJson(res, 500, { error: '伺服器發生錯誤，請稍後再試' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Hiyori Alley Bento iOrder server running at http://localhost:${PORT}`);
});
