/* PDF 轉 Word (.docx) 與本機 OCR 辨識模組 */
(() => {
  'use strict';

  const pdfjsLib = window.pdfjsLib;

  const OCR_STATE = {
    file: null, // { id, name, size, bytes, pageCount, pdfJsDoc }
    pages: [],  // [{ pageIndex, method: 'text'|'ocr', confidence: number|null, lines: [...], editedText: string, edited: boolean }]
    isRunning: false,
    cancelRequested: false,
    worker: null,
    workerLang: null,
  };

  const $ = (id) => document.getElementById(id);

  // ==================== Helpers ====================
  function escapeXml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function isCjkChar(ch) {
    if (!ch) return false;
    const code = ch.charCodeAt(0);
    return (
      (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0x3400 && code <= 0x4dbf) ||
      (code >= 0x3000 && code <= 0x303f) ||
      (code >= 0xff00 && code <= 0xffef)
    );
  }

  /**
   * Tesseract chi_tra often inserts single spaces between adjacent CJK characters
   * (e.g. "家 長 同 意 書"). Collapse single spaces between CJK chars while preserving
   * intentional wider gaps (2+ spaces) and English word spacing.
   */
  function cleanCjkOcrSpaces(lineText) {
    if (!lineText) return '';
    // Preserve intentional wide gaps (>= 2 spaces) by temporarily tokenizing them
    const wideGapToken = '\uE000';
    const wideGaps = [];
    let temp = lineText.replace(/ {2,}/g, (m) => {
      wideGaps.push(m);
      return `${wideGapToken}${wideGaps.length - 1}${wideGapToken}`;
    });

    // Remove single spaces between CJK characters / CJK punctuation
    let prev;
    do {
      prev = temp;
      temp = temp.replace(
        /([\u4e00-\u9fff\u3400-\u4dbf\u3000-\u303f\uff00-\uffef]) ([\u4e00-\u9fff\u3400-\u4dbf\u3000-\u303f\uff00-\uffef])/g,
        '$1$2'
      );
    } while (temp !== prev);

    // Restore wide gaps
    temp = temp.replace(/\uE000(\d+)\uE000/g, (_, idx) => wideGaps[Number(idx)] || '  ');
    return temp.trimEnd();
  }

  /**
   * Determine line alignment (left / center / right) and left indentation in twips
   * from normalized horizontal coordinates [x0, x1] within [0, pageWidth].
   */
  function analyzeLineLayout(x0, x1, pageWidth, baseMarginLeft, baseMarginRight) {
    const lineWidth = Math.max(1, x1 - x0);
    const contentWidth = Math.max(100, pageWidth - baseMarginLeft - baseMarginRight);
    const leftDist = Math.max(0, x0 - baseMarginLeft);
    const rightDist = Math.max(0, (pageWidth - baseMarginRight) - x1);
    const lineCenter = (x0 + x1) / 2;
    const pageCenter = pageWidth / 2;

    // Centered: short-to-medium line whose center is close to page center and has margins on both sides
    if (
      lineWidth < contentWidth * 0.72 &&
      Math.abs(lineCenter - pageCenter) < pageWidth * 0.055 &&
      leftDist > pageWidth * 0.08 &&
      rightDist > pageWidth * 0.08
    ) {
      return { align: 'center', indentTwips: 0 };
    }

    // Right-aligned: starts past 35% of content area and ends close to right margin
    if (
      lineWidth < contentWidth * 0.75 &&
      leftDist > contentWidth * 0.3 &&
      rightDist < pageWidth * 0.09
    ) {
      return { align: 'right', indentTwips: 0 };
    }

    // Left-aligned with optional indentation
    const indentPts = Math.max(0, leftDist);
    // 1 pt = 20 twips; ignore tiny jitter (< 8pt)
    const indentTwips = indentPts > 8 ? Math.min(4800, Math.round(indentPts * 20)) : 0;
    return { align: 'left', indentTwips };
  }

  // ==================== Text-Layer Extraction (pdf.js) ====================
  async function extractStructuredTextFromPage(pdfJsDoc, pageIndexZeroBased) {
    const page = await pdfJsDoc.getPage(pageIndexZeroBased + 1);
    const viewport = page.getViewport({ scale: 1 });
    const pageWidth = viewport.width;
    const pageHeight = viewport.height;

    const textContent = await page.getTextContent();
    const rawItems = [];

    for (const item of textContent.items || []) {
      if (typeof item.str !== 'string') continue;
      const str = item.str;
      if (!str.length) continue;
      // item.transform: [scaleX, skewY, skewX, scaleY, tx, ty]
      const tx = item.transform[4];
      const ty = item.transform[5];
      const fontSize = Math.max(
        8,
        Math.hypot(item.transform[0], item.transform[1]) || Math.abs(item.height) || 12
      );
      const width = item.width || fontSize * str.length * 0.5;
      // Convert PDF bottom-left origin to top-down y
      const yTop = pageHeight - ty;
      rawItems.push({
        str,
        x0: tx,
        x1: tx + width,
        yTop,
        fontSize,
      });
    }

    // Count meaningful non-whitespace characters
    const nonSpaceChars = rawItems.reduce((acc, it) => acc + it.str.replace(/\s+/g, '').length, 0);
    if (nonSpaceChars < 6) {
      return { hasText: false, lines: [], plainText: '' };
    }

    // Sort top-to-bottom, then left-to-right
    rawItems.sort((a, b) => a.yTop - b.yTop || a.x0 - b.x0);

    // Cluster into visual lines
    const lineBuckets = [];
    for (const item of rawItems) {
      let placed = false;
      for (const bucket of lineBuckets) {
        const tol = Math.max(4, Math.min(bucket.avgFontSize, item.fontSize) * 0.55);
        if (Math.abs(item.yTop - bucket.yTop) <= tol) {
          bucket.items.push(item);
          bucket.avgFontSize = (bucket.avgFontSize * (bucket.items.length - 1) + item.fontSize) / bucket.items.length;
          placed = true;
          break;
        }
      }
      if (!placed) {
        lineBuckets.push({
          yTop: item.yTop,
          avgFontSize: item.fontSize,
          items: [item],
        });
      }
    }

    lineBuckets.sort((a, b) => a.yTop - b.yTop);

    // Estimate page left/right content margins from non-empty lines
    const nonEmptyXs = [];
    const nonEmptyX1s = [];
    for (const b of lineBuckets) {
      const visible = b.items.filter((i) => i.str.trim().length > 0);
      if (visible.length === 0) continue;
      visible.sort((a, c) => a.x0 - c.x0);
      nonEmptyXs.push(visible[0].x0);
      nonEmptyX1s.push(visible[visible.length - 1].x1);
    }

    const baseMarginLeft = nonEmptyXs.length ? Math.min(...nonEmptyXs) : pageWidth * 0.12;
    const baseMarginRight = nonEmptyX1s.length
      ? Math.max(pageWidth * 0.06, pageWidth - Math.max(...nonEmptyX1s))
      : pageWidth * 0.12;

    const lines = [];
    let prevYTop = null;
    let prevFontSize = 12;

    for (const b of lineBuckets) {
      b.items.sort((a, c) => a.x0 - c.x0);
      let text = '';
      let prevEnd = null;
      let firstVisibleX = null;
      let lastVisibleX = null;

      for (const it of b.items) {
        if (prevEnd !== null) {
          const gap = it.x0 - prevEnd;
          if (gap > it.fontSize * 0.35) {
            const spaces = Math.max(1, Math.min(16, Math.round(gap / (it.fontSize * 0.45))));
            text += ' '.repeat(spaces);
          }
        }
        text += it.str;
        if (it.str.trim().length > 0) {
          if (firstVisibleX === null) firstVisibleX = it.x0;
          lastVisibleX = Math.max(lastVisibleX || it.x1, it.x1);
        }
        prevEnd = Math.max(prevEnd || it.x1, it.x1);
      }

      const trimmed = text.replace(/\s+$/g, '');
      if (!trimmed.trim()) continue;

      // Insert blank line if vertical gap is significantly larger than normal line spacing
      if (prevYTop !== null) {
        const gapY = b.yTop - prevYTop;
        const normalLineH = Math.max(prevFontSize, b.avgFontSize) * 1.45;
        if (gapY > normalLineH * 1.55) {
          lines.push({ text: '', align: 'left', indentTwips: 0, fontSizePt: 12, isBlank: true });
        }
      }

      const x0 = firstVisibleX !== null ? firstVisibleX : baseMarginLeft;
      const x1 = lastVisibleX !== null ? lastVisibleX : x0 + 100;
      const layout = analyzeLineLayout(x0, x1, pageWidth, baseMarginLeft, baseMarginRight);
      const fontSizePt = Math.max(9, Math.min(28, Math.round(b.avgFontSize)));

      lines.push({
        text: trimmed.replace(/^\s+/, ''),
        align: layout.align,
        indentTwips: layout.indentTwips,
        fontSizePt,
        bold: layout.align === 'center' && fontSizePt >= 16,
        isBlank: false,
      });

      prevYTop = b.yTop;
      prevFontSize = b.avgFontSize;
    }

    const plainText = linesToEditableText(lines);
    return {
      hasText: plainText.replace(/\s+/g, '').length >= 6,
      lines,
      plainText,
    };
  }

  function linesToEditableText(lines) {
    return lines
      .map((l) => {
        if (l.isBlank) return '';
        // Represent indentation visually with full-width spaces for easy editing preview
        return l.text;
      })
      .join('\n');
  }

  // ==================== Tesseract.js OCR Engine ====================
  async function getOrCreateOcrWorker(lang, onProgress) {
    if (!window.Tesseract) {
      throw new Error('找不到 Tesseract.js OCR 函式庫，請確認 libs/tesseract/tesseract.min.js 是否存在。');
    }

    if (OCR_STATE.worker && OCR_STATE.workerLang === lang) {
      return OCR_STATE.worker;
    }

    if (OCR_STATE.worker) {
      try {
        await OCR_STATE.worker.terminate();
      } catch {
        // ignore
      }
      OCR_STATE.worker = null;
      OCR_STATE.workerLang = null;
    }

    const isFileProtocol = window.location.protocol === 'file:';
    const localBase = !isFileProtocol ? new URL('./libs/tesseract', window.location.href).href : null;

    let hasLocalModels = false;
    if (!isFileProtocol && localBase) {
      try {
        const primaryLang = String(lang || 'chi_tra').split('+')[0];
        const [coreRes, langRes] = await Promise.all([
          fetch(`${localBase}/tesseract-core-lstm.wasm.js`, { method: 'HEAD' }),
          fetch(`${localBase}/${primaryLang}.traineddata.gz`, { method: 'HEAD' }),
        ]);
        hasLocalModels = coreRes.ok && langRes.ok;
      } catch {
        hasLocalModels = false;
      }
    }

    const options = hasLocalModels
      ? {
          workerPath: `${localBase}/worker.min.js`,
          corePath: localBase,
          langPath: localBase,
          workerBlobURL: false,
          logger: (m) => onProgress && onProgress(m),
        }
      : {
          workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
          corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1',
          langPath: 'https://tessdata.projectnaptha.com/4.0.0',
          workerBlobURL: true,
          logger: (m) => onProgress && onProgress(m),
        };

    const worker = await window.Tesseract.createWorker(lang, 1, options);
    await worker.setParameters({
      preserve_interword_spaces: '1',
    });

    OCR_STATE.worker = worker;
    OCR_STATE.workerLang = lang;
    return worker;
  }

  async function renderPageForOcr(pdfJsDoc, pageIndexZeroBased) {
    const page = await pdfJsDoc.getPage(pageIndexZeroBased + 1);
    const unscaled = page.getViewport({ scale: 1 });
    // Target ~2.5x (~180-220 DPI for A4), capped at 2400px wide for smooth speed & crisp CJK strokes
    const scale = Math.min(2.8, Math.max(2.0, 1800 / unscaled.width));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport }).promise;
    return { canvas, scale, pageWidthPt: unscaled.width, pageHeightPt: unscaled.height };
  }

  async function recognizePageWithOcr(pdfJsDoc, pageIndexZeroBased, lang, onProgress) {
    const { canvas, scale, pageWidthPt } = await renderPageForOcr(pdfJsDoc, pageIndexZeroBased);
    const worker = await getOrCreateOcrWorker(lang, onProgress);
    const result = await worker.recognize(canvas);
    const data = result.data || {};
    const confidence = typeof data.confidence === 'number' ? Math.round(data.confidence) : null;

    const ocrLines = (data.lines || []).filter((ln) => (ln.text || '').trim().length > 0);
    if (ocrLines.length === 0) {
      const fallbackText = cleanCjkOcrSpaces((data.text || '').trim());
      const lines = fallbackText
        ? fallbackText.split(/\r?\n/).map((t) => ({
            text: t,
            align: 'left',
            indentTwips: 0,
            fontSizePt: 12,
            bold: false,
            isBlank: !t.trim(),
          }))
        : [];
      return { lines, plainText: linesToEditableText(lines), confidence };
    }

    const xs = ocrLines.map((l) => l.bbox.x0 / scale);
    const x1s = ocrLines.map((l) => l.bbox.x1 / scale);
    const baseMarginLeft = Math.min(...xs);
    const baseMarginRight = Math.max(pageWidthPt * 0.06, pageWidthPt - Math.max(...x1s));

    const lines = [];
    let prevY1Pt = null;
    let prevHeightPt = 14;

    for (const ln of ocrLines) {
      const cleaned = cleanCjkOcrSpaces((ln.text || '').replace(/\r?\n/g, '').trim());
      if (!cleaned) continue;

      const x0Pt = ln.bbox.x0 / scale;
      const x1Pt = ln.bbox.x1 / scale;
      const y0Pt = ln.bbox.y0 / scale;
      const y1Pt = ln.bbox.y1 / scale;
      const hPt = Math.max(9, y1Pt - y0Pt);

      if (prevY1Pt !== null) {
        const gapPt = y0Pt - prevY1Pt;
        if (gapPt > Math.max(prevHeightPt, hPt) * 1.15) {
          lines.push({ text: '', align: 'left', indentTwips: 0, fontSizePt: 12, isBlank: true });
        }
      }

      const layout = analyzeLineLayout(x0Pt, x1Pt, pageWidthPt, baseMarginLeft, baseMarginRight);
      // Estimate readable Word pt size from pixel bbox height
      const fontSizePt = Math.max(10, Math.min(26, Math.round(hPt * 0.85)));

      lines.push({
        text: cleaned,
        align: layout.align,
        indentTwips: layout.indentTwips,
        fontSizePt,
        bold: layout.align === 'center' && fontSizePt >= 16,
        isBlank: false,
      });

      prevY1Pt = y1Pt;
      prevHeightPt = hPt;
    }

    return {
      lines,
      plainText: linesToEditableText(lines),
      confidence,
    };
  }

  // ==================== Pure OOXML .docx Generator (using JSZip) ====================
  async function buildDocxBlob(pagesData, options) {
    const { fontFamily = '標楷體', insertPageBreak = true } = options || {};
    const zip = new window.JSZip();

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

    const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    const safeFont = escapeXml(fontFamily);
    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="${safeFont}" w:hAnsi="${safeFont}" w:eastAsia="${safeFont}" w:cs="${safeFont}"/>
        <w:sz w:val="28"/>
        <w:szCs w:val="28"/>
        <w:lang w:val="en-US" w:eastAsia="zh-TW"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:after="100" w:line="320" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>
</w:styles>`;

    const bodyParagraphs = [];

    pagesData.forEach((pageObj, pIdx) => {
      // If user edited text manually, map edited lines back while retaining original line styles where line indices match
      const editedLines = (pageObj.editedText || '').split(/\r?\n/);
      const origLines = pageObj.lines || [];

      editedLines.forEach((lineText, lIdx) => {
        const meta = !pageObj.edited && origLines[lIdx]
          ? origLines[lIdx]
          : (origLines[lIdx] && origLines[lIdx].isBlank === (lineText.trim() === '')
              ? origLines[lIdx]
              : { align: 'left', indentTwips: 0, fontSizePt: 14, bold: false });

        const pPrParts = [];
        if (meta.align && meta.align !== 'left') {
          pPrParts.push(`<w:jc w:val="${meta.align}"/>`);
        }
        if (meta.indentTwips && meta.indentTwips > 0) {
          pPrParts.push(`<w:ind w:left="${meta.indentTwips}"/>`);
        }

        const szHalfPts = Math.max(18, Math.min(56, Math.round((meta.fontSizePt || 14) * 2)));
        const rPr = `<w:rPr><w:rFonts w:ascii="${safeFont}" w:hAnsi="${safeFont}" w:eastAsia="${safeFont}" w:cs="${safeFont}"/>${meta.bold ? '<w:b/>' : ''}<w:sz w:val="${szHalfPts}"/><w:szCs w:val="${szHalfPts}"/></w:rPr>`;

        const pPrXml = pPrParts.length ? `<w:pPr>${pPrParts.join('')}</w:pPr>` : '';
        if (lineText.length === 0) {
          bodyParagraphs.push(`<w:p>${pPrXml}</w:p>`);
        } else {
          bodyParagraphs.push(
            `<w:p>${pPrXml}<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(lineText)}</w:t></w:r></w:p>`
          );
        }
      });

      if (insertPageBreak && pIdx < pagesData.length - 1) {
        bodyParagraphs.push(`<w:p><w:r><w:br w:type="page"/></w:r></w:p>`);
      }
    });

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyParagraphs.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="851" w:footer="992" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

    zip.file('[Content_Types].xml', contentTypesXml);
    zip.file('_rels/.rels', rootRelsXml);
    zip.file('word/_rels/document.xml.rels', docRelsXml);
    zip.file('word/styles.xml', stylesXml);
    zip.file('word/document.xml', documentXml);

    return zip.generateAsync({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
  }

  // ==================== UI Controller ====================
  function initOcrModule(shared) {
    const els = {
      emptyZone: $('ocrEmptyZone'),
      fileInput: $('ocrFileInput'),
      workspace: $('ocrWorkspace'),
      fileName: $('ocrFileName'),
      fileMeta: $('ocrFileMeta'),
      replaceBtn: $('ocrReplaceBtn'),
      clearBtn: $('ocrClearBtn'),
      engineMode: $('ocrEngineMode'),
      langSelect: $('ocrLangSelect'),
      fontSelect: $('ocrFontSelect'),
      pageRangeInput: $('ocrPageRangeInput'),
      insertPageBreak: $('ocrInsertPageBreak'),
      fileProtocolNotice: $('ocrFileProtocolNotice'),
      startBtn: $('ocrStartBtn'),
      cancelBtn: $('ocrCancelBtn'),
      progressWrap: $('ocrProgressWrap'),
      progressBar: $('ocrProgressBar'),
      progressLabel: $('ocrProgressLabel'),
      resultsContainer: $('ocrResultsContainer'),
      actionStats: $('ocrActionStats'),
      outputName: $('ocrOutputName'),
      downloadTxtBtn: $('ocrDownloadTxtBtn'),
      downloadDocxBtn: $('ocrDownloadDocxBtn'),
    };

    if (!els.emptyZone) return;

    if (window.location.protocol === 'file:' && els.fileProtocolNotice) {
      els.fileProtocolNotice.classList.remove('hidden');
    }

    // Click / keyboard dropzone
    els.emptyZone.addEventListener('click', () => els.fileInput.click());
    els.emptyZone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        els.fileInput.click();
      }
    });
    els.replaceBtn.addEventListener('click', () => els.fileInput.click());

    els.fileInput.addEventListener('change', async (e) => {
      const file = (e.target.files || [])[0];
      e.target.value = '';
      if (file) await handleLoadOcrFile(file);
    });

    els.clearBtn.addEventListener('click', () => {
      if (OCR_STATE.isRunning) {
        OCR_STATE.cancelRequested = true;
      }
      OCR_STATE.file = null;
      OCR_STATE.pages = [];
      renderOcrUI();
    });

    async function handleLoadOcrFile(file) {
      try {
        const loaded = await shared.loadPdfFile(file);
        OCR_STATE.file = loaded;
        OCR_STATE.pages = [];
        els.outputName.value = shared.stripPdfExt(loaded.name);
        els.pageRangeInput.value = '';
        els.progressWrap.classList.add('hidden');
        renderOcrUI();
        shared.showToast(`已載入「${loaded.name}」（共 ${loaded.pageCount} 頁），可開始辨識轉換`, 'success');
      } catch (err) {
        shared.showToast(err.message || '載入 PDF 失敗', 'error');
      }
    }

    function setProgress(percent, text) {
      els.progressWrap.classList.remove('hidden');
      els.progressBar.style.width = `${Math.max(0, Math.min(100, percent))}%`;
      els.progressLabel.textContent = text;
    }

    function updateOcrActionBar() {
      const hasResult = OCR_STATE.pages.length > 0;
      els.downloadDocxBtn.disabled = !hasResult || OCR_STATE.isRunning;
      els.downloadTxtBtn.disabled = !hasResult || OCR_STATE.isRunning;

      if (!OCR_STATE.file) {
        els.actionStats.textContent = '請先載入 PDF 檔案';
      } else if (OCR_STATE.isRunning) {
        els.actionStats.textContent = '正在辨識處理中，請稍候…';
      } else if (!hasResult) {
        els.actionStats.textContent = `已載入 ${OCR_STATE.file.pageCount} 頁，請點擊「開始辨識轉換」`;
      } else {
        const textCount = OCR_STATE.pages.filter((p) => p.method === 'text').length;
        const ocrCount = OCR_STATE.pages.filter((p) => p.method === 'ocr').length;
        const detail = [];
        if (textCount) detail.push(`文字層直轉 ${textCount} 頁`);
        if (ocrCount) detail.push(`OCR 辨識 ${ocrCount} 頁`);
        els.actionStats.textContent = `已完成 ${OCR_STATE.pages.length} 頁（${detail.join('、')}），可直接修改文字後下載 Word`;
      }
    }

    function renderOcrUI() {
      const hasFile = Boolean(OCR_STATE.file);
      els.emptyZone.classList.toggle('hidden', hasFile);
      els.workspace.classList.toggle('hidden', !hasFile);
      if (!hasFile) return;

      els.fileName.textContent = OCR_STATE.file.name;
      els.fileMeta.textContent = `共 ${OCR_STATE.file.pageCount} 頁・${shared.formatBytes(OCR_STATE.file.size)}`;
      els.startBtn.disabled = OCR_STATE.isRunning;
      els.cancelBtn.classList.toggle('hidden', !OCR_STATE.isRunning);

      renderOcrResultCards();
      updateOcrActionBar();
    }

    function renderOcrResultCards() {
      els.resultsContainer.innerHTML = '';
      if (!OCR_STATE.file || OCR_STATE.pages.length === 0) return;

      OCR_STATE.pages.forEach((pObj, idx) => {
        const card = document.createElement('div');
        card.className = 'ocr-page-card';

        const badgeClass = pObj.method === 'ocr' ? 'badge-ocr' : 'badge-text';
        const badgeText =
          pObj.method === 'ocr'
            ? `OCR 辨識${pObj.confidence !== null ? `・信心度 ${pObj.confidence}%` : ''}`
            : 'PDF 文字層直轉（高精準）';

        card.innerHTML = `
          <div class="ocr-page-left">
            <div class="ocr-page-thumb" title="點擊放大預覽原頁">
              <canvas></canvas>
            </div>
            <div class="ocr-page-left-footer">
              <span class="page-label">第 ${pObj.pageIndex + 1} 頁</span>
              <button type="button" class="btn btn-ghost btn-sm re-ocr-btn" title="對此頁強制執行 OCR 影像辨識">重新 OCR</button>
            </div>
          </div>
          <div class="ocr-page-right">
            <div class="ocr-page-right-header">
              <span class="ocr-method-badge ${badgeClass}">${badgeText}</span>
              <div class="ocr-card-actions">
                <button type="button" class="btn btn-ghost btn-sm copy-page-btn">複製文字</button>
              </div>
            </div>
            <textarea class="ocr-editor" rows="12" spellcheck="false" placeholder="（此頁未偵測到文字）"></textarea>
          </div>
        `;

        const canvas = card.querySelector('canvas');
        shared.renderPdfPageToCanvas(OCR_STATE.file.pdfJsDoc, pObj.pageIndex, canvas, 240);

        card.querySelector('.ocr-page-thumb').addEventListener('click', () => {
          const list = OCR_STATE.pages.map((item) => ({
            pdfJsDoc: OCR_STATE.file.pdfJsDoc,
            pageIndex: item.pageIndex,
            rotation: 0,
            title: `${OCR_STATE.file.name} — 第 ${item.pageIndex + 1} 頁`,
          }));
          shared.openPreviewModal(list, idx);
        });

        const textarea = card.querySelector('.ocr-editor');
        textarea.value = pObj.editedText;
        textarea.addEventListener('input', (e) => {
          pObj.editedText = e.target.value;
          pObj.edited = true;
        });

        card.querySelector('.copy-page-btn').addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(pObj.editedText);
            shared.showToast(`已複製第 ${pObj.pageIndex + 1} 頁文字`, 'success');
          } catch {
            textarea.select();
            document.execCommand('copy');
            shared.showToast(`已複製第 ${pObj.pageIndex + 1} 頁文字`, 'success');
          }
        });

        card.querySelector('.re-ocr-btn').addEventListener('click', async () => {
          if (OCR_STATE.isRunning) return;
          await runSinglePageOcr(idx);
        });

        els.resultsContainer.appendChild(card);
      });
    }

    async function runSinglePageOcr(resultIdx) {
      const pObj = OCR_STATE.pages[resultIdx];
      if (!pObj || !OCR_STATE.file) return;

      OCR_STATE.isRunning = true;
      OCR_STATE.cancelRequested = false;
      els.startBtn.disabled = true;
      els.cancelBtn.classList.remove('hidden');
      updateOcrActionBar();

      try {
        const lang = els.langSelect.value;
        setProgress(10, `正在對第 ${pObj.pageIndex + 1} 頁執行 OCR 影像辨識…`);
        const res = await recognizePageWithOcr(OCR_STATE.file.pdfJsDoc, pObj.pageIndex, lang, (m) => {
          if (m && m.status) {
            const pct = typeof m.progress === 'number' ? Math.round(m.progress * 100) : 0;
            const statusLabel = translateTesseractStatus(m.status);
            setProgress(Math.max(10, pct), `第 ${pObj.pageIndex + 1} 頁：${statusLabel} (${pct}%)`);
          }
        });
        pObj.method = 'ocr';
        pObj.confidence = res.confidence;
        pObj.lines = res.lines;
        pObj.editedText = res.plainText;
        pObj.edited = false;
        setProgress(100, `第 ${pObj.pageIndex + 1} 頁 OCR 辨識完成！`);
        shared.showToast(`第 ${pObj.pageIndex + 1} 頁已重新 OCR 辨識完成`, 'success');
      } catch (err) {
        console.error(err);
        shared.showToast(err.message || 'OCR 辨識失敗', 'error');
      } finally {
        OCR_STATE.isRunning = false;
        renderOcrUI();
      }
    }

    function translateTesseractStatus(status) {
      if (/loading tesseract core/i.test(status)) return '載入 OCR 核心引擎';
      if (/initializing tesseract/i.test(status)) return '初始化 OCR 引擎';
      if (/loading language/i.test(status)) return '載入語言辨識模型';
      if (/initializing api/i.test(status)) return '準備文字辨識';
      if (/recognizing text/i.test(status)) return '辨識頁面文字中';
      return status;
    }

    els.cancelBtn.addEventListener('click', () => {
      OCR_STATE.cancelRequested = true;
      els.progressLabel.textContent = '正在中止辨識…';
    });

    els.startBtn.addEventListener('click', async () => {
      if (!OCR_STATE.file || OCR_STATE.isRunning) return;

      let targetIndices;
      try {
        targetIndices = shared.parsePageRangeList(els.pageRangeInput.value, OCR_STATE.file.pageCount);
      } catch (err) {
        shared.showToast(err.message || '頁碼範圍格式錯誤', 'error');
        return;
      }

      if (targetIndices.length === 0) {
        shared.showToast('請指定至少 1 頁進行轉換', 'error');
        return;
      }

      OCR_STATE.isRunning = true;
      OCR_STATE.cancelRequested = false;
      OCR_STATE.pages = [];
      renderOcrUI();

      const engineMode = els.engineMode.value; // 'smart' | 'force-ocr'
      const lang = els.langSelect.value;
      const total = targetIndices.length;

      try {
        for (let i = 0; i < total; i++) {
          if (OCR_STATE.cancelRequested) {
            shared.showToast('已中止辨識，保留已完成的頁面', 'info');
            break;
          }

          const pageIdx = targetIndices[i];
          const basePct = (i / total) * 100;
          const stepSpan = 100 / total;
          setProgress(basePct + 2, `處理第 ${i + 1} / ${total} 頁（原第 ${pageIdx + 1} 頁）…`);

          let entry = null;

          if (engineMode === 'smart') {
            const textRes = await extractStructuredTextFromPage(OCR_STATE.file.pdfJsDoc, pageIdx);
            if (textRes.hasText) {
              entry = {
                pageIndex: pageIdx,
                method: 'text',
                confidence: null,
                lines: textRes.lines,
                editedText: textRes.plainText,
                edited: false,
              };
            }
          }

          if (!entry) {
            const ocrRes = await recognizePageWithOcr(OCR_STATE.file.pdfJsDoc, pageIdx, lang, (m) => {
              if (m && m.status) {
                const subPct = typeof m.progress === 'number' ? m.progress : 0;
                const label = translateTesseractStatus(m.status);
                setProgress(
                  basePct + subPct * stepSpan,
                  `第 ${i + 1} / ${total} 頁（OCR）：${label} ${Math.round(subPct * 100)}%`
                );
              }
            });
            entry = {
              pageIndex: pageIdx,
              method: 'ocr',
              confidence: ocrRes.confidence,
              lines: ocrRes.lines,
              editedText: ocrRes.plainText,
              edited: false,
            };
          }

          OCR_STATE.pages.push(entry);
          renderOcrResultCards();
          updateOcrActionBar();
        }

        if (!OCR_STATE.cancelRequested) {
          setProgress(100, `全部完成！共轉換 ${OCR_STATE.pages.length} 頁，請檢視內容或直接下載 Word (.docx)`);
          shared.showToast(`轉換完成（共 ${OCR_STATE.pages.length} 頁），可立即下載 Word 檔！`, 'success');
        }
      } catch (err) {
        console.error(err);
        shared.showToast(err.message || '轉換過程發生錯誤', 'error');
      } finally {
        OCR_STATE.isRunning = false;
        renderOcrUI();
      }
    });

    els.downloadDocxBtn.addEventListener('click', async () => {
      if (OCR_STATE.pages.length === 0) return;
      try {
        els.downloadDocxBtn.disabled = true;
        const blob = await buildDocxBlob(OCR_STATE.pages, {
          fontFamily: els.fontSelect.value || '標楷體',
          insertPageBreak: els.insertPageBreak.checked,
        });
        const filename = `${shared.sanitizeFilename(els.outputName.value, '轉換文件')}.docx`;
        shared.triggerDownload(blob, filename);
        shared.showToast(`已產生並下載 Word 檔：${filename}`, 'success');
      } catch (err) {
        console.error(err);
        shared.showToast('產生 Word 檔失敗：' + (err.message || err), 'error');
      } finally {
        updateOcrActionBar();
      }
    });

    els.downloadTxtBtn.addEventListener('click', () => {
      if (OCR_STATE.pages.length === 0) return;
      const content = OCR_STATE.pages
        .map((p, idx) =>
          OCR_STATE.pages.length > 1
            ? `=== 第 ${p.pageIndex + 1} 頁 ===\n${p.editedText}`
            : p.editedText
        )
        .join('\n\n');
      const blob = new Blob(['\uFEFF' + content], { type: 'text/plain;charset=utf-8' });
      const filename = `${shared.sanitizeFilename(els.outputName.value, '轉換文件')}.txt`;
      shared.triggerDownload(blob, filename);
      shared.showToast(`已下載純文字檔：${filename}`, 'success');
    });

    // Expose handler for global drag-and-drop
    window.PdfOcrModule = {
      handleDropFile: handleLoadOcrFile,
    };
  }

  window.initPdfOcrModule = initOcrModule;
})();
