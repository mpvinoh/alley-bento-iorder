(() => {
  const POSTER_PRESETS = {
    alley: {
      src: '119巷口立牌掃碼',
      headline: '指南路 119 巷內現炸排骨・雞排<br />手機掃碼先點・免排隊直接拿！',
      subcopy: '🎁 加 LINE 好友領 1 點，集滿 10 個免費送招牌「排骨飯」！'
    },
    campus: {
      src: '政大傳單掃碼',
      headline: '政大同學下課免排隊乾等！<br />線上預訂免費加飯＋買 10 送 1',
      subcopy: '🎓 幫室友一起訂也能全部累點在你帳號，集滿 10 個免費換排骨飯！'
    },
    counter: {
      src: '店內櫃檯掃碼',
      headline: '加入政大排骨王 LINE 熟客點餐<br />下次通勤下課 5 秒預訂免現場等',
      subcopy: '💬 開啟 LINE 自動出餐通知，現炸裝盒完成立刻傳訊提醒取餐！'
    }
  };

  const STANDALONE_ADDONS = [
    { name: '單點排骨', price: 65 },
    { name: '單點燒肉', price: 70 },
    { name: '單點炸雞腿', price: 80 },
    { name: '單點滷雞腿', price: 65 },
    { name: '單點青菜', price: 20 },
    { name: '單點白飯', price: 15 }
  ];

  const POS_FLAVORS = ['加辣菜脯', '不要滷汁', '主菜分裝'];
  const PRINTER_CFG_KEY = 'porkking_printer_cfg_v1';

  function loadPrinterCfg() {
    try {
      const raw = localStorage.getItem(PRINTER_CFG_KEY);
      if (raw) return { driver: 'preview', autoPrintOnline: true, kickDrawer: true, ...JSON.parse(raw) };
    } catch (_) {}
    return { driver: 'preview', autoPrintOnline: true, kickDrawer: true };
  }

  const state = {
    activeTab: 'pos',
    orderChannelFilter: 'all', // 'all' | 'online' | 'pos'
    posterPreset: 'alley',
    crmFilter: 'all',
    crmSearch: '',
    origin: window.location.origin,
    soundOn: true,
    showCompleted: false,
    store: { name: '政大排骨王', slotCapacity: 10, dailySideDishes: '', onlinePaused: false },
    menu: [],
    timeSlots: [],
    orders: [],
    pollOptions: [],
    sourceStats: {},
    analytics: null,
    lineOaStatus: { liffId: '', addFriendUrl: '', pushConfigured: false },
    linePayStatus: { configured: false, env: 'sandbox', channelIdMasked: '' },
    knownOrderIds: new Set(),

    // Counter POS state
    pos: {
      dineType: '現場外帶',
      payMethod: 'cash',
      cashReceived: 0,
      phone: '',
      cart: [],
      submitting: false
    },

    // Thermal Printer state
    printer: loadPrinterCfg(),
    usbDevice: null,
    currentReceiptPlain: '',
    currentReceiptKickDrawer: false
  };

  function showToast(msg) {
    const stack = document.getElementById('toast-stack');
    const el = document.createElement('div');
    el.className = 'toast-pill';
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  function playChime() {
    if (!state.soundOn) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const now = ctx.currentTime;
      [659.25, 880, 1046.5].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.12);
        gain.gain.setValueAtTime(0.15, now + idx * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.34);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.12);
        osc.stop(now + idx * 0.12 + 0.36);
      });
    } catch (_) {}
  }

  function formatTimeHHMM(isoStr) {
    const d = isoStr ? new Date(isoStr) : new Date();
    if (isNaN(d.getTime())) return '';
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function getOrderChannel(o) {
    if (o.orderChannel) return o.orderChannel;
    return String(o.id || '').startsWith('W') ? 'online' : 'pos';
  }

  // ==================== 80MM THERMAL RECEIPT & HARDWARE DRIVER ENGINE ====================
  function buildOrderThermalHtml(o) {
    const isPos = getOrderChannel(o) === 'pos';
    const channelLabel = isPos ? `門市・${o.dineType || '現場外帶'}` : '網路預訂自取';
    const timeStr = formatTimeHHMM(o.createdAt);
    const isPaid = o.paymentStatus === 'paid';
    const totalBentoCount = (o.items || []).reduce((s, i) => s + (Number(i.qty) || 1), 0);

    const itemsRows = (o.items || []).map(it => {
      const mods = [];
      if (!it.isStandaloneAddon && it.rice && it.rice !== '正常飯量') mods.push(it.rice);
      (it.flavors || []).forEach(f => mods.push(f));
      (it.addons || []).forEach(a => mods.push(`+${a}`));

      return `
        <div style="padding:7px 0;border-bottom:1px dashed #d4d4d8;">
          <div style="display:flex;justify-content:space-between;align-items:baseline;font-size:1.08rem;font-weight:800;">
            <span>■ ${it.name}</span>
            <span style="font-size:1.18rem;">×${it.qty}</span>
          </div>
          ${mods.length > 0
            ? `<div style="margin-top:4px;font-size:0.88rem;font-weight:800;color:#111;">
                 &gt;&gt; ${mods.map(m => `<span style="display:inline-block;padding:1px 6px;border:1.5px solid #111;border-radius:4px;margin-right:4px;">${m}</span>`).join('')}
               </div>`
            : ''
          }
        </div>
      `;
    }).join('');

    const cashDetail = isPos && o.payMethod === 'cash' && o.cashReceived
      ? `<div style="font-size:0.78rem;color:#3f3f46;margin-top:2px;">收現 NT$ ${o.cashReceived} ｜ 找零 NT$ ${o.changeAmount || 0}</div>`
      : '';

    const summaryLine = (o.items || []).map(i => `${i.name}x${i.qty}`).join('、');

    return `
      <div class="thermal-slip">
        <div class="thermal-banner-invert">
          <span style="font-size:0.88rem;">【${channelLabel}】</span>
          <span style="font-size:1.45rem;letter-spacing:-0.02em;">#${o.id}</span>
        </div>

        <div style="margin-top:8px;padding-bottom:8px;border-bottom:2px solid #111;font-size:0.84rem;font-weight:700;">
          <div>取餐：<strong>${o.slot}</strong></div>
          <div>顧客：${o.customerName}${o.phoneTail && o.phoneTail !== '現場' ? `（末三碼 ${o.phoneTail}）` : ''}</div>
          <div style="font-size:0.76rem;color:#52525b;font-weight:600;">進單時間：${timeStr} ｜ 來源：${o.source}</div>
        </div>

        <div style="margin-top:4px;">
          ${itemsRows}
        </div>

        <div style="margin-top:10px;display:flex;justify-content:space-between;align-items:baseline;">
          <span style="font-size:0.84rem;font-weight:700;">共 ${totalBentoCount} 項</span>
          <span style="font-size:1.12rem;font-weight:800;">${isPaid ? o.payLabel : `待收現金 NT$ ${o.total}`}</span>
        </div>
        <div style="text-align:right;font-size:0.95rem;font-weight:800;">合計：NT$ ${o.total}</div>
        ${cashDetail}

        <div class="thermal-cut-divider">
          <span>✂ 自動半切刀撕線（顧客取餐聯）</span>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div>
            <div style="font-size:0.78rem;font-weight:800;">${state.store.name || '政大排骨王'}・取餐號碼牌</div>
            <div style="font-size:0.74rem;color:#52525b;">${isPaid ? `已付款 (${o.payLabel})` : `取餐待付 NT$ ${o.total}`}</div>
          </div>
          <div style="font-size:1.6rem;font-weight:900;">#${o.id}</div>
        </div>
        <div style="margin-top:5px;font-size:0.76rem;color:#27272a;line-height:1.4;">
          明細：${summaryLine}（共 NT$ ${o.total}）
        </div>
      </div>
    `;
  }

  function buildOrderPlainReceipt(o) {
    const isPos = getOrderChannel(o) === 'pos';
    const channelLabel = isPos ? `門市-${o.dineType || '現場外帶'}` : '網路預訂自取';
    const isPaid = o.paymentStatus === 'paid';
    const lines = [
      '================================',
      ` 【${channelLabel}】  單號 #${o.id}`,
      ` 取餐: ${o.slot}`,
      ` 顧客: ${o.customerName}${o.phoneTail && o.phoneTail !== '現場' ? ` (末碼${o.phoneTail})` : ''}`,
      ` 時間: ${formatTimeHHMM(o.createdAt)}`,
      '--------------------------------'
    ];
    for (const it of (o.items || [])) {
      lines.push(` ■ ${it.name}   x${it.qty}`);
      const mods = [];
      if (!it.isStandaloneAddon && it.rice && it.rice !== '正常飯量') mods.push(`[${it.rice}]`);
      (it.flavors || []).forEach(f => mods.push(`[${f}]`));
      (it.addons || []).forEach(a => mods.push(`[+${a}]`));
      if (mods.length > 0) {
        lines.push(`   >> ${mods.join(' ')}`);
      }
    }
    lines.push('--------------------------------');
    lines.push(` 狀態: ${isPaid ? o.payLabel : '待收款'}`);
    lines.push(` 總計: NT$ ${o.total}`);
    if (isPos && o.payMethod === 'cash' && o.cashReceived) {
      lines.push(` 收現: NT$ ${o.cashReceived} / 找零: NT$ ${o.changeAmount || 0}`);
    }
    lines.push('--------- (自動切刀撕線) -------');
    lines.push(` ${state.store.name || '政大排骨王'} 取餐聯  #${o.id}`);
    lines.push(` ${(o.items || []).map(i => `${i.name}x${i.qty}`).join(', ')}`);
    lines.push(` 應付/已付: NT$ ${o.total}`);
    lines.push('================================\n\n\n');
    return lines.join('\n');
  }

  function triggerBrowser80mmPrint(htmlContent) {
    const stage = document.getElementById('thermal-print-stage');
    stage.innerHTML = htmlContent;
    document.body.classList.add('printing-receipt');
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.body.classList.remove('printing-receipt');
      }, 400);
    }, 60);
  }

  function sendToRawBt(plainText) {
    try {
      const utf8Bytes = new TextEncoder().encode(plainText);
      let bin = '';
      utf8Bytes.forEach(b => { bin += String.fromCharCode(b); });
      const b64 = btoa(bin);
      window.location.href = `rawbt:data:text/plain;charset=utf-8;base64,${b64}`;
      showToast('📱 已發送列印指令至 Android RawBT 出單服務');
    } catch (e) {
      showToast('RawBT 呼叫失敗，請確認平板已安裝 RawBT App');
    }
  }

  async function sendToWebUsb(plainText, kickDrawer = false) {
    if (!state.usbDevice) {
      showToast('尚未配對 USB 出單機，已顯示畫面預覽');
      return false;
    }
    try {
      if (!state.usbDevice.opened) await state.usbDevice.open();
      if (state.usbDevice.configuration === null) await state.usbDevice.selectConfiguration(1);
      const iface = state.usbDevice.configuration.interfaces[0];
      await state.usbDevice.claimInterface(iface.interfaceNumber);
      const outEp = iface.alternate.endpoints.find(e => e.direction === 'out');
      if (!outEp) throw new Error('找不到輸出端點');

      const chunks = [new Uint8Array([0x1B, 0x40])]; // ESC @ init
      if (kickDrawer && state.printer.kickDrawer) {
        chunks.push(new Uint8Array([0x1B, 0x70, 0x00, 0x19, 0xFA])); // Kick RJ11 cash drawer
      }
      chunks.push(new TextEncoder().encode(plainText));
      chunks.push(new Uint8Array([0x1D, 0x56, 0x42, 0x00])); // GS V B 0 partial cut

      const totalLen = chunks.reduce((s, c) => s + c.length, 0);
      const payload = new Uint8Array(totalLen);
      let offset = 0;
      for (const c of chunks) {
        payload.set(c, offset);
        offset += c.length;
      }
      await state.usbDevice.transferOut(outEp.endpointNumber, payload);
      showToast('🖨️ USB 出單機已自動吐單切紙！');
      return true;
    } catch (err) {
      console.warn('WebUSB print error:', err);
      showToast('USB 出單機連線中斷，請重新配對或改用系統列印');
      return false;
    }
  }

  function dispatchThermalReceipt(htmlContent, plainText, titleText, options = {}) {
    state.currentReceiptPlain = plainText;
    state.currentReceiptKickDrawer = Boolean(options.kickDrawer);

    document.getElementById('receipt-modal-title').textContent = titleText || '🖨️ 80mm 熱感應出單機吐單預覽';
    document.getElementById('receipt-preview-container').innerHTML = htmlContent;
    document.getElementById('thermal-print-stage').innerHTML = htmlContent;

    const drv = state.printer.driver;
    if (drv === 'kiosk') {
      triggerBrowser80mmPrint(htmlContent);
    } else if (drv === 'rawbt') {
      sendToRawBt(plainText);
    } else if (drv === 'webusb') {
      sendToWebUsb(plainText, options.kickDrawer);
    }

    // Always show the tactile 80mm receipt modal in preview mode or when manually clicked
    if (drv === 'preview' || !options.autoTriggered) {
      document.getElementById('modal-receipt-preview').classList.remove('hidden');
    }
  }

  function dispatchOrderReceipt(order, options = {}) {
    const html = buildOrderThermalHtml(order);
    const plain = buildOrderPlainReceipt(order);
    const prefix = options.autoTriggered ? '🖨️ 自動吐單完成' : '🖨️ 補印廚房雙聯單';
    dispatchThermalReceipt(html, plain, `${prefix}｜單號 #${order.id}`, options);
  }

  // ==================== DAILY Z-REPORT (CLOSING SETTLEMENT) ====================
  function computeDailyZReport() {
    let posCount = 0, posRev = 0;
    let onlineCount = 0, onlineRev = 0;
    let cashTotal = 0, linePayTotal = 0, unpaidTotal = 0;
    const dishTally = {};

    for (const o of state.orders) {
      const ch = getOrderChannel(o);
      const amt = Number(o.total) || 0;
      if (ch === 'pos') {
        posCount += 1;
        posRev += amt;
      } else {
        onlineCount += 1;
        onlineRev += amt;
      }

      if (o.paymentStatus === 'paid') {
        if (o.payMethod === 'linepay') linePayTotal += amt;
        else if (o.payMethod === 'cash') cashTotal += amt;
      } else {
        unpaidTotal += amt;
      }

      for (const it of (o.items || [])) {
        const cleanName = it.name.replace(/（10點兌換）/, '');
        dishTally[cleanName] = (dishTally[cleanName] || 0) + (Number(it.qty) || 1);
      }
    }

    const totalRev = posRev + onlineRev;
    const savedPlatformFee = Math.round(onlineRev * 0.05);
    const sortedDishes = Object.entries(dishTally).sort((a, b) => b[1] - a[1]);

    return {
      totalOrders: state.orders.length,
      totalRev,
      posCount,
      posRev,
      onlineCount,
      onlineRev,
      cashTotal,
      linePayTotal,
      unpaidTotal,
      savedPlatformFee,
      sortedDishes
    };
  }

  function buildZReportThermalHtml(z) {
    const now = new Date();
    const dateStr = `${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()} ${formatTimeHHMM(now.toISOString())}`;
    return `
      <div class="thermal-slip">
        <div class="thermal-banner-invert">
          <span>📊 政大排骨王 日結單</span>
          <span>Z-REPORT</span>
        </div>
        <div style="font-size:0.78rem;margin-top:6px;padding-bottom:8px;border-bottom:2px solid #111;">
          列印時間：${dateStr}<br />
          總單數：<strong>${z.totalOrders} 單</strong>
        </div>

        <div style="padding:8px 0;border-bottom:1px dashed #71717a;font-size:0.86rem;">
          <div style="display:flex;justify-content:space-between;"><span>🏪 門市櫃檯 POS (${z.posCount}單)</span><strong>NT$ ${z.posRev}</strong></div>
          <div style="display:flex;justify-content:space-between;margin-top:4px;"><span>📱 網路線上預訂 (${z.onlineCount}單)</span><strong>NT$ ${z.onlineRev}</strong></div>
          <div style="display:flex;justify-content:space-between;margin-top:6px;font-size:1.05rem;font-weight:900;">
            <span>今日營業總額</span><span>NT$ ${z.totalRev}</span>
          </div>
        </div>

        <div style="padding:8px 0;border-bottom:1px dashed #71717a;font-size:0.84rem;">
          <div style="font-weight:800;margin-bottom:4px;">【收款抽屜核對】</div>
          <div style="display:flex;justify-content:space-between;"><span>💵 抽屜實收現金</span><strong>NT$ ${z.cashTotal}</strong></div>
          <div style="display:flex;justify-content:space-between;margin-top:3px;"><span>💚 LINE Pay 入帳</span><strong>NT$ ${z.linePayTotal}</strong></div>
          ${z.unpaidTotal > 0 ? `<div style="display:flex;justify-content:space-between;margin-top:3px;"><span>⏳ 待取餐未收現</span><strong>NT$ ${z.unpaidTotal}</strong></div>` : ''}
        </div>

        <div style="padding:8px 0;font-size:0.82rem;">
          <div style="font-weight:800;margin-bottom:4px;">【各品項今日銷量】</div>
          ${z.sortedDishes.map(([name, cnt]) => `
            <div style="display:flex;justify-content:space-between;padding:2px 0;">
              <span>${name}</span><strong>${cnt} 份</strong>
            </div>
          `).join('')}
        </div>

        <div style="margin-top:8px;padding:7px;border:1.5px solid #111;border-radius:4px;font-size:0.76rem;font-weight:700;text-align:center;">
          ✨ 自建系統 0% 抽成<br />今日網路單已省下 5% 平台費：NT$ ${z.savedPlatformFee}
        </div>
      </div>
    `;
  }

  function openZReportModal() {
    const z = computeDailyZReport();
    document.getElementById('zreport-body').innerHTML = buildZReportThermalHtml(z);
    document.getElementById('modal-zreport').classList.remove('hidden');
  }

  // ==================== COUNTER 3-SECOND POS LOGIC ====================
  function getPosCartTotal() {
    return state.pos.cart.reduce((s, it) => s + it.unitPrice * it.qty, 0);
  }

  function getSmartCashOptions(total) {
    if (total <= 0) return [];
    const set = new Set([total]);
    const ceil50 = Math.ceil(total / 50) * 50;
    const ceil100 = Math.ceil(total / 100) * 100;
    if (ceil50 > total) set.add(ceil50);
    if (ceil100 > total) set.add(ceil100);
    if (500 > total) set.add(500);
    if (1000 > total) set.add(1000);
    if (total >= 1000) set.add(Math.ceil(total / 500) * 500);
    return Array.from(set).sort((a, b) => a - b).slice(0, 4);
  }

  function addPosMainDish(menuId) {
    const m = state.menu.find(x => x.id === menuId);
    if (!m || m.soldOut) return;
    // Merge only with unmodified normal line so custom lines stay separate
    const existing = state.pos.cart.find(
      it => !it.isStandaloneAddon && it.menuId === menuId && it.rice === '正常飯量' && it.flavors.length === 0
    );
    if (existing) {
      existing.qty += 1;
    } else {
      state.pos.cart.push({
        uid: 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        menuId: m.id,
        name: m.name,
        unitPrice: m.price,
        qty: 1,
        rice: '正常飯量',
        flavors: [],
        isStandaloneAddon: false
      });
    }
    syncPosCashDefault();
    renderPosTab();
  }

  function addPosStandaloneAddon(addonName, price) {
    const existing = state.pos.cart.find(it => it.isStandaloneAddon && it.addonName === addonName);
    if (existing) {
      existing.qty += 1;
    } else {
      state.pos.cart.push({
        uid: 'a_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        addonName,
        name: addonName,
        unitPrice: price,
        qty: 1,
        rice: '單點無飯',
        flavors: [],
        isStandaloneAddon: true
      });
    }
    syncPosCashDefault();
    renderPosTab();
  }

  function syncPosCashDefault() {
    const total = getPosCartTotal();
    if (state.pos.cashReceived < total) {
      state.pos.cashReceived = total;
    }
  }

  function renderPosTab() {
    document.getElementById('pos-ticket-heading').textContent = `🧾 ${state.pos.dineType}・新點單`;
    document.querySelectorAll('[data-pos-dine]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.posDine === state.pos.dineType);
    });

    // Tally per menuId in current cart
    const qtyByMenu = {};
    state.pos.cart.forEach(it => {
      if (!it.isStandaloneAddon) {
        qtyByMenu[it.menuId] = (qtyByMenu[it.menuId] || 0) + it.qty;
      }
    });

    const dishGrid = document.getElementById('pos-dish-grid');
    dishGrid.innerHTML = state.menu.map(m => {
      const q = qtyByMenu[m.id] || 0;
      return `
        <button type="button" class="pos-dish-tile" data-pos-add-dish="${m.id}" ${m.soldOut ? 'disabled' : ''}>
          ${q > 0 ? `<span class="pos-tile-qty">${q}</span>` : ''}
          <span class="tile-name">${m.name}</span>
          <span class="tile-price">${m.soldOut ? '已售完' : `NT$ ${m.price}`}</span>
        </button>
      `;
    }).join('');

    dishGrid.querySelectorAll('[data-pos-add-dish]').forEach(btn => {
      btn.onclick = () => addPosMainDish(btn.dataset.posAddDish);
    });

    const addonGrid = document.getElementById('pos-addon-grid');
    addonGrid.innerHTML = STANDALONE_ADDONS.map(a => `
      <button type="button" class="pos-addon-btn" data-pos-add-addon="${a.name}" data-pos-addon-price="${a.price}">
        <span>+${a.name}</span>
        <span style="color:var(--brand);">NT$ ${a.price}</span>
      </button>
    `).join('');

    addonGrid.querySelectorAll('[data-pos-add-addon]').forEach(btn => {
      btn.onclick = () => addPosStandaloneAddon(btn.dataset.posAddAddon, Number(btn.dataset.posAddonPrice));
    });

    // Render Right Cart List
    const cartEl = document.getElementById('pos-cart-list');
    if (state.pos.cart.length === 0) {
      cartEl.innerHTML = `
        <div style="padding:28px 14px;text-align:center;color:var(--text-muted);font-size:0.86rem;border:1.5px dashed var(--border-soft);border-radius:var(--radius-md);">
          點擊左側菜色按鈕即可 3 秒入單出紙
        </div>
      `;
    } else {
      cartEl.innerHTML = state.pos.cart.map(it => {
        const riceLess = it.rice === '飯少';
        const riceMore = it.rice === '免費加飯';
        return `
          <div class="pos-cart-item">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <div>
                <strong style="font-size:0.94rem;">${it.name}</strong>
                <span style="font-size:0.8rem;color:var(--text-secondary);margin-left:4px;">NT$ ${it.unitPrice * it.qty}</span>
              </div>
              <div class="qty-stepper" style="padding:3px 6px;gap:8px;">
                <button type="button" data-pos-dec="${it.uid}" style="width:26px;height:26px;">−</button>
                <span style="font-weight:800;font-size:0.88rem;min-width:16px;text-align:center;">${it.qty}</span>
                <button type="button" data-pos-inc="${it.uid}" style="width:26px;height:26px;">+</button>
              </div>
            </div>
            ${!it.isStandaloneAddon ? `
              <div class="pos-mod-row">
                <button type="button" class="pos-mod-chip ${riceLess ? 'active' : ''}" data-pos-rice="${it.uid}" data-rice-val="飯少">飯少</button>
                <button type="button" class="pos-mod-chip ${riceMore ? 'active' : ''}" data-pos-rice="${it.uid}" data-rice-val="免費加飯">加飯</button>
                ${POS_FLAVORS.map(fl => `
                  <button type="button" class="pos-mod-chip ${it.flavors.includes(fl) ? 'active' : ''}" data-pos-flavor="${it.uid}" data-flavor-val="${fl}">${fl}</button>
                `).join('')}
                ${it.qty >= 2 ? `<button type="button" class="pos-mod-chip" data-pos-split="${it.uid}" style="border-style:dashed;">拆1顆客製</button>` : ''}
              </div>
            ` : ''}
          </div>
        `;
      }).join('');

      cartEl.querySelectorAll('[data-pos-inc]').forEach(b => {
        b.onclick = () => {
          const item = state.pos.cart.find(x => x.uid === b.dataset.posInc);
          if (item) item.qty += 1;
          syncPosCashDefault();
          renderPosTab();
        };
      });

      cartEl.querySelectorAll('[data-pos-dec]').forEach(b => {
        b.onclick = () => {
          const idx = state.pos.cart.findIndex(x => x.uid === b.dataset.posDec);
          if (idx >= 0) {
            if (state.pos.cart[idx].qty > 1) state.pos.cart[idx].qty -= 1;
            else state.pos.cart.splice(idx, 1);
          }
          syncPosCashDefault();
          renderPosTab();
        };
      });

      cartEl.querySelectorAll('[data-pos-rice]').forEach(b => {
        b.onclick = () => {
          const item = state.pos.cart.find(x => x.uid === b.dataset.posRice);
          if (!item) return;
          const target = b.dataset.riceVal;
          item.rice = item.rice === target ? '正常飯量' : target;
          renderPosTab();
        };
      });

      cartEl.querySelectorAll('[data-pos-flavor]').forEach(b => {
        b.onclick = () => {
          const item = state.pos.cart.find(x => x.uid === b.dataset.posFlavor);
          if (!item) return;
          const fl = b.dataset.flavorVal;
          if (item.flavors.includes(fl)) {
            item.flavors = item.flavors.filter(x => x !== fl);
          } else {
            item.flavors.push(fl);
          }
          renderPosTab();
        };
      });

      cartEl.querySelectorAll('[data-pos-split]').forEach(b => {
        b.onclick = () => {
          const item = state.pos.cart.find(x => x.uid === b.dataset.posSplit);
          if (!item || item.qty < 2) return;
          item.qty -= 1;
          state.pos.cart.push({
            ...item,
            uid: 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            qty: 1,
            flavors: [...item.flavors]
          });
          renderPosTab();
        };
      });
    }

    // Payment & Smart Change Calculator
    const total = getPosCartTotal();
    document.getElementById('pos-pay-cash').classList.toggle('active', state.pos.payMethod === 'cash');
    document.getElementById('pos-pay-linepay').classList.toggle('active', state.pos.payMethod === 'linepay');

    const cashWrap = document.getElementById('pos-cash-calc-wrap');
    const changeDisplay = document.getElementById('pos-change-display');
    document.getElementById('pos-total-amount').textContent = `NT$ ${total}`;

    if (state.pos.payMethod === 'cash' && total > 0) {
      cashWrap.classList.remove('hidden');
      changeDisplay.classList.remove('hidden');
      const options = getSmartCashOptions(total);
      if (!options.includes(state.pos.cashReceived) && state.pos.cashReceived < total) {
        state.pos.cashReceived = total;
      }
      const change = Math.max(0, state.pos.cashReceived - total);
      document.getElementById('pos-cash-pills').innerHTML = options.map(amt => {
        const diff = amt - total;
        const label = diff === 0 ? `剛好 NT$ ${amt}` : `收 ${amt}（找 ${diff}）`;
        return `<button type="button" class="pos-cash-pill ${state.pos.cashReceived === amt ? 'active' : ''}" data-pos-cash-amt="${amt}">${label}</button>`;
      }).join('');

      document.querySelectorAll('[data-pos-cash-amt]').forEach(b => {
        b.onclick = () => {
          state.pos.cashReceived = Number(b.dataset.posCashAmt);
          renderPosTab();
        };
      });

      changeDisplay.innerHTML = `
        <div style="font-size:0.76rem;color:var(--text-secondary);font-weight:600;">收現 ${state.pos.cashReceived}・應找零</div>
        <div style="font-size:1.38rem;font-weight:800;color:var(--success);">NT$ ${change}</div>
      `;
    } else {
      cashWrap.classList.add('hidden');
      changeDisplay.innerHTML = `
        <div style="font-size:0.76rem;color:var(--text-secondary);font-weight:600;">收款方式</div>
        <div style="font-size:1rem;font-weight:800;color:var(--success);">${state.pos.payMethod === 'linepay' ? 'LINE Pay 免找零' : 'NT$ 0'}</div>
      `;
    }

    const submitBtn = document.getElementById('btn-pos-submit');
    submitBtn.disabled = total === 0 || state.pos.submitting;
    submitBtn.style.opacity = total === 0 ? '0.5' : '1';
    submitBtn.textContent = total > 0
      ? `🖨️ 結帳入單並吐出廚房單 (NT$ ${total})`
      : '🖨️ 請先點選左側餐點';

    // Render Bottom Live Mini-Queue
    const activeOrders = state.orders.filter(o => o.status !== 'completed');
    const miniEl = document.getElementById('pos-mini-queue');
    if (activeOrders.length === 0) {
      miniEl.innerHTML = `<div style="font-size:0.84rem;color:var(--text-muted);padding:10px 2px;">目前廚房無待出餐訂單</div>`;
    } else {
      miniEl.innerHTML = activeOrders.slice(0, 6).map(o => {
        const isPos = getOrderChannel(o) === 'pos';
        const summary = (o.items || []).map(i => `${i.name}×${i.qty}`).join('、');
        return `
          <div style="padding:12px 14px;border-radius:var(--radius-md);background:var(--bg-page);border:1px solid var(--border-soft);display:flex;flex-direction:column;justify-content:space-between;gap:8px;">
            <div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                <span style="font-weight:800;font-size:1.05rem;">#${o.id}</span>
                <span class="channel-badge ${isPos ? 'pos' : 'online'}">${isPos ? `🏪 ${o.dineType || '現場'}` : `📱 網路 ${o.slot}`}</span>
              </div>
              <div style="font-size:0.82rem;font-weight:700;margin-top:5px;">${summary}</div>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding-top:6px;border-top:1px dashed var(--border-soft);">
              <button type="button" class="pill-action" style="padding:5px 10px;font-size:0.76rem;" data-reprint-order="${o.id}">🖨️ 補印</button>
              <button type="button" class="btn-redeem" style="padding:6px 12px;font-size:0.76rem;" data-advance-order="${o.id}">
                ${o.status === 'received' ? '裝盒 ➔' : o.status === 'packing' ? '可取餐 ➔' : '完成交件 ✓'}
              </button>
            </div>
          </div>
        `;
      }).join('');
      bindOrderActionButtons(miniEl);
    }
  }

  async function submitPosOrder() {
    if (state.pos.cart.length === 0 || state.pos.submitting) return;
    state.pos.submitting = true;
    renderPosTab();

    try {
      const total = getPosCartTotal();
      const phoneVal = document.getElementById('pos-member-phone').value.trim();
      const res = await fetch('/api/kitchen/pos/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dineType: state.pos.dineType,
          payMethod: state.pos.payMethod,
          cashReceived: state.pos.payMethod === 'cash' ? Math.max(total, state.pos.cashReceived) : total,
          phone: phoneVal,
          items: state.pos.cart
        })
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || '點單失敗');
        state.pos.submitting = false;
        renderPosTab();
        return;
      }

      // Mark order ID known so SSE refresh doesn't double-print it as an external online order
      state.knownOrderIds.add(data.order.id);
      const kick = state.pos.payMethod === 'cash';

      // Reset POS cart immediately for the next customer in line
      state.pos.cart = [];
      state.pos.cashReceived = 0;
      document.getElementById('pos-member-phone').value = '';
      state.pos.submitting = false;

      await fetchKitchenState(false);
      showToast(`✅ 現場單 #${data.order.id} 已入單並送出列印！`);
      dispatchOrderReceipt(data.order, { autoTriggered: true, kickDrawer: kick });
    } catch (_) {
      state.pos.submitting = false;
      showToast('連線異常，請重試');
      renderPosTab();
    }
  }

  function getPosterTargetUrl() {
    const preset = POSTER_PRESETS[state.posterPreset] || POSTER_PRESETS.alley;
    if (state.lineOaStatus.liffId) {
      return `https://liff.line.me/${state.lineOaStatus.liffId}?src=${encodeURIComponent(preset.src)}`;
    }
    return `${state.origin}/?src=${encodeURIComponent(preset.src)}`;
  }

  async function fetchKitchenState(isInitial = false) {
    const res = await fetch('/api/kitchen/state');
    const data = await res.json();
    state.origin = data.origin || window.location.origin;
    state.store = data.store;
    state.menu = data.menu;
    state.timeSlots = data.timeSlots;
    state.orders = data.orders;
    state.pollOptions = data.pollOptions;
    state.sourceStats = data.sourceStats;
    state.analytics = data.analytics || null;
    state.lineOaStatus = data.lineOaStatus || state.lineOaStatus;
    state.linePayStatus = data.linePayStatus;

    if (isInitial) {
      state.orders.forEach(o => state.knownOrderIds.add(o.id));
      document.getElementById('input-slot-cap').value = String(state.store.slotCapacity);
      document.getElementById('input-daily-veg').value = state.store.dailySideDishes || '';
      document.getElementById('oa-liff-id').value = state.lineOaStatus.liffId || '';
      document.getElementById('oa-friend-url').value = state.lineOaStatus.addFriendUrl || '';
      document.getElementById('lp-env').value = state.linePayStatus.env || 'sandbox';
    } else {
      for (const o of state.orders) {
        if (!state.knownOrderIds.has(o.id)) {
          state.knownOrderIds.add(o.id);
          playChime();
          const isOnline = getOrderChannel(o) === 'online';
          showToast(`🔔 新訂單進單：#${o.id}（${o.customerName}・${o.slot}）`);
          if (isOnline && state.printer.autoPrintOnline) {
            dispatchOrderReceipt(o, { autoTriggered: true, kickDrawer: false });
          }
        }
      }
    }

    renderAll();
  }

  function connectSse() {
    const es = new EventSource('/api/events');
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'connected') return;
        fetchKitchenState(false);
      } catch (_) {}
    };
  }

  function renderHeaderControls() {
    const pauseBtn = document.getElementById('btn-toggle-pause');
    const liveDot = document.getElementById('kds-live-dot');
    if (state.store.onlinePaused) {
      pauseBtn.textContent = '🔴 已暫停線上接單（點此恢復）';
      pauseBtn.classList.add('danger-active');
      liveDot.style.backgroundColor = 'var(--danger)';
    } else {
      pauseBtn.textContent = '🟢 線上接單中';
      pauseBtn.classList.remove('danger-active');
      liveDot.style.backgroundColor = 'var(--success)';
    }

    const prnBtn = document.getElementById('btn-open-printer-modal');
    const modeNames = { preview: '預覽', kiosk: 'Kiosk直印', rawbt: 'RawBT直印', webusb: 'USB直印' };
    prnBtn.textContent = `🖨️ 自動出單：${state.printer.autoPrintOnline ? '開' : '關'} (${modeNames[state.printer.driver] || '預覽'})`;
    prnBtn.classList.toggle('has-reward', Boolean(state.printer.autoPrintOnline));
  }

  function renderTabs() {
    ['pos', 'orders', 'menu', 'stats', 'lineqr'].forEach(t => {
      document.getElementById(`tab-btn-${t}`).classList.toggle('active', state.activeTab === t);
      document.getElementById(`kds-panel-${t}`).classList.toggle('hidden', state.activeTab !== t);
    });

    const activeOrders = state.orders.filter(o => o.status !== 'completed');
    document.getElementById('tab-btn-orders').textContent = `📋 即時接單看板 (${activeOrders.length})`;
    document.getElementById('kds-live-summary').textContent = state.store.onlinePaused
      ? `⚠️ 目前已暫停顧客線上預訂（現場 POS 照常出單） · 待出餐 ${activeOrders.length} 單`
      : `待出餐 ${activeOrders.length} 單（現場 #A 與網路 #W 自動匯流） · 每 10 分鐘線上上限 ${state.store.slotCapacity} 份`;
  }

  function bindOrderActionButtons(container) {
    container.querySelectorAll('[data-advance-order]').forEach(btn => {
      btn.onclick = async () => {
        const id = btn.dataset.advanceOrder;
        const res = await fetch(`/api/kitchen/orders/${encodeURIComponent(id)}/advance`, { method: 'POST' });
        const data = await res.json();
        if (data.linePushResult?.sent) {
          showToast(`💬 已同步發送 LINE 取餐通知給 #${id} 顧客！`);
        }
        await fetchKitchenState(false);
      };
    });

    container.querySelectorAll('[data-reprint-order]').forEach(btn => {
      btn.onclick = () => {
        const ord = state.orders.find(o => o.id === btn.dataset.reprintOrder);
        if (ord) dispatchOrderReceipt(ord, { autoTriggered: false, kickDrawer: false });
      };
    });
  }

  function renderOrdersTab() {
    const strip = document.getElementById('kds-slot-strip');
    strip.innerHTML = state.timeSlots.slice(0, 4).map(s => {
      const cap = state.store.slotCapacity;
      const pct = Math.min(100, Math.round((s.booked / cap) * 100));
      const full = s.booked >= cap;
      return `
        <div class="slot-pill-card">
          <div style="display:flex;justify-content:space-between;font-size:0.84rem;font-weight:700;">
            <span>${s.label}</span>
            <span style="color:${full ? 'var(--warning)' : 'var(--success)'};">${s.booked}/${cap} 份</span>
          </div>
          <div class="slot-bar-track">
            <div class="slot-bar-fill" style="width:${pct}%;background:${full ? 'var(--warning)' : 'var(--brand)'};"></div>
          </div>
        </div>
      `;
    }).join('');

    document.querySelectorAll('[data-order-channel-filter]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.orderChannelFilter === state.orderChannelFilter);
    });

    const matchChannel = (o) =>
      state.orderChannelFilter === 'all' || getOrderChannel(o) === state.orderChannelFilter;

    const activeOrders = state.orders.filter(o => o.status !== 'completed' && matchChannel(o));
    const doneOrders = state.orders.filter(o => o.status === 'completed' && matchChannel(o));

    const grid = document.getElementById('kds-orders-grid');
    if (activeOrders.length === 0) {
      grid.innerHTML = `
        <div style="grid-column:1/-1;padding:44px 20px;text-align:center;background:var(--bg-surface);border-radius:var(--radius-lg);border:1px solid var(--border-soft);color:var(--text-secondary);">
          目前沒有待處理的訂單，現場 POS 或網路新單進來會自動響鈴並吐單。
        </div>
      `;
    } else {
      grid.innerHTML = activeOrders.map(renderOrderCard).join('');
    }

    const doneGrid = document.getElementById('kds-completed-grid');
    doneGrid.classList.toggle('hidden', !state.showCompleted);
    document.getElementById('btn-toggle-completed').textContent =
      state.showCompleted ? '隱藏已完成訂單' : `顯示已完成歷史訂單 (${doneOrders.length})`;
    doneGrid.innerHTML = doneOrders.map(renderOrderCard).join('');

    bindOrderActionButtons(grid);
    bindOrderActionButtons(doneGrid);
  }

  function renderOrderCard(o) {
    const isPaid = o.paymentStatus === 'paid';
    const isPos = getOrderChannel(o) === 'pos';
    const nextBtnLabel =
      o.status === 'received' ? '開始裝盒 ➔'
      : o.status === 'packing' ? (isPos ? '裝盒完成・叫號取餐 ➔' : '通知顧客可取餐 (含LINE推播) ➔')
      : o.status === 'ready'
        ? (isPaid ? '確認交件完成 ✓' : `現場收款 NT$ ${o.total} 並入點 (+${o.earnedPoints}點) ✓`)
      : '';

    return `
      <article class="kds-order-card ${o.status === 'completed' ? 'completed' : ''}">
        <div>
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;padding-bottom:12px;border-bottom:1px solid var(--border-soft);">
            <div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-size:1.35rem;font-weight:800;">#${o.id}</span>
                <span class="channel-badge ${isPos ? 'pos' : 'online'}">${isPos ? `🏪 ${o.dineType || '現場外帶'}` : '📱 網路預訂'}</span>
                <span style="padding:3px 9px;border-radius:8px;background:var(--bg-subtle);font-size:0.8rem;font-weight:700;">${o.slot}</span>
                ${o.lineNotified ? `<span style="padding:2px 8px;border-radius:99px;background:#EAFBF0;color:#059642;font-size:0.74rem;font-weight:700;">💬 已發LINE通知</span>` : ''}
              </div>
              <div style="font-size:0.82rem;color:var(--text-secondary);margin-top:3px;">
                ${o.customerName}${o.phoneTail && o.phoneTail !== '現場' ? `（末三碼 ${o.phoneTail}）` : ''} · ${o.source}
              </div>
            </div>
            <span class="pay-tag ${isPaid ? 'paid' : 'unpaid'}">
              ${isPaid ? o.payLabel : `待收 NT$ ${o.total}`}
            </span>
          </div>

          <div style="margin-top:10px;">
            ${o.items.map(it => `
              <div class="kds-item-line">
                <strong>${it.name} × ${it.qty}</strong>
                ${!it.isStandaloneAddon
                  ? (it.rice !== '正常飯量' ? `<span class="kds-tag">${it.rice}</span>` : `<span style="font-size:0.78rem;color:var(--text-muted);">正常飯</span>`)
                  : ''
                }
                ${(it.flavors || []).map(f => `<span class="kds-tag">${f}</span>`).join('')}
                ${(it.addons || []).map(a => `<span style="font-size:0.78rem;padding:2px 7px;border-radius:6px;background:var(--bg-subtle);">+${a}</span>`).join('')}
              </div>
            `).join('')}
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:8px;flex-wrap:wrap;">
          <button type="button" class="pill-action" style="padding:7px 12px;font-size:0.78rem;" data-reprint-order="${o.id}">
            🖨️ 補印單據
          </button>
          ${o.status !== 'completed'
            ? `<button type="button" class="btn-redeem" style="padding:10px 18px;font-size:0.84rem;" data-advance-order="${o.id}">${nextBtnLabel}</button>`
            : `<span style="font-size:0.82rem;font-weight:700;color:var(--success);">✓ 已結案（NT$ ${o.total}）</span>`
          }
        </div>
      </article>
    `;
  }

  function renderMenuTab() {
    const toggles = document.getElementById('kds-menu-toggles');
    toggles.innerHTML = state.menu.map(m => `
      <div style="padding:12px;border-radius:var(--radius-md);border:1px solid var(--border-soft);display:flex;align-items:center;justify-content:space-between;gap:12px;">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
          <img src="${m.image}" alt="${m.name}" style="width:48px;height:48px;border-radius:10px;object-fit:cover;${m.soldOut ? 'filter:grayscale(1);opacity:0.5;' : ''}" />
          <div style="min-width:0;">
            <div style="font-weight:700;font-size:0.92rem;${m.soldOut ? 'text-decoration:line-through;color:var(--text-muted);' : ''}">${m.name}</div>
            <div style="font-size:0.78rem;color:var(--text-secondary);">NT$ ${m.price}</div>
          </div>
        </div>
        <button type="button" data-toggle-menu="${m.id}" class="pill-action" style="${m.soldOut ? 'color:var(--danger);border-color:var(--danger);' : 'color:var(--success);'}">
          ${m.soldOut ? '已售完（點此恢復）' : '供應中（設為售完）'}
        </button>
      </div>
    `).join('');

    toggles.querySelectorAll('[data-toggle-menu]').forEach(btn => {
      btn.onclick = async () => {
        await fetch(`/api/kitchen/menu/${encodeURIComponent(btn.dataset.toggleMenu)}/toggle`, { method: 'POST' });
        await fetchKitchenState(false);
        showToast('已同步更新現場 POS 與顧客手機菜單狀態');
      };
    });
  }

  function renderCrmAndStatsTab() {
    const a = state.analytics;
    if (a) {
      document.getElementById('crm-kpi-grid').innerHTML = `
        <div class="crm-kpi-card">
          <div class="crm-kpi-label">累積會員數</div>
          <div class="crm-kpi-val">${a.summary.totalMembers} 位</div>
          <div class="crm-kpi-sub">💬 已綁定 LINE：${a.summary.lineBoundCount} 位</div>
        </div>
        <div class="crm-kpi-card">
          <div class="crm-kpi-label">熟客回購率</div>
          <div class="crm-kpi-val" style="color:var(--brand);">${a.summary.repeatMemberRate}%</div>
          <div class="crm-kpi-sub">二次以上回購會員比例</div>
        </div>
        <div class="crm-kpi-card">
          <div class="crm-kpi-label">平均客單價</div>
          <div class="crm-kpi-val">NT$ ${a.summary.avgOrderValue}</div>
          <div class="crm-kpi-sub">累積售出 ${a.summary.totalBentosSold} 份現做便當</div>
        </div>
        <div class="crm-kpi-card">
          <div class="crm-kpi-label">沉睡熟客預警</div>
          <div class="crm-kpi-val" style="color:${a.summary.dormantCount > 0 ? 'var(--warning)' : 'var(--success)'};">${a.summary.dormantCount} 位</div>
          <div class="crm-kpi-sub">超過 14 天未回購熟客</div>
        </div>
      `;

      const maxDishCount = Math.max(1, a.dishRanking[0]?.count || 1);
      document.getElementById('crm-dish-ranking').innerHTML = a.dishRanking.map((d, idx) => {
        const barW = Math.round((d.count / maxDishCount) * 100);
        return `
          <div>
            <div style="display:flex;justify-content:space-between;align-items:baseline;font-size:0.86rem;">
              <span style="font-weight:700;">${idx === 0 ? '🏆 ' : `${idx + 1}. `}${d.name}</span>
              <span style="font-size:0.8rem;color:var(--text-secondary);"><strong>${d.count} 份</strong> (${d.pct}%) · NT$ ${d.revenue}</span>
            </div>
            <div class="slot-bar-track" style="height:8px;margin-top:5px;">
              <div class="slot-bar-fill" style="width:${barW}%;"></div>
            </div>
          </div>
        `;
      }).join('');

      document.getElementById('crm-taste-stats').innerHTML = `
        <div>
          <div style="font-size:0.82rem;font-weight:700;margin-bottom:8px;">飯量增減選擇比例</div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
            ${a.riceBreakdown.map(r => `
              <div style="padding:10px;border-radius:var(--radius-md);background:var(--bg-subtle);text-align:center;">
                <div style="font-size:0.78rem;color:var(--text-secondary);">${r.label}</div>
                <div style="font-size:1.15rem;font-weight:800;margin-top:2px;color:var(--brand);">${r.pct}%</div>
                <div style="font-size:0.72rem;color:var(--text-muted);">${r.count} 份</div>
              </div>
            `).join('')}
          </div>
        </div>

        <div>
          <div style="font-size:0.82rem;font-weight:700;margin-bottom:8px;">熱門口味微調與單點加購比例</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${a.flavorBreakdown.map(f => `
              <div style="padding:7px 12px;border-radius:var(--radius-pill);background:var(--bg-subtle);font-size:0.8rem;font-weight:600;">
                ${f.label} <strong style="color:var(--brand);margin-left:4px;">${f.pct}%</strong> <span style="color:var(--text-muted);font-size:0.74rem;">(${f.count})</span>
              </div>
            `).join('')}
          </div>
        </div>
      `;

      document.querySelectorAll('[data-crm-filter]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.crmFilter === state.crmFilter);
      });

      const q = state.crmSearch.trim().toLowerCase();
      const filteredMembers = a.memberProfiles.filter(m => {
        const matchFilter =
          state.crmFilter === 'all' ||
          (state.crmFilter === 'vip' && m.orderCount >= 2) ||
          (state.crmFilter === 'dormant' && m.isDormant);
        const matchSearch =
          !q ||
          m.name.toLowerCase().includes(q) ||
          m.phone.includes(q) ||
          m.favoriteDishName.toLowerCase().includes(q);
        return matchFilter && matchSearch;
      });

      const membersEl = document.getElementById('crm-members-list');
      if (filteredMembers.length === 0) {
        membersEl.innerHTML = `
          <div style="padding:28px;text-align:center;color:var(--text-secondary);font-size:0.88rem;">
            沒有符合篩選條件的會員紀錄
          </div>
        `;
      } else {
        membersEl.innerHTML = filteredMembers.map(m => `
          <div class="member-row-card">
            <div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <strong style="font-size:1rem;">${m.name}</strong>
                <span style="font-size:0.8rem;color:var(--text-secondary);">${m.phoneMasked}</span>
                ${m.lineBound ? `<span class="pay-tag paid" style="padding:2px 8px;font-size:0.72rem;">💬 LINE好友</span>` : ''}
                <span class="dish-badge highlight" style="margin:0;">🎁 ${m.points}/10 點</span>
                ${m.isDormant
                  ? `<span class="pay-tag unpaid" style="padding:2px 8px;font-size:0.72rem;">⚠️ ${m.daysSinceLastOrder} 天未回購</span>`
                  : `<span style="font-size:0.76rem;color:var(--text-muted);">${m.daysSinceLastOrder === 0 ? '今日到訪' : `${m.daysSinceLastOrder} 天前到訪`}</span>`
                }
              </div>

              <div style="font-size:0.84rem;color:var(--text-main);margin-top:6px;">
                累積 <strong>${m.orderCount} 單（NT$ ${m.totalSpent}）</strong>
                · ❤️ 最愛主餐：<strong style="color:var(--brand);">${m.favoriteDishName}</strong> (${m.favoriteDishPct}%)
              </div>

              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:7px;">
                ${m.habitTags.length > 0
                  ? m.habitTags.map(tag => `<span class="habit-pill">#${tag}</span>`).join('')
                  : `<span style="font-size:0.76rem;color:var(--text-muted);">習慣標準飯量與原味</span>`
                }
              </div>
            </div>

            <div style="flex-shrink:0;">
              ${m.isDormant && m.lineBound
                ? (m.nudgedAt
                    ? `<span style="font-size:0.8rem;font-weight:700;color:var(--success);">✓ 已發送回購禮券</span>`
                    : `<button type="button" class="btn-linepay-full" style="width:auto;padding:9px 15px;font-size:0.8rem;" data-nudge-phone="${m.phone}" data-nudge-name="${m.name}">
                        💬 發送 LINE 回購招待券
                      </button>`)
                : ''
              }
            </div>
          </div>
        `).join('');

        membersEl.querySelectorAll('[data-nudge-phone]').forEach(btn => {
          btn.onclick = async () => {
            const phone = btn.dataset.nudgePhone;
            const name = btn.dataset.nudgeName;
            await fetch(`/api/kitchen/members/${encodeURIComponent(phone)}/nudge`, { method: 'POST' });
            await fetchKitchenState(false);
            showToast(`💬 已透過 LINE 發送「免費招待單點青菜回購券」給 ${name}！`);
          };
        });
      }
    }

    const sorted = [...state.pollOptions].sort((a, b) => b.votes - a.votes);
    const maxV = Math.max(1, sorted[0]?.votes || 1);
    document.getElementById('kds-poll-bars').innerHTML = sorted.map((opt, idx) => {
      const pct = Math.round((opt.votes / maxV) * 100);
      return `
        <div>
          <div style="display:flex;justify-content:space-between;font-size:0.86rem;font-weight:600;margin-bottom:4px;">
            <span>${idx < 3 ? '🔥 ' : ''}${opt.name}</span>
            <span>${opt.votes} 票</span>
          </div>
          <div class="slot-bar-track" style="height:8px;">
            <div class="slot-bar-fill" style="width:${pct}%;"></div>
          </div>
        </div>
      `;
    }).join('');

    const entries = Object.entries(state.sourceStats);
    const total = Math.max(1, entries.reduce((s, [, v]) => s + v, 0));
    document.getElementById('kds-source-list').innerHTML = entries.map(([k, v]) => `
      <div style="padding:13px 16px;border-radius:var(--radius-md);background:var(--bg-subtle);display:flex;justify-content:space-between;align-items:center;">
        <span style="font-size:0.86rem;font-weight:600;">${k}</span>
        <span style="font-size:1.05rem;font-weight:800;">${v} 單 <span style="font-size:0.84rem;color:var(--brand);">(${Math.round((v / total) * 100)}%)</span></span>
      </div>
    `).join('');
  }

  function renderLineQrAndPayTab() {
    const preset = POSTER_PRESETS[state.posterPreset] || POSTER_PRESETS.alley;
    const targetUrl = getPosterTargetUrl();
    document.getElementById('poster-headline').innerHTML = preset.headline;
    document.getElementById('poster-subcopy').textContent = preset.subcopy;
    const qrImg = document.getElementById('poster-qr-img');
    if (window.__HIYORI_STATIC_HOST) {
      qrImg.src = `./images/qr_${state.posterPreset}.svg`;
    } else {
      qrImg.src = `./api/qrcode?text=${encodeURIComponent(targetUrl)}`;
    }

    document.querySelectorAll('[data-poster-preset]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.posterPreset === state.posterPreset);
    });

    const oaPill = document.getElementById('lineoa-status-pill');
    if (state.lineOaStatus.pushConfigured || state.lineOaStatus.liffId) {
      oaPill.textContent = '已綁定官方 LINE 設定';
      oaPill.className = 'pay-tag paid';
    } else {
      oaPill.textContent = '模擬推播預覽模式（未填金鑰亦可體驗）';
      oaPill.className = 'pay-tag unpaid';
    }

    const lpPill = document.getElementById('linepay-status-pill');
    if (state.linePayStatus.configured) {
      lpPill.textContent = `已連線 LINE Pay (${state.linePayStatus.env} · ${state.linePayStatus.channelIdMasked})`;
      lpPill.className = 'pay-tag paid';
    } else {
      lpPill.textContent = '內建 Sandbox 模擬授權中';
      lpPill.className = 'pay-tag unpaid';
    }
  }

  function renderAll() {
    renderHeaderControls();
    renderTabs();
    renderPosTab();
    renderOrdersTab();
    renderMenuTab();
    renderCrmAndStatsTab();
    renderLineQrAndPayTab();
  }

  // ==================== EVENT BINDINGS ====================
  document.querySelectorAll('[data-kds-tab]').forEach(btn => {
    btn.onclick = () => {
      state.activeTab = btn.dataset.kdsTab;
      renderAll();
    };
  });

  document.getElementById('btn-jump-full-kds').onclick = () => {
    state.activeTab = 'orders';
    renderAll();
  };

  document.querySelectorAll('[data-pos-dine]').forEach(btn => {
    btn.onclick = () => {
      state.pos.dineType = btn.dataset.posDine;
      renderPosTab();
    };
  });

  document.querySelectorAll('[data-pos-pay]').forEach(btn => {
    btn.onclick = () => {
      state.pos.payMethod = btn.dataset.posPay;
      syncPosCashDefault();
      renderPosTab();
    };
  });

  document.getElementById('btn-pos-clear').onclick = () => {
    state.pos.cart = [];
    state.pos.cashReceived = 0;
    renderPosTab();
  };

  document.getElementById('btn-pos-submit').onclick = submitPosOrder;

  document.querySelectorAll('[data-order-channel-filter]').forEach(btn => {
    btn.onclick = () => {
      state.orderChannelFilter = btn.dataset.orderChannelFilter;
      renderOrdersTab();
    };
  });

  document.getElementById('btn-toggle-pause').onclick = async () => {
    const nextPaused = !state.store.onlinePaused;
    await fetch('/api/kitchen/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ onlinePaused: nextPaused })
    });
    await fetchKitchenState(false);
    showToast(nextPaused ? '⏸️ 已暫停顧客線上預訂（現場 POS 仍可照常打單）' : '🟢 已恢復顧客線上接單！');
  };

  // Printer Modal & Receipt Preview Modal bindings
  document.getElementById('btn-close-receipt-modal').onclick = () => {
    document.getElementById('modal-receipt-preview').classList.add('hidden');
  };

  document.getElementById('modal-receipt-preview').onclick = (e) => {
    if (e.target.id === 'modal-receipt-preview') {
      document.getElementById('modal-receipt-preview').classList.add('hidden');
    }
  };

  document.getElementById('btn-trigger-browser-print').onclick = () => {
    const html = document.getElementById('receipt-preview-container').innerHTML;
    triggerBrowser80mmPrint(html);
  };

  document.getElementById('btn-trigger-rawbt-print').onclick = () => {
    if (state.currentReceiptPlain) sendToRawBt(state.currentReceiptPlain);
  };

  document.getElementById('btn-open-printer-modal').onclick = () => {
    document.getElementById('select-printer-driver').value = state.printer.driver;
    document.getElementById('chk-auto-print-online').checked = Boolean(state.printer.autoPrintOnline);
    document.getElementById('chk-kick-drawer').checked = Boolean(state.printer.kickDrawer);
    document.getElementById('webusb-pair-row').classList.toggle('hidden', state.printer.driver !== 'webusb');
    document.getElementById('modal-printer-settings').classList.remove('hidden');
  };

  document.getElementById('select-printer-driver').onchange = (e) => {
    document.getElementById('webusb-pair-row').classList.toggle('hidden', e.target.value !== 'webusb');
  };

  document.getElementById('btn-pair-webusb').onclick = async () => {
    if (!navigator.usb) {
      showToast('此瀏覽器不支援 WebUSB，請使用 Chrome 或改選系統列印／RawBT');
      return;
    }
    try {
      const dev = await navigator.usb.requestDevice({ filters: [] });
      state.usbDevice = dev;
      document.getElementById('webusb-device-label').textContent = `已連接：${dev.productName || 'USB 熱感應出單機'}`;
      showToast('✅ USB 出單機配對成功！');
    } catch (_) {}
  };

  document.getElementById('btn-close-printer-modal').onclick = () => {
    document.getElementById('modal-printer-settings').classList.add('hidden');
  };

  document.getElementById('btn-save-printer').onclick = () => {
    state.printer = {
      driver: document.getElementById('select-printer-driver').value,
      autoPrintOnline: document.getElementById('chk-auto-print-online').checked,
      kickDrawer: document.getElementById('chk-kick-drawer').checked
    };
    localStorage.setItem(PRINTER_CFG_KEY, JSON.stringify(state.printer));
    document.getElementById('modal-printer-settings').classList.add('hidden');
    renderHeaderControls();
    showToast('✅ 已儲存出單機串接設定');
  };

  document.getElementById('btn-test-printer').onclick = () => {
    state.printer = {
      driver: document.getElementById('select-printer-driver').value,
      autoPrintOnline: document.getElementById('chk-auto-print-online').checked,
      kickDrawer: document.getElementById('chk-kick-drawer').checked
    };
    localStorage.setItem(PRINTER_CFG_KEY, JSON.stringify(state.printer));
    document.getElementById('modal-printer-settings').classList.add('hidden');
    renderHeaderControls();

    const sampleOrder = {
      id: 'TEST88',
      orderChannel: 'pos',
      dineType: '出單機連線測試',
      createdAt: new Date().toISOString(),
      slot: '立即出餐',
      customerName: '櫃檯測試單',
      phoneTail: '888',
      source: '出單機測試',
      payMethod: 'cash',
      payLabel: '測試已收現',
      paymentStatus: 'paid',
      cashReceived: 200,
      changeAmount: 90,
      total: 110,
      items: [
        { name: '排骨飯（字體與切刀測試）', qty: 1, unitPrice: 110, rice: '飯少', flavors: ['加辣菜脯'], addons: [] }
      ]
    };
    dispatchOrderReceipt(sampleOrder, { autoTriggered: false, kickDrawer: false });
  };

  // Daily Z-Report Modal bindings
  document.getElementById('btn-open-zreport').onclick = openZReportModal;
  document.getElementById('btn-close-zreport').onclick = () => {
    document.getElementById('modal-zreport').classList.add('hidden');
  };
  document.getElementById('btn-print-zreport').onclick = () => {
    const z = computeDailyZReport();
    const html = buildZReportThermalHtml(z);
    if (state.printer.driver === 'rawbt') {
      const lines = [
        '================================',
        '   政大排骨王 今日日結對帳單',
        '--------------------------------',
        ` 門市POS (${z.posCount}單): NT$ ${z.posRev}`,
        ` 網路預訂 (${z.onlineCount}單): NT$ ${z.onlineRev}`,
        ` 今日總營收: NT$ ${z.totalRev}`,
        '--------------------------------',
        ` 抽屜應收現金: NT$ ${z.cashTotal}`,
        ` LINE Pay合計: NT$ ${z.linePayTotal}`,
        ` 已省5%平台費: NT$ ${z.savedPlatformFee}`,
        '--------------------------------',
        ...z.sortedDishes.map(([n, c]) => ` ${n}: ${c}份`),
        '================================\n\n\n'
      ].join('\n');
      sendToRawBt(lines);
    } else {
      triggerBrowser80mmPrint(html);
    }
  };

  document.querySelectorAll('[data-crm-filter]').forEach(btn => {
    btn.onclick = () => {
      state.crmFilter = btn.dataset.crmFilter;
      renderCrmAndStatsTab();
    };
  });

  document.getElementById('crm-member-search').oninput = (e) => {
    state.crmSearch = e.target.value;
    renderCrmAndStatsTab();
  };

  document.querySelectorAll('[data-poster-preset]').forEach(btn => {
    btn.onclick = () => {
      state.posterPreset = btn.dataset.posterPreset;
      renderLineQrAndPayTab();
    };
  });

  document.getElementById('btn-copy-qr-url').onclick = async () => {
    const url = getPosterTargetUrl();
    try {
      await navigator.clipboard.writeText(url);
      showToast('🔗 已複製專屬掃碼連結！');
    } catch (_) {
      showToast(`掃碼網址：${url}`);
    }
  };

  document.getElementById('btn-print-poster').onclick = () => {
    document.body.classList.remove('printing-receipt');
    window.print();
  };

  document.getElementById('btn-kds-sound').onclick = () => {
    state.soundOn = !state.soundOn;
    document.getElementById('btn-kds-sound').textContent = state.soundOn ? '🔔 提示音：開' : '🔕 提示音：關';
  };

  document.getElementById('btn-toggle-completed').onclick = () => {
    state.showCompleted = !state.showCompleted;
    renderOrdersTab();
  };

  document.getElementById('btn-save-ops').onclick = async () => {
    const slotCapacity = Number(document.getElementById('input-slot-cap').value);
    const dailySideDishes = document.getElementById('input-daily-veg').value;
    await fetch('/api/kitchen/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slotCapacity, dailySideDishes })
    });
    await fetchKitchenState(false);
    showToast('✅ 已儲存產能上限與今日配菜設定');
  };

  document.getElementById('btn-reset-slots').onclick = async () => {
    await fetch('/api/kitchen/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resetSlots: true })
    });
    await fetchKitchenState(false);
    showToast('已重置所有時段名額');
  };

  document.getElementById('btn-save-lineoa').onclick = async () => {
    const lineLiffId = document.getElementById('oa-liff-id').value;
    const lineAddFriendUrl = document.getElementById('oa-friend-url').value;
    const lineChannelAccessToken = document.getElementById('oa-access-token').value;
    await fetch('/api/kitchen/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lineLiffId, lineAddFriendUrl, lineChannelAccessToken })
    });
    await fetchKitchenState(false);
    showToast('💬 已儲存 LINE 官方帳號整合設定（QR 海報連結已同步更新）');
  };

  document.getElementById('btn-save-linepay').onclick = async () => {
    const linePayChannelId = document.getElementById('lp-channel-id').value;
    const linePayChannelSecret = document.getElementById('lp-channel-secret').value;
    const linePayEnv = document.getElementById('lp-env').value;
    await fetch('/api/kitchen/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ linePayChannelId, linePayChannelSecret, linePayEnv })
    });
    await fetchKitchenState(false);
    showToast(linePayChannelId && linePayChannelSecret ? '✅ 已切換至官方 LINE Pay API 模式' : '已切回內建 Sandbox 模擬模式');
  };

  fetchKitchenState(true);
  connectSse();
})();
