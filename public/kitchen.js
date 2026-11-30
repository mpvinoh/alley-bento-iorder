(() => {
  const POSTER_PRESETS = {
    alley: {
      src: '巷口立牌掃碼',
      headline: '巷內 30m 現做便當<br />手機掃碼先點・到了直接拿！',
      subcopy: '🎁 加 LINE 好友領 1 點，集滿 10 個免費送「招牌滷排骨便當」！'
    },
    campus: {
      src: '大學傳單掃碼',
      headline: '下課免排隊乾等！<br />線上預訂免費加飯＋買 10 送 1',
      subcopy: '🎓 幫室友一起訂也能全部累點在你帳號，湊滿 10 個免費換排骨木盒！'
    },
    counter: {
      src: '店內櫃檯掃碼',
      headline: '加入官方 LINE 熟客點餐<br />下次通勤路上 5 秒預訂免現場等',
      subcopy: '💬 開啟 LINE 自動出餐通知，裝盒完成立刻傳訊提醒取餐！'
    }
  };

  const state = {
    activeTab: 'orders',
    posterPreset: 'alley',
    origin: window.location.origin,
    soundOn: true,
    showCompleted: false,
    store: { slotCapacity: 10, dailySideDishes: '' },
    menu: [],
    timeSlots: [],
    orders: [],
    pollOptions: [],
    sourceStats: {},
    lineOaStatus: { liffId: '', addFriendUrl: '', pushConfigured: false },
    linePayStatus: { configured: false, env: 'sandbox', channelIdMasked: '' },
    knownOrderIds: new Set()
  };

  function showToast(msg) {
    const stack = document.getElementById('toast-stack');
    const el = document.createElement('div');
    el.className = 'toast-pill';
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  function playChime() {
    if (!state.soundOn) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const now = ctx.currentTime;
      [659.25, 880].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
        gain.gain.setValueAtTime(0.14, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.36);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.38);
      });
    } catch (_) {}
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
          showToast(`🔔 新訂單進單：#${o.id}（${o.customerName}・${o.slot}）`);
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

  function renderTabs() {
    ['orders', 'menu', 'lineqr', 'stats'].forEach(t => {
      document.getElementById(`tab-btn-${t}`).classList.toggle('active', state.activeTab === t);
      document.getElementById(`kds-panel-${t}`).classList.toggle('hidden', state.activeTab !== t);
    });

    const activeOrders = state.orders.filter(o => o.status !== 'completed');
    document.getElementById('tab-btn-orders').textContent = `📋 即時接單看板 (${activeOrders.length})`;
    document.getElementById('kds-live-summary').textContent =
      `目前待出餐 ${activeOrders.length} 單 · 每 10 分鐘上限 ${state.store.slotCapacity} 份`;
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

    const activeOrders = state.orders.filter(o => o.status !== 'completed');
    const doneOrders = state.orders.filter(o => o.status === 'completed');

    const grid = document.getElementById('kds-orders-grid');
    if (activeOrders.length === 0) {
      grid.innerHTML = `
        <div style="grid-column:1/-1;padding:44px 20px;text-align:center;background:var(--bg-surface);border-radius:var(--radius-lg);border:1px solid var(--border-soft);color:var(--text-secondary);">
          目前沒有待處理的訂單，新單進來會自動響鈴顯示。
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

    document.querySelectorAll('[data-advance-order]').forEach(btn => {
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
  }

  function renderOrderCard(o) {
    const isPaid = o.paymentStatus === 'paid';
    const nextBtnLabel =
      o.status === 'received' ? '開始裝盒 ➔'
      : o.status === 'packing' ? '通知顧客可取餐 (含LINE推播) ➔'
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
                <span style="padding:3px 9px;border-radius:8px;background:var(--bg-subtle);font-size:0.8rem;font-weight:700;">${o.slot} 取</span>
                ${o.lineNotified ? `<span style="padding:2px 8px;border-radius:99px;background:#EAFBF0;color:#059642;font-size:0.74rem;font-weight:700;">💬 已發LINE通知</span>` : ''}
              </div>
              <div style="font-size:0.82rem;color:var(--text-secondary);margin-top:3px;">
                ${o.customerName}（末三碼 ${o.phoneTail}）· ${o.source}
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
                ${it.rice !== '正常飯量' ? `<span class="kds-tag">${it.rice}</span>` : `<span style="font-size:0.78rem;color:var(--text-muted);">正常飯</span>`}
                ${(it.flavors || []).map(f => `<span class="kds-tag">${f}</span>`).join('')}
                ${(it.addons || []).map(a => `<span style="font-size:0.78rem;padding:2px 7px;border-radius:6px;background:var(--bg-subtle);">+${a}</span>`).join('')}
              </div>
            `).join('')}
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:8px;">
          <span style="font-size:0.78rem;color:var(--text-secondary);">
            ${o.pointsCredited ? `✓ 熟客點數 +${o.earnedPoints} 已入帳` : `核銷後發放 +${o.earnedPoints} 點`}
          </span>
          ${o.status !== 'completed'
            ? `<button type="button" class="btn-redeem" style="padding:10px 18px;font-size:0.84rem;" data-advance-order="${o.id}">${nextBtnLabel}</button>`
            : `<span style="font-size:0.82rem;font-weight:700;color:var(--success);">✓ 已結案</span>`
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
        showToast('已同步更新顧客端菜單狀態');
      };
    });
  }

  function renderLineQrAndPayTab() {
    // Poster preview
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

    // LINE OA Pill
    const oaPill = document.getElementById('lineoa-status-pill');
    if (state.lineOaStatus.pushConfigured || state.lineOaStatus.liffId) {
      oaPill.textContent = '已綁定官方 LINE 設定';
      oaPill.className = 'pay-tag paid';
    } else {
      oaPill.textContent = '模擬推播預覽模式（未填金鑰亦可體驗）';
      oaPill.className = 'pay-tag unpaid';
    }

    // LINE Pay Pill
    const lpPill = document.getElementById('linepay-status-pill');
    if (state.linePayStatus.configured) {
      lpPill.textContent = `已連線 LINE Pay (${state.linePayStatus.env} · ${state.linePayStatus.channelIdMasked})`;
      lpPill.className = 'pay-tag paid';
    } else {
      lpPill.textContent = '內建 Sandbox 模擬授權中';
      lpPill.className = 'pay-tag unpaid';
    }
  }

  function renderStatsTab() {
    const sorted = [...state.pollOptions].sort((a, b) => b.votes - a.votes);
    const maxV = Math.max(1, sorted[0]?.votes || 1);
    document.getElementById('kds-poll-bars').innerHTML = sorted.map((opt, idx) => {
      const pct = Math.round((opt.votes / maxV) * 100);
      return `
        <div>
          <div style="display:flex;justify-content:space-between;font-size:0.88rem;font-weight:600;margin-bottom:4px;">
            <span>${idx < 3 ? '🔥 ' : ''}${opt.name}</span>
            <span>${opt.votes} 票</span>
          </div>
          <div class="slot-bar-track" style="height:9px;">
            <div class="slot-bar-fill" style="width:${pct}%;"></div>
          </div>
        </div>
      `;
    }).join('');

    const entries = Object.entries(state.sourceStats);
    const total = Math.max(1, entries.reduce((s, [, v]) => s + v, 0));
    document.getElementById('kds-source-list').innerHTML = entries.map(([k, v]) => `
      <div style="padding:16px;border-radius:var(--radius-md);background:var(--bg-subtle);">
        <div style="font-size:0.82rem;color:var(--text-secondary);">${k}</div>
        <div style="font-size:1.5rem;font-weight:800;margin-top:4px;">${v} 單 <span style="font-size:0.9rem;color:var(--brand);">(${Math.round((v / total) * 100)}%)</span></div>
      </div>
    `).join('');
  }

  function renderAll() {
    renderTabs();
    renderOrdersTab();
    renderMenuTab();
    renderLineQrAndPayTab();
    renderStatsTab();
  }

  // Bind UI controls
  document.querySelectorAll('[data-kds-tab]').forEach(btn => {
    btn.onclick = () => {
      state.activeTab = btn.dataset.kdsTab;
      renderAll();
    };
  });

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
