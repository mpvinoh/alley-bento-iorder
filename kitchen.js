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

  const state = {
    activeTab: 'orders',
    posterPreset: 'alley',
    crmFilter: 'all', // 'all' | 'vip' | 'dormant'
    crmSearch: '',
    origin: window.location.origin,
    soundOn: true,
    showCompleted: false,
    store: { slotCapacity: 10, dailySideDishes: '' },
    menu: [],
    timeSlots: [],
    orders: [],
    pollOptions: [],
    sourceStats: {},
    analytics: null,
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
    setTimeout(() => el.remove(), 2800);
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
    ['orders', 'menu', 'stats', 'lineqr'].forEach(t => {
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

  function renderCrmAndStatsTab() {
    const a = state.analytics;
    if (a) {
      // 1. 4 KPI Cards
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

      // 2. Main Dish Sales Ranking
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

      // 3. Rice & Taste Preferences Breakdown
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

      // 4. Member Directory & Individual Preference Profiles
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
            <div style="space-y:4px;">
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

    // 5. Side Dish Poll & Traffic Stats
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
    renderTabs();
    renderOrdersTab();
    renderMenuTab();
    renderCrmAndStatsTab();
    renderLineQrAndPayTab();
  }

  // Bind UI controls
  document.querySelectorAll('[data-kds-tab]').forEach(btn => {
    btn.onclick = () => {
      state.activeTab = btn.dataset.kdsTab;
      renderAll();
    };
  });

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
