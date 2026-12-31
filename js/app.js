/* ==========================================================================
   InterpoolSMP Wiki — Pure Vanilla JS (Zero-Backend GitHub Pages)
   Chinh WIKI_CONFIG.SERVER_IP khi dua len domain/IP chinh thuc tren PikaMC.
   ========================================================================== */

const WIKI_CONFIG = {
  SERVER_IP: 'interpool.pikamc.vn:25340',
  BEDROCK_PORT: 25340,
  GIST_ID: '8d858d46c54fb1c23584969c8dd752fc',
  GIST_FILENAME: 'interpool-status.json',
  LIVE_STATUS_URL: '',
  STALE_SECONDS: 180,
  STATUS_CACHE_MS: 30000,
  STATUS_API: 'https://api.mcsrvstat.us/3/',
  THEME_KEY: 'interpool-smp-theme',
  DATA_VERSION: '20261231-5'
};

const fmtNum = (n) => Number(n || 0).toLocaleString('vi-VN');

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(message) {
  let el = document.getElementById('wiki-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'wiki-toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(window.__interpoolToast);
  window.__interpoolToast = setTimeout(() => el.classList.remove('show'), 2500);
}

/* ---------------- Theme (Dark / Light saved in localStorage) ---------------- */
function initTheme() {
  const saved = localStorage.getItem(WIKI_CONFIG.THEME_KEY);
  const active = saved === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', active);
  syncThemeButton(active);

  const btn = document.getElementById('theme-toggle');
  if (btn) {
    btn.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem(WIKI_CONFIG.THEME_KEY, next);
      syncThemeButton(next);
    });
  }
}

function syncThemeButton(theme) {
  const btn = document.getElementById('theme-toggle');
  if (btn) {
    btn.textContent = theme === 'dark' ? 'Chuyển nền sáng' : 'Chuyển nền đen';
  }
}

/* ---------------- Mobile Sidebar Drawer ---------------- */
function initSidebar() {
  const toggle = document.getElementById('menu-toggle');
  const sidebar = document.getElementById('deck-sidebar');
  if (!toggle || !sidebar) return;

  toggle.addEventListener('click', () => {
    const isOpen = sidebar.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(isOpen));
    toggle.textContent = isOpen ? 'Đóng menu' : 'Mở menu';
  });

  sidebar.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      sidebar.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.textContent = 'Mở menu';
    });
  });
}

/* ---------------- Copy IP & Live Status ---------------- */
function initCopyIp() {
  document.querySelectorAll('[data-server-ip]').forEach((el) => {
    el.textContent = WIKI_CONFIG.SERVER_IP;
  });
  document.querySelectorAll('[data-bedrock-port]').forEach((el) => {
    el.textContent = String(WIKI_CONFIG.BEDROCK_PORT);
  });
  document.querySelectorAll('[data-copy-ip]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(WIKI_CONFIG.SERVER_IP);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = WIKI_CONFIG.SERVER_IP;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      showToast(`Đã sao chép IP: ${WIKI_CONFIG.SERVER_IP}`);
    });
  });
}

const STATUS_CACHE_KEY = 'interpool-live-status-cache';

function getActiveStatusSource() {
  if (WIKI_CONFIG.LIVE_STATUS_URL) return `webhook:${WIKI_CONFIG.LIVE_STATUS_URL}`;
  if (WIKI_CONFIG.GIST_ID) return `gist:${WIKI_CONFIG.GIST_ID}/${WIKI_CONFIG.GIST_FILENAME}`;
  return `mcsrvstat:${WIKI_CONFIG.SERVER_IP}`;
}

function applyStatusView(dot, text, view) {
  dot.className = view.state ? `status-dot ${view.state}` : 'status-dot';
  text.textContent = view.text;
  text.title = view.title || '';
}

function readStatusCache(sourceKey) {
  try {
    const raw = sessionStorage.getItem(STATUS_CACHE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw);
    if (cached && cached.source === sourceKey && Date.now() - cached.ts < WIKI_CONFIG.STATUS_CACHE_MS) {
      return cached;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function writeStatusCache(sourceKey, view) {
  try {
    sessionStorage.setItem(STATUS_CACHE_KEY, JSON.stringify({ ...view, source: sourceKey, ts: Date.now() }));
  } catch {
    // Ignore storage errors
  }
}

function evaluateLivePayload(payload) {
  const updatedAt = Number(payload?.updatedAt || 0);
  const ageSec = updatedAt > 0 ? Math.floor(Date.now() / 1000) - updatedAt : Infinity;
  const isFresh = updatedAt > 0 && ageSec <= WIKI_CONFIG.STALE_SECONDS;
  if (payload?.online === true && isFresh) {
    const players = Number(payload.players ?? 0);
    const maxPlayers = Number(payload.maxPlayers ?? 20);
    return {
      state: 'online',
      text: `Đang mở · ${players}/${maxPlayers} người chơi`,
      title: `Cập nhật ${Math.max(0, ageSec)} giây trước (outbound sync).`
    };
  }
  return {
    state: 'offline',
    text: 'Chưa mở cổng hoặc đang bảo trì',
    title: updatedAt > 0 && !isFresh ? 'Dữ liệu trạng thái đã quá hạn (máy chủ có thể đã tắt).' : ''
  };
}

async function fetchGistPayload() {
  const apiUrl = `https://api.github.com/gists/${encodeURIComponent(WIKI_CONFIG.GIST_ID)}`;
  const res = await fetch(apiUrl, {
    headers: { Accept: 'application/vnd.github+json' },
    cache: 'no-store'
  });
  if (res.ok) {
    const gist = await res.json();
    const content = gist?.files?.[WIKI_CONFIG.GIST_FILENAME]?.content;
    if (!content) throw new Error('Không tìm thấy file trạng thái trong Gist');
    return JSON.parse(content);
  }
  if (res.status === 403 || res.status === 429) {
    const rawUrl = `https://gist.githubusercontent.com/raw/${encodeURIComponent(WIKI_CONFIG.GIST_ID)}/${encodeURIComponent(WIKI_CONFIG.GIST_FILENAME)}?t=${Date.now()}`;
    const rawRes = await fetch(rawUrl, { cache: 'no-store' });
    if (!rawRes.ok) throw new Error('HTTP ' + rawRes.status);
    return rawRes.json();
  }
  throw new Error('HTTP ' + res.status);
}

async function fetchStatus(force = false) {
  const dot = document.getElementById('status-dot');
  const text = document.getElementById('status-text');
  if (!dot || !text) return;

  const sourceKey = getActiveStatusSource();
  if (!force) {
    const cached = readStatusCache(sourceKey);
    if (cached) {
      applyStatusView(dot, text, cached);
      return;
    }
  }

  try {
    let view;
    if (WIKI_CONFIG.LIVE_STATUS_URL) {
      const res = await fetch(`${WIKI_CONFIG.LIVE_STATUS_URL}${WIKI_CONFIG.LIVE_STATUS_URL.includes('?') ? '&' : '?'}t=${Date.now()}`, {
        cache: 'no-store'
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      view = evaluateLivePayload(await res.json());
    } else if (WIKI_CONFIG.GIST_ID) {
      view = evaluateLivePayload(await fetchGistPayload());
    } else {
      const res = await fetch(`${WIKI_CONFIG.STATUS_API}${encodeURIComponent(WIKI_CONFIG.SERVER_IP)}`);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (data && data.online) {
        const online = data.players?.online ?? 0;
        const max = data.players?.max ?? 20;
        view = {
          state: 'online',
          text: `Đang mở · ${online}/${max} người chơi`,
          title: ''
        };
      } else if (
        Array.isArray(data?.debug?.errors) &&
        data.debug.errors.some((e) => String(e?.message || '').toLowerCase().includes('timed out'))
      ) {
        view = {
          state: 'shielded',
          text: 'PikaMC VN · Sẵn sàng kết nối',
          title: 'PikaMC chặn ping từ máy chủ quốc tế; cấu hình GIST_ID hoặc LIVE_STATUS_URL trong app.js để hiện số người chơi realtime.'
        };
      } else {
        view = {
          state: 'offline',
          text: 'Chưa mở cổng hoặc đang bảo trì',
          title: ''
        };
      }
    }
    applyStatusView(dot, text, view);
    writeStatusCache(sourceKey, view);
  } catch {
    applyStatusView(dot, text, {
      state: '',
      text: 'Chưa lấy được trạng thái trực tiếp',
      title: ''
    });
  }
}

async function loadJson(file) {
  const res = await fetch(`data/${file}?v=${WIKI_CONFIG.DATA_VERSION}`);
  if (!res.ok) throw new Error(`Không tải được data/${file}`);
  return res.json();
}

/* ---------------- Page: Home (index.html) ---------------- */
async function renderHome() {
  const info = await loadJson('server-info.json');

  const metricsEl = document.getElementById('home-metrics');
  if (metricsEl) {
    const s = info.stats || {};
    const items = [
      { v: info.version, l: 'Lõi Java 21 tối ưu PikaMC' },
      { v: `${s.skillsCount} Skill`, l: 'AuraSkills Lv 1–50' },
      { v: `${s.questsCount} Quest`, l: `Gồm ${s.dailyQuestsCount} Daily 5-3-1` },
      { v: `${s.mineChestTiers} bậc`, l: 'Rương Kho Báu Mỏ' },
      { v: `${s.totalEnchantCount || s.mineEnchantCount} phù phép`, l: s.totalEnchantCount ? `${s.mineEnchantCount} Mỏ · ${s.excellentEnchantCount} EE · ${s.vanillaEnchantCount} Vanilla` : 'Chuyên biệt khai mỏ' },
      { v: `${s.bannersCount} banner`, l: 'Làm mới pool 00:00 hằng ngày' },
      { v: `${s.tagsCount} danh hiệu`, l: 'Shop PC, Lv 50 & 5★' },
      { v: `${s.commandsCount} lệnh`, l: 'Đã chuẩn hóa' }
    ];
    metricsEl.innerHTML = items.map((m) => `
      <div class="metric-cell">
        <div class="metric-value">${esc(m.v)}</div>
        <div class="metric-label">${esc(m.l)}</div>
      </div>
    `).join('');
  }

  const pillarsEl = document.getElementById('home-pillars');
  if (pillarsEl) {
    pillarsEl.innerHTML = (info.pillars || []).map((p) => `
      <div class="card card-accent">
        <div class="card-top">
          <h3>${esc(p.title)}</h3>
          <span class="badge badge-accent">${esc(p.badge)}</span>
        </div>
        <p>${esc(p.summary)}</p>
        <div class="card-foot"><a href="${esc(p.link)}">${esc(p.cta)} →</a></div>
      </div>
    `).join('');
  }

  const retainedEl = document.getElementById('home-retained');
  if (retainedEl) {
    retainedEl.innerHTML = (info.retainedFeatures || []).map((f) => `
      <div class="card">
        <div class="card-top">
          <h3>${esc(f.title)}</h3>
          <code>${esc(f.cmd)}</code>
        </div>
        <p>${esc(f.desc)}</p>
      </div>
    `).join('');
  }

  const rulesEl = document.getElementById('home-rules');
  if (rulesEl) {
    rulesEl.innerHTML = (info.rules || []).map((r) => `<li>${esc(r)}</li>`).join('');
  }
}

/* ---------------- Page: Skills & Fishing Original (skills.html) ---------------- */
async function renderSkills() {
  const data = await loadJson('skills.json');
  const tabsEl = document.getElementById('skill-tabs');
  const searchEl = document.getElementById('skill-source-search');
  const summaryEl = document.getElementById('skill-summary');
  const sourcesBodyEl = document.getElementById('skill-sources-body');
  const milestonesEl = document.getElementById('skill-milestones');

  let activeId = (data.skills && data.skills[0]?.id) || 'mining';

  function renderTabs() {
    if (!tabsEl) return;
    tabsEl.innerHTML = data.skills.map((s) => `
      <button type="button" class="chip ${s.id === activeId ? 'active' : ''}" data-skill-id="${esc(s.id)}">
        ${esc(s.icon)} ${esc(s.shortName)}
      </button>
    `).join('');
    tabsEl.querySelectorAll('[data-skill-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeId = btn.dataset.skillId;
        if (searchEl) searchEl.value = '';
        renderTabs();
        renderActiveSkill();
      });
    });
  }

  function renderActiveSkill() {
    const sk = data.skills.find((s) => s.id === activeId);
    if (!sk) return;

    if (summaryEl) {
      summaryEl.innerHTML = `
        <div class="card card-accent">
          <div class="card-top">
            <h3>${esc(sk.icon)} ${esc(sk.displayName)}</h3>
            <span class="badge badge-accent">Tối đa Lv ${sk.maxLevel}</span>
          </div>
          <p>${esc(sk.description)}</p>
          <div class="badge-row">
            <span class="badge badge-gold">Mana Ability: ${esc(sk.manaAbility)}</span>
            ${(sk.statPatterns || []).map((p) => `<span class="badge">${esc(p)}</span>`).join('')}
          </div>
          <div class="info-bar"><strong>Chống farm:</strong> ${esc(sk.antiFarm)}</div>
        </div>
      `;
    }

    const q = (searchEl?.value || '').trim().toLowerCase();
    const filtered = (sk.sources || []).filter((src) => {
      if (!q) return true;
      return `${src.id} ${src.name} ${src.tier}`.toLowerCase().includes(q);
    });

    if (sourcesBodyEl) {
      if (filtered.length === 0) {
        sourcesBodyEl.innerHTML = '<tr><td colspan="4" class="empty-state">Không tìm thấy nguồn XP phù hợp.</td></tr>';
      } else {
        sourcesBodyEl.innerHTML = filtered.map((src) => `
          <tr>
            <td><strong>${esc(src.name)}</strong><br><code>${esc(src.id)}</code></td>
            <td><span class="badge">${esc(src.tier)}</span></td>
            <td><strong style="color:var(--accent)">+${esc(src.xp)} XP</strong></td>
            <td>
              ${!src.silkTouchAllowed ? '<span class="badge badge-alert">Chặn Silk Touch</span>' : ''}
              ${src.requiresMature ? '<span class="badge badge-green">Cần chín 100%</span>' : ''}
              ${src.silkTouchAllowed && !src.requiresMature ? '<span class="badge">Tiêu chuẩn</span>' : ''}
            </td>
          </tr>
        `).join('');
      }
    }

    if (milestonesEl) {
      milestonesEl.innerHTML = (sk.milestones || []).map((m) => `
        <div class="card ${m.level === 50 ? 'card-gold' : 'card-accent'}">
          <div class="card-top">
            <h3>Mốc cấp ${m.level}</h3>
            ${m.level === 50 ? '<span class="badge badge-gold">Tối đa</span>' : `<span class="badge badge-accent">Lv ${m.level}</span>`}
          </div>
          <ul class="card-list">
            ${(m.rewards || []).map((r) => `<li>${esc(r)}</li>`).join('')}
          </ul>
          ${m.note ? `<p>${esc(m.note)}</p>` : ''}
        </div>
      `).join('');
    }
  }

  if (searchEl) {
    searchEl.addEventListener('input', renderActiveSkill);
  }

  renderTabs();
  renderActiveSkill();

  // Fishing Original block
  const fish = data.fishingOriginal;
  if (fish) {
    const fishXpEl = document.getElementById('fishing-xp-body');
    if (fishXpEl) {
      fishXpEl.innerHTML = (fish.xpMap || []).map((x) => `
        <tr>
          <td><strong>${esc(x.rarityName)}</strong></td>
          <td><code>AURASKILLS_XP:auraskills/fishing,${esc(x.fishingXp)}</code></td>
          <td><strong style="color:var(--accent)">+${esc(x.fishingXp)} XP</strong></td>
        </tr>
      `).join('');
    }

    const fishCompEl = document.getElementById('fishing-comp-meta');
    if (fishCompEl && fish.competition) {
      const c = fish.competition;
      fishCompEl.innerHTML = `
        <div class="badge-row">
          <span class="badge badge-accent">${esc(fish.plugin)} · ${esc(fish.database)}</span>
          <span class="badge">Thời lượng: ${c.durationMinutes} phút</span>
          <span class="badge">Tối thiểu: ${c.minimumPlayers} người</span>
          <span class="badge badge-green">Thể thức xoay vòng: ${esc((c.rotatingTypes || []).join(' / '))}</span>
        </div>
        <p style="margin-top:10px;color:var(--text-muted)"><strong>Khung giờ tự động mỗi 2 giờ:</strong> ${esc((c.times || []).join(' · '))}</p>
      `;
    }

    const fishRewEl = document.getElementById('fishing-comp-rewards');
    if (fishRewEl && fish.competition) {
      fishRewEl.innerHTML = (fish.competition.rewards || []).map((r) => `
        <tr>
          <td><strong>${esc(r.rank)}</strong></td>
          <td>${esc((r.rewards || []).join(' · '))}</td>
        </tr>
      `).join('');
    }
  }
}

/* ---------------- Page: Unified Quests (quests.html) ---------------- */
async function renderQuests() {
  const data = await loadJson('quests.json');
  const counts = data.counts || {};

  const metricsEl = document.getElementById('quest-metrics');
  if (metricsEl) {
    metricsEl.innerHTML = [
      { v: `${counts.total}`, l: 'Tổng số nhiệm vụ' },
      { v: `${counts.starter}`, l: 'Nhánh Tân thủ' },
      { v: `${counts.daily}`, l: `Hàng ngày (${counts.dailyEasy}-${counts.dailyMedium}-${counts.dailyHard})` },
      { v: `${counts.skills}`, l: 'Mốc theo 5 Skill' }
    ].map((m) => `
      <div class="metric-cell">
        <div class="metric-value">${esc(m.v)}</div>
        <div class="metric-label">${esc(m.l)}</div>
      </div>
    `).join('');
  }

  const branchTabs = document.getElementById('quest-branch-tabs');
  const subTabs = document.getElementById('quest-sub-tabs');
  const searchEl = document.getElementById('quest-search');
  const gridEl = document.getElementById('quest-grid');
  const countEl = document.getElementById('quest-result-count');

  let activeBranch = 'all';
  let activeSub = 'all';

  function getSubOptions() {
    if (activeBranch === 'daily') {
      return [
        { id: 'all', label: 'Mọi độ khó (9)' },
        { id: 'easy', label: `Dễ (${counts.dailyEasy})` },
        { id: 'medium', label: `Trung bình (${counts.dailyMedium})` },
        { id: 'hard', label: `Khó (${counts.dailyHard})` }
      ];
    }
    if (activeBranch === 'skills') {
      return [
        { id: 'all', label: 'Cả 5 Skill (20)' },
        { id: 'mining', label: 'Mining' },
        { id: 'fishing', label: 'Fishing' },
        { id: 'hunting', label: 'Hunting' },
        { id: 'farming', label: 'Farming' },
        { id: 'foraging', label: 'Foraging' }
      ];
    }
    return [];
  }

  function renderSubTabs() {
    if (!subTabs) return;
    const opts = getSubOptions();
    if (opts.length === 0) {
      subTabs.innerHTML = '';
      subTabs.style.display = 'none';
      return;
    }
    subTabs.style.display = 'flex';
    subTabs.innerHTML = opts.map((o) => `
      <button type="button" class="chip ${o.id === activeSub ? 'active' : ''}" data-sub="${esc(o.id)}">${esc(o.label)}</button>
    `).join('');
    subTabs.querySelectorAll('[data-sub]').forEach((b) => {
      b.addEventListener('click', () => {
        activeSub = b.dataset.sub;
        renderSubTabs();
        renderCards();
      });
    });
  }

  function renderBranchTabs() {
    if (!branchTabs) return;
    const opts = [
      { id: 'all', label: `Tất cả (${counts.total})` },
      { id: 'starter', label: `Tân thủ (${counts.starter})` },
      { id: 'daily', label: `Hàng ngày 5-3-1 (${counts.daily})` },
      { id: 'skills', label: `Theo Skill (${counts.skills})` }
    ];
    branchTabs.innerHTML = opts.map((o) => `
      <button type="button" class="chip ${o.id === activeBranch ? 'active' : ''}" data-branch="${esc(o.id)}">${esc(o.label)}</button>
    `).join('');
    branchTabs.querySelectorAll('[data-branch]').forEach((b) => {
      b.addEventListener('click', () => {
        activeBranch = b.dataset.branch;
        activeSub = 'all';
        renderBranchTabs();
        renderSubTabs();
        renderCards();
      });
    });
  }

  function badgeClassForQuest(q) {
    if (q.subGroup === 'hard') return 'badge-alert';
    if (q.subGroup === 'medium') return 'badge-gold';
    if (q.subGroup === 'easy') return 'badge-green';
    if (q.branch === 'skills') return 'badge-purple';
    return 'badge-accent';
  }

  function cardAccentForQuest(q) {
    if (q.subGroup === 'hard') return 'card-alert';
    if (q.subGroup === 'medium') return 'card-gold';
    if (q.subGroup === 'easy') return 'card-green';
    if (q.branch === 'skills') return 'card-purple';
    return 'card-accent';
  }

  function renderCards() {
    const keyword = (searchEl?.value || '').trim().toLowerCase();
    const list = (data.quests || []).filter((q) => {
      if (activeBranch !== 'all' && q.branch !== activeBranch) return false;
      if (activeSub !== 'all' && q.subGroup !== activeSub) return false;
      if (!keyword) return true;
      const hay = `${q.id} ${q.name} ${q.subLabel} ${(q.objectives || []).join(' ')} ${(q.rewards || []).join(' ')}`.toLowerCase();
      return hay.includes(keyword);
    });

    if (countEl) {
      countEl.textContent = `Hiển thị ${list.length}/${counts.total} nhiệm vụ`;
    }
    if (!gridEl) return;
    if (list.length === 0) {
      gridEl.innerHTML = '<div class="empty-state" style="grid-column:1/-1">Không có nhiệm vụ nào khớp bộ lọc hiện tại.</div>';
      return;
    }

    gridEl.innerHTML = list.map((q) => `
      <div class="card ${cardAccentForQuest(q)}">
        <div class="card-top">
          <span class="badge ${badgeClassForQuest(q)}">${esc(q.subLabel)}</span>
          <code>${esc(q.id)}</code>
        </div>
        <h3>${esc(q.name)}</h3>
        <ul class="card-list">
          ${(q.objectives || []).map((o) => `<li>${esc(o)}</li>`).join('')}
        </ul>
        <div class="card-foot">
          <strong>Phần thưởng:</strong>
          <div class="badge-row" style="margin-top:6px">
            ${(q.rewards || []).map((r) => `<span class="badge badge-accent">${esc(r)}</span>`).join('')}
          </div>
          ${q.repeatable ? `<div style="margin-top:6px;color:var(--text-dim);font-size:12px">Lặp lại mỗi ${Math.round((q.cooldownMinutes || 1440) / 60)} giờ</div>` : ''}
        </div>
      </div>
    `).join('');
  }

  if (searchEl) searchEl.addEventListener('input', renderCards);
  renderBranchTabs();
  renderSubTabs();
  renderCards();
}

/* ---------------- Page: Mining Chests & Enchants (mining-enchants.html) ---------------- */
async function renderMiningEnchants() {
  const data = await loadJson('minechests.json');
  const t = data.triggers || {};
  const l = data.limits || {};
  const p = data.auraskillsPerks || {};

  const metricsEl = document.getElementById('mine-metrics');
  if (metricsEl) {
    metricsEl.innerHTML = [
      { v: `${t.oreChancePercent}%`, l: `Tỉ lệ cơ bản / quặng (trần ${t.hardCapOrePercent}%)` },
      { v: `${t.deepslateChancePercent}%`, l: `Deepslate dưới Y=${t.deepslateMaxY} (trần ${t.hardCapDeepslatePercent}%)` },
      { v: `${l.dailyChestsPerPlayer}/ngày`, l: 'Giới hạn rương mỗi người' },
      { v: `${l.dailyEpicPerPlayer}/ngày`, l: 'Giới hạn Rương Sử Thi' },
      { v: `+${p.miningLv20ChancePercent}% / +${p.miningLv40RarityPercent}%`, l: 'Perk Mining Lv 20 & Lv 40' },
      { v: `+${p.miningLv50XpPercent}% XP`, l: 'Perk Mining Lv 50' }
    ].map((m) => `
      <div class="metric-cell">
        <div class="metric-value">${esc(m.v)}</div>
        <div class="metric-label">${esc(m.l)}</div>
      </div>
    `).join('');
  }

  const tiersEl = document.getElementById('chest-tiers-grid');
  if (tiersEl) {
    const classMap = { common: 'card-accent', rare: 'card-purple', epic: 'card-alert' };
    const badgeMap = { common: 'badge-accent', rare: 'badge-purple', epic: 'badge-alert' };
    tiersEl.innerHTML = (data.tiers || []).map((tier) => `
      <div class="card ${classMap[tier.id] || 'card-accent'}">
        <div class="card-top">
          <h3>${esc(tier.name)}</h3>
          <span class="badge ${badgeMap[tier.id] || 'badge-accent'}">Trọng số ${tier.weight}%</span>
        </div>
        <div class="badge-row">
          <span class="badge badge-gold">${fmtNum(tier.moneyMin)}–${fmtNum(tier.moneyMax)} PC</span>
          <span class="badge badge-accent">+${tier.miningXp} XP Mining</span>
          ${tier.bookChancePercent > 0 ? `<span class="badge badge-purple">${tier.bookChancePercent}% rơi Sách Mỏ</span>` : ''}
          ${tier.broadcast ? '<span class="badge badge-alert">Thông báo toàn server</span>' : ''}
        </div>
        <ul class="card-list">
          ${(tier.items || []).map((it) => `<li>${esc(it.name)} × <strong>${esc(it.amount)}</strong> (${it.chance}%)</li>`).join('')}
        </ul>
        ${(tier.bonusBooks || []).length > 0 ? `
          <div style="font-size:12.5px;color:var(--text-muted);margin-top:4px">
            <strong>Sách Mỏ có thể rơi:</strong>
            ${tier.bonusBooks.map((b) => `<code>${esc(b.enchant)} ${b.level}</code> (${b.weight})`).join(' · ')}
          </div>` : ''}
        ${(tier.bonusCommands || []).length > 0 ? `
          <div class="card-foot">
            <strong>Thưởng đặc biệt:</strong>
            ${tier.bonusCommands.map((c) => `<span class="badge badge-gold">${esc(c.label)} (${c.chance}%)</span>`).join(' ')}
          </div>` : ''}
      </div>
    `).join('');
  }

  const mineEnchEl = document.getElementById('mine-enchants-grid');
  if (mineEnchEl) {
    mineEnchEl.innerHTML = (data.mineEnchants || []).map((e) => `
      <div class="card" style="border-top:2px solid ${esc(e.color)}">
        <div class="card-top">
          <h3>${esc(e.name)}</h3>
          <span class="badge badge-accent">Tối đa Lv ${e.maxLevel}</span>
        </div>
        <div><code>${esc(e.id)}</code></div>
        <ul class="card-list">
          ${(e.description || []).map((d) => `<li>${esc(d)}</li>`).join('')}
        </ul>
        <div class="card-foot">
          Ghép Đe (Anvil): nền <strong>${e.anvilBaseCost} XP</strong> + <strong>${e.anvilCostPerLevel}</strong> / cấp.
        </div>
      </div>
    `).join('');
  }

  const toRoman = (num) => {
    const map = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    let v = Number(num) || 0;
    if (v <= 0) return String(num ?? '');
    let out = '';
    for (const [n, sym] of map) {
      while (v >= n) {
        out += sym;
        v -= n;
      }
    }
    return out;
  };

  const ee = data.excellentEnchants || {};
  const vanilla = data.vanillaEnchants || {};
  const summary = data.enchantCatalogSummary || {};

  const mineEntries = (data.mineEnchants || []).map((e) => ({
    id: e.id,
    fullId: `interpoolminechests:${e.id}`,
    name: e.name,
    viName: '',
    sourceId: 'mine',
    sourceLabel: 'Phù phép Mỏ (PDC)',
    category: 'tool',
    categoryLabel: 'Khai thác & Công cụ',
    target: 'Cúp (Pickaxe)',
    maxLevel: e.maxLevel,
    maxLevelRoman: toRoman(e.maxLevel),
    isCurse: false,
    isTreasure: false,
    description: (e.description || []).join(' '),
    conflicts: [],
    serverNote: `Ghép trên Đe: nền ${e.anvilBaseCost} XP + ${e.anvilCostPerLevel}/cấp. Rơi từ Rương Mỏ, /wish & Shop Tinh Huy.`
  }));

  const eeEntries = (ee.enchantments || []).map((e) => ({
    ...e,
    viName: '',
    sourceId: 'ee',
    sourceLabel: 'ExcellentEnchants',
    isTreasure: false,
    serverNote: ''
  }));

  const vanillaEntries = (vanilla.enchantments || []).map((e) => ({
    ...e,
    sourceId: 'vanilla',
    sourceLabel: 'Vanilla 1.21.11'
  }));

  const allEnchants = [...mineEntries, ...eeEntries, ...vanillaEntries];

  // Tu nang cap DOM neu trinh duyet hoac hosting con cache mining-enchants.html cu
  function ensureEnchantCatalogDom() {
    const staleSpecs = document.getElementById('ee-specs');
    if (staleSpecs) staleSpecs.remove();

    if (document.getElementById('ench-cards-grid')) return;

    const legacyGrid = document.getElementById('ee-categories-grid');
    const legacyTableBody = document.getElementById('ench-table-body');
    const legacyTableWrap = legacyTableBody ? legacyTableBody.closest('.table-wrap') : null;
    const anchor = legacyTableWrap || legacyGrid;
    if (!anchor) return;

    const section = anchor.closest('section');
    if (section) {
      section.id = 'all-enchants';
      const heading = section.querySelector('.section-heading');
      if (heading) {
        heading.innerHTML = `
          <span>Danh mục Toàn bộ Phù phép trên Server</span>
          <span class="sub-meta"><span id="ench-result-count"></span> · Tra cứu trong game: <code>/eenchants list</code></span>
        `;
      }

      let metricsEl = section.querySelector('#enchant-catalog-metrics');
      if (!metricsEl) {
        metricsEl = document.createElement('div');
        metricsEl.id = 'enchant-catalog-metrics';
        metricsEl.className = 'metric-strip';
        metricsEl.style.marginBottom = '14px';
        if (heading) {
          heading.insertAdjacentElement('afterend', metricsEl);
        } else {
          section.prepend(metricsEl);
        }
      }

      const oldToolbar = section.querySelector('.filter-toolbar');
      let searchInput = section.querySelector('#ee-search');
      if (!searchInput) {
        searchInput = document.createElement('input');
        searchInput.id = 'ee-search';
        searchInput.type = 'search';
      }
      searchInput.className = 'search-input ench-search-input';
      searchInput.placeholder = 'Tìm kiếm tên phù phép (VD: Veinminer, Dò Kho Báu, Mending, Lunge, cúp, kiếm...)';
      searchInput.setAttribute('aria-label', 'Tìm kiếm tên phù phép');

      let searchBar = section.querySelector('.ench-search-bar');
      if (!searchBar) {
        searchBar = document.createElement('div');
        searchBar.className = 'ench-search-bar';
        searchBar.appendChild(searchInput);
        metricsEl.insertAdjacentElement('afterend', searchBar);
      }

      if (!section.querySelector('#ench-source-tabs')) {
        const sourceDiv = document.createElement('div');
        sourceDiv.id = 'ench-source-tabs';
        sourceDiv.className = 'chip-group';
        sourceDiv.style.marginBottom = '10px';
        searchBar.insertAdjacentElement('afterend', sourceDiv);
      }

      if (oldToolbar) oldToolbar.remove();
    }

    const cardsGrid = document.createElement('div');
    cardsGrid.id = 'ench-cards-grid';
    cardsGrid.className = 'grid-3';

    if (legacyTableWrap) {
      let catDiv = section ? section.querySelector('#ench-cat-tabs') : null;
      if (catDiv) catDiv.style.marginBottom = '16px';
      legacyTableWrap.replaceWith(cardsGrid);
      return;
    }

    const catDiv = document.createElement('div');
    catDiv.id = 'ench-cat-tabs';
    catDiv.className = 'chip-group';
    catDiv.style.marginBottom = '16px';

    const infoBar = document.createElement('div');
    infoBar.className = 'info-bar';
    infoBar.innerHTML = '<strong>Quy tắc ghép Đe (Anvil) &amp; tối ưu TPS:</strong> Giới hạn tối đa <strong>6 phù phép <code>ExcellentEnchants</code>/món</strong>, nhưng vẫn ghép thoải mái thêm cả <strong>3 phù phép Mỏ PDC</strong> trên cùng một cây cúp. Đã tắt nạp nhiên liệu (<code>Charges: false</code>) để ghép sách thân thiện và tắt quét phù phép bị động cho Mob nhằm giữ TPS ổn định trên PikaMC.';

    anchor.replaceWith(catDiv, cardsGrid, infoBar);
  }

  ensureEnchantCatalogDom();

  const catalogMetricsEl = document.getElementById('enchant-catalog-metrics');
  if (catalogMetricsEl) {
    const totalCount = summary.total ?? allEnchants.length;
    const mineCount = summary.mineCount ?? mineEntries.length;
    const eeCount = summary.excellentCount ?? eeEntries.length;
    const vanillaCount = summary.vanillaCount ?? vanillaEntries.length;
    const curseCount = summary.curseCount ?? allEnchants.filter((e) => e.isCurse).length;
    catalogMetricsEl.innerHTML = [
      { v: `${totalCount}`, l: 'Tổng phù phép trên server' },
      { v: `${mineCount}`, l: 'Phù phép Mỏ (PDC)' },
      { v: `${eeCount}`, l: 'ExcellentEnchants 5.4+' },
      { v: `${vanillaCount}`, l: `Vanilla ${vanilla.version || '1.21.11'}` },
      { v: `${curseCount}`, l: 'Lời nguyền (Curses)' }
    ].map((m) => `
      <div class="metric-cell">
        <div class="metric-value">${esc(m.v)}</div>
        <div class="metric-label">${esc(m.l)}</div>
      </div>
    `).join('');
  }

  const sourceTabsEl = document.getElementById('ench-source-tabs');
  const catTabsEl = document.getElementById('ench-cat-tabs');
  const eeSearch = document.getElementById('ee-search');
  const resultCountEl = document.getElementById('ench-result-count');
  const cardsGridEl = document.getElementById('ench-cards-grid');

  const sourceOptions = [
    { id: 'all', label: 'Tất cả' },
    { id: 'mine', label: 'Phù phép Mỏ' },
    { id: 'ee', label: 'ExcellentEnchants' },
    { id: 'vanilla', label: 'Vanilla 1.21.11' },
    { id: 'curse', label: 'Lời nguyền' }
  ];
  const catOptions = [
    { id: 'all', label: 'Mọi nhóm' },
    { id: 'tool', label: 'Khai thác & Công cụ' },
    { id: 'weapon', label: 'Vũ khí & Săn quái' },
    { id: 'armor', label: 'Giáp & Sinh tồn' },
    { id: 'bow', label: 'Cung & Nỏ' },
    { id: 'fishing', label: 'Câu cá' },
    { id: 'universal', label: 'Đa dụng & Lời nguyền' }
  ];

  let activeSource = 'all';
  let activeCat = 'all';

  function normalizeText(value) {
    return String(value ?? '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');
  }

  function matchesSource(item, src) {
    if (src === 'all') return true;
    if (src === 'curse') return Boolean(item.isCurse);
    return item.sourceId === src;
  }

  function renderSourceTabs() {
    if (!sourceTabsEl) return;
    sourceTabsEl.innerHTML = sourceOptions.map((o) => {
      const cnt = allEnchants.filter((e) => matchesSource(e, o.id)).length;
      return `<button type="button" class="chip ${o.id === activeSource ? 'active' : ''}" data-ench-source="${esc(o.id)}">${esc(o.label)} (${cnt})</button>`;
    }).join('');
    sourceTabsEl.querySelectorAll('[data-ench-source]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSource = btn.dataset.enchSource;
        renderSourceTabs();
        renderCatTabs();
        renderEnchantCards();
      });
    });
  }

  function renderCatTabs() {
    if (!catTabsEl) return;
    const baseList = allEnchants.filter((e) => matchesSource(e, activeSource));
    catTabsEl.innerHTML = catOptions.map((o) => {
      const cnt = o.id === 'all' ? baseList.length : baseList.filter((e) => e.category === o.id).length;
      return `<button type="button" class="chip ${o.id === activeCat ? 'active' : ''}" data-ench-cat="${esc(o.id)}">${esc(o.label)} (${cnt})</button>`;
    }).join('');
    catTabsEl.querySelectorAll('[data-ench-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCat = btn.dataset.enchCat;
        renderCatTabs();
        renderEnchantCards();
      });
    });
  }

  function sourceBadgeHtml(item) {
    if (item.sourceId === 'mine') return '<span class="badge badge-purple">Phù phép Mỏ (PDC)</span>';
    if (item.sourceId === 'vanilla') return '<span class="badge badge-green">Vanilla 1.21.11</span>';
    return '<span class="badge badge-accent">ExcellentEnchants</span>';
  }

  function cardAccentClass(item) {
    if (item.isCurse) return 'card-alert';
    if (item.sourceId === 'mine') return 'card-purple';
    if (item.sourceId === 'vanilla') return 'card-green';
    return 'card-accent';
  }

  function renderEnchantCards() {
    if (!cardsGridEl) return;
    const kw = normalizeText((eeSearch?.value || '').trim());
    const filtered = allEnchants.filter((e) => {
      if (!matchesSource(e, activeSource)) return false;
      if (activeCat !== 'all' && e.category !== activeCat) return false;
      if (!kw) return true;
      const hay = normalizeText([
        e.id,
        e.fullId,
        e.name,
        e.viName,
        e.sourceLabel,
        e.categoryLabel,
        e.target,
        e.description,
        (e.conflicts || []).join(' '),
        e.serverNote,
        e.isCurse ? 'loi nguyen curse' : '',
        e.isTreasure ? 'kho bau treasure' : ''
      ].join(' '));
      return hay.includes(kw);
    });

    if (resultCountEl) {
      resultCountEl.textContent = `Hiển thị ${filtered.length}/${allEnchants.length} phù phép`;
    }

    if (filtered.length === 0) {
      cardsGridEl.innerHTML = '<div class="empty-state" style="grid-column:1/-1">Không tìm thấy phù phép nào khớp từ khóa hoặc bộ lọc hiện tại.</div>';
      return;
    }

    cardsGridEl.innerHTML = filtered.map((e) => `
      <div class="card ${cardAccentClass(e)}">
        <div class="card-top">
          <div class="badge-row">
            ${sourceBadgeHtml(e)}
            ${e.isCurse ? '<span class="badge badge-alert">Lời nguyền</span>' : ''}
            ${e.isTreasure ? '<span class="badge badge-gold">Kho báu</span>' : ''}
          </div>
          <span class="badge">Tối đa ${esc(e.maxLevelRoman || toRoman(e.maxLevel))}</span>
        </div>
        <h3>${esc(e.name)}${e.viName ? ` <span class="ench-name-sub">(${esc(e.viName)})</span>` : ''}</h3>
        <div class="ench-id-line"><code>${esc(e.fullId)}</code></div>
        <p>${esc(e.description)}</p>
        ${(e.conflicts || []).length > 0 ? `<div class="ench-conflict">Xung đột: ${esc(e.conflicts.join(', '))}</div>` : ''}
        ${e.serverNote ? `<div class="ench-note">Lưu ý: ${esc(e.serverNote)}</div>` : ''}
        <div class="card-foot ench-card-foot">
          <span>Trang bị: <strong>${esc(e.target)}</strong></span>
          <span class="badge">${esc(e.categoryLabel)}</span>
        </div>
      </div>
    `).join('');
  }

  if (eeSearch) eeSearch.addEventListener('input', renderEnchantCards);
  renderSourceTabs();
  renderCatTabs();
  renderEnchantCards();
}

/* ---------------- Page: Features & Commands (features.html) ---------------- */
async function renderFeatures() {
  const [f, cmds] = await Promise.all([
    loadJson('features.json'),
    loadJson('commands.json')
  ]);

  // Menu buttons
  const menuEl = document.getElementById('menu-buttons');
  if (menuEl && f.menu) {
    menuEl.innerHTML = (f.menu.buttons || []).map((b) => `<span class="badge badge-accent">${esc(b)}</span>`).join('');
  }

  // Daily 7 days
  const dailyBody = document.getElementById('daily-body');
  if (dailyBody && f.daily) {
    dailyBody.innerHTML = (f.daily.days || []).map((d) => `
      <tr>
        <td><strong>Ngày ${d.day}</strong>${d.day === 7 ? ' <span class="badge badge-gold">Mốc Tuần</span>' : ''}</td>
        <td>${esc((d.rewards || []).join(' · '))}</td>
      </tr>
    `).join('');
  }

  // Waypoint
  const wpBox = document.getElementById('waypoint-box');
  if (wpBox && f.waypoint) {
    const wp = f.waypoint;
    const cells = (wp.recipe?.shape || []).join('').split('');
    const ing = wp.recipe?.ingredients || {};
    wpBox.innerHTML = `
      <div class="badge-row" style="margin-bottom:12px">
        <span class="badge badge-accent">Giá mua: ${fmtNum(wp.buyPrice)} PC</span>
        <span class="badge badge-green">Phí dịch chuyển: ${fmtNum(wp.teleportCostSameWorld)} PC</span>
        <span class="badge">Warmup: ${wp.warmupSeconds}s · Cooldown: ${wp.cooldownSeconds}s</span>
        <span class="badge">Thế giới: ${esc((wp.allowedWorlds || []).join(', '))}</span>
      </div>
      <div class="craft-layout">
        <div class="craft-grid" aria-label="Công thức chế tạo Khối Waypoint">
          ${cells.map((ch) => `<div class="craft-slot" title="${esc(ing[ch] || '')}">${esc(ch)}</div>`).join('')}
        </div>
        <ul class="card-list" style="margin-top:0">
          ${Object.entries(ing).map(([k, v]) => `<li><code>${esc(k)}</code> = ${esc(v)}</li>`).join('')}
        </ul>
      </div>
    `;
  }

  // Wish rules & banners
  if (f.wish) {
    const r = f.wish.rules || {};
    const rulesEl = document.getElementById('wish-rules');
    if (rulesEl) {
      rulesEl.innerHTML = [
        { v: `${fmtNum(r.costPerPull)} PC`, l: 'Chi phí mỗi lượt quay' },
        { v: `${r.softPity5} / ${r.hardPity5}`, l: 'Soft / Hard Pity 5★' },
        { v: `${r.hardPity4} lượt`, l: 'Bảo hiểm 4★' },
        { v: `${r.baseRate5}% / ${r.baseRate4}%`, l: 'Tỉ lệ gốc 5★ / 4★' },
        { v: `+${r.duplicateTagStarglitter} Tinh Huy`, l: 'Quy đổi danh hiệu trùng' }
      ].map((m) => `
        <div class="metric-cell">
          <div class="metric-value">${esc(m.v)}</div>
          <div class="metric-label">${esc(m.l)}</div>
        </div>
      `).join('');
    }

    const summaryEl = document.getElementById('wish-banner-summary');
    const banner = f.wish.banner || (f.wish.banners || [])[0];
    const rot = f.wish.dailyRotation || {};
    if (summaryEl && banner) {
      const counts = banner.catalogCounts || { star5: 0, star4: 0, star3: 0, total: 0 };
      summaryEl.innerHTML = `
        <div class="card card-accent">
          <div class="card-top">
            <h3>${esc(banner.name)}</h3>
            <span class="badge badge-green">1 Banner hợp nhất · ${esc(rot.refreshTime || '00:00')} hằng ngày</span>
          </div>
          <p>${esc(banner.subtitle)}</p>
          <div class="grid-2" style="margin-top:8px">
            <ul class="card-list" style="margin-top:0">
              <li><strong>Xoay vòng mỗi ngày:</strong> <code>${rot.featured5Count || 3}</code> Tâm điểm 5★ + <code>${rot.pool5Count || 3}</code> Pool 5★</li>
              <li><strong>4★ hằng ngày:</strong> <code>${rot.featured4Count || 3}</code> Tâm điểm 4★ + <code>${rot.pool4Count || 4}</code> Pool 4★</li>
              <li><strong>3★ hằng ngày:</strong> <code>${rot.pool3Count || 6}</code> vật phẩm (gồm sách &amp; đồ đa phù phép khởi đầu)</li>
            </ul>
            <ul class="card-list" style="margin-top:0">
              <li><strong>Tổng kho xoay vòng:</strong> <code>${counts.total}</code> món (${counts.star5} món 5★ · ${counts.star4} món 4★ · ${counts.star3} món 3★)</li>
              <li><strong>Loại vé hợp nhất:</strong> Dùng chung <strong>Vé Thủy Triều</strong> hoặc ${fmtNum(banner.costPC)} PC/lượt</li>
              <li><strong>Lệnh nhanh:</strong> <code>/wish</code> (quay) · <code>/wish pool</code> (xem pool hôm nay)</li>
            </ul>
          </div>
        </div>
      `;
    }

    const catalogEl = document.getElementById('wish-catalog');
    const tabsEl = document.getElementById('wish-catalog-tabs');
    const searchEl = document.getElementById('wish-search');
    const catalog = f.wish.catalog || { star5: [], star4: [], star3: [] };
    if (catalogEl && tabsEl) {
      const rarities = [
        { id: 'star5', label: `5★ (${(catalog.star5 || []).length})` },
        { id: 'star4', label: `4★ (${(catalog.star4 || []).length})` },
        { id: 'star3', label: `3★ (${(catalog.star3 || []).length})` },
        { id: 'all', label: `Tất cả (${(catalog.star5 || []).length + (catalog.star4 || []).length + (catalog.star3 || []).length})` }
      ];
      let activeRarity = 'star5';
      let query = '';

      const renderCatalog = () => {
        tabsEl.innerHTML = rarities.map((t) => `
          <button class="chip ${activeRarity === t.id ? 'active' : ''}" type="button" data-wish-tab="${esc(t.id)}">${esc(t.label)}</button>
        `).join('');
        tabsEl.querySelectorAll('[data-wish-tab]').forEach((btn) => {
          btn.addEventListener('click', () => {
            activeRarity = btn.getAttribute('data-wish-tab');
            renderCatalog();
          });
        });

        let list = [];
        if (activeRarity === 'all') {
          list = [...(catalog.star5 || []), ...(catalog.star4 || []), ...(catalog.star3 || [])];
        } else {
          list = catalog[activeRarity] || [];
        }

        const q = query.trim().toLowerCase();
        if (q) {
          list = list.filter((item) => {
            const hay = [
              item.name,
              item.description,
              item.category,
              item.categoryLabel,
              ...(item.enchants || [])
            ].join(' ').toLowerCase();
            return hay.includes(q);
          });
        }

        if (list.length === 0) {
          catalogEl.innerHTML = '<div class="card"><p>Không tìm thấy vật phẩm phù hợp với từ khóa.</p></div>';
          return;
        }

        catalogEl.innerHTML = list.map((item) => {
          const cardClass = item.rarity === 5 ? 'card-gold' : (item.rarity === 4 ? 'card-accent' : '');
          const starBadge = item.rarity === 5
            ? '<span class="badge badge-gold">5★</span>'
            : (item.rarity === 4 ? '<span class="badge badge-accent">4★</span>' : '<span class="badge">3★</span>');
          const enchBadges = (item.enchants || []).length > 0
            ? `<div class="badge-row" style="margin-top:8px">${item.enchants.map((e) => `<span class="badge">${esc(e)}</span>`).join('')}</div>`
            : '';
          const multiNote = item.enchantCount > 1
            ? `<span class="badge badge-green">${item.enchantCount} phù phép</span>`
            : '';
          return `
            <div class="card ${cardClass}">
              <div class="card-top">
                <h3 style="font-size:15px">${esc(item.name)}</h3>
                <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end">${starBadge}${multiNote}</div>
              </div>
              <p style="font-size:13px">${esc(item.description)}</p>
              ${enchBadges}
              <div class="card-foot">${esc(item.categoryLabel || item.category)}${item.amount > 1 ? ` · x${item.amount}` : ''}</div>
            </div>
          `;
        }).join('');
      };
      if (searchEl) {
        searchEl.addEventListener('input', (e) => {
          query = e.target.value || '';
          renderCatalog();
        });
      }
      renderCatalog();
    }

    const shopBody = document.getElementById('wish-shop-body');
    if (shopBody) {
      shopBody.innerHTML = (f.wish.shopOffers || []).map((o) => `
        <tr>
          <td><strong>${esc(o.name)}</strong></td>
          <td><span class="badge ${o.currencyId === 'starglitter' ? 'badge-gold' : 'badge-accent'}">${esc(o.cost)} ${esc(o.currency)}</span></td>
          <td>${o.weeklyLimit > 0 ? `${o.weeklyLimit} / tuần` : 'Không giới hạn'}</td>
        </tr>
      `).join('');
    }
  }

  // Interpool City (/city)
  const cityBox = document.getElementById('city-box');
  if (cityBox && f.city) {
    const c = f.city;
    cityBox.innerHTML = `
      <div class="metric-strip" style="margin-bottom:14px">
        <div class="metric-cell"><div class="metric-value">${c.plotSize}×${c.plotSize}</div><div class="metric-label">Kích thước mỗi lô (đường ${c.pathWidth} ô)</div></div>
        <div class="metric-cell"><div class="metric-value">${fmtNum(c.firstPlotNetPrice)} PC</div><div class="metric-label">Mảnh đầu (trợ giá ${c.firstPlotDiscountPercent}%)</div></div>
        <div class="metric-cell"><div class="metric-value">${fmtNum(c.claimPrice)} PC</div><div class="metric-label">Giá mua chuẩn / lô</div></div>
        <div class="metric-cell"><div class="metric-value">${fmtNum(c.mergePrice)} PC</div><div class="metric-label">Phí gộp lô (tối đa ${c.mergeMax})</div></div>
        <div class="metric-cell"><div class="metric-value">${fmtNum(c.clearPrice)} PC</div><div class="metric-label">Phí dọn sạch lô</div></div>
        <div class="metric-cell"><div class="metric-value">${c.daysToExpiration} ngày</div><div class="metric-label">Thời hạn bỏ hoang</div></div>
      </div>
      <div class="grid-2">
        <div class="card card-accent">
          <h3>Giới hạn lô &amp; an toàn dimension</h3>
          <p>${esc(c.safeRules)} Dimension: <code>${esc(c.worldName)}</code> (border ${fmtNum(c.worldBorderDiameter)}×${fmtNum(c.worldBorderDiameter)}).</p>
          <ul class="card-list">
            ${(c.limits || []).map((lv) => `<li><strong>${esc(lv.rank)}:</strong> tối đa ${lv.maxPlots} lô · Gộp lô: ${esc(lv.merge)}</li>`).join('')}
          </ul>
        </div>
        <div class="card card-accent">
          <h3>Lệnh thao tác nhanh (alias <code>${esc(c.alias)}</code>)</h3>
          <ul class="card-list">
            ${(c.quickCommands || []).map((qc) => `<li><code>${esc(qc.cmd)}</code> — ${esc(qc.desc)}</li>`).join('')}
          </ul>
        </div>
      </div>
    `;
  }

  // AH
  const ahBox = document.getElementById('ah-box');
  if (ahBox && f.ah) {
    const ah = f.ah;
    ahBox.innerHTML = `
      <div class="badge-row" style="margin-bottom:12px">
        <span class="badge badge-accent">Phí đăng: ${ah.feeRatePercent}% (min ${fmtNum(ah.feeMinPC)} PC)</span>
        <span class="badge badge-gold">Thuế bán: ${ah.taxPercent}%</span>
        <span class="badge">Giá: ${fmtNum(ah.priceMin)} – ${fmtNum(ah.priceMax)} PC</span>
        <span class="badge">Hết hạn: ${ah.expireHours}h · Kho thu hồi: ${ah.collectExpireDays} ngày</span>
      </div>
      <div class="grid-2">
        <div class="card">
          <h3>Thao tác nhanh trên /menu</h3>
          <ul class="card-list">
            ${(ah.quickActions || []).map((qa) => `<li><strong>${esc(qa.action)}:</strong> <code>${esc(qa.cmd)}</code></li>`).join('')}
          </ul>
        </div>
        <div class="card">
          <h3>Giới hạn slot treo bán</h3>
          <ul class="card-list">
            ${(ah.slots || []).map((s) => `<li><strong>${esc(s.rank)}:</strong> ${s.limit} món (<code>${esc(s.permission)}</code>)</li>`).join('')}
          </ul>
        </div>
      </div>
    `;
  }

  // Economy Shop
  const shopGrid = document.getElementById('eco-shop-grid');
  if (shopGrid && f.shop) {
    shopGrid.innerHTML = (f.shop.sections || []).map((s) => `
      <div class="card">
        <h3>${esc(s.name)}</h3>
        <p>${esc(s.note)}</p>
      </div>
    `).join('');
  }

  // Tags
  const tagsBody = document.getElementById('tags-body');
  if (tagsBody && f.tags) {
    tagsBody.innerHTML = (f.tags.items || []).map((t) => `
      <tr>
        <td><span class="badge ${t.group === 'Độc quyền Gacha 5★' ? 'badge-gold' : (t.group === 'Mốc Skill Lv 50' ? 'badge-purple' : 'badge-accent')}">${esc(t.group)}</span></td>
        <td><strong>${esc(t.tag)}</strong></td>
        <td>${esc(t.description)}</td>
      </tr>
    `).join('');
  }

  // Commands Live Search
  const catTabs = document.getElementById('cmd-cat-tabs');
  const cmdSearch = document.getElementById('cmd-search');
  const cmdBody = document.getElementById('cmd-body');
  const categories = ['Tất cả', ...new Set((cmds.commands || []).map((c) => c.category))];
  let activeCat = 'Tất cả';

  function renderCmdTabs() {
    if (!catTabs) return;
    catTabs.innerHTML = categories.map((cat) => `
      <button type="button" class="chip ${cat === activeCat ? 'active' : ''}" data-cat="${esc(cat)}">${esc(cat)}</button>
    `).join('');
    catTabs.querySelectorAll('[data-cat]').forEach((b) => {
      b.addEventListener('click', () => {
        activeCat = b.dataset.cat;
        renderCmdTabs();
        renderCmdTable();
      });
    });
  }

  function renderCmdTable() {
    if (!cmdBody) return;
    const kw = (cmdSearch?.value || '').trim().toLowerCase();
    const list = (cmds.commands || []).filter((c) => {
      if (activeCat !== 'Tất cả' && c.category !== activeCat) return false;
      if (!kw) return true;
      return `${c.category} ${c.command} ${c.aliases} ${c.description}`.toLowerCase().includes(kw);
    });
    if (list.length === 0) {
      cmdBody.innerHTML = '<tr><td colspan="4" class="empty-state">Không tìm thấy lệnh phù hợp.</td></tr>';
      return;
    }
    cmdBody.innerHTML = list.map((c) => `
      <tr>
        <td><span class="badge">${esc(c.category)}</span></td>
        <td><code>${esc(c.command)}</code></td>
        <td>${c.aliases && c.aliases !== '-' ? `<code>${esc(c.aliases)}</code>` : '—'}</td>
        <td>${esc(c.description)}</td>
      </tr>
    `).join('');
  }

  if (cmdSearch) cmdSearch.addEventListener('input', renderCmdTable);
  renderCmdTabs();
  renderCmdTable();
}

/* ---------------- Bootstrap ---------------- */
document.addEventListener('DOMContentLoaded', async () => {
  initTheme();
  initSidebar();
  initCopyIp();
  fetchStatus();
  if (WIKI_CONFIG.LIVE_STATUS_URL || WIKI_CONFIG.GIST_ID) {
    setInterval(() => {
      if (document.visibilityState === 'visible') fetchStatus(true);
    }, 60000);
  }

  const page = document.body.dataset.page;
  try {
    if (page === 'home') await renderHome();
    else if (page === 'skills') await renderSkills();
    else if (page === 'quests') await renderQuests();
    else if (page === 'mining-enchants') await renderMiningEnchants();
    else if (page === 'features') await renderFeatures();
  } catch (err) {
    console.error(err);
    showToast('Lỗi tải dữ liệu JSON trong wiki/data/.');
  }
});
