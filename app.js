(() => {
  'use strict';

  const STORAGE_KEYS = {
    CUSTOM_TOOLS: 'gov_hub_custom_tools_v1',
    ACTIVE_TOOL: 'gov_hub_active_tool_v1',
    SPLIT_MODE: 'gov_hub_split_mode_v1',
    SPLIT_LEFT: 'gov_hub_split_left_v1',
    SPLIT_RIGHT: 'gov_hub_split_right_v1',
    SPLIT_RATIO: 'gov_hub_split_ratio_v1',
    BULLETIN_SOURCE: 'gov_hub_bulletin_source_v1', // 'auto' | 'cloud' | 'local'
    CLOUD_BULLETIN_URL: 'gov_hub_cloud_bulletin_url_v1',
  };

  const IS_FILE_PROTOCOL = window.location.protocol === 'file:';
  const LOCAL_BULLETIN_URL = 'http://localhost:8088/';

  const ICONS = {
    rename: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><path d="M12 11v6"/><path d="M9 14h6"/></svg>`,
    bulletin: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
    pdf: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>`,
    custom: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`,
  };

  function getSavedBulletinSource() {
    const val = localStorage.getItem(STORAGE_KEYS.BULLETIN_SOURCE);
    return val === 'cloud' || val === 'local' ? val : 'auto';
  }

  function getSavedCloudBulletinUrl() {
    return (localStorage.getItem(STORAGE_KEYS.CLOUD_BULLETIN_URL) || '').trim();
  }

  function loadCustomTools() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CUSTOM_TOOLS);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveCustomTools(customList) {
    try {
      localStorage.setItem(STORAGE_KEYS.CUSTOM_TOOLS, JSON.stringify(customList));
    } catch {
      // ignore storage errors
    }
  }

  const state = {
    envMode: IS_FILE_PROTOCOL ? 'file-local' : 'detecting', // 'local-hub' | 'vercel-cloud' | 'github-pages' | 'file-local'
    hubServerMode: false,
    hasSameOriginCloudApi: false,
    bulletinOnline: null, // localhost:8088 online status
    bulletinSourcePref: getSavedBulletinSource(), // 'auto' | 'cloud' | 'local'
    cloudBulletinUrl: getSavedCloudBulletinUrl(),
    tools: [],
    activeId: localStorage.getItem(STORAGE_KEYS.ACTIVE_TOOL) || 'airename',
    splitMode: localStorage.getItem(STORAGE_KEYS.SPLIT_MODE) === '1',
    splitLeftId: localStorage.getItem(STORAGE_KEYS.SPLIT_LEFT) || 'bulletin',
    splitRightId: localStorage.getItem(STORAGE_KEYS.SPLIT_RIGHT) || 'pdf-tool',
    splitRatio: Math.min(78, Math.max(22, Number(localStorage.getItem(STORAGE_KEYS.SPLIT_RATIO)) || 50)),
    mountedIds: new Set(),
    paneMap: new Map(), // id -> { pane, iframe, loadingOverlay, offlineOverlay, currentUrl }
  };

  function getEffectiveBulletinMode() {
    if (state.bulletinSourcePref === 'cloud') return 'cloud';
    if (state.bulletinSourcePref === 'local') return 'local';
    // Auto mode:
    // - On Vercel cloud: default to cloud (works everywhere)
    // - On local hub / file://: default to local 8088 (WinRT OCR + auto save to disk)
    // - On pure GitHub Pages: use cloud if custom URL set or if 8088 is offline; use local if 8088 is online
    if (state.envMode === 'vercel-cloud') return 'cloud';
    if (state.envMode === 'local-hub' || state.envMode === 'file-local') return 'local';
    if (state.cloudBulletinUrl) return 'cloud';
    if (state.bulletinOnline === true) return 'local';
    return 'cloud';
  }

  function getBulletinUrlForCurrentMode() {
    const effective = getEffectiveBulletinMode();
    if (effective === 'local') {
      if (state.hubServerMode) {
        return './bulletin/index.html';
      }
      return LOCAL_BULLETIN_URL;
    }
    if (state.cloudBulletinUrl) {
      return state.cloudBulletinUrl;
    }
    return './bulletin/index.html';
  }

  function getDefaultTools() {
    const effectiveBulletin = getEffectiveBulletinMode();
    const bulletinUrl = getBulletinUrlForCurrentMode();
    const bulletinTag =
      effectiveBulletin === 'local'
        ? '本機 8088'
        : state.hasSameOriginCloudApi || state.cloudBulletinUrl
        ? '雲端 Vercel'
        : '網頁版';

    const airenameSameOrigin =
      state.envMode === 'vercel-cloud' || state.envMode === 'local-hub';

    return [
      {
        id: 'airename',
        name: '公文解壓縮重命名',
        shortDesc: '線上公文 ZIP 解壓縮與智慧辨識重命名工作台',
        url: airenameSameOrigin
          ? './airename/index.html'
          : 'https://tnchunit.github.io/airename/index.html',
        externalUrl: 'https://tnchunit.github.io/airename/index.html',
        icon: 'rename',
        builtin: true,
        tag: airenameSameOrigin ? '支援建資料夾' : '線上工具',
      },
      {
        id: 'bulletin',
        name: '教育公告下載助手',
        shortDesc:
          effectiveBulletin === 'local'
            ? '臺南市教育公告 OCR 自動下載助手 (本機 localhost:8088)'
            : '臺南市教育公告 OCR 自動下載助手 (雲端自動打包 ZIP)',
        url: bulletinUrl,
        icon: 'bulletin',
        builtin: true,
        isBulletin: true,
        requiresLocalServer: effectiveBulletin === 'local',
        tag: bulletinTag,
      },
      {
        id: 'pdf-tool',
        name: 'PDF 合併分割轉Word',
        shortDesc: '本機瀏覽器端 PDF 合併、分割與 OCR 轉 Word 工具',
        url: './pdf-tool/index.html',
        externalUrl: './pdf-tool/index.html',
        icon: 'pdf',
        builtin: true,
        tag: state.envMode === 'local-hub' ? '本機離線' : '瀏覽器運算',
      },
    ];
  }

  function rebuildToolsList() {
    state.tools = [...getDefaultTools(), ...loadCustomTools()];
    if (!state.tools.some((t) => t.id === state.activeId)) {
      state.activeId = state.tools[0].id;
    }
    if (!state.tools.some((t) => t.id === state.splitLeftId)) {
      state.splitLeftId = state.tools[0].id;
    }
    if (
      !state.tools.some((t) => t.id === state.splitRightId) ||
      state.splitRightId === state.splitLeftId
    ) {
      state.splitRightId = (
        state.tools.find((t) => t.id !== state.splitLeftId) || state.tools[0]
      ).id;
    }
  }

  rebuildToolsList();

  const $ = (id) => document.getElementById(id);
  const els = {
    hubModeBadge: $('hubModeBadge'),
    bulletinModeBtn: $('bulletinModeBtn'),
    bulletinModeLabel: $('bulletinModeLabel'),
    toolTabs: $('toolTabs'),
    hubStage: $('hubStage'),
    splitToggleBtn: $('splitToggleBtn'),
    reloadActiveBtn: $('reloadActiveBtn'),
    openExternalBtn: $('openExternalBtn'),
    manageToolsBtn: $('manageToolsBtn'),
    splitBar: $('splitBar'),
    splitLeftSelect: $('splitLeftSelect'),
    splitRightSelect: $('splitRightSelect'),
    splitReloadLeft: $('splitReloadLeft'),
    splitReloadRight: $('splitReloadRight'),
    splitSwapBtn: $('splitSwapBtn'),
    splitResetRatioBtn: $('splitResetRatioBtn'),
    splitResizer: $('splitResizer'),
    manageModal: $('manageModal'),
    closeManageModal: $('closeManageModal'),
    doneManageModal: $('doneManageModal'),
    bulletinModePills: $('bulletinModePills'),
    cloudBulletinUrlInput: $('cloudBulletinUrlInput'),
    saveCloudUrlBtn: $('saveCloudUrlBtn'),
    toolManageList: $('toolManageList'),
    addToolForm: $('addToolForm'),
    newToolName: $('newToolName'),
    newToolUrl: $('newToolUrl'),
    resetDefaultToolsBtn: $('resetDefaultToolsBtn'),
    toastContainer: $('toastContainer'),
  };

  function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    els.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 2600);
  }

  function getToolById(id) {
    return state.tools.find((t) => t.id === id) || null;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ==================== Environment & Status Checking ====================
  async function checkLocalBulletinDirect() {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const res = await fetch('http://localhost:8088/api/config', {
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timer);
      return res.ok;
    } catch {
      return false;
    }
  }

  async function detectEnvironmentAndStatus(isInitial = false) {
    if (!IS_FILE_PROTOCOL) {
      // 1. Check local hub server (/api/hub/status)
      try {
        const res = await fetch('./api/hub/status', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data && data.hub) {
            state.envMode = 'local-hub';
            state.hubServerMode = true;
            state.hasSameOriginCloudApi = false;
            updateEnvBadge();
            updateBulletinStatus(Boolean(data.bulletin_online));
            return;
          }
        }
      } catch {
        // Not running via local server.py
      }

      // 2. Check Vercel cloud backend (/api/config)
      if (isInitial || state.envMode === 'detecting') {
        try {
          const res = await fetch('/api/config', { cache: 'no-store' });
          if (res.ok) {
            const data = await res.json();
            if (data && data.mode === 'cloud') {
              state.envMode = 'vercel-cloud';
              state.hubServerMode = false;
              state.hasSameOriginCloudApi = true;
            }
          }
        } catch {
          // Pure static hosting (e.g. GitHub Pages)
        }
      }

      if (state.envMode === 'detecting') {
        state.envMode = 'github-pages';
        state.hubServerMode = false;
        state.hasSameOriginCloudApi = false;
      }
    } else {
      state.envMode = 'file-local';
      state.hubServerMode = false;
      state.hasSameOriginCloudApi = false;
    }

    updateEnvBadge();

    // Check localhost:8088 only when local mode is selected, or on non-HTTPS/initial check
    const effective = getEffectiveBulletinMode();
    if (effective === 'local' || isInitial) {
      const online = await checkLocalBulletinDirect();
      updateBulletinStatus(online);
    }
  }

  function updateEnvBadge() {
    els.hubModeBadge.classList.remove('server-mode', 'cloud-mode');
    if (state.envMode === 'local-hub') {
      els.hubModeBadge.textContent = '本機整合伺服器';
      els.hubModeBadge.classList.add('server-mode');
      els.hubModeBadge.title = '透過本機整合伺服器運行（離線高速 OCR＋自動管理 8088）';
    } else if (state.envMode === 'vercel-cloud') {
      els.hubModeBadge.textContent = 'Vercel 雲端';
      els.hubModeBadge.classList.add('cloud-mode');
      els.hubModeBadge.title = '運行於 Vercel 全功能雲端（任何電腦與手機皆可使用）';
    } else if (state.envMode === 'github-pages') {
      els.hubModeBadge.textContent = 'GitHub Pages';
      els.hubModeBadge.classList.add('cloud-mode');
      els.hubModeBadge.title = '運行於 GitHub Pages（可在設定連結 Vercel 雲端網址或本機 8088）';
    } else {
      els.hubModeBadge.textContent = '直接開啟模式';
      els.hubModeBadge.title = '透過本機檔案開啟';
    }

    updateBulletinModeButton();
  }

  function updateBulletinModeButton() {
    const effective = getEffectiveBulletinMode();
    const isBulletinVisible =
      (!state.splitMode && state.activeId === 'bulletin') ||
      (state.splitMode &&
        (state.splitLeftId === 'bulletin' || state.splitRightId === 'bulletin'));

    if (isBulletinVisible) {
      els.bulletinModeBtn.classList.remove('hidden');
      if (effective === 'local') {
        els.bulletinModeBtn.classList.add('is-local');
        els.bulletinModeLabel.textContent = '💻 本機 8088';
        els.bulletinModeBtn.title = '目前使用本機 localhost:8088（點擊切換為雲端版）';
      } else {
        els.bulletinModeBtn.classList.remove('is-local');
        els.bulletinModeLabel.textContent =
          state.hasSameOriginCloudApi || state.cloudBulletinUrl ? '☁ 雲端 Vercel' : '☁ 網頁版';
        els.bulletinModeBtn.title = '目前使用雲端版（點擊切換為本機 8088）';
      }
    } else {
      els.bulletinModeBtn.classList.add('hidden');
    }
  }

  function updateBulletinStatus(isOnline) {
    const wasOffline = state.bulletinOnline === false;
    state.bulletinOnline = isOnline;
    rebuildToolsList();

    const dot = document.querySelector('[data-status-dot="bulletin"]');
    const effective = getEffectiveBulletinMode();
    if (dot) {
      dot.classList.remove('online', 'offline', 'checking');
      if (effective === 'cloud') {
        dot.classList.add('online');
        dot.title =
          state.hasSameOriginCloudApi || state.cloudBulletinUrl
            ? '雲端 Vercel 模式運作中'
            : '純網頁 OCR 模式';
      } else {
        dot.classList.add(isOnline ? 'online' : 'offline');
        dot.title = isOnline ? 'localhost:8088 運行中' : 'localhost:8088 未啟動';
      }
    }

    const entry = state.paneMap.get('bulletin');
    if (entry && entry.offlineOverlay) {
      if (effective === 'cloud') {
        entry.offlineOverlay.classList.add('hidden');
      } else if (isOnline) {
        entry.offlineOverlay.classList.add('hidden');
        if (wasOffline || !entry.iframe.getAttribute('src')) {
          loadToolIntoPane('bulletin', true);
        }
      } else {
        entry.offlineOverlay.classList.remove('hidden');
        if (entry.loadingOverlay) {
          entry.loadingOverlay.classList.add('hidden');
        }
      }
    }
  }

  function setBulletinSourcePref(pref, reloadIfNeeded = true) {
    state.bulletinSourcePref = pref;
    try {
      localStorage.setItem(STORAGE_KEYS.BULLETIN_SOURCE, pref);
    } catch {
      // ignore
    }
    rebuildToolsList();
    renderBulletinModePills();
    updateBulletinModeButton();
    renderTabs();
    renderManageList();

    if (reloadIfNeeded) {
      const entry = state.paneMap.get('bulletin');
      if (entry) {
        loadToolIntoPane('bulletin', true);
      }
      const effective = getEffectiveBulletinMode();
      if (effective === 'local') {
        if (state.hubServerMode) {
          detectEnvironmentAndStatus(false);
        } else {
          checkLocalBulletinDirect().then((ok) => updateBulletinStatus(ok));
        }
      } else {
        updateBulletinStatus(state.bulletinOnline);
      }
    }
  }

  async function requestStartBulletinServer(triggerBtn) {
    if (!state.hubServerMode) {
      showToast('目前非本機整合伺服器模式；請執行「啟動公告下載器.bat」或改用雲端版');
      return;
    }

    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = '正在啟動 8088 伺服器...';
    }

    try {
      const res = await fetch('./api/hub/start-bulletin', { method: 'POST' });
      const data = await res.json();
      if (data.bulletin_online) {
        showToast('臺南市教育公告助手伺服器已啟動');
        updateBulletinStatus(true);
        loadToolIntoPane('bulletin', true);
      } else {
        showToast(data.message || '尚未偵測到 8088 回應，請稍後再試');
      }
    } catch {
      showToast('無法聯絡整合伺服器，請確認 server.py 是否執行中');
    } finally {
      if (triggerBtn) {
        triggerBtn.disabled = false;
        triggerBtn.textContent = '立即啟動本機 8088 伺服器';
      }
    }
  }

  // ==================== Pane / Iframe Management ====================
  function ensurePaneCreated(tool) {
    if (state.paneMap.has(tool.id)) {
      return state.paneMap.get(tool.id);
    }

    const pane = document.createElement('section');
    pane.className = 'tool-pane';
    pane.dataset.toolId = tool.id;
    pane.setAttribute('aria-label', tool.name);

    const iframe = document.createElement('iframe');
    iframe.className = 'tool-frame';
    iframe.title = tool.name;
    iframe.allow = 'clipboard-read; clipboard-write';
    iframe.referrerPolicy = 'no-referrer-when-downgrade';

    const loadingOverlay = document.createElement('div');
    loadingOverlay.className = 'pane-overlay';
    loadingOverlay.innerHTML = `
      <div class="overlay-card">
        <div class="spinner" aria-hidden="true"></div>
        <h3>正在載入「${escapeHtml(tool.name)}」</h3>
        <p>${escapeHtml(tool.shortDesc || tool.url)}</p>
      </div>
    `;

    iframe.addEventListener('load', () => {
      if (iframe.getAttribute('src')) {
        loadingOverlay.classList.add('hidden');
      }
    });

    pane.appendChild(iframe);
    pane.appendChild(loadingOverlay);

    let offlineOverlay = null;
    if (tool.isBulletin) {
      offlineOverlay = document.createElement('div');
      offlineOverlay.className = 'pane-overlay hidden';
      offlineOverlay.innerHTML = `
        <div class="overlay-card">
          <div class="overlay-icon warn" aria-hidden="true">⚠</div>
          <h3>本機 8088 公告助手尚未啟動</h3>
          <p>
            目前設定為 <strong>本機模式</strong>（<code>http://localhost:8088/</code>），但偵測不到本機後端。您可以啟動本機伺服器，或直接切換至雲端版使用。
          </p>
          <div class="overlay-actions">
            <button type="button" class="btn-primary" data-action="start-bulletin">立即啟動本機 8088 伺服器</button>
            <button type="button" class="btn-secondary" data-action="switch-cloud">改用 ☁ 雲端版</button>
            <button type="button" class="btn-secondary" data-action="recheck-bulletin">重新檢查連線</button>
          </div>
        </div>
      `;

      const startBtn = offlineOverlay.querySelector('[data-action="start-bulletin"]');
      const switchCloudBtn = offlineOverlay.querySelector('[data-action="switch-cloud"]');
      const recheckBtn = offlineOverlay.querySelector('[data-action="recheck-bulletin"]');

      startBtn.addEventListener('click', () => requestStartBulletinServer(startBtn));
      switchCloudBtn.addEventListener('click', () => {
        setBulletinSourcePref('cloud', true);
        showToast('已切換為教育公告助手雲端版');
      });
      recheckBtn.addEventListener('click', async () => {
        recheckBtn.disabled = true;
        recheckBtn.textContent = '檢查中...';
        await detectEnvironmentAndStatus(false);
        recheckBtn.disabled = false;
        recheckBtn.textContent = '重新檢查連線';
        if (state.bulletinOnline) {
          showToast('已成功連上 localhost:8088');
        } else {
          showToast('目前仍未偵測到 localhost:8088');
        }
      });

      pane.appendChild(offlineOverlay);
    }

    els.hubStage.insertBefore(pane, els.splitResizer);

    const entry = { pane, iframe, loadingOverlay, offlineOverlay, currentUrl: '' };
    state.paneMap.set(tool.id, entry);
    return entry;
  }

  function loadToolIntoPane(toolId, forceReload = false) {
    const tool = getToolById(toolId);
    if (!tool) return;
    const entry = ensurePaneCreated(tool);

    if (tool.isBulletin) {
      const startBtn = entry.offlineOverlay?.querySelector('[data-action="start-bulletin"]');
      if (startBtn) {
        startBtn.classList.toggle('hidden', !state.hubServerMode);
      }
      if (tool.requiresLocalServer && state.bulletinOnline === false) {
        entry.loadingOverlay.classList.add('hidden');
        if (entry.offlineOverlay) {
          entry.offlineOverlay.classList.remove('hidden');
        }
        return;
      }
    }

    const urlChanged = entry.currentUrl && entry.currentUrl !== tool.url;
    const alreadyLoaded = state.mountedIds.has(toolId) && Boolean(entry.iframe.getAttribute('src'));

    if (!alreadyLoaded || forceReload || urlChanged) {
      entry.loadingOverlay.classList.remove('hidden');
      if (entry.offlineOverlay) {
        entry.offlineOverlay.classList.add('hidden');
      }
      entry.currentUrl = tool.url;
      if ((forceReload || urlChanged) && alreadyLoaded) {
        entry.iframe.src = 'about:blank';
        setTimeout(() => {
          entry.iframe.src = tool.url;
        }, 40);
      } else {
        entry.iframe.src = tool.url;
      }
      state.mountedIds.add(toolId);

      setTimeout(() => {
        entry.loadingOverlay.classList.add('hidden');
      }, 4500);
    }
  }

  // ==================== Rendering ====================
  function renderTabs() {
    els.toolTabs.innerHTML = '';

    state.tools.forEach((tool, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tool-tab';
      btn.setAttribute('role', 'tab');
      btn.dataset.toolId = tool.id;
      btn.title = `${tool.shortDesc || tool.url} (Alt+${index + 1})`;

      const isActive = !state.splitMode
        ? tool.id === state.activeId
        : tool.id === state.splitLeftId || tool.id === state.splitRightId;

      if (isActive) {
        btn.classList.add('active');
      }
      btn.setAttribute('aria-selected', String(isActive));

      const iconHtml = ICONS[tool.icon] || ICONS.custom;

      let statusDotHtml = '';
      if (tool.isBulletin) {
        const effective = getEffectiveBulletinMode();
        const dotClass =
          effective === 'cloud'
            ? 'online'
            : state.bulletinOnline === true
            ? 'online'
            : state.bulletinOnline === false
            ? 'offline'
            : 'checking';
        const dotTitle =
          effective === 'cloud'
            ? state.hasSameOriginCloudApi || state.cloudBulletinUrl
              ? '雲端 Vercel 模式運作中'
              : '純網頁 OCR 模式'
            : state.bulletinOnline === true
            ? 'localhost:8088 運行中'
            : state.bulletinOnline === false
            ? 'localhost:8088 未啟動'
            : '檢查 8088 伺服器狀態';
        statusDotHtml = `<span class="status-dot ${dotClass}" data-status-dot="${tool.id}" title="${dotTitle}"></span>`;
      }

      const keyHint = index < 9 ? `<span class="tool-tab-key">${index + 1}</span>` : '';

      btn.innerHTML = `
        <span class="tool-tab-icon" aria-hidden="true">${iconHtml}</span>
        <span>${escapeHtml(tool.name)}</span>
        ${statusDotHtml}
        ${keyHint}
      `;

      btn.addEventListener('click', () => {
        if (state.splitMode) {
          setSplitMode(false);
        }
        activateTool(tool.id);
      });

      els.toolTabs.appendChild(btn);
    });
  }

  function renderSplitSelects() {
    const optionsHtml = state.tools
      .map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`)
      .join('');
    els.splitLeftSelect.innerHTML = optionsHtml;
    els.splitRightSelect.innerHTML = optionsHtml;
    els.splitLeftSelect.value = state.splitLeftId;
    els.splitRightSelect.value = state.splitRightId;
  }

  function applyStageLayout() {
    for (const [, entry] of state.paneMap.entries()) {
      entry.pane.classList.remove('visible-single', 'visible-left', 'visible-right');
      entry.pane.style.left = '';
      entry.pane.style.width = '';
    }

    if (!state.splitMode) {
      els.splitBar.classList.add('hidden');
      els.splitResizer.classList.add('hidden');
      els.splitToggleBtn.classList.remove('active');

      const tool = getToolById(state.activeId) || state.tools[0];
      if (tool) {
        loadToolIntoPane(tool.id);
        const entry = state.paneMap.get(tool.id);
        entry.pane.classList.add('visible-single');
        document.title = `${tool.name} — 公務常用工具整合站`;
        try {
          entry.iframe.focus();
        } catch {
          // ignore cross-origin focus error
        }
      }
    } else {
      els.splitBar.classList.remove('hidden');
      els.splitResizer.classList.remove('hidden');
      els.splitToggleBtn.classList.add('active');

      if (state.splitLeftId === state.splitRightId && state.tools.length > 1) {
        const other = state.tools.find((t) => t.id !== state.splitLeftId);
        if (other) state.splitRightId = other.id;
      }

      loadToolIntoPane(state.splitLeftId);
      loadToolIntoPane(state.splitRightId);

      const leftEntry = state.paneMap.get(state.splitLeftId);
      const rightEntry = state.paneMap.get(state.splitRightId);
      const ratio = state.splitRatio;

      if (leftEntry) {
        leftEntry.pane.classList.add('visible-left');
        leftEntry.pane.style.left = '0%';
        leftEntry.pane.style.width = `${ratio}%`;
      }
      if (rightEntry && rightEntry !== leftEntry) {
        rightEntry.pane.classList.add('visible-right');
        rightEntry.pane.style.left = `${ratio}%`;
        rightEntry.pane.style.width = `${100 - ratio}%`;
      }

      els.splitResizer.style.left = `${ratio}%`;
      document.title = '並排檢視 — 公務常用工具整合站';
    }

    renderTabs();
    renderSplitSelects();
    updateBulletinModeButton();
  }

  function activateTool(toolId) {
    if (!getToolById(toolId)) return;
    state.activeId = toolId;
    try {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_TOOL, toolId);
    } catch {
      // ignore
    }
    applyStageLayout();
  }

  function setSplitMode(enabled) {
    if (enabled && state.tools.length < 2) {
      showToast('至少需要 2 個工具才能開啟並排檢視');
      return;
    }
    state.splitMode = Boolean(enabled);
    if (state.splitMode && state.splitLeftId === state.splitRightId) {
      state.splitLeftId = state.activeId;
      const other = state.tools.find((t) => t.id !== state.splitLeftId);
      if (other) state.splitRightId = other.id;
    }
    try {
      localStorage.setItem(STORAGE_KEYS.SPLIT_MODE, state.splitMode ? '1' : '0');
      localStorage.setItem(STORAGE_KEYS.SPLIT_LEFT, state.splitLeftId);
      localStorage.setItem(STORAGE_KEYS.SPLIT_RIGHT, state.splitRightId);
    } catch {
      // ignore
    }
    applyStageLayout();
  }

  // ==================== Split Resizer Drag ====================
  function setupSplitResizer() {
    let dragging = false;

    const onPointerMove = (e) => {
      if (!dragging) return;
      const rect = els.hubStage.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      state.splitRatio = Math.min(78, Math.max(22, Math.round(pct * 10) / 10));
      applyStageLayout();
    };

    const onPointerUp = () => {
      if (!dragging) return;
      dragging = false;
      els.hubStage.classList.remove('resizing');
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      try {
        localStorage.setItem(STORAGE_KEYS.SPLIT_RATIO, String(state.splitRatio));
      } catch {
        // ignore
      }
    };

    els.splitResizer.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dragging = true;
      els.hubStage.classList.add('resizing');
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
    });
  }

  // ==================== Manage Tools Modal ====================
  function renderBulletinModePills() {
    if (!els.bulletinModePills) return;
    els.bulletinModePills.querySelectorAll('.mode-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.bmode === state.bulletinSourcePref);
    });
    if (els.cloudBulletinUrlInput) {
      els.cloudBulletinUrlInput.value = state.cloudBulletinUrl;
    }
  }

  function renderManageList() {
    els.toolManageList.innerHTML = '';
    state.tools.forEach((tool) => {
      const row = document.createElement('div');
      row.className = 'manage-item';

      row.innerHTML = `
        <div class="manage-item-info">
          <div class="manage-item-title">
            <span>${escapeHtml(tool.name)}</span>
            <span class="manage-item-tag">${escapeHtml(tool.tag || (tool.builtin ? '預設' : '自訂'))}</span>
          </div>
          <div class="manage-item-url" title="${escapeHtml(tool.url)}">${escapeHtml(tool.url)}</div>
        </div>
        <div class="manage-item-controls">
          <button type="button" class="btn-secondary" data-open="${escapeHtml(tool.id)}">開啟</button>
          ${
            tool.builtin
              ? ''
              : `<button type="button" class="btn-ghost-danger" data-delete="${escapeHtml(tool.id)}">移除</button>`
          }
        </div>
      `;

      row.querySelector('[data-open]').addEventListener('click', () => {
        closeModal();
        setSplitMode(false);
        activateTool(tool.id);
      });

      const delBtn = row.querySelector('[data-delete]');
      if (delBtn) {
        delBtn.addEventListener('click', () => {
          removeCustomTool(tool.id);
        });
      }

      els.toolManageList.appendChild(row);
    });
  }

  function removeCustomTool(toolId) {
    const custom = loadCustomTools().filter((t) => t.id !== toolId);
    saveCustomTools(custom);
    rebuildToolsList();

    const entry = state.paneMap.get(toolId);
    if (entry) {
      entry.pane.remove();
      state.paneMap.delete(toolId);
      state.mountedIds.delete(toolId);
    }

    renderManageList();
    applyStageLayout();
    showToast('已移除自訂工具');
  }

  function openModal() {
    renderBulletinModePills();
    renderManageList();
    els.manageModal.classList.remove('hidden');
  }

  function closeModal() {
    els.manageModal.classList.add('hidden');
  }

  // ==================== Event Wiring ====================
  function bindEvents() {
    els.bulletinModeBtn.addEventListener('click', () => {
      const current = getEffectiveBulletinMode();
      const next = current === 'local' ? 'cloud' : 'local';
      setBulletinSourcePref(next, true);
      showToast(
        next === 'local'
          ? '已切換為「本機 8088」模式'
          : '已切換為「雲端 Vercel」模式'
      );
    });

    if (els.bulletinModePills) {
      els.bulletinModePills.querySelectorAll('.mode-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          const pref = btn.dataset.bmode;
          setBulletinSourcePref(pref, true);
          const labels = { auto: '自動偵測', cloud: '雲端模式 (Vercel)', local: '本機模式 (8088)' };
          showToast(`教育公告助手已切換為：${labels[pref] || pref}`);
        });
      });
    }

    if (els.saveCloudUrlBtn) {
      els.saveCloudUrlBtn.addEventListener('click', () => {
        let val = (els.cloudBulletinUrlInput.value || '').trim();
        if (val && !/^https?:\/\//i.test(val)) {
          val = `https://${val}`;
        }
        state.cloudBulletinUrl = val;
        try {
          localStorage.setItem(STORAGE_KEYS.CLOUD_BULLETIN_URL, val);
        } catch {
          // ignore
        }
        rebuildToolsList();
        renderManageList();
        renderTabs();
        if (getEffectiveBulletinMode() === 'cloud') {
          loadToolIntoPane('bulletin', true);
        }
        showToast(val ? '已儲存自訂雲端公告助手網址' : '已清除自訂網址（使用同網域雲端版）');
      });
    }

    els.splitToggleBtn.addEventListener('click', () => {
      setSplitMode(!state.splitMode);
    });

    els.reloadActiveBtn.addEventListener('click', () => {
      if (state.splitMode) {
        loadToolIntoPane(state.splitLeftId, true);
        loadToolIntoPane(state.splitRightId, true);
        showToast('已重新整理並排工具');
      } else {
        const tool = getToolById(state.activeId);
        loadToolIntoPane(state.activeId, true);
        showToast(`已重新整理「${tool ? tool.name : '目前工具'}」`);
      }
    });

    els.openExternalBtn.addEventListener('click', () => {
      const targetId = state.splitMode ? state.splitLeftId : state.activeId;
      const tool = getToolById(targetId);
      if (tool) {
        window.open(tool.externalUrl || tool.url, '_blank', 'noopener');
      }
    });

    els.splitLeftSelect.addEventListener('change', () => {
      const next = els.splitLeftSelect.value;
      if (next === state.splitRightId) {
        state.splitRightId = state.splitLeftId;
      }
      state.splitLeftId = next;
      localStorage.setItem(STORAGE_KEYS.SPLIT_LEFT, state.splitLeftId);
      localStorage.setItem(STORAGE_KEYS.SPLIT_RIGHT, state.splitRightId);
      applyStageLayout();
    });

    els.splitRightSelect.addEventListener('change', () => {
      const next = els.splitRightSelect.value;
      if (next === state.splitLeftId) {
        state.splitLeftId = state.splitRightId;
      }
      state.splitRightId = next;
      localStorage.setItem(STORAGE_KEYS.SPLIT_LEFT, state.splitLeftId);
      localStorage.setItem(STORAGE_KEYS.SPLIT_RIGHT, state.splitRightId);
      applyStageLayout();
    });

    els.splitReloadLeft.addEventListener('click', () => {
      loadToolIntoPane(state.splitLeftId, true);
      showToast('已重新整理左側視窗');
    });

    els.splitReloadRight.addEventListener('click', () => {
      loadToolIntoPane(state.splitRightId, true);
      showToast('已重新整理右側視窗');
    });

    els.splitSwapBtn.addEventListener('click', () => {
      const tmp = state.splitLeftId;
      state.splitLeftId = state.splitRightId;
      state.splitRightId = tmp;
      localStorage.setItem(STORAGE_KEYS.SPLIT_LEFT, state.splitLeftId);
      localStorage.setItem(STORAGE_KEYS.SPLIT_RIGHT, state.splitRightId);
      applyStageLayout();
    });

    els.splitResetRatioBtn.addEventListener('click', () => {
      state.splitRatio = 50;
      localStorage.setItem(STORAGE_KEYS.SPLIT_RATIO, '50');
      applyStageLayout();
    });

    // Modal
    els.manageToolsBtn.addEventListener('click', openModal);
    els.closeManageModal.addEventListener('click', closeModal);
    els.doneManageModal.addEventListener('click', closeModal);
    els.manageModal.addEventListener('click', (e) => {
      if (e.target === els.manageModal) closeModal();
    });

    els.addToolForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = els.newToolName.value.trim();
      let url = els.newToolUrl.value.trim();
      if (!name || !url) return;

      if (!/^(https?:\/\/|\/|\.\.?\/)/i.test(url)) {
        url = `https://${url}`;
      }

      const customTool = {
        id: `custom_${Date.now()}`,
        name,
        shortDesc: url,
        url,
        icon: 'custom',
        builtin: false,
        tag: '自訂',
      };

      const custom = [...loadCustomTools(), customTool];
      saveCustomTools(custom);
      rebuildToolsList();

      els.newToolName.value = '';
      els.newToolUrl.value = '';
      renderManageList();
      applyStageLayout();
      showToast(`已新增「${name}」`);
    });

    els.resetDefaultToolsBtn.addEventListener('click', () => {
      saveCustomTools([]);
      state.bulletinSourcePref = 'auto';
      state.cloudBulletinUrl = '';
      try {
        localStorage.removeItem(STORAGE_KEYS.BULLETIN_SOURCE);
        localStorage.removeItem(STORAGE_KEYS.CLOUD_BULLETIN_URL);
      } catch {
        // ignore
      }
      for (const tool of state.tools) {
        if (!tool.builtin) {
          const entry = state.paneMap.get(tool.id);
          if (entry) entry.pane.remove();
          state.paneMap.delete(tool.id);
          state.mountedIds.delete(tool.id);
        }
      }
      rebuildToolsList();
      state.activeId = 'airename';
      state.splitLeftId = 'bulletin';
      state.splitRightId = 'pdf-tool';
      renderBulletinModePills();
      renderManageList();
      applyStageLayout();
      showToast('已恢復預設 3 個工具與自動模式');
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !els.manageModal.classList.contains('hidden')) {
        closeModal();
        return;
      }
      if (!e.altKey || e.ctrlKey || e.metaKey) return;

      if (e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        if (state.tools[idx]) {
          e.preventDefault();
          if (state.splitMode) setSplitMode(false);
          activateTool(state.tools[idx].id);
        }
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        setSplitMode(!state.splitMode);
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        els.reloadActiveBtn.click();
      }
    });
  }

  // ==================== Init ====================
  async function init() {
    bindEvents();
    setupSplitResizer();
    await detectEnvironmentAndStatus(true);
    rebuildToolsList();
    applyStageLayout();

    // Periodically check localhost:8088 status every 15s when in local mode
    setInterval(() => {
      if (state.hubServerMode || getEffectiveBulletinMode() === 'local') {
        detectEnvironmentAndStatus(false);
      }
    }, 15000);
  }

  init();
})();
