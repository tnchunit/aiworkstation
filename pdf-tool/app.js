/* PDF 合併與分割工具 — 純本機瀏覽器端處理 */
(() => {
  'use strict';

  const { PDFDocument, degrees } = window.PDFLib;
  const pdfjsLib = window.pdfjsLib;

  if (pdfjsLib && pdfjsLib.GlobalWorkerOptions) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = './libs/pdf.worker.min.js';
  }

  // Group palette for visual split range badges
  const GROUP_COLORS = [
    '#2563eb', '#059669', '#d97706', '#7c3aed',
    '#db2777', '#0891b2', '#ea580c', '#4f46e5',
  ];

  // ==================== Global State ====================
  const state = {
    mode: 'merge', // 'merge' | 'split'
    mergeView: 'files', // 'files' | 'pages'
    mergeFiles: [], // [{ id, name, size, bytes, pageCount, pdfJsDoc, rangeText }]
    mergePages: [], // [{ uid, fileId, fileName, pageIndex, rotation }]
    splitFile: null, // { name, size, bytes, pageCount, pdfJsDoc, pages: [{ pageIndex, rotation, selected }] }
    splitMode: 'extract', // 'extract' | 'ranges' | 'fixed'
    splitCutAfter: new Set(), // 1-based page numbers after which a cut occurs
    splitLastSelectedIdx: null,
    splitGeneratedOutputs: [], // [{ name, blob, pageSummary }]
    previewContext: null, // { list: [{ pdfJsDoc, pageIndex, title, rotation }], current: 0 }
  };

  let idCounter = 1;
  const nextId = (prefix = 'id') => `${prefix}_${idCounter++}`;

  // ==================== DOM References ====================
  const $ = (id) => document.getElementById(id);

  const els = {
    globalDropOverlay: $('globalDropOverlay'),
    globalDropTitle: $('globalDropTitle'),
    tabMerge: $('tabMerge'),
    tabSplit: $('tabSplit'),
    tabOcr: $('tabOcr'),
    mergeSection: $('mergeSection'),
    splitSection: $('splitSection'),
    ocrSection: $('ocrSection'),

    // Merge
    mergeEmptyZone: $('mergeEmptyZone'),
    mergeFileInput: $('mergeFileInput'),
    mergeWorkspace: $('mergeWorkspace'),
    mergeViewFilesBtn: $('mergeViewFilesBtn'),
    mergeViewPagesBtn: $('mergeViewPagesBtn'),
    mergeHint: $('mergeHint'),
    mergeAddMoreBtn: $('mergeAddMoreBtn'),
    mergeReverseBtn: $('mergeReverseBtn'),
    mergeClearBtn: $('mergeClearBtn'),
    mergeFileList: $('mergeFileList'),
    mergePageGrid: $('mergePageGrid'),
    mergeStats: $('mergeStats'),
    mergeOutputName: $('mergeOutputName'),
    mergeExportBtn: $('mergeExportBtn'),

    // Split
    splitEmptyZone: $('splitEmptyZone'),
    splitFileInput: $('splitFileInput'),
    splitWorkspace: $('splitWorkspace'),
    splitFileName: $('splitFileName'),
    splitFileMeta: $('splitFileMeta'),
    splitReplaceBtn: $('splitReplaceBtn'),
    splitClearBtn: $('splitClearBtn'),
    splitPanelExtract: $('splitPanelExtract'),
    splitPanelRanges: $('splitPanelRanges'),
    splitPanelFixed: $('splitPanelFixed'),
    selAllBtn: $('selAllBtn'),
    selNoneBtn: $('selNoneBtn'),
    selInvertBtn: $('selInvertBtn'),
    selOddBtn: $('selOddBtn'),
    selEvenBtn: $('selEvenBtn'),
    extractSeparateFiles: $('extractSeparateFiles'),
    splitRangesInput: $('splitRangesInput'),
    splitAllSinglePresetBtn: $('splitAllSinglePresetBtn'),
    splitRangesPreview: $('splitRangesPreview'),
    splitFixedN: $('splitFixedN'),
    splitFixedSummary: $('splitFixedSummary'),
    splitPageGrid: $('splitPageGrid'),
    splitResultBar: $('splitResultBar'),
    splitResultTitle: $('splitResultTitle'),
    splitResultList: $('splitResultList'),
    splitDownloadZipBtn: $('splitDownloadZipBtn'),
    splitActionStats: $('splitActionStats'),
    splitOutputPrefix: $('splitOutputPrefix'),
    splitExportBtn: $('splitExportBtn'),
    splitExportBtnLabel: $('splitExportBtnLabel'),

    // Preview Modal
    previewModal: $('previewModal'),
    previewModalTitle: $('previewModalTitle'),
    previewCanvas: $('previewCanvas'),
    previewPrevBtn: $('previewPrevBtn'),
    previewNextBtn: $('previewNextBtn'),
    previewCloseBtn: $('previewCloseBtn'),

    toastContainer: $('toastContainer'),
  };

  // ==================== Utilities ====================
  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    els.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(-6px)';
      toast.style.transition = 'all 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, 3200);
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function stripPdfExt(filename) {
    return filename.replace(/\.pdf$/i, '');
  }

  function sanitizeFilename(name, fallback = 'document') {
    const cleaned = (name || '').trim().replace(/[\\/:*?"<>|]/g, '_');
    return cleaned || fallback;
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function loadPdfFile(file) {
    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    // Validate with pdf-lib (checks encryption/corruption)
    let pageCount = 0;
    try {
      const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: false });
      pageCount = pdfDoc.getPageCount();
    } catch (err) {
      if (err && /encrypt/i.test(String(err.message || err))) {
        throw new Error(`「${file.name}」受密碼加密保護，請先解除加密後再處理。`);
      }
      throw new Error(`無法讀取「${file.name}」，請確認是否為有效的 PDF 檔案。`);
    }

    // Load into pdf.js for thumbnail rendering (pass a copy so bytes stays intact)
    const loadingTask = pdfjsLib.getDocument({
      data: bytes.slice(),
      useSystemFonts: true,
    });
    const pdfJsDoc = await loadingTask.promise;

    return {
      id: nextId('pdf'),
      name: file.name,
      size: file.size,
      bytes,
      pageCount,
      pdfJsDoc,
    };
  }

  async function renderPdfPageToCanvas(pdfJsDoc, pageIndexZeroBased, canvas, targetWidth = 220) {
    try {
      const page = await pdfJsDoc.getPage(pageIndexZeroBased + 1);
      const unscaled = page.getViewport({ scale: 1 });
      const scale = Math.max(0.25, targetWidth / unscaled.width);
      const viewport = page.getViewport({ scale });
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      await page.render({ canvasContext: ctx, viewport }).promise;
    } catch (err) {
      console.error('Thumbnail render failed:', err);
    }
  }

  /**
   * Parse single page-range specification into 0-based page indices.
   * e.g., "1-3, 5" with maxPages=6 -> [0, 1, 2, 4]
   */
  function parsePageRangeList(text, maxPages) {
    const trimmed = (text || '').trim();
    if (!trimmed) {
      return Array.from({ length: maxPages }, (_, i) => i);
    }
    const result = [];
    const tokens = trimmed.split(/[,\s，、]+/).filter(Boolean);
    for (const token of tokens) {
      if (/^\d+$/.test(token)) {
        const p = parseInt(token, 10);
        if (p < 1 || p > maxPages) throw new Error(`頁碼 ${p} 超出範圍（共 ${maxPages} 頁）`);
        result.push(p - 1);
      } else if (/^(\d+)\s*[-~～]\s*(\d+)$/.test(token)) {
        const [, aStr, bStr] = token.match(/^(\d+)\s*[-~～]\s*(\d+)$/);
        const a = parseInt(aStr, 10);
        const b = parseInt(bStr, 10);
        if (a < 1 || b < 1 || a > maxPages || b > maxPages) {
          throw new Error(`頁碼範圍 ${token} 超出總頁數（共 ${maxPages} 頁）`);
        }
        const step = a <= b ? 1 : -1;
        for (let p = a; step > 0 ? p <= b : p >= b; p += step) {
          result.push(p - 1);
        }
      } else {
        throw new Error(`無法辨識頁碼格式「${token}」`);
      }
    }
    return result;
  }

  /**
   * Parse multi-group split ranges separated by comma or newline.
   * e.g. "1-2, 3" -> [{ label: "1-2", pages: [0, 1] }, { label: "3", pages: [2] }]
   */
  function parseSplitGroups(text, maxPages) {
    const raw = (text || '').trim();
    if (!raw) return [];
    const segments = raw.split(/[,，;\n]+/).map((s) => s.trim()).filter(Boolean);
    const groups = [];
    for (const seg of segments) {
      const pages = parsePageRangeList(seg, maxPages);
      if (pages.length > 0) {
        groups.push({ label: seg.replace(/\s+/g, ''), pages });
      }
    }
    return groups;
  }

  // ==================== Mode Switching ====================
  function setMode(mode) {
    state.mode = mode;
    const isMerge = mode === 'merge';
    const isSplit = mode === 'split';
    const isOcr = mode === 'ocr';
    els.tabMerge.classList.toggle('active', isMerge);
    els.tabMerge.setAttribute('aria-selected', String(isMerge));
    els.tabSplit.classList.toggle('active', isSplit);
    els.tabSplit.setAttribute('aria-selected', String(isSplit));
    if (els.tabOcr) {
      els.tabOcr.classList.toggle('active', isOcr);
      els.tabOcr.setAttribute('aria-selected', String(isOcr));
    }
    els.mergeSection.classList.toggle('hidden', !isMerge);
    els.splitSection.classList.toggle('hidden', !isSplit);
    if (els.ocrSection) {
      els.ocrSection.classList.toggle('hidden', !isOcr);
    }
  }

  els.tabMerge.addEventListener('click', () => setMode('merge'));
  els.tabSplit.addEventListener('click', () => setMode('split'));
  if (els.tabOcr) {
    els.tabOcr.addEventListener('click', () => setMode('ocr'));
  }

  // ==================== Global Drag & Drop ====================
  let dragDepth = 0;

  function hasFiles(e) {
    return e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
  }

  window.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth++;
    els.globalDropTitle.textContent =
      state.mode === 'merge'
        ? '放開滑鼠以加入 PDF 進行合併'
        : state.mode === 'split'
          ? '放開滑鼠以載入 PDF 進行分割'
          : '放開滑鼠以載入 PDF 進行 OCR 轉 Word';
    els.globalDropOverlay.classList.remove('hidden');
  });

  window.addEventListener('dragover', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
  });

  window.addEventListener('dragleave', (e) => {
    if (!hasFiles(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) {
      els.globalDropOverlay.classList.add('hidden');
    }
  });

  window.addEventListener('drop', async (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    els.globalDropOverlay.classList.add('hidden');
    els.mergeEmptyZone.classList.remove('drag-over');
    els.splitEmptyZone.classList.remove('drag-over');

    const droppedFiles = Array.from(e.dataTransfer.files || []);
    const pdfFiles = droppedFiles.filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );

    if (pdfFiles.length === 0) {
      showToast('請拖曳 PDF 檔案（.pdf）', 'error');
      return;
    }

    if (droppedFiles.length > pdfFiles.length) {
      showToast(`已略過 ${droppedFiles.length - pdfFiles.length} 個非 PDF 檔案`, 'info');
    }

    if (state.mode === 'merge') {
      await handleAddMergeFiles(pdfFiles);
    } else if (state.mode === 'split') {
      if (pdfFiles.length > 1) {
        showToast('分割模式一次處理 1 個檔案，已載入第一個 PDF', 'info');
      }
      await handleLoadSplitFile(pdfFiles[0]);
    } else if (state.mode === 'ocr' && window.PdfOcrModule) {
      if (pdfFiles.length > 1) {
        showToast('PDF 轉 Word 模式一次處理 1 個檔案，已載入第一個 PDF', 'info');
      }
      await window.PdfOcrModule.handleDropFile(pdfFiles[0]);
    }
  });

  // ==================== MERGE WORKFLOW ====================
  function setupDropzoneClick(zoneEl, inputEl) {
    zoneEl.addEventListener('click', () => inputEl.click());
    zoneEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        inputEl.click();
      }
    });
  }

  setupDropzoneClick(els.mergeEmptyZone, els.mergeFileInput);
  els.mergeAddMoreBtn.addEventListener('click', () => els.mergeFileInput.click());

  els.mergeFileInput.addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length > 0) {
      await handleAddMergeFiles(files);
    }
  });

  async function handleAddMergeFiles(fileList) {
    let addedCount = 0;
    for (const file of fileList) {
      try {
        const loaded = await loadPdfFile(file);
        loaded.rangeText = '';
        state.mergeFiles.push(loaded);
        for (let i = 0; i < loaded.pageCount; i++) {
          state.mergePages.push({
            uid: nextId('mp'),
            fileId: loaded.id,
            fileName: loaded.name,
            pageIndex: i,
            rotation: 0,
          });
        }
        addedCount++;
      } catch (err) {
        showToast(err.message || `載入 ${file.name} 失敗`, 'error');
      }
    }

    if (addedCount > 0) {
      if (state.mergeFiles.length === addedCount && state.mergeFiles[0]) {
        els.mergeOutputName.value = `${stripPdfExt(state.mergeFiles[0].name)}_合併`;
      }
      showToast(`已加入 ${addedCount} 個 PDF 檔案`, 'success');
      renderMergeUI();
    }
  }

  function rebuildMergePagesFromFiles() {
    const nextPages = [];
    for (const f of state.mergeFiles) {
      let indices;
      try {
        indices = parsePageRangeList(f.rangeText, f.pageCount);
      } catch {
        indices = Array.from({ length: f.pageCount }, (_, i) => i);
      }
      for (const idx of indices) {
        nextPages.push({
          uid: nextId('mp'),
          fileId: f.id,
          fileName: f.name,
          pageIndex: idx,
          rotation: 0,
        });
      }
    }
    state.mergePages = nextPages;
  }

  function setMergeView(view) {
    if (view === 'pages' && state.mergeView === 'files') {
      rebuildMergePagesFromFiles();
    }
    state.mergeView = view;
    els.mergeViewFilesBtn.classList.toggle('active', view === 'files');
    els.mergeViewPagesBtn.classList.toggle('active', view === 'pages');
    els.mergeHint.textContent =
      view === 'files'
        ? '直接拖曳卡片即可調整合併順序，也可設定每個檔案要納入的頁碼範圍'
        : '直接拖曳頁面縮圖即可跨檔重新排序、旋轉或刪除單頁';
    renderMergeUI();
  }

  els.mergeViewFilesBtn.addEventListener('click', () => setMergeView('files'));
  els.mergeViewPagesBtn.addEventListener('click', () => setMergeView('pages'));

  els.mergeReverseBtn.addEventListener('click', () => {
    if (state.mergeView === 'files') {
      state.mergeFiles.reverse();
      rebuildMergePagesFromFiles();
    } else {
      state.mergePages.reverse();
    }
    renderMergeUI();
    showToast('已顛倒排序順序', 'info');
  });

  els.mergeClearBtn.addEventListener('click', () => {
    state.mergeFiles = [];
    state.mergePages = [];
    renderMergeUI();
  });

  function updateMergeStats() {
    if (state.mergeView === 'files') {
      let totalPages = 0;
      let hasInvalid = false;
      for (const f of state.mergeFiles) {
        try {
          totalPages += parsePageRangeList(f.rangeText, f.pageCount).length;
        } catch {
          hasInvalid = true;
        }
      }
      els.mergeStats.textContent = hasInvalid
        ? `共 ${state.mergeFiles.length} 個檔案（請檢查頁碼範圍格式）`
        : `共 ${state.mergeFiles.length} 個檔案・合併後總計 ${totalPages} 頁`;
      els.mergeExportBtn.disabled = state.mergeFiles.length === 0 || totalPages === 0 || hasInvalid;
    } else {
      els.mergeStats.textContent = `逐頁編排模式・合併後總計 ${state.mergePages.length} 頁`;
      els.mergeExportBtn.disabled = state.mergePages.length === 0;
    }
  }

  function renderMergeUI() {
    const hasData = state.mergeFiles.length > 0;
    els.mergeEmptyZone.classList.toggle('hidden', hasData);
    els.mergeWorkspace.classList.toggle('hidden', !hasData);
    if (!hasData) return;

    els.mergeFileList.classList.toggle('hidden', state.mergeView !== 'files');
    els.mergePageGrid.classList.toggle('hidden', state.mergeView !== 'pages');

    if (state.mergeView === 'files') {
      renderMergeFileList();
    } else {
      renderMergePageGrid();
    }
    updateMergeStats();
  }

  function renderMergeFileList() {
    els.mergeFileList.innerHTML = '';
    let draggedIndex = null;

    state.mergeFiles.forEach((file, index) => {
      const card = document.createElement('div');
      card.className = 'file-card';
      card.draggable = true;
      card.dataset.index = String(index);

      card.innerHTML = `
        <div class="drag-handle" title="按住拖曳調整順序">
          <div class="order-badge">${index + 1}</div>
          <span style="font-size:14px; letter-spacing:1px;">⋮⋮</span>
        </div>
        <div class="file-thumb-wrap" title="點擊預覽此文件">
          <canvas></canvas>
        </div>
        <div class="file-card-info">
          <div class="file-card-name" title="${escapeHtml(file.name)}">${escapeHtml(file.name)}</div>
          <div class="file-card-meta">
            <span>共 ${file.pageCount} 頁</span>
            <span>•</span>
            <span>${formatBytes(file.size)}</span>
          </div>
          <div class="file-range-row">
            <span>納入頁碼：</span>
            <input type="text" class="file-range-input" value="${escapeHtml(file.rangeText)}" placeholder="全部（例：1-2）" />
          </div>
        </div>
        <div class="file-card-actions">
          <button type="button" class="icon-btn move-up-btn" title="往上移" ${index === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" class="icon-btn move-down-btn" title="往下移" ${index === state.mergeFiles.length - 1 ? 'disabled' : ''}>↓</button>
          <button type="button" class="icon-btn danger remove-file-btn" title="移除此檔">✕</button>
        </div>
      `;

      // Render first-page thumbnail
      const canvas = card.querySelector('canvas');
      renderPdfPageToCanvas(file.pdfJsDoc, 0, canvas, 120);

      // Preview entire file on thumbnail click
      card.querySelector('.file-thumb-wrap').addEventListener('click', () => {
        const list = Array.from({ length: file.pageCount }, (_, i) => ({
          pdfJsDoc: file.pdfJsDoc,
          pageIndex: i,
          rotation: 0,
          title: `${file.name} — 第 ${i + 1} / ${file.pageCount} 頁`,
        }));
        openPreviewModal(list, 0);
      });

      // Prevent drag start when interacting with input
      const rangeInput = card.querySelector('.file-range-input');
      rangeInput.addEventListener('mousedown', (e) => e.stopPropagation());
      rangeInput.addEventListener('input', (e) => {
        file.rangeText = e.target.value;
        updateMergeStats();
      });

      // Move / remove buttons
      card.querySelector('.move-up-btn').addEventListener('click', () => {
        if (index > 0) {
          [state.mergeFiles[index - 1], state.mergeFiles[index]] = [state.mergeFiles[index], state.mergeFiles[index - 1]];
          renderMergeUI();
        }
      });
      card.querySelector('.move-down-btn').addEventListener('click', () => {
        if (index < state.mergeFiles.length - 1) {
          [state.mergeFiles[index + 1], state.mergeFiles[index]] = [state.mergeFiles[index], state.mergeFiles[index + 1]];
          renderMergeUI();
        }
      });
      card.querySelector('.remove-file-btn').addEventListener('click', () => {
        state.mergeFiles.splice(index, 1);
        state.mergePages = state.mergePages.filter((p) => p.fileId !== file.id);
        renderMergeUI();
      });

      // Drag and drop reordering
      card.addEventListener('dragstart', (e) => {
        draggedIndex = index;
        card.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(index));
      });
      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
        els.mergeFileList.querySelectorAll('.file-card').forEach((c) => {
          c.classList.remove('drag-target-before', 'drag-target-after');
        });
      });
      card.addEventListener('dragover', (e) => {
        if (hasFiles(e)) return;
        e.preventDefault();
        if (draggedIndex === null || draggedIndex === index) return;
        const rect = card.getBoundingClientRect();
        const isBefore = e.clientY < rect.top + rect.height / 2;
        card.classList.toggle('drag-target-before', isBefore);
        card.classList.toggle('drag-target-after', !isBefore);
      });
      card.addEventListener('dragleave', () => {
        card.classList.remove('drag-target-before', 'drag-target-after');
      });
      card.addEventListener('drop', (e) => {
        if (hasFiles(e)) return;
        e.preventDefault();
        e.stopPropagation();
        const fromIdx = draggedIndex !== null ? draggedIndex : parseInt(e.dataTransfer.getData('text/plain'), 10);
        if (Number.isNaN(fromIdx) || fromIdx === index) return;
        const rect = card.getBoundingClientRect();
        const isBefore = e.clientY < rect.top + rect.height / 2;
        const [moved] = state.mergeFiles.splice(fromIdx, 1);
        let insertIdx = index > fromIdx ? index - 1 : index;
        if (!isBefore) insertIdx += 1;
        state.mergeFiles.splice(insertIdx, 0, moved);
        draggedIndex = null;
        renderMergeUI();
      });

      els.mergeFileList.appendChild(card);
    });
  }

  function renderMergePageGrid() {
    els.mergePageGrid.innerHTML = '';
    const fileMap = new Map(state.mergeFiles.map((f) => [f.id, f]));
    let draggedPageIdx = null;

    state.mergePages.forEach((p, idx) => {
      const srcFile = fileMap.get(p.fileId);
      if (!srcFile) return;

      const card = document.createElement('div');
      card.className = 'page-card draggable';
      card.draggable = true;

      card.innerHTML = `
        <div class="page-thumb-box">
          <canvas></canvas>
          <div class="page-card-tools">
            <button type="button" class="mini-tool-btn zoom-btn" title="放大預覽">🔍</button>
            <button type="button" class="mini-tool-btn rotate-btn" title="順時針旋轉 90°">↻</button>
            <button type="button" class="mini-tool-btn danger del-btn" title="刪除此頁">✕</button>
          </div>
        </div>
        <div class="page-card-footer">
          <span class="page-label">第 ${idx + 1} 頁</span>
          <span class="page-source-tag" title="${escapeHtml(p.fileName)} (原第 ${p.pageIndex + 1} 頁)">${escapeHtml(stripPdfExt(p.fileName))} #${p.pageIndex + 1}</span>
        </div>
      `;

      const canvas = card.querySelector('canvas');
      canvas.style.transform = `rotate(${p.rotation}deg)`;
      renderPdfPageToCanvas(srcFile.pdfJsDoc, p.pageIndex, canvas, 200);

      card.querySelector('.zoom-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        const list = state.mergePages.map((mp, i) => ({
          pdfJsDoc: fileMap.get(mp.fileId).pdfJsDoc,
          pageIndex: mp.pageIndex,
          rotation: mp.rotation,
          title: `合併後第 ${i + 1} 頁 — ${mp.fileName} (原第 ${mp.pageIndex + 1} 頁)`,
        }));
        openPreviewModal(list, idx);
      });

      card.querySelector('.rotate-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        p.rotation = (p.rotation + 90) % 360;
        canvas.style.transform = `rotate(${p.rotation}deg)`;
      });

      card.querySelector('.del-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        state.mergePages.splice(idx, 1);
        renderMergeUI();
      });

      card.addEventListener('dragstart', (e) => {
        draggedPageIdx = idx;
        card.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(idx));
      });
      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
        els.mergePageGrid.querySelectorAll('.page-card').forEach((c) => c.classList.remove('drag-over-card'));
      });
      card.addEventListener('dragover', (e) => {
        if (hasFiles(e)) return;
        e.preventDefault();
        if (draggedPageIdx !== null && draggedPageIdx !== idx) {
          card.classList.add('drag-over-card');
        }
      });
      card.addEventListener('dragleave', () => card.classList.remove('drag-over-card'));
      card.addEventListener('drop', (e) => {
        if (hasFiles(e)) return;
        e.preventDefault();
        e.stopPropagation();
        card.classList.remove('drag-over-card');
        const fromIdx = draggedPageIdx !== null ? draggedPageIdx : parseInt(e.dataTransfer.getData('text/plain'), 10);
        if (Number.isNaN(fromIdx) || fromIdx === idx) return;
        const [moved] = state.mergePages.splice(fromIdx, 1);
        state.mergePages.splice(idx, 0, moved);
        draggedPageIdx = null;
        renderMergeUI();
      });

      els.mergePageGrid.appendChild(card);
    });
  }

  els.mergeExportBtn.addEventListener('click', async () => {
    try {
      els.mergeExportBtn.disabled = true;
      const outPdf = await PDFDocument.create();
      const loadedSrcDocs = new Map();

      const getSrcDoc = async (fileObj) => {
        if (!loadedSrcDocs.has(fileObj.id)) {
          loadedSrcDocs.set(fileObj.id, await PDFDocument.load(fileObj.bytes));
        }
        return loadedSrcDocs.get(fileObj.id);
      };

      if (state.mergeView === 'files') {
        for (const f of state.mergeFiles) {
          const indices = parsePageRangeList(f.rangeText, f.pageCount);
          if (indices.length === 0) continue;
          const srcDoc = await getSrcDoc(f);
          const copied = await outPdf.copyPages(srcDoc, indices);
          copied.forEach((page) => outPdf.addPage(page));
        }
      } else {
        const fileMap = new Map(state.mergeFiles.map((f) => [f.id, f]));
        for (const mp of state.mergePages) {
          const f = fileMap.get(mp.fileId);
          if (!f) continue;
          const srcDoc = await getSrcDoc(f);
          const [copiedPage] = await outPdf.copyPages(srcDoc, [mp.pageIndex]);
          if (mp.rotation) {
            const currentRot = copiedPage.getRotation().angle || 0;
            copiedPage.setRotation(degrees((currentRot + mp.rotation) % 360));
          }
          outPdf.addPage(copiedPage);
        }
      }

      if (outPdf.getPageCount() === 0) {
        showToast('沒有可匯出的頁面', 'error');
        return;
      }

      const outBytes = await outPdf.save();
      const blob = new Blob([outBytes], { type: 'application/pdf' });
      const filename = `${sanitizeFilename(els.mergeOutputName.value, '合併文件')}.pdf`;
      triggerDownload(blob, filename);
      showToast(`合併完成！已下載 ${filename}（共 ${outPdf.getPageCount()} 頁）`, 'success');
    } catch (err) {
      console.error(err);
      showToast(err.message || '合併失敗，請重試', 'error');
    } finally {
      updateMergeStats();
    }
  });

  // ==================== SPLIT WORKFLOW ====================
  setupDropzoneClick(els.splitEmptyZone, els.splitFileInput);
  els.splitReplaceBtn.addEventListener('click', () => els.splitFileInput.click());

  els.splitFileInput.addEventListener('change', async (e) => {
    const file = (e.target.files || [])[0];
    e.target.value = '';
    if (file) {
      await handleLoadSplitFile(file);
    }
  });

  els.splitClearBtn.addEventListener('click', () => {
    state.splitFile = null;
    state.splitCutAfter.clear();
    state.splitGeneratedOutputs = [];
    els.splitResultBar.classList.add('hidden');
    renderSplitUI();
  });

  async function handleLoadSplitFile(file) {
    try {
      const loaded = await loadPdfFile(file);
      loaded.pages = Array.from({ length: loaded.pageCount }, (_, i) => ({
        pageIndex: i,
        rotation: 0,
        selected: false,
      }));
      state.splitFile = loaded;
      state.splitCutAfter.clear();
      state.splitLastSelectedIdx = null;
      state.splitGeneratedOutputs = [];
      els.splitResultBar.classList.add('hidden');

      const baseName = stripPdfExt(loaded.name);
      els.splitOutputPrefix.value = baseName;

      // Default helpful range suggestion
      if (loaded.pageCount >= 2) {
        const mid = Math.ceil(loaded.pageCount / 2);
        state.splitCutAfter.add(mid);
        els.splitRangesInput.value = buildRangeTextFromCuts(loaded.pageCount, state.splitCutAfter);
      } else {
        els.splitRangesInput.value = '1';
      }

      els.splitFixedN.max = String(loaded.pageCount);
      els.splitFixedN.value = '1';

      showToast(`已載入「${loaded.name}」（共 ${loaded.pageCount} 頁）`, 'success');
      renderSplitUI();
    } catch (err) {
      showToast(err.message || '載入 PDF 失敗', 'error');
    }
  }

  function buildRangeTextFromCuts(pageCount, cutSet) {
    const cuts = Array.from(cutSet)
      .filter((c) => c >= 1 && c < pageCount)
      .sort((a, b) => a - b);
    const parts = [];
    let start = 1;
    for (const cut of cuts) {
      parts.push(start === cut ? `${start}` : `${start}-${cut}`);
      start = cut + 1;
    }
    parts.push(start === pageCount ? `${start}` : `${start}-${pageCount}`);
    return parts.join(', ');
  }

  // Split mode tab switching
  document.querySelectorAll('.split-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.splitMode = btn.dataset.splitMode;
      document.querySelectorAll('.split-tab').forEach((b) => b.classList.toggle('active', b === btn));
      els.splitPanelExtract.classList.toggle('hidden', state.splitMode !== 'extract');
      els.splitPanelRanges.classList.toggle('hidden', state.splitMode !== 'ranges');
      els.splitPanelFixed.classList.toggle('hidden', state.splitMode !== 'fixed');
      els.splitResultBar.classList.add('hidden');
      renderSplitGridAndStats();
    });
  });

  // Extract quick selection controls
  els.selAllBtn.addEventListener('click', () => {
    if (!state.splitFile) return;
    state.splitFile.pages.forEach((p) => (p.selected = true));
    renderSplitGridAndStats();
  });
  els.selNoneBtn.addEventListener('click', () => {
    if (!state.splitFile) return;
    state.splitFile.pages.forEach((p) => (p.selected = false));
    renderSplitGridAndStats();
  });
  els.selInvertBtn.addEventListener('click', () => {
    if (!state.splitFile) return;
    state.splitFile.pages.forEach((p) => (p.selected = !p.selected));
    renderSplitGridAndStats();
  });
  els.selOddBtn.addEventListener('click', () => {
    if (!state.splitFile) return;
    state.splitFile.pages.forEach((p, i) => (p.selected = i % 2 === 0));
    renderSplitGridAndStats();
  });
  els.selEvenBtn.addEventListener('click', () => {
    if (!state.splitFile) return;
    state.splitFile.pages.forEach((p, i) => (p.selected = i % 2 === 1));
    renderSplitGridAndStats();
  });
  els.extractSeparateFiles.addEventListener('change', () => updateSplitActionBar());

  // Ranges input sync
  els.splitRangesInput.addEventListener('input', () => {
    syncCutsFromRangeText();
    renderSplitGridAndStats();
  });

  els.splitAllSinglePresetBtn.addEventListener('click', () => {
    if (!state.splitFile) return;
    state.splitCutAfter.clear();
    for (let i = 1; i < state.splitFile.pageCount; i++) {
      state.splitCutAfter.add(i);
    }
    els.splitRangesInput.value = buildRangeTextFromCuts(state.splitFile.pageCount, state.splitCutAfter);
    renderSplitGridAndStats();
  });

  els.splitFixedN.addEventListener('input', () => {
    renderSplitGridAndStats();
  });

  function syncCutsFromRangeText() {
    if (!state.splitFile) return;
    try {
      const groups = parseSplitGroups(els.splitRangesInput.value, state.splitFile.pageCount);
      // If groups form contiguous partition of 1..N, reflect them onto cut markers
      const cuts = new Set();
      let cursor = 0;
      let contiguous = groups.length > 0;
      for (let gIdx = 0; gIdx < groups.length; gIdx++) {
        const g = groups[gIdx];
        for (const p of g.pages) {
          if (p !== cursor) {
            contiguous = false;
            break;
          }
          cursor++;
        }
        if (!contiguous) break;
        if (gIdx < groups.length - 1) {
          cuts.add(cursor);
        }
      }
      if (contiguous && cursor === state.splitFile.pageCount) {
        state.splitCutAfter = cuts;
      } else {
        state.splitCutAfter.clear();
      }
    } catch {
      // keep typing smoothly
    }
  }

  function computeSplitPlan() {
    if (!state.splitFile) return { groups: [], error: null };
    const total = state.splitFile.pageCount;

    if (state.splitMode === 'extract') {
      const selected = state.splitFile.pages
        .filter((p) => p.selected)
        .map((p) => p.pageIndex);
      if (selected.length === 0) return { groups: [], error: null };
      if (els.extractSeparateFiles.checked) {
        return {
          groups: selected.map((idx) => ({
            label: `p${idx + 1}`,
            display: `第 ${idx + 1} 頁`,
            pages: [idx],
          })),
          error: null,
        };
      }
      return {
        groups: [{
          label: '抽出頁面',
          display: `已選 ${selected.length} 頁`,
          pages: selected,
        }],
        error: null,
      };
    }

    if (state.splitMode === 'ranges') {
      try {
        const groups = parseSplitGroups(els.splitRangesInput.value, total);
        return {
          groups: groups.map((g) => ({
            label: `p${g.label}`,
            display: `第 ${g.label} 頁`,
            pages: g.pages,
          })),
          error: null,
        };
      } catch (err) {
        return { groups: [], error: err.message };
      }
    }

    // fixed N
    const n = Math.max(1, parseInt(els.splitFixedN.value, 10) || 1);
    const groups = [];
    for (let start = 0; start < total; start += n) {
      const end = Math.min(total, start + n);
      const pages = [];
      for (let i = start; i < end; i++) pages.push(i);
      const rangeStr = start + 1 === end ? `${start + 1}` : `${start + 1}-${end}`;
      groups.push({
        label: `p${rangeStr}`,
        display: `第 ${rangeStr} 頁`,
        pages,
      });
    }
    return { groups, error: null };
  }

  function renderSplitUI() {
    const hasFile = Boolean(state.splitFile);
    els.splitEmptyZone.classList.toggle('hidden', hasFile);
    els.splitWorkspace.classList.toggle('hidden', !hasFile);
    if (!hasFile) return;

    els.splitFileName.textContent = state.splitFile.name;
    els.splitFileMeta.textContent = `共 ${state.splitFile.pageCount} 頁・${formatBytes(state.splitFile.size)}`;
    renderSplitGridAndStats(true);
  }

  // Keep a cache of rendered page canvases for Split so clicking selection/cuts is instant!
  const splitThumbCache = new Map(); // key: `${fileId}_${pageIndex}` -> HTMLCanvasElement

  function renderSplitGridAndStats(clearCache = false) {
    if (!state.splitFile) return;
    if (clearCache) splitThumbCache.clear();

    const plan = computeSplitPlan();
    const pageGroupIndex = new Map(); // pageIndex -> first group index for color badge
    if (state.splitMode !== 'extract') {
      plan.groups.forEach((g, gIdx) => {
        g.pages.forEach((pIdx) => {
          if (!pageGroupIndex.has(pIdx)) pageGroupIndex.set(pIdx, gIdx);
        });
      });
    }

    els.splitPageGrid.innerHTML = '';

    state.splitFile.pages.forEach((p, idx) => {
      const card = document.createElement('div');
      card.className = 'page-card';
      if (state.splitMode === 'extract') {
        card.classList.add('selectable');
        if (p.selected) card.classList.add('selected');
      }

      const groupIdx = pageGroupIndex.get(idx);
      const groupColor = groupIdx !== undefined ? GROUP_COLORS[groupIdx % GROUP_COLORS.length] : null;

      let badgeHtml = '';
      if (state.splitMode === 'extract') {
        badgeHtml = `<div class="page-select-check">✓</div>`;
      } else if (groupColor) {
        badgeHtml = `<div class="page-group-pill" style="background:${groupColor}">檔案 ${groupIdx + 1}</div>`;
      }

      card.innerHTML = `
        <div class="page-thumb-box">
          ${badgeHtml}
          <div class="page-card-tools">
            <button type="button" class="mini-tool-btn zoom-btn" title="放大預覽">🔍</button>
            <button type="button" class="mini-tool-btn rotate-btn" title="順時針旋轉 90°">↻</button>
          </div>
        </div>
        <div class="page-card-footer">
          <span class="page-label">第 ${idx + 1} 頁</span>
          ${p.rotation ? `<span class="page-source-tag">${p.rotation}°</span>` : ''}
        </div>
      `;

      const thumbBox = card.querySelector('.page-thumb-box');
      const cacheKey = `${state.splitFile.id}_${idx}`;
      let canvas = splitThumbCache.get(cacheKey);
      if (!canvas) {
        canvas = document.createElement('canvas');
        splitThumbCache.set(cacheKey, canvas);
        renderPdfPageToCanvas(state.splitFile.pdfJsDoc, idx, canvas, 200);
      }
      canvas.style.transform = `rotate(${p.rotation}deg)`;
      thumbBox.insertBefore(canvas, thumbBox.firstChild);

      // Selection click in extract mode
      if (state.splitMode === 'extract') {
        card.addEventListener('click', (e) => {
          if (e.shiftKey && state.splitLastSelectedIdx !== null) {
            const lo = Math.min(state.splitLastSelectedIdx, idx);
            const hi = Math.max(state.splitLastSelectedIdx, idx);
            const targetState = !p.selected;
            for (let i = lo; i <= hi; i++) {
              state.splitFile.pages[i].selected = targetState;
            }
          } else {
            p.selected = !p.selected;
          }
          state.splitLastSelectedIdx = idx;
          renderSplitGridAndStats();
        });
      }

      // Double click anywhere on thumb to zoom
      thumbBox.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        openSplitPreview(idx);
      });

      card.querySelector('.zoom-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        openSplitPreview(idx);
      });

      card.querySelector('.rotate-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        p.rotation = (p.rotation + 90) % 360;
        renderSplitGridAndStats();
      });

      els.splitPageGrid.appendChild(card);

      // Scissor divider between pages in Ranges mode
      if (state.splitMode === 'ranges' && idx < state.splitFile.pageCount - 1) {
        const pageNum = idx + 1;
        const isCut = state.splitCutAfter.has(pageNum);
        const divider = document.createElement('button');
        divider.type = 'button';
        divider.className = `cut-divider ${isCut ? 'active' : ''}`;
        divider.title = isCut
          ? `取消第 ${pageNum} 與 ${pageNum + 1} 頁之間的切分點`
          : `在第 ${pageNum} 與 ${pageNum + 1} 頁之間切開`;
        divider.innerHTML = `<span class="cut-btn-icon">✂</span>`;
        divider.addEventListener('click', () => {
          if (state.splitCutAfter.has(pageNum)) {
            state.splitCutAfter.delete(pageNum);
          } else {
            state.splitCutAfter.add(pageNum);
          }
          els.splitRangesInput.value = buildRangeTextFromCuts(state.splitFile.pageCount, state.splitCutAfter);
          renderSplitGridAndStats();
        });
        els.splitPageGrid.appendChild(divider);
      }
    });

    // Update ranges preview pills
    if (state.splitMode === 'ranges') {
      els.splitRangesPreview.innerHTML = '';
      if (plan.error) {
        const errSpan = document.createElement('span');
        errSpan.style.color = 'var(--danger)';
        errSpan.style.fontSize = '13px';
        errSpan.textContent = `⚠ ${plan.error}`;
        els.splitRangesPreview.appendChild(errSpan);
      } else {
        plan.groups.forEach((g, idx) => {
          const pill = document.createElement('span');
          pill.className = 'range-pill';
          const color = GROUP_COLORS[idx % GROUP_COLORS.length];
          pill.innerHTML = `<span class="range-pill-dot" style="background:${color}"></span>檔案 ${idx + 1}：${escapeHtml(g.display)}（${g.pages.length} 頁）`;
          els.splitRangesPreview.appendChild(pill);
        });
      }
    }

    // Update fixed N summary
    if (state.splitMode === 'fixed') {
      els.splitFixedSummary.textContent = `將產生 ${plan.groups.length} 個 PDF 檔案`;
    }

    updateSplitActionBar(plan);
  }

  function updateSplitActionBar(planObj) {
    const plan = planObj || computeSplitPlan();
    if (!state.splitFile) return;

    if (plan.error) {
      els.splitActionStats.textContent = `範圍格式錯誤：${plan.error}`;
      els.splitExportBtn.disabled = true;
      return;
    }

    if (plan.groups.length === 0) {
      els.splitActionStats.textContent =
        state.splitMode === 'extract'
          ? '請點擊上方縮圖選取至少 1 頁'
          : '請輸入有效的分割範圍';
      els.splitExportBtn.disabled = true;
      els.splitExportBtnLabel.textContent = '開始分割並下載';
      return;
    }

    els.splitExportBtn.disabled = false;
    if (plan.groups.length === 1) {
      const count = plan.groups[0].pages.length;
      els.splitActionStats.textContent = `將匯出 1 個 PDF 檔案（共 ${count} 頁）`;
      els.splitExportBtnLabel.textContent = '下載分割後的 PDF';
    } else {
      const totalExportPages = plan.groups.reduce((sum, g) => sum + g.pages.length, 0);
      els.splitActionStats.textContent = `將產生 ${plan.groups.length} 個 PDF 檔案（共 ${totalExportPages} 頁）`;
      els.splitExportBtnLabel.textContent = `分割並打包下載 (${plan.groups.length} 檔 ZIP)`;
    }
  }

  els.splitExportBtn.addEventListener('click', async () => {
    const plan = computeSplitPlan();
    if (!state.splitFile || plan.error || plan.groups.length === 0) return;

    try {
      els.splitExportBtn.disabled = true;
      const srcDoc = await PDFDocument.load(state.splitFile.bytes);
      const prefix = sanitizeFilename(els.splitOutputPrefix.value, '分割文件');
      const outputs = [];

      for (let i = 0; i < plan.groups.length; i++) {
        const g = plan.groups[i];
        const newDoc = await PDFDocument.create();
        const copied = await newDoc.copyPages(srcDoc, g.pages);
        copied.forEach((page, localIdx) => {
          const origPageObj = state.splitFile.pages[g.pages[localIdx]];
          if (origPageObj && origPageObj.rotation) {
            const currentRot = page.getRotation().angle || 0;
            page.setRotation(degrees((currentRot + origPageObj.rotation) % 360));
          }
          newDoc.addPage(page);
        });
        const outBytes = await newDoc.save();
        const blob = new Blob([outBytes], { type: 'application/pdf' });
        const fileName =
          plan.groups.length === 1
            ? `${prefix}_${g.label}.pdf`
            : `${prefix}_${String(i + 1).padStart(2, '0')}_${g.label}.pdf`;
        outputs.push({
          name: fileName,
          blob,
          pageSummary: `${g.display}・${g.pages.length} 頁`,
        });
      }

      state.splitGeneratedOutputs = outputs;

      if (outputs.length === 1) {
        triggerDownload(outputs[0].blob, outputs[0].name);
        els.splitResultBar.classList.add('hidden');
        showToast(`已下載 ${outputs[0].name}`, 'success');
      } else {
        // Show individual download chips AND immediately download ZIP
        renderSplitResultDownloads(outputs);
        await downloadOutputsAsZip(outputs, `${prefix}_分割檔案.zip`);
        showToast(`分割完成！已打包下載 ${outputs.length} 個檔案（下方亦可單獨下載）`, 'success');
      }
    } catch (err) {
      console.error(err);
      showToast(err.message || '分割失敗，請重試', 'error');
    } finally {
      updateSplitActionBar();
    }
  });

  function renderSplitResultDownloads(outputs) {
    els.splitResultTitle.textContent = `已完成分割（共 ${outputs.length} 個檔案，可點擊單檔下載或打包 ZIP）`;
    els.splitResultList.innerHTML = '';
    outputs.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'result-chip';
      btn.innerHTML = `⬇ ${escapeHtml(item.name)} <span style="opacity:0.75;font-weight:500;">(${escapeHtml(item.pageSummary)})</span>`;
      btn.addEventListener('click', () => triggerDownload(item.blob, item.name));
      els.splitResultList.appendChild(btn);
    });
    els.splitResultBar.classList.remove('hidden');
  }

  async function downloadOutputsAsZip(outputs, zipFilename) {
    const zip = new window.JSZip();
    for (const item of outputs) {
      zip.file(item.name, item.blob);
    }
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    triggerDownload(zipBlob, zipFilename);
  }

  els.splitDownloadZipBtn.addEventListener('click', async () => {
    if (state.splitGeneratedOutputs.length === 0) return;
    const prefix = sanitizeFilename(els.splitOutputPrefix.value, '分割文件');
    await downloadOutputsAsZip(state.splitGeneratedOutputs, `${prefix}_分割檔案.zip`);
  });

  // ==================== Preview Lightbox Modal ====================
  function openSplitPreview(startIndex) {
    if (!state.splitFile) return;
    const list = state.splitFile.pages.map((p, i) => ({
      pdfJsDoc: state.splitFile.pdfJsDoc,
      pageIndex: p.pageIndex,
      rotation: p.rotation,
      title: `${state.splitFile.name} — 第 ${i + 1} / ${state.splitFile.pageCount} 頁`,
    }));
    openPreviewModal(list, startIndex);
  }

  function openPreviewModal(list, current = 0) {
    state.previewContext = { list, current };
    els.previewModal.classList.remove('hidden');
    renderPreviewModalPage();
  }

  async function renderPreviewModalPage() {
    const ctx = state.previewContext;
    if (!ctx) return;
    const item = ctx.list[ctx.current];
    els.previewModalTitle.textContent = item.title;
    els.previewPrevBtn.disabled = ctx.current <= 0;
    els.previewNextBtn.disabled = ctx.current >= ctx.list.length - 1;
    els.previewCanvas.style.transform = `rotate(${item.rotation || 0}deg)`;
    await renderPdfPageToCanvas(item.pdfJsDoc, item.pageIndex, els.previewCanvas, 740);
  }

  function closePreviewModal() {
    els.previewModal.classList.add('hidden');
    state.previewContext = null;
  }

  els.previewPrevBtn.addEventListener('click', () => {
    if (state.previewContext && state.previewContext.current > 0) {
      state.previewContext.current--;
      renderPreviewModalPage();
    }
  });
  els.previewNextBtn.addEventListener('click', () => {
    if (state.previewContext && state.previewContext.current < state.previewContext.list.length - 1) {
      state.previewContext.current++;
      renderPreviewModalPage();
    }
  });
  els.previewCloseBtn.addEventListener('click', closePreviewModal);
  els.previewModal.addEventListener('click', (e) => {
    if (e.target === els.previewModal) closePreviewModal();
  });
  window.addEventListener('keydown', (e) => {
    if (!state.previewContext) return;
    if (e.key === 'Escape') closePreviewModal();
    if (e.key === 'ArrowLeft' && state.previewContext.current > 0) {
      state.previewContext.current--;
      renderPreviewModalPage();
    }
    if (e.key === 'ArrowRight' && state.previewContext.current < state.previewContext.list.length - 1) {
      state.previewContext.current++;
      renderPreviewModalPage();
    }
  });

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Initialize PDF -> Word (OCR) module with shared helpers
  if (typeof window.initPdfOcrModule === 'function') {
    window.initPdfOcrModule({
      loadPdfFile,
      renderPdfPageToCanvas,
      parsePageRangeList,
      showToast,
      formatBytes,
      stripPdfExt,
      sanitizeFilename,
      triggerDownload,
      openPreviewModal,
    });
  }
})();
