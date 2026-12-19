// Tainan Edu Bulletin Assistant - Dual-Mode Frontend Logic (Local / Vercel Cloud & GitHub Pages)

let isServerMode = false;
let isCloudBackend = false;
let currentConfig = {};
let lastOcrResult = null;
let currentScreenshotPath = null;
let currentImageBase64 = null;
let customApiBase = localStorage.getItem("custom_backend_url") || "";

// DOM Elements
const runtimeModeBadge = document.getElementById("runtimeModeBadge");
const envNoticeBanner = document.getElementById("envNoticeBanner");
const envLabel = document.getElementById("envLabel");
const envDetails = document.getElementById("envDetails");
const loginBadge = document.getElementById("loginBadge");
const cloudFolderBar = document.getElementById("cloudFolderBar");
const cloudFolderStatusText = document.getElementById("cloudFolderStatusText");
const btnPickCloudFolder = document.getElementById("btnPickCloudFolder");
const btnReauthCloudFolder = document.getElementById("btnReauthCloudFolder");
const btnClearCloudFolder = document.getElementById("btnClearCloudFolder");

const dropZone = document.getElementById("dropZone");
const fileInput = document.getElementById("fileInput");
const uploadPrompt = document.getElementById("uploadPrompt");
const previewContainer = document.getElementById("previewContainer");
const imagePreview = document.getElementById("imagePreview");
const imageFileInfo = document.getElementById("imageFileInfo");
const btnChangeImage = document.getElementById("btnChangeImage");
const ocrLoading = document.getElementById("ocrLoading");
const ocrStatusText = document.getElementById("ocrStatusText");

const step2Card = document.getElementById("step2Card");
const inputBulletinId = document.getElementById("inputBulletinId");
const ocrTitleDisplay = document.getElementById("ocrTitleDisplay");
const ocrOfficeDisplay = document.getElementById("ocrOfficeDisplay");
const ocrDateDisplay = document.getElementById("ocrDateDisplay");
const ocrDocNoDisplay = document.getElementById("ocrDocNoDisplay");
const ocrSignDisplay = document.getElementById("ocrSignDisplay");
const ocrAttachmentStatus = document.getElementById("ocrAttachmentStatus");
const autoDownloadBadge = document.getElementById("autoDownloadBadge");
const btnOpenOfficial = document.getElementById("btnOpenOfficial");
const btnFetchAndDownload = document.getElementById("btnFetchAndDownload");
const btnDownloadText = document.getElementById("btnDownloadText");

const downloadProgress = document.getElementById("downloadProgress");
const progressStatusText = document.getElementById("progressStatusText");
const progressBar = document.getElementById("progressBar");

const resultCard = document.getElementById("resultCard");
const resultTitleHeader = document.getElementById("resultTitleHeader");
const resultBulletinBadge = document.getElementById("resultBulletinBadge");
const folderPathBlock = document.getElementById("folderPathBlock");
const resultFolderPath = document.getElementById("resultFolderPath");
const btnOpenFolder = document.getElementById("btnOpenFolder");
const fileCountBadge = document.getElementById("fileCountBadge");
const downloadedFilesList = document.getElementById("downloadedFilesList");
const internalNoticeAlert = document.getElementById("internalNoticeAlert");
const btnDownloadZip = document.getElementById("btnDownloadZip");
const btnResetAll = document.getElementById("btnResetAll");

// Inline Login Elements
const inlineLoginBox = document.getElementById("inlineLoginBox");
const inlinePasswordInput = document.getElementById("inlinePasswordInput");
const btnInlineLogin = document.getElementById("btnInlineLogin");
const inlineLoginStatusMsg = document.getElementById("inlineLoginStatusMsg");
const alertPasswordInput = document.getElementById("alertPasswordInput");
const btnAlertLogin = document.getElementById("btnAlertLogin");
const alertLoginStatusMsg = document.getElementById("alertLoginStatusMsg");
const btnBannerLogin = document.getElementById("btnBannerLogin");

// Settings Modal Elements
const settingsModal = document.getElementById("settingsModal");
const btnSettings = document.getElementById("btnSettings");
const btnCloseSettings = document.getElementById("btnCloseSettings");
const btnCancelSettings = document.getElementById("btnCancelSettings");
const btnSaveSettings = document.getElementById("btnSaveSettings");
const cfgBackendUrl = document.getElementById("cfgBackendUrl");
const localConfigSection = document.getElementById("localConfigSection");
const cfgOutputDir = document.getElementById("cfgOutputDir");
const cfgAutoOpen = document.getElementById("cfgAutoOpen");
const cfgAutoDownload = document.getElementById("cfgAutoDownload");
const cfgUsername = document.getElementById("cfgUsername");
const cfgPassword = document.getElementById("cfgPassword");
const cfgCookie = document.getElementById("cfgCookie");

// New Auth & Toggle Elements
const modalAuthStatusBox = document.getElementById("modalAuthStatusBox");
const modalAuthDot = document.getElementById("modalAuthDot");
const modalAuthText = document.getElementById("modalAuthText");
const modalAuthSub = document.getElementById("modalAuthSub");

const btnToggleCfgPwd = document.getElementById("btnToggleCfgPwd");
const btnToggleInlinePwd = document.getElementById("btnToggleInlinePwd");
const btnToggleAlertPwd = document.getElementById("btnToggleAlertPwd");

const btnDirectLogin = document.getElementById("btnDirectLogin");
const directLoginSpinner = document.getElementById("directLoginSpinner");
const directLoginBtnText = document.getElementById("directLoginBtnText");
const modalLoginMsg = document.getElementById("modalLoginMsg");

const copyCodeSnippet = document.getElementById("copyCodeSnippet");
const btnApplyCookie = document.getElementById("btnApplyCookie");
const modalCookieMsg = document.getElementById("modalCookieMsg");

// History Modal Elements
const historyModal = document.getElementById("historyModal");
const btnHistory = document.getElementById("btnHistory");
const btnCloseHistory = document.getElementById("btnCloseHistory");
const historyList = document.getElementById("historyList");

// Batch Dashboard Elements
const batchDashboard = document.getElementById("batchDashboard");
const batchBadgeTotal = document.getElementById("batchBadgeTotal");
const batchBadgeSuccess = document.getElementById("batchBadgeSuccess");
const batchBadgeRestricted = document.getElementById("batchBadgeRestricted");
const batchBadgeError = document.getElementById("batchBadgeError");
const batchProgressStatus = document.getElementById("batchProgressStatus");
const batchProgressPercent = document.getElementById("batchProgressPercent");
const batchProgressBar = document.getElementById("batchProgressBar");
const batchListCount = document.getElementById("batchListCount");
const batchItemsList = document.getElementById("batchItemsList");
const btnResetBatch = document.getElementById("btnResetBatch");
const btnOpenRootFolder = document.getElementById("btnOpenRootFolder");
const btnDownloadBatchZip = document.getElementById("btnDownloadBatchZip");

// --- Initialization ---
document.addEventListener("DOMContentLoaded", () => {
    detectEnvironment();
    setupEventListeners();
    initCloudLocalFolderPicker();
});

function getApiUrl(endpoint) {
    if (customApiBase) {
        return customApiBase.replace(/\/+$/, "") + endpoint;
    }
    if (window.location.protocol === 'file:') {
        return 'http://localhost:8088' + endpoint;
    }
    return endpoint;
}

function detectEnvironment() {
    const testUrl = getApiUrl("/api/config");
    fetch(testUrl, { method: "GET" })
        .then(res => {
            if (!res.ok) throw new Error("Not ok");
            return res.json();
        })
        .then(cfg => {
            isServerMode = true;
            isCloudBackend = (cfg.mode === "cloud");
            currentConfig = cfg;

            if (localStorage.getItem("auto_download") !== null) {
                currentConfig.auto_download = (localStorage.getItem("auto_download") === "1");
            } else if (cfg.auto_download === undefined) {
                currentConfig.auto_download = true;
            }

            if (isCloudBackend) {
                runtimeModeBadge.textContent = "雲端全功能模式 (Vercel)";
                runtimeModeBadge.className = "px-2 py-0.5 text-[10px] font-bold rounded-full bg-blue-100 text-blue-800";
                envDetails.textContent = "已連線雲端伺服器 • 支援在線自動下載官方附檔並歸檔";
                folderPathBlock.classList.add("hidden");
                localConfigSection.classList.add("hidden");
                btnDownloadText.textContent = "雲端抓取附件並歸檔";
                loginBadge.textContent = "雲端服務在線";
                loginBadge.className = "inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-blue-100 text-blue-800";
                updateCloudFolderBarUI();
            } else {
                const isFileProto = (window.location.protocol === 'file:');
                runtimeModeBadge.textContent = isFileProto ? "本機伺服器已連線 (file:// 檢視)" : "本機原生模式";
                runtimeModeBadge.className = "px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-100 text-emerald-800";
                envDetails.textContent = `本機伺服器連線正常 • 歸檔目錄：${cfg.output_dir || "預設"}`;
                folderPathBlock.classList.remove("hidden");
                localConfigSection.classList.remove("hidden");
                btnDownloadText.textContent = "下載公告並建立資料夾";

                // Verify actual authentication status against education bureau
                fetch(getApiUrl("/api/check-auth"))
                    .then(r => r.json())
                    .then(auth => updateAuthUI(auth))
                    .catch(() => updateAuthUI({ authenticated: false }));
            }
        })
        .catch(() => {
            // Pure Static / GitHub Pages Mode or Local Server Not Running
            isServerMode = false;
            isCloudBackend = false;

            if (localStorage.getItem("auto_download") !== null) {
                currentConfig.auto_download = (localStorage.getItem("auto_download") === "1");
            } else {
                currentConfig.auto_download = true;
            }

            const isFileProto = (window.location.protocol === 'file:');
            if (isFileProto) {
                runtimeModeBadge.textContent = "本機離線 (尚未啟動伺服器)";
                runtimeModeBadge.className = "px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-100 text-amber-800 animate-pulse";
                envDetails.innerHTML = `<span class="text-amber-800 font-semibold">⚠️ 尚未連線到後端伺服器：</span> 若需自動下載附檔並建立資料夾，請雙擊桌面【<b>臺南市教育公告助手</b>】或【<b>啟動公告下載器.bat</b>】，或在瀏覽器開啟 <a href="http://localhost:8088" class="underline text-blue-600 font-bold" target="_blank">http://localhost:8088</a>！`;
            } else {
                runtimeModeBadge.textContent = "GitHub Pages 純前端模式";
                runtimeModeBadge.className = "px-2 py-0.5 text-[10px] font-bold rounded-full bg-indigo-100 text-indigo-800";
                envDetails.textContent = "純前端靜態環境 • 支援手機/筆電移動 OCR 辨識 • 附檔請配合官方連結或雲端部署";
            }
            folderPathBlock.classList.add("hidden");
            localConfigSection.classList.add("hidden");
            btnDownloadText.textContent = "打包下載簽收摘要包 (ZIP)";
            loginBadge.textContent = isFileProto ? "本機離線" : "純前端免安裝";
            loginBadge.className = "inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-amber-100 text-amber-700";
            updateCloudFolderBarUI();
        });
}

// ==================== Cloud Direct Local Folder Writer (File System Access API) ====================
const FS_DB_NAME = "tainan_bulletin_fs_db_v1";
const FS_STORE_NAME = "handles";
const FS_HANDLE_KEY = "archive_dir_handle";

let cloudDirHandle = null;
let cloudDirPermission = "none"; // 'none' | 'prompt' | 'granted'
let lastSavedSubDirHandle = null;
let lastSavedBulletinId = null;

function isFileSystemAccessSupported() {
    return typeof window !== "undefined" && typeof window.showDirectoryPicker === "function";
}

function openFsDb() {
    return new Promise((resolve, reject) => {
        if (!("indexedDB" in window)) {
            reject(new Error("IndexedDB unavailable"));
            return;
        }
        const req = indexedDB.open(FS_DB_NAME, 1);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(FS_STORE_NAME)) {
                db.createObjectStore(FS_STORE_NAME);
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function saveDirHandleToDb(handle) {
    try {
        const db = await openFsDb();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(FS_STORE_NAME, "readwrite");
            tx.objectStore(FS_STORE_NAME).put(handle, FS_HANDLE_KEY);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    } catch (e) {
        console.warn("Save dir handle to IndexedDB skipped:", e);
    }
}

async function loadDirHandleFromDb() {
    try {
        const db = await openFsDb();
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(FS_STORE_NAME, "readonly");
            const req = tx.objectStore(FS_STORE_NAME).get(FS_HANDLE_KEY);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => reject(req.error);
        });
    } catch {
        return null;
    }
}

async function clearDirHandleFromDb() {
    try {
        const db = await openFsDb();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(FS_STORE_NAME, "readwrite");
            tx.objectStore(FS_STORE_NAME).delete(FS_HANDLE_KEY);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    } catch {
        // ignore
    }
}

function sanitizeFsSegment(name, fallback = "未命名") {
    const cleaned = String(name || "")
        .replace(/[\\/*?:"<>|\u0000-\u001F]/g, "_")
        .replace(/[. ]+$/g, "")
        .trim();
    return cleaned || fallback;
}

async function queryCloudDirPermission(handle) {
    if (!handle || typeof handle.queryPermission !== "function") return "none";
    try {
        const permState = await handle.queryPermission({ mode: "readwrite" });
        return permState === "granted" ? "granted" : "prompt";
    } catch {
        return "prompt";
    }
}

function updateCloudFolderBarUI() {
    if (!cloudFolderBar) return;
    const shouldShow = isFileSystemAccessSupported() && (isCloudBackend || !isServerMode);
    if (!shouldShow) {
        cloudFolderBar.classList.add("hidden");
        return;
    }
    cloudFolderBar.classList.remove("hidden");

    if (!cloudDirHandle) {
        cloudFolderStatusText.innerHTML = `尚未指定（目前下載為 ZIP；指定後將<strong>自動建子資料夾並直接寫入全部附檔</strong>）`;
        btnPickCloudFolder.textContent = "選擇本機資料夾";
        btnReauthCloudFolder.classList.add("hidden");
        btnClearCloudFolder.classList.add("hidden");
        return;
    }

    const dirName = cloudDirHandle.name || "已選資料夾";
    btnClearCloudFolder.classList.remove("hidden");
    btnPickCloudFolder.textContent = "更換資料夾";

    if (cloudDirPermission === "granted") {
        cloudFolderStatusText.innerHTML = `<span class="inline-flex items-center px-2 py-0.5 rounded bg-emerald-200/80 text-emerald-950 font-bold mr-1">${dirName}</span>下載時自動建立 <code class="text-[11px] bg-white/80 px-1 rounded">[編號] 標題</code> 子資料夾直接寫入（免解壓）`;
        btnReauthCloudFolder.classList.add("hidden");
    } else {
        cloudFolderStatusText.innerHTML = `已記憶資料夾 <span class="inline-flex items-center px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold mx-1">${dirName}</span>（重新開啟瀏覽器需點右側按鈕授權寫入）`;
        btnReauthCloudFolder.classList.remove("hidden");
    }
}

async function initCloudLocalFolderPicker() {
    if (!isFileSystemAccessSupported()) return;

    if (btnPickCloudFolder) {
        btnPickCloudFolder.addEventListener("click", async () => {
            try {
                const handle = await window.showDirectoryPicker({
                    id: "tainan_bulletin_archive",
                    mode: "readwrite"
                });
                cloudDirHandle = handle;
                cloudDirPermission = await queryCloudDirPermission(handle);
                if (cloudDirPermission !== "granted" && typeof handle.requestPermission === "function") {
                    const req = await handle.requestPermission({ mode: "readwrite" });
                    cloudDirPermission = req === "granted" ? "granted" : "prompt";
                }
                await saveDirHandleToDb(handle);
                updateCloudFolderBarUI();
            } catch (err) {
                if (err && err.name === "AbortError") return;
                alert("無法選取本機資料夾：" + (err && err.message ? err.message : err) + "\n（若在 iframe 中受限，可點右上角「新分頁開啟」後再選取）");
            }
        });
    }

    if (btnReauthCloudFolder) {
        btnReauthCloudFolder.addEventListener("click", async () => {
            if (!cloudDirHandle) return;
            try {
                const res = await cloudDirHandle.requestPermission({ mode: "readwrite" });
                cloudDirPermission = res === "granted" ? "granted" : "prompt";
                updateCloudFolderBarUI();
            } catch (err) {
                if (err && err.name !== "AbortError") {
                    alert("資料夾授權失敗，請改點「更換資料夾」重新選取。");
                }
            }
        });
    }

    if (btnClearCloudFolder) {
        btnClearCloudFolder.addEventListener("click", async () => {
            cloudDirHandle = null;
            cloudDirPermission = "none";
            lastSavedSubDirHandle = null;
            await clearDirHandleFromDb();
            updateCloudFolderBarUI();
        });
    }

    const saved = await loadDirHandleFromDb();
    if (saved) {
        cloudDirHandle = saved;
        cloudDirPermission = await queryCloudDirPermission(saved);
    }
    updateCloudFolderBarUI();
}

function base64ToUint8Array(b64) {
    const byteCharacters = atob(b64);
    const byteArray = new Uint8Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
        byteArray[i] = byteCharacters.charCodeAt(i);
    }
    return byteArray;
}

async function saveZipBlobToLocalDirectory(zipBlob, folderName, bulletinId) {
    if (!cloudDirHandle || typeof JSZip === "undefined") {
        return { savedToFolder: false };
    }

    cloudDirPermission = await queryCloudDirPermission(cloudDirHandle);
    if (cloudDirPermission !== "granted") {
        try {
            const req = await cloudDirHandle.requestPermission({ mode: "readwrite" });
            cloudDirPermission = req === "granted" ? "granted" : "prompt";
        } catch {
            cloudDirPermission = "prompt";
        }
        updateCloudFolderBarUI();
        if (cloudDirPermission !== "granted") {
            return { savedToFolder: false, needsReauth: true };
        }
    }

    const safeSubName = sanitizeFsSegment(folderName, `[${bulletinId}]_公告歸檔`).slice(0, 80);
    const subDir = await cloudDirHandle.getDirectoryHandle(safeSubName, { create: true });

    const zip = await JSZip.loadAsync(zipBlob);
    const entries = Object.values(zip.files).filter(f => !f.dir);

    let commonPrefix = "";
    if (entries.length > 0) {
        const firstSlash = entries[0].name.indexOf("/");
        if (firstSlash > 0) {
            const candidate = entries[0].name.slice(0, firstSlash + 1);
            if (entries.every(e => e.name.startsWith(candidate))) {
                commonPrefix = candidate;
            }
        }
    }

    let writtenCount = 0;
    for (const entry of entries) {
        const relPath = commonPrefix ? entry.name.slice(commonPrefix.length) : entry.name;
        const parts = relPath.split("/").filter(Boolean).map(p => sanitizeFsSegment(p, "file"));
        if (parts.length === 0) continue;

        let targetDir = subDir;
        for (let i = 0; i < parts.length - 1; i++) {
            targetDir = await targetDir.getDirectoryHandle(parts[i], { create: true });
        }
        const fileName = parts[parts.length - 1];
        const fileData = await entry.async("uint8array");
        const fh = await targetDir.getFileHandle(fileName, { create: true });
        const writable = await fh.createWritable();
        await writable.write(fileData);
        await writable.close();
        writtenCount++;
    }

    lastSavedSubDirHandle = subDir;
    lastSavedBulletinId = String(bulletinId || "");

    return {
        savedToFolder: true,
        rootName: cloudDirHandle.name || "已選資料夾",
        subFolderName: safeSubName,
        displayPath: `${cloudDirHandle.name || "已選資料夾"}\\${safeSubName}`,
        writtenCount
    };
}

function updateAuthUI(auth) {
    if (auth && auth.authenticated) {
        const u = auth.user || "西港成功國小 謝佩純 老師";
        loginBadge.textContent = `🟢 已登入: ${u}`;
        loginBadge.className = "inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300 cursor-pointer shadow-sm hover:bg-emerald-200 transition-colors";
        loginBadge.title = "點擊檢視教網認證設定";

        if (modalAuthStatusBox) {
            modalAuthDot.className = "w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse";
            modalAuthText.textContent = `已連線教網身分：${u}`;
            modalAuthText.className = "font-bold text-emerald-800";
            modalAuthSub.textContent = "內部限制附檔已解鎖可正常下載";
            modalAuthStatusBox.className = "p-3 rounded-xl border flex items-center justify-between text-xs bg-emerald-50 border-emerald-300 transition-all";
        }
    } else {
        loginBadge.textContent = "🟡 未登入教網 (點此登入)";
        loginBadge.className = "inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-300 cursor-pointer shadow-sm hover:bg-amber-200 transition-colors";
        loginBadge.title = "點擊登入教網以解鎖內部限制公告附檔";

        if (modalAuthStatusBox) {
            modalAuthDot.className = "w-2.5 h-2.5 rounded-full bg-amber-500";
            modalAuthText.textContent = "尚未登入教網（下載內部限制公告時需先認證）";
            modalAuthText.className = "font-semibold text-amber-800";
            modalAuthSub.textContent = "請由下方登入或貼上 Cookie";
            modalAuthStatusBox.className = "p-3 rounded-xl border flex items-center justify-between text-xs bg-amber-50 border-amber-200 transition-all";
        }
    }
}

// --- Event Listeners ---
function handleIncomingFiles(fileList) {
    if (!fileList || fileList.length === 0) return;
    const imageFiles = Array.from(fileList).filter(f => (f.type && f.type.startsWith("image/")) || /\.(jpe?g|png|webp|bmp|gif)$/i.test(f.name || ""));
    if (imageFiles.length === 0) {
        alert("請選擇或拖曳圖檔（JPG、PNG、WEBP 等截圖）！");
        return;
    }

    if (imageFiles.length === 1 && !isBatchRunning) {
        if (batchDashboard) batchDashboard.classList.add("hidden");
        handleImageFile(imageFiles[0]);
    } else {
        startBatchProcess(imageFiles);
    }
}

// --- Event Listeners ---
function setupEventListeners() {
    dropZone.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", (e) => {
        if (e.target.files && e.target.files.length > 0) {
            handleIncomingFiles(e.target.files);
        }
    });

    btnChangeImage.addEventListener("click", (e) => {
        e.stopPropagation();
        fileInput.click();
    });

    // Full-window drag and drop so the user can drag and drop anywhere on the page
    let isProcessingDrop = false;
    window.addEventListener("dragover", (e) => {
        e.preventDefault();
        dropZone.classList.add("dropzone-active");
    });
    window.addEventListener("dragleave", (e) => {
        if (e.clientX <= 0 || e.clientY <= 0 || e.clientX >= window.innerWidth || e.clientY >= window.innerHeight) {
            dropZone.classList.remove("dropzone-active");
        }
    });
    window.addEventListener("drop", (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropZone.classList.remove("dropzone-active");
        if (isProcessingDrop) return;
        isProcessingDrop = true;
        setTimeout(() => { isProcessingDrop = false; }, 800);

        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            handleIncomingFiles(e.dataTransfer.files);
        }
    });

    // Clipboard Paste (Ctrl+V) anywhere on the page
    window.addEventListener("paste", (e) => {
        const items = e.clipboardData ? e.clipboardData.items : [];
        const imageFiles = [];
        for (let i = 0; i < items.length; i++) {
            if (items[i].type && items[i].type.indexOf("image") !== -1) {
                const blob = items[i].getAsFile();
                if (blob) imageFiles.push(blob);
            }
        }
        if (imageFiles.length > 0) {
            handleIncomingFiles(imageFiles);
        }
    });

    // Batch Actions
    if (btnResetBatch) {
        btnResetBatch.addEventListener("click", () => {
            if (isBatchRunning) {
                if (!confirm("批次任務仍在處理中，確定要重置嗎？")) return;
            }
            isBatchRunning = false;
            if (batchDashboard) batchDashboard.classList.add("hidden");
            resetInterface();
        });
    }

    if (btnOpenRootFolder) {
        btnOpenRootFolder.addEventListener("click", () => {
            if (isServerMode && !isCloudBackend) {
                fetch(getApiUrl("/api/open-root-downloads"), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({})
                });
            } else {
                alert("本機模式下方可直接開啟 Windows 檔案總管。");
            }
        });
    }

    if (btnDownloadBatchZip) {
        btnDownloadBatchZip.addEventListener("click", () => {
            const bids = currentBatchList
                .filter(item => item.bulletin_id && (item.status === 'success' || item.status === 'restricted' || item.status === 'text_only'))
                .map(item => item.bulletin_id);

            if (bids.length === 0) {
                alert("目前尚無成功歸檔的公告可供打包！");
                return;
            }
            window.location.href = getApiUrl(`/api/batch-zip?bids=${bids.join(',')}`);
        });
    }

    // Open Official Bulletin directly in new tab
    btnOpenOfficial.addEventListener("click", () => {
        const bid = inputBulletinId.value.trim();
        if (!bid) {
            alert("請先輸入公告編號！");
            return;
        }
        window.open(`https://bulletin.tn.edu.tw/ViewDetail.aspx?bid=${bid}`, "_blank");
    });

    // Download action
    btnFetchAndDownload.addEventListener("click", startDownloadProcess);

    // Open folder action (local mode)
    btnOpenFolder.addEventListener("click", () => {
        const folder = resultFolderPath.value;
        if (folder && isServerMode && !isCloudBackend) {
            fetch(getApiUrl("/api/open-folder"), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ folder_path: folder })
            })
            .then(res => res.json())
            .then(data => {
                if (!data.success) {
                    alert("開啟失敗: " + data.error);
                }
            });
        }
    });

    // Reset button
    btnResetAll.addEventListener("click", resetInterface);

    // Password Visibility Toggles
    function bindPwdToggle(btn, input) {
        if (!btn || !input) return;
        btn.addEventListener("click", () => {
            if (input.type === "password") {
                input.type = "text";
                btn.textContent = "🙈";
                btn.title = "隱藏密碼";
            } else {
                input.type = "password";
                btn.textContent = "👁️";
                btn.title = "顯示密碼";
            }
        });
    }
    bindPwdToggle(btnToggleCfgPwd, cfgPassword);
    bindPwdToggle(btnToggleInlinePwd, inlinePasswordInput);
    bindPwdToggle(btnToggleAlertPwd, alertPasswordInput);

    // Copy document.cookie code snippet helper
    if (copyCodeSnippet) {
        copyCodeSnippet.addEventListener("click", () => {
            navigator.clipboard.writeText("copy(document.cookie)").then(() => {
                const orig = copyCodeSnippet.textContent;
                copyCodeSnippet.textContent = "✅ 已複製語法到剪貼簿！請至已登入公告之瀏覽器 Console 貼上執行";
                setTimeout(() => { copyCodeSnippet.textContent = orig; }, 3000);
            }).catch(() => {
                alert("請手動複製此指令： copy(document.cookie)");
            });
        });
    }

    // Settings Modal
    const openSettings = () => {
        cfgBackendUrl.value = customApiBase;
        cfgOutputDir.value = currentConfig.output_dir || "";
        cfgAutoOpen.checked = currentConfig.auto_open !== false;
        if (cfgAutoDownload) cfgAutoDownload.checked = currentConfig.auto_download !== false;
        cfgUsername.value = currentConfig.username || "chuntn";
        cfgPassword.value = "";
        cfgCookie.value = currentConfig.cookie || "";
        if (modalLoginMsg) modalLoginMsg.textContent = "";
        if (modalCookieMsg) modalCookieMsg.textContent = "";

        document.body.classList.add("overflow-hidden");
        settingsModal.classList.remove("hidden");

        // Query real-time auth status
        if (isServerMode || customApiBase) {
            fetch(getApiUrl("/api/check-auth"))
                .then(r => r.json())
                .then(auth => updateAuthUI(auth))
                .catch(() => updateAuthUI({ authenticated: false }));
        }

        setTimeout(() => cfgPassword.focus(), 50);
    };

    const closeSettings = () => {
        document.body.classList.remove("overflow-hidden");
        settingsModal.classList.add("hidden");
    };

    btnSettings.addEventListener("click", openSettings);
    btnCloseSettings.addEventListener("click", closeSettings);
    btnCancelSettings.addEventListener("click", closeSettings);

    cfgPassword.addEventListener("keydown", (e) => {
        if (e.key === "Enter") btnDirectLogin ? btnDirectLogin.click() : btnSaveSettings.click();
    });
    cfgUsername.addEventListener("keydown", (e) => {
        if (e.key === "Enter") cfgPassword.focus();
    });

    // Dedicated Direct Login in Settings Modal
    if (btnDirectLogin) {
        btnDirectLogin.addEventListener("click", () => {
            const u = cfgUsername.value.trim();
            const p = cfgPassword.value.trim();
            if (!u || !p) {
                modalLoginMsg.className = "text-xs font-semibold text-rose-600 flex-1 ml-3 text-right";
                modalLoginMsg.textContent = "請輸入帳號與密碼！";
                cfgPassword.focus();
                return;
            }

            btnDirectLogin.disabled = true;
            if (directLoginSpinner) directLoginSpinner.classList.remove("hidden");
            if (directLoginBtnText) directLoginBtnText.textContent = "連線登入中...";
            modalLoginMsg.className = "text-xs font-semibold text-blue-600 flex-1 ml-3 text-right animate-pulse";
            modalLoginMsg.textContent = "正在向教育局認證...";

            fetch(getApiUrl("/api/login"), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ username: u, password: p })
            })
            .then(r => r.json())
            .then(res => {
                btnDirectLogin.disabled = false;
                if (directLoginSpinner) directLoginSpinner.classList.add("hidden");
                if (directLoginBtnText) directLoginBtnText.textContent = "立即連線登入";

                if (res.success) {
                    modalLoginMsg.className = "text-xs font-semibold text-emerald-600 flex-1 ml-3 text-right";
                    modalLoginMsg.textContent = res.message || "登入成功！";
                    detectEnvironment();
                    cfgPassword.value = "";
                } else {
                    modalLoginMsg.className = "text-xs font-semibold text-rose-600 flex-1 ml-3 text-right";
                    modalLoginMsg.textContent = res.error || "帳號或密碼錯誤";
                }
            })
            .catch(err => {
                btnDirectLogin.disabled = false;
                if (directLoginSpinner) directLoginSpinner.classList.add("hidden");
                if (directLoginBtnText) directLoginBtnText.textContent = "立即連線登入";
                modalLoginMsg.className = "text-xs font-semibold text-rose-600 flex-1 ml-3 text-right";
                modalLoginMsg.textContent = "連線失敗: " + err;
            });
        });
    }

    // Dedicated Cookie Apply in Settings Modal
    if (btnApplyCookie) {
        btnApplyCookie.addEventListener("click", () => {
            const cookieVal = cfgCookie.value.trim();
            if (!cookieVal) {
                modalCookieMsg.className = "text-xs font-semibold text-rose-600 mt-1";
                modalCookieMsg.textContent = "請先貼上 Cookie 憑證！";
                cfgCookie.focus();
                return;
            }

            btnApplyCookie.disabled = true;
            modalCookieMsg.className = "text-xs font-semibold text-blue-600 mt-1 animate-pulse";
            modalCookieMsg.textContent = "正在向教育局驗證憑證...";

            fetch(getApiUrl("/api/login"), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ cookie: cookieVal })
            })
            .then(r => r.json())
            .then(res => {
                btnApplyCookie.disabled = false;
                if (res.success) {
                    modalCookieMsg.className = "text-xs font-semibold text-emerald-600 mt-1";
                    modalCookieMsg.textContent = res.message || "Cookie 驗證成功並已儲存！";
                    detectEnvironment();
                } else {
                    modalCookieMsg.className = "text-xs font-semibold text-rose-600 mt-1";
                    modalCookieMsg.textContent = res.error || "憑證已過期或無效";
                }
            })
            .catch(err => {
                btnApplyCookie.disabled = false;
                modalCookieMsg.className = "text-xs font-semibold text-rose-600 mt-1";
                modalCookieMsg.textContent = "連線異常: " + err;
            });
        });
    }

    // Save All Settings
    btnSaveSettings.addEventListener("click", () => {
        const newBackend = cfgBackendUrl.value.trim();
        if (newBackend !== customApiBase) {
            customApiBase = newBackend;
            localStorage.setItem("custom_backend_url", customApiBase);
        }

        const payload = {
            output_dir: cfgOutputDir.value.trim(),
            auto_open: cfgAutoOpen.checked,
            auto_download: cfgAutoDownload ? cfgAutoDownload.checked : true,
            cookie: cfgCookie.value.trim(),
            username: cfgUsername.value.trim()
        };
        localStorage.setItem("auto_download", payload.auto_download ? "1" : "0");
        currentConfig.auto_download = payload.auto_download;

        const pwd = cfgPassword.value.trim();

        if (isServerMode || customApiBase) {
            fetch(getApiUrl("/api/config"), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            })
            .then(() => {
                if (pwd) {
                    return fetch(getApiUrl("/api/login"), {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ username: payload.username, password: pwd })
                    }).then(r => r.json());
                }
                return { success: true };
            })
            .then(res => {
                if (res && !res.success) {
                    modalLoginMsg.className = "text-xs font-semibold text-rose-600 flex-1 ml-3 text-right";
                    modalLoginMsg.textContent = res.error || "登入失敗";
                    alert("教網登入提示: " + res.error);
                } else {
                    closeSettings();
                    detectEnvironment();
                }
            })
            .catch(err => {
                closeSettings();
                detectEnvironment();
            });
        } else {
            closeSettings();
            detectEnvironment();
        }
    });

    // History Modal
    btnHistory.addEventListener("click", () => {
        document.body.classList.add("overflow-hidden");
        historyModal.classList.remove("hidden");
        loadHistory();
    });
    btnCloseHistory.addEventListener("click", () => {
        document.body.classList.remove("overflow-hidden");
        historyModal.classList.add("hidden");
    });

    // Inline Login Action in Step 2
    if (btnInlineLogin) {
        btnInlineLogin.addEventListener("click", () => {
            const pwd = inlinePasswordInput.value.trim();
            if (!pwd) {
                alert("請輸入密碼！");
                inlinePasswordInput.focus();
                return;
            }
            btnInlineLogin.disabled = true;
            inlineLoginStatusMsg.classList.remove("hidden");
            inlineLoginStatusMsg.className = "text-xs font-semibold text-blue-600 animate-pulse";
            inlineLoginStatusMsg.textContent = "正在登入臺南市教育公告系統...";

            const user = (currentConfig && currentConfig.username) || "chuntn";
            fetch(getApiUrl("/api/login"), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ username: user, password: pwd })
            })
            .then(r => r.json())
            .then(res => {
                btnInlineLogin.disabled = false;
                if (res.success) {
                    if (res.cookie) {
                        currentConfig.cookie = res.cookie;
                        localStorage.setItem("bulletin_cookie", res.cookie);
                    }
                    inlineLoginStatusMsg.className = "text-xs font-semibold text-emerald-600";
                    inlineLoginStatusMsg.textContent = "✅ 登入成功！正在重新獲取附檔清單並自動下載...";
                    inlineLoginBox.classList.add("hidden");
                    detectEnvironment();
                    setTimeout(() => {
                        startDownloadProcess();
                    }, 200);
                } else {
                    inlineLoginStatusMsg.className = "text-xs font-semibold text-rose-600";
                    inlineLoginStatusMsg.textContent = `❌ 登入失敗: ${res.error || "帳號或密碼錯誤"}`;
                }
            })
            .catch(err => {
                btnInlineLogin.disabled = false;
                inlineLoginStatusMsg.className = "text-xs font-semibold text-rose-600";
                inlineLoginStatusMsg.textContent = "連線失敗: " + err;
            });
        });

        inlinePasswordInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter") btnInlineLogin.click();
        });
    }

    // Alert Login Action in Result Card
    if (btnAlertLogin) {
        btnAlertLogin.addEventListener("click", () => {
            const pwd = alertPasswordInput.value.trim();
            if (!pwd) {
                alert("請輸入密碼！");
                alertPasswordInput.focus();
                return;
            }
            btnAlertLogin.disabled = true;
            alertLoginStatusMsg.classList.remove("hidden");
            alertLoginStatusMsg.className = "text-xs font-semibold text-blue-600 animate-pulse";
            alertLoginStatusMsg.textContent = "正在登入教網並重新下載附檔...";

            fetch(getApiUrl("/api/login"), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ username: "chuntn", password: pwd })
            })
            .then(r => r.json())
            .then(res => {
                btnAlertLogin.disabled = false;
                if (res.success) {
                    if (res.cookie) {
                        currentConfig.cookie = res.cookie;
                        localStorage.setItem("bulletin_cookie", res.cookie);
                    }
                    alertLoginStatusMsg.className = "text-xs font-semibold text-emerald-600";
                    alertLoginStatusMsg.textContent = "✅ 登入成功！正在重新下載...";
                    detectEnvironment();
                    setTimeout(() => {
                        startDownloadProcess();
                    }, 200);
                } else {
                    alertLoginStatusMsg.className = "text-xs font-semibold text-rose-600";
                    alertLoginStatusMsg.textContent = `❌ 登入失敗: ${res.error || "帳號或密碼錯誤"}`;
                }
            })
            .catch(err => {
                btnAlertLogin.disabled = false;
                alertLoginStatusMsg.className = "text-xs font-semibold text-rose-600";
                alertLoginStatusMsg.textContent = "連線異常: " + err;
            });
        });
        alertPasswordInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter") btnAlertLogin.click();
        });
    }

    // Banner Login Button
    if (btnBannerLogin) {
        btnBannerLogin.addEventListener("click", () => {
            btnSettings.click();
            setTimeout(() => cfgPassword.focus(), 200);
        });
    }
}

// --- Image Handling & OCR ---
function handleImageFile(file) {
    if (!file || !file.type.startsWith("image/")) {
        alert("請上傳或貼上圖片檔案！");
        return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
        const dataUrl = e.target.result;
        currentImageBase64 = dataUrl;

        // Preview
        imagePreview.src = dataUrl;
        imageFileInfo.textContent = `${file.name || "截圖"} (${Math.round(file.size / 1024)} KB)`;
        uploadPrompt.classList.add("hidden");
        previewContainer.classList.remove("hidden");

        step2Card.classList.add("hidden");
        resultCard.classList.add("hidden");
        downloadProgress.classList.add("hidden");

        // Trigger OCR
        performOCR(dataUrl);
    };
    reader.readAsDataURL(file);
}

function performOCR(dataUrl) {
    ocrLoading.classList.remove("hidden");

    if (isServerMode && !isCloudBackend) {
        // Fast local WinRT OCR
        ocrStatusText.textContent = "正在進行 Windows 原生繁體中文 OCR 辨識...";
        fetch(getApiUrl("/api/ocr"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ image: dataUrl })
        })
        .then(res => res.json())
        .then(data => {
            ocrLoading.classList.add("hidden");
            if (!data.success) {
                alert("辨識失敗: " + (data.error || "未知錯誤"));
                return;
            }
            applyOcrResults(data);
        })
        .catch(err => {
            console.warn("Local OCR failed, falling back to in-browser Tesseract.js:", err);
            runClientSideOcr(dataUrl);
        });
    } else {
        // Client-Side Tesseract.js
        runClientSideOcr(dataUrl);
    }
}

// ==================== Upgraded Client-Side OCR Engine ====================
let cachedEngWorkerPromise = null;
let cachedChiWorkerPromise = null;

function getTesseractWorkerOptions(onStatus) {
    return {
        workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
        corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1',
        langPath: 'https://tessdata.projectnaptha.com/4.0.0',
        workerBlobURL: true,
        logger: m => {
            if (onStatus && m && m.status === 'recognizing text' && typeof m.progress === 'number') {
                onStatus(`瀏覽器 OCR 辨識中... ${Math.round(m.progress * 100)}%`);
            }
        }
    };
}

async function getOcrWorker(lang, onStatus) {
    if (typeof Tesseract === "undefined") {
        throw new Error("尚未載入 OCR 庫，請檢查網路連線。");
    }
    if (lang === 'eng') {
        if (!cachedEngWorkerPromise) {
            if (onStatus) onStatus("載入輕量高速數字 OCR 引擎 (首次約 1~2 秒)...");
            cachedEngWorkerPromise = Tesseract.createWorker('eng', 1, getTesseractWorkerOptions(onStatus)).catch(err => {
                cachedEngWorkerPromise = null;
                throw err;
            });
        }
        return cachedEngWorkerPromise;
    }
    if (!cachedChiWorkerPromise) {
        if (onStatus) onStatus("載入繁體中文 OCR 引擎 (首次約數秒)...");
        cachedChiWorkerPromise = Tesseract.createWorker('chi_tra+eng', 1, getTesseractWorkerOptions(onStatus)).catch(err => {
            cachedChiWorkerPromise = null;
            throw err;
        });
    }
    return cachedChiWorkerPromise;
}

function stripLongTableLines(grayArr, width, height) {
    // Erase long continuous horizontal and vertical table border lines so Tesseract
    // doesn't treat bordered bulletin table cells as non-text graphics.
    const isDark = (v) => v < 195;
    const minHRun = Math.max(70, Math.floor(width * 0.18));
    const minVRun = Math.max(70, Math.floor(height * 0.18));
    const eraseMask = new Uint8Array(width * height);

    // Detect horizontal border lines
    for (let y = 0; y < height; y++) {
        const rowOff = y * width;
        let runStart = -1;
        for (let x = 0; x <= width; x++) {
            const dark = x < width && isDark(grayArr[rowOff + x]);
            if (dark) {
                if (runStart === -1) runStart = x;
            } else if (runStart !== -1) {
                const runLen = x - runStart;
                if (runLen >= minHRun) {
                    for (let ry = Math.max(0, y - 2); ry <= Math.min(height - 1, y + 2); ry++) {
                        const rOff = ry * width;
                        for (let rx = runStart; rx < x; rx++) {
                            eraseMask[rOff + rx] = 1;
                        }
                    }
                }
                runStart = -1;
            }
        }
    }

    // Detect vertical border lines
    for (let x = 0; x < width; x++) {
        let runStart = -1;
        for (let y = 0; y <= height; y++) {
            const dark = y < height && isDark(grayArr[y * width + x]);
            if (dark) {
                if (runStart === -1) runStart = y;
            } else if (runStart !== -1) {
                const runLen = y - runStart;
                if (runLen >= minVRun) {
                    for (let rx = Math.max(0, x - 2); rx <= Math.min(width - 1, x + 2); rx++) {
                        for (let ry = runStart; ry < y; ry++) {
                            eraseMask[ry * width + rx] = 1;
                        }
                    }
                }
                runStart = -1;
            }
        }
    }

    for (let i = 0; i < grayArr.length; i++) {
        if (eraseMask[i]) grayArr[i] = 255;
    }
}

function preprocessImageForOcr(dataUrl, mode = 'grayscale') {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            try {
                const srcW = img.naturalWidth || img.width;
                const srcH = img.naturalHeight || img.height;
                if (!srcW || !srcH) {
                    resolve(dataUrl);
                    return;
                }
                // Upscale small web screenshots to print-grade resolution (~3x, capped at 2400px)
                let scale = 3.0;
                if (srcW * scale < 1200) scale = Math.min(4.0, 1200 / srcW);
                const maxSide = Math.max(srcW * scale, srcH * scale);
                if (maxSide > 2400) scale = 2400 / Math.max(srcW, srcH);
                scale = Math.max(1.5, scale);

                const pad = 32;
                const dstW = Math.round(srcW * scale);
                const dstH = Math.round(srcH * scale);

                const canvas = document.createElement("canvas");
                canvas.width = dstW + pad * 2;
                canvas.height = dstH + pad * 2;
                const ctx = canvas.getContext("2d", { willReadFrequently: true });

                ctx.fillStyle = "#ffffff";
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = "high";
                ctx.drawImage(img, pad, pad, dstW, dstH);

                const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const d = imgData.data;
                const w = canvas.width;
                const h = canvas.height;
                const grayArr = new Uint8Array(w * h);

                for (let i = 0, p = 0; i < d.length; i += 4, p++) {
                    const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
                    let v;
                    if (mode === 'threshold') {
                        v = gray < 180 ? 0 : 255;
                    } else {
                        v = (gray - 128) * 1.5 + 136;
                        if (v > 232) v = 255;
                        else if (v < 28) v = 0;
                        else v = Math.max(0, Math.min(255, Math.round(v)));
                    }
                    grayArr[p] = v;
                }

                // Strip long table lines that confuse Tesseract page segmentation
                stripLongTableLines(grayArr, w, h);

                for (let i = 0, p = 0; i < d.length; i += 4, p++) {
                    const v = grayArr[p];
                    d[i] = d[i + 1] = d[i + 2] = v;
                    d[i + 3] = 255;
                }

                ctx.putImageData(imgData, 0, 0);
                resolve(canvas.toDataURL("image/png"));
            } catch (e) {
                console.warn("OCR preprocess fallback:", e);
                resolve(dataUrl);
            }
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
    });
}

function normalizeFullWidthDigits(str) {
    return String(str || "")
        .replace(/[０-９]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
        .replace(/：/g, ":");
}

function normalizeDigitLikeToken(tok) {
    if (!tok || tok.length < 5 || tok.length > 7) return "";
    const mapped = tok
        .replace(/[OoDQ]/g, "0")
        .replace(/[Il|!]/g, "1")
        .replace(/[Zz]/g, "2")
        .replace(/[Ss]/g, "5")
        .replace(/B/g, "8");
    const digitCount = (tok.match(/\d/g) || []).length;
    if (/^\d{5,7}$/.test(mapped) && digitCount >= 4) {
        return mapped;
    }
    return "";
}

function extractBulletinIdFromText(rawText) {
    const text = normalizeFullWidthDigits(rawText || "");
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

    // Priority 1: Anchor on label ("公告編號" / "編號" / common OCR variants) on same or next 3 lines
    for (let i = 0; i < lines.length; i++) {
        const clean = lines[i].replace(/\s+/g, "");
        if (/公告編號|編號|編虎|縮號|號[:：]/.test(clean)) {
            const direct = clean.match(/(?:^|[^\d])([1-5]\d{5})(?:[^\d]|$)/) || clean.match(/\d{6}/) || clean.match(/\d{5,7}/);
            if (direct) return direct[1] || direct[0];

            const tokens = lines[i].split(/[^0-9A-Za-z|!]+/).filter(Boolean);
            for (const t of tokens) {
                const fixed = normalizeDigitLikeToken(t);
                if (fixed && /^[1-5]\d{5}$/.test(fixed)) return fixed;
            }

            // Check following 3 lines in case table cell wrapped
            for (let j = i + 1; j <= Math.min(lines.length - 1, i + 3); j++) {
                const nextClean = lines[j].replace(/\s+/g, "");
                const m2 = nextClean.match(/^([1-5]\d{5})$/) || nextClean.match(/(?:^|[^\d])([1-5]\d{5})(?:[^\d]|$)/);
                if (m2) return m2[1];
                const nextTokens = lines[j].split(/[^0-9A-Za-z|!]+/).filter(Boolean);
                for (const t of nextTokens) {
                    const fixed = normalizeDigitLikeToken(t);
                    if (fixed && /^[1-5]\d{5}$/.test(fixed)) return fixed;
                }
            }
        }
    }

    // Priority 2: Strip dates, times, phone numbers, and 8+ digit doc numbers, then match 6-digit Tainan bulletin ID
    const scrubbed = text
        .replace(/\b20\d{2}[\/\-\.]\d{1,2}[\/\-\.]\d{1,2}\b/g, " ")
        .replace(/\b1[01]\d[\/\-\.]\d{1,2}[\/\-\.]\d{1,2}\b/g, " ")
        .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, " ")
        .replace(/\b0\d-\d{6,8}\b/g, " ")
        .replace(/\d{8,}/g, " ");

    // Exact 6-digit ID (prefer 2xxxxx / 3xxxxx / 4xxxxx / 1xxxxx)
    const exactMatches = [...scrubbed.matchAll(/(?:^|[^\d])([1-5]\d{5})(?:[^\d]|$)/g)].map(m => m[1]);
    if (exactMatches.length > 0) {
        // Prefer 2xxxxx or 3xxxxx (current Tainan bulletin range)
        const preferred = exactMatches.find(id => /^[234]\d{5}$/.test(id));
        return preferred || exactMatches[0];
    }

    // Typo-normalized 6-char tokens (e.g. 30051O -> 300510)
    const rawTokens = scrubbed.split(/[^0-9A-Za-z|!]+/).filter(Boolean);
    for (const t of rawTokens) {
        const fixed = normalizeDigitLikeToken(t);
        if (fixed && /^[1-5]\d{5}$/.test(fixed)) {
            return fixed;
        }
    }

    return "";
}

function parseClientOcrMetadata(fullText, detectedBid) {
    const normalized = normalizeFullWidthDigits(fullText || "");
    const lines = normalized.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const bid = detectedBid || extractBulletinIdFromText(normalized);

    let titleParts = [];
    for (const l of lines) {
        const c = l.replace(/\s+/g, "");
        if (c.includes("附件") || c.includes("限簽收") || /\.(pdf|docx?|xlsx?|odt|zip|rar)/i.test(c)) continue;
        if (c.includes("公告標題") || c.startsWith("請各校") || (c.includes("學年度") && c.length > 10)) {
            titleParts.push(l.replace(/公告標題[：:]*/, "").trim());
        }
    }
    const title = titleParts.join(" ").replace(/\s+/g, "") || "";

    let office = "";
    for (const l of lines) {
        const c = l.replace(/\s+/g, "");
        if (c.includes("公佈單位") || c.includes("公告單位") || c.includes("公布單位")) {
            office = l.replace(/.*公[佈布告]單位[.:：\s]*/, "").replace(/\s+/g, "").trim();
        }
    }

    let dateStr = "";
    for (const l of lines) {
        const m = l.replace(/\s+/g, "").match(/(\d{4}\/\d{1,2}\/\d{1,2}.*?\d{1,2}:\d{1,2})/);
        if (m) { dateStr = m[1]; break; }
    }

    const isRestricted = normalized.includes("限簽收");
    let attName = "";
    const mFn = normalized.replace(/\s+/g, "").match(/([^\s：:]+?[\.\~](?:pdf|docx?|xlsx?|odt|ods|zip|rar))/i);
    if (mFn) {
        attName = mFn[1].replace(/~/g, ".").replace("附件", "").replace("限簽收人員下載", "").replace("限簽收人員", "").replace(/^[：:]+/, "");
    }

    let signStatus = "正常";
    if (normalized.includes("準時簽收")) signStatus = "準時簽收";
    else if (normalized.includes("逾期簽收")) signStatus = "逾期簽收";
    else if (normalized.includes("已簽收")) signStatus = "已簽收";

    return {
        success: true,
        bulletin_id: bid,
        title: title,
        office: office,
        date: dateStr,
        doc_no: "無",
        sign_status: signStatus,
        attachment_name: attName,
        is_restricted_attachment: isRestricted,
        lines: lines,
        raw_text: normalized
    };
}

async function recognizeBulletinInBrowser(dataUrl, onStatus) {
    if (onStatus) onStatus("去除表格框線並強化截圖解析度中...");
    const grayUrl = await preprocessImageForOcr(dataUrl, 'grayscale');
    const debugLogs = [];

    // Stage 1: Fast & high-accuracy `eng` digit pass with PSM 11 (Sparse Text)
    let engText = "";
    let bid = "";
    try {
        const engWorker = await getOcrWorker('eng', onStatus);
        if (onStatus) onStatus("高速辨識公告編號中 (稀疏文字模式)...");
        await engWorker.setParameters({
            tessedit_pageseg_mode: '11',
            tessedit_char_whitelist: '',
        });
        const engRes = await engWorker.recognize(grayUrl);
        engText = (engRes && engRes.data && engRes.data.text) || "";
        debugLogs.push(`[eng-psm11] ${engText.replace(/\s+/g, ' ').slice(0, 120)}`);
        bid = extractBulletinIdFromText(engText);

        // Stage 1b: Retry eng with PSM 6 (Single Block) + digits-only whitelist on binarized image
        if (!bid) {
            if (onStatus) onStatus("純數字模式二次辨識公告編號...");
            const binUrl = await preprocessImageForOcr(dataUrl, 'threshold');
            await engWorker.setParameters({
                tessedit_pageseg_mode: '6',
                tessedit_char_whitelist: '0123456789:/-. ',
            });
            const binRes = await engWorker.recognize(binUrl);
            const binText = (binRes && binRes.data && binRes.data.text) || "";
            debugLogs.push(`[eng-num] ${binText.replace(/\s+/g, ' ').slice(0, 120)}`);
            bid = extractBulletinIdFromText(binText);
            if (binText) engText = `${engText}\n${binText}`;
            await engWorker.setParameters({
                tessedit_pageseg_mode: '11',
                tessedit_char_whitelist: '',
            });
        }
    } catch (e) {
        debugLogs.push(`[eng-err] ${e && e.message ? e.message : String(e)}`);
        console.warn("Fast eng OCR pass failed, falling back to chi_tra+eng:", e);
    }

    // In cloud backend mode (Vercel), once we have the 6-digit bulletin ID,
    // /api/bulletin & /api/download will fetch official Chinese title/office/attachments directly!
    if (bid && isCloudBackend) {
        const parsed = parseClientOcrMetadata(engText, bid);
        parsed.debug_logs = debugLogs;
        return parsed;
    }

    // Stage 2: Full CJK + English pass (PSM 6) on border-stripped 3x upscaled image
    try {
        const chiWorker = await getOcrWorker('chi_tra+eng', onStatus);
        if (onStatus) onStatus("進行繁體中文完整辨識中...");
        await chiWorker.setParameters({ tessedit_pageseg_mode: '6' });
        const chiRes = await chiWorker.recognize(grayUrl);
        const chiText = (chiRes && chiRes.data && chiRes.data.text) || "";
        debugLogs.push(`[chi-psm6] ${chiText.replace(/\s+/g, ' ').slice(0, 140)}`);
        const combinedText = `${chiText}\n${engText}`;
        const finalBid = bid || extractBulletinIdFromText(combinedText);
        const parsed = parseClientOcrMetadata(combinedText, finalBid);
        parsed.debug_logs = debugLogs;
        return parsed;
    } catch (e) {
        debugLogs.push(`[chi-err] ${e && e.message ? e.message : String(e)}`);
        if (bid) {
            const parsed = parseClientOcrMetadata(engText, bid);
            parsed.debug_logs = debugLogs;
            return parsed;
        }
        const parsed = parseClientOcrMetadata(engText, "");
        parsed.debug_logs = debugLogs;
        return parsed;
    }
}

// Client-side OCR via Tesseract.js (runs anywhere in browser)
function runClientSideOcr(dataUrl) {
    ocrStatusText.textContent = "準備瀏覽器 OCR 辨識中...";

    if (typeof Tesseract === "undefined") {
        ocrLoading.classList.add("hidden");
        alert("尚未載入 OCR 庫，請檢查網路連線。");
        return;
    }

    recognizeBulletinInBrowser(dataUrl, (msg) => {
        if (ocrStatusText) ocrStatusText.textContent = msg;
    })
    .then(data => {
        ocrLoading.classList.add("hidden");
        applyOcrResults(data);
    })
    .catch(err => {
        ocrLoading.classList.add("hidden");
        alert("瀏覽器端 OCR 失敗: " + err);
    });
}

function applyOcrResults(data) {
    lastOcrResult = data;
    currentScreenshotPath = data.temp_image_path || null;

    inputBulletinId.value = data.bulletin_id || "";
    ocrTitleDisplay.textContent = data.title || "(未從截圖中完整辨識出標題，可直接查詢)";
    ocrOfficeDisplay.textContent = data.office || "--";
    ocrDateDisplay.textContent = data.date || "--";
    ocrDocNoDisplay.textContent = data.doc_no || "無";
    ocrSignDisplay.textContent = data.sign_status || "正常";

    step2Card.classList.remove("hidden");
    step2Card.scrollIntoView({ behavior: "smooth", block: "nearest" });

    const autoDownloadEnabled = (currentConfig.auto_download !== false);

    if (data.bulletin_id) {
        if (autoDownloadEnabled) {
            if (autoDownloadBadge) autoDownloadBadge.classList.remove("hidden");
            if (ocrAttachmentStatus) {
                if (data.is_restricted_attachment || data.attachment_name) {
                    ocrAttachmentStatus.innerHTML = `<span class="text-emerald-700 font-bold animate-pulse">⚡ 辨識成功 [${data.bulletin_id}]（含受限附檔），正在自動建置資料夾...</span>`;
                } else {
                    ocrAttachmentStatus.innerHTML = `<span class="text-emerald-700 font-bold animate-pulse">⚡ 辨識成功 [${data.bulletin_id}]，正在自動執行下載並建立資料夾...</span>`;
                }
            }
            // Give brief visual feedback then auto-execute download!
            setTimeout(() => {
                startDownloadProcess();
            }, 350);
            return;
        }

        if (ocrAttachmentStatus) {
            if (isServerMode) {
                ocrAttachmentStatus.innerHTML = `<span class="text-blue-600 animate-pulse font-medium">連線教育局查詢附件中...</span>`;
                fetch(getApiUrl("/api/bulletin/" + data.bulletin_id))
                    .then(r => r.json())
                    .then(info => {
                        if (info.success) {
                            if (info.title && (!data.title || data.title.includes("未從截圖"))) {
                                ocrTitleDisplay.textContent = info.title;
                            }
                            if (info.office && (!data.office || data.office === "--")) ocrOfficeDisplay.textContent = info.office;
                            if (info.date_posted && (!data.date || data.date === "--")) ocrDateDisplay.textContent = info.date_posted;
                            
                            if (info.needs_login) {
                                if (inlineLoginBox) inlineLoginBox.classList.remove("hidden");
                                ocrAttachmentStatus.innerHTML = `<span class="text-amber-700 font-bold">⚠️ 內部公文（需登入帳號 chuntn 方可下載附檔）</span>`;
                            } else {
                                if (inlineLoginBox) inlineLoginBox.classList.add("hidden");
                                const atts = info.attachments || [];
                                if (atts.length > 0) {
                                    ocrAttachmentStatus.innerHTML = `<span class="text-rose-600 font-bold">📎 官方共有 ${atts.length} 個附件 (${atts.map(a => a.filename).join(', ')})</span>`;
                                } else if (info.is_restricted_attachment || data.is_restricted_attachment) {
                                    const rfn = info.restricted_filename || data.attachment_name || "研習實施計畫等官方附檔";
                                    const signer = info.school_signer || data.school_signer || "何奕潔 老師";
                                    ocrAttachmentStatus.innerHTML = `<span class="text-rose-600 font-bold">⚠️ 官方附檔（${rfn}）屬「限簽收人員下載」（貴校簽收人：${signer}）</span>`;
                                } else {
                                    ocrAttachmentStatus.innerHTML = `<span class="text-amber-700 font-bold">ℹ️ 官方無附件（純文字公文，下載權限：X）</span>`;
                                }
                            }
                        }
                    })
                    .catch(() => {
                        ocrAttachmentStatus.innerHTML = `<span class="text-slate-500">下載時將自動連線取得附件</span>`;
                    });
            } else {
                ocrAttachmentStatus.innerHTML = `<span class="text-indigo-600 font-medium">純前端靜態模式 • 可透過直連官方頁面下載</span>`;
            }
        }
    } else {
        if (autoDownloadBadge) autoDownloadBadge.classList.add("hidden");
        if (ocrAttachmentStatus) {
            const debugText = Array.isArray(data.debug_logs) && data.debug_logs.length
                ? `<details class="mt-1 text-[11px] text-slate-500"><summary class="cursor-pointer underline">查看 OCR 診斷原文</summary><pre class="mt-1 p-2 bg-slate-100 rounded text-[10px] whitespace-pre-wrap break-all">${data.debug_logs.join('\n').replace(/</g, '&lt;')}</pre></details>`
                : "";
            ocrAttachmentStatus.innerHTML = `<span class="text-amber-700 font-medium">⚠️ 未能自動辨識出公告編號，請手動輸入編號後點擊下方下載</span>${debugText}`;
        }
        inputBulletinId.focus();
    }
}

// --- Download & Packaging Execution ---
let isDownloading = false;
function startDownloadProcess() {
    if (isDownloading) return;
    const bid = inputBulletinId.value.trim();
    if (!bid) {
        alert("請輸入或確認公告編號！");
        inputBulletinId.focus();
        return;
    }

    isDownloading = true;
    btnFetchAndDownload.disabled = true;
    downloadProgress.classList.remove("hidden");
    resultCard.classList.add("hidden");
    downloadProgress.scrollIntoView({ behavior: "smooth", block: "nearest" });

    if (isServerMode) {
        // Mode 1: Local or Cloud Backend Server (can scrape bulletin.tn.edu.tw)
        progressStatusText.textContent = `正在連線至臺南教育公告 [${bid}] 下載官方資料與附件...`;
        fetch(getApiUrl("/api/download"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                bulletin_id: bid,
                screenshot_path: currentScreenshotPath,
                screenshot_base64: currentImageBase64,
                fallback_meta: lastOcrResult || {},
                cookie: (currentConfig && currentConfig.cookie) || localStorage.getItem("bulletin_cookie") || ""
            })
        })
        .then(res => res.json())
        .then(data => {
            isDownloading = false;
            btnFetchAndDownload.disabled = false;
            downloadProgress.classList.add("hidden");
            if (!data.success) {
                if (data.needs_login) {
                    if (inlineLoginBox) {
                        inlineLoginBox.classList.remove("hidden");
                        const user = (currentConfig && currentConfig.username) || "chuntn";
                        if (inlineLoginUsername) inlineLoginUsername.textContent = user;
                        if (inlinePasswordInput) {
                            inlinePasswordInput.value = "";
                            inlinePasswordInput.placeholder = `請輸入 ${user} 的教網 OpenID 密碼`;
                            inlinePasswordInput.focus();
                        }
                        inlineLoginBox.scrollIntoView({ behavior: "smooth", block: "center" });
                    }
                    if (ocrAttachmentStatus) {
                        ocrAttachmentStatus.innerHTML = `<span class="text-amber-700 font-bold">⚠️ 此為內部限制公告，需登入教網帳號方可取得公文內容與下載附檔，請於下方輸入密碼</span>`;
                    }
                    if (currentConfig) currentConfig.cookie = "";
                    localStorage.removeItem("bulletin_cookie");
                    return;
                }
                alert("下載失敗: " + (data.error || "未知錯誤"));
                return;
            }

            // If cloud backend returned zip base64, write directly to chosen local folder (if authorized) or download ZIP
            if (data.zip_base64) {
                const byteArray = base64ToUint8Array(data.zip_base64);
                const blob = new Blob([byteArray], { type: "application/zip" });
                const zipName = data.zip_filename || `[${bid}]_公告歸檔.zip`;
                data.zipBlob = blob;
                data.zipFileName = zipName;

                const targetFolderName = data.folder_name || zipName.replace(/\.zip$/i, "");
                saveZipBlobToLocalDirectory(blob, targetFolderName, bid)
                    .then(fsRes => {
                        if (fsRes && fsRes.savedToFolder) {
                            data.savedToLocalDir = true;
                            data.folder_path = fsRes.displayPath;
                            data.saved_root_name = fsRes.rootName;
                            data.saved_sub_folder = fsRes.subFolderName;
                        } else {
                            saveAs(blob, zipName);
                            if (fsRes && fsRes.needsReauth) {
                                data.folder_reauth_hint = true;
                            }
                        }
                        renderResult(data);
                    })
                    .catch(fsErr => {
                        console.warn("Direct folder write failed, falling back to ZIP download:", fsErr);
                        saveAs(blob, zipName);
                        renderResult(data);
                    });
                return;
            }

            renderResult(data);
        })
        .catch(err => {
            isDownloading = false;
            btnFetchAndDownload.disabled = false;
            downloadProgress.classList.add("hidden");
            alert("下載異常: " + err);
        });
    } else {
        // Mode 2: GitHub Pages Pure Client-Side Mode
        isDownloading = false;
        btnFetchAndDownload.disabled = false;
        progressStatusText.textContent = `正在以純前端模式打包 [${bid}] 資料...`;
        createClientSideZip(bid);
    }
}

// Pure client-side packaging with JSZip for GitHub Pages
async function createClientSideZip(bid) {
    try {
        const zip = new JSZip();
        const title = (lastOcrResult && lastOcrResult.title) ? lastOcrResult.title : `公告_${bid}`;
        const safeTitle = title.replace(/[\\/*?:"<>|]/g, "_").slice(0, 60);
        const folderName = `[${bid}] ${safeTitle}`;
        const zipFolder = zip.folder(folderName);

        const files = [];

        // 1. Screenshot if present
        if (currentImageBase64) {
            const b64Data = currentImageBase64.includes(",") ? currentImageBase64.split(",")[1] : currentImageBase64;
            zipFolder.file(`簽收聯_${bid}.jpg`, b64Data, { base64: true });
            files.push({
                filename: `簽收聯_${bid}.jpg`,
                size: Math.round(b64Data.length * 0.75),
                type: "簽收憑證截圖"
            });
        }

        // 2. Summary text file
        const summaryText = [
            "============================================================",
            `臺南市教育局公告 - 公告編號: ${bid}`,
            "============================================================",
            `公告標題: ${title}`,
            `公告單位: ${(lastOcrResult && lastOcrResult.office) || ""}`,
            `發 佈 日: ${(lastOcrResult && lastOcrResult.date) || ""}`,
            `公文文號: ${(lastOcrResult && lastOcrResult.doc_no) || "無"}`,
            `簽收狀態: ${(lastOcrResult && lastOcrResult.sign_status) || "正常"}`,
            `官方公告網址: https://bulletin.tn.edu.tw/ViewDetail.aspx?bid=${bid}`,
            "------------------------------------------------------------",
            "【附檔下載說明】",
            "1. 若本公告在教育局系統有附件檔案，請點擊上方官方網址直接下載。",
            "2. 若需由網頁自動在線抓取所有附件打包，建議將本專案部署至 Vercel（免費支援 Python 雲端爬蟲）。",
            "============================================================"
        ].join("\n");

        zipFolder.file(`公告內容_${bid}.txt`, summaryText);
        files.push({
            filename: `公告內容_${bid}.txt`,
            size: summaryText.length,
            type: "公告文字摘要"
        });

        // 3. metadata.json
        const metaObj = {
            bulletin_id: bid,
            title: title,
            office: (lastOcrResult && lastOcrResult.office) || "",
            date: (lastOcrResult && lastOcrResult.date) || "",
            source_url: `https://bulletin.tn.edu.tw/ViewDetail.aspx?bid=${bid}`,
            client_generated_at: new Date().toISOString()
        };
        zipFolder.file("metadata.json", JSON.stringify(metaObj, null, 2));

        // Generate Zip
        const content = await zip.generateAsync({ type: "blob" });
        const zipFileName = `${folderName}.zip`;

        btnFetchAndDownload.disabled = false;
        downloadProgress.classList.add("hidden");

        // Write directly to chosen local folder (if authorized) or trigger ZIP download
        let savedDirect = false;
        let displayPath = "已透過瀏覽器下載 ZIP 歸檔包至本機下載資料夾";
        try {
            const fsRes = await saveZipBlobToLocalDirectory(content, folderName, bid);
            if (fsRes && fsRes.savedToFolder) {
                savedDirect = true;
                displayPath = fsRes.displayPath;
            } else {
                saveAs(content, zipFileName);
            }
        } catch {
            saveAs(content, zipFileName);
        }

        // Render Result Card
        renderResult({
            bulletin_id: bid,
            title: title,
            folder_name: folderName,
            folder_path: displayPath,
            savedToLocalDir: savedDirect,
            downloaded_files: files,
            zipBlob: content,
            zipFileName: zipFileName,
            isClientZip: true,
            isStaticNotice: true
        });

    } catch (err) {
        btnFetchAndDownload.disabled = false;
        downloadProgress.classList.add("hidden");
        alert("打包失敗: " + err);
    }
}

async function handleSupplementalFile(file, bulletinId) {
    if (!file || !bulletinId) return;

    // Cloud direct-folder mode: write supplemental attachment straight into the chosen local subfolder
    if ((isCloudBackend || !isServerMode) && lastSavedSubDirHandle && lastSavedBulletinId === String(bulletinId)) {
        try {
            const safeName = sanitizeFsSegment(file.name, "補充附檔");
            const fh = await lastSavedSubDirHandle.getFileHandle(safeName, { create: true });
            const writable = await fh.createWritable();
            await writable.write(await file.arrayBuffer());
            await writable.close();

            alert(`已成功將附檔【${safeName}】直接補入本機公告資料夾！`);
            const fileDiv = document.createElement("div");
            fileDiv.className = "flex items-center justify-between p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg text-xs hover:bg-emerald-100/50 transition-colors shadow-sm";
            fileDiv.innerHTML = `
                <div class="flex items-center space-x-2 truncate pr-2">
                    <svg class="w-4 h-4 text-emerald-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                    </svg>
                    <span class="truncate font-bold text-emerald-900" title="${safeName}">${safeName} (已直接寫入資料夾)</span>
                </div>
                <span class="text-[11px] text-emerald-700 font-mono font-bold whitespace-nowrap">${formatBytes(file.size)}</span>
            `;
            downloadedFilesList.appendChild(fileDiv);
            return;
        } catch (err) {
            alert("直接寫入補檔失敗：" + (err && err.message ? err.message : err));
            return;
        }
    }

    const reader = new FileReader();
    reader.onload = (e) => {
        fetch(getApiUrl("/api/add-attachment"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                bulletin_id: bulletinId,
                filename: file.name,
                file_base64: e.target.result
            })
        })
        .then(r => r.json())
        .then(res => {
            if (res.success) {
                alert(`已成功將附檔【${res.filename}】補入公告資料夾！`);
                // Update file count badge
                if (fileCountBadge && res.files) {
                    fileCountBadge.textContent = `共 ${res.files.length} 個檔案`;
                }
                // Add to files list in UI
                const fileDiv = document.createElement("div");
                fileDiv.className = "flex items-center justify-between p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg text-xs hover:bg-emerald-100/50 transition-colors shadow-sm";
                fileDiv.innerHTML = `
                    <div class="flex items-center space-x-2 truncate pr-2">
                        <svg class="w-4 h-4 text-emerald-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                        </svg>
                        <span class="truncate font-bold text-emerald-900" title="${res.filename}">${res.filename} (已手動補入)</span>
                    </div>
                    <span class="text-[11px] text-emerald-700 font-mono font-bold whitespace-nowrap">${formatBytes(res.size)}</span>
                `;
                downloadedFilesList.appendChild(fileDiv);
            } else {
                alert("補入附檔失敗: " + (res.error || "未知錯誤"));
            }
        })
        .catch(err => alert("補入連線異常: " + err));
    };
    reader.readAsDataURL(file);
}

function renderResult(data) {
    if (autoDownloadBadge) autoDownloadBadge.classList.add("hidden");
    btnFetchAndDownload.disabled = false;
    resultBulletinBadge.textContent = data.bulletin_id;
    resultFolderPath.value = data.folder_path || "";

    if (data.savedToLocalDir) {
        resultTitleHeader.textContent = "已直接解壓存入指定本機資料夾！";
        if (folderPathBlock) folderPathBlock.classList.remove("hidden");
        if (btnOpenFolder) {
            btnOpenFolder.textContent = "複製資料夾名稱";
            btnOpenFolder.title = "因瀏覽器安全限制無法直接彈出檔案總管，可複製子資料夾名稱方便搜尋";
            btnOpenFolder.onclick = () => {
                const copyText = data.saved_sub_folder || data.folder_path || "";
                if (navigator.clipboard && copyText) {
                    navigator.clipboard.writeText(copyText).then(() => {
                        btnOpenFolder.textContent = "已複製！";
                        setTimeout(() => { btnOpenFolder.textContent = "複製資料夾名稱"; }, 1800);
                    }).catch(() => alert("已存入資料夾：" + data.folder_path));
                } else {
                    alert("已存入資料夾：" + data.folder_path);
                }
            };
        }
        btnDownloadZip.onclick = () => {
            if (data.zipBlob) saveAs(data.zipBlob, data.zipFileName);
            else if (data.bulletin_id) {
                window.location.href = getApiUrl(`/api/zip/${data.bulletin_id}`);
            }
        };
    } else if (data.isClientZip || data.is_cloud_download) {
        resultTitleHeader.textContent = data.folder_reauth_hint
            ? "ZIP 已下載（請先點上方「授權啟用寫入」以直存資料夾）"
            : "ZIP 歸檔包已下載！";
        if (folderPathBlock) folderPathBlock.classList.add("hidden");
        btnDownloadZip.onclick = () => {
            if (data.zipBlob) saveAs(data.zipBlob, data.zipFileName);
            else if (data.bulletin_id) {
                window.location.href = getApiUrl(`/api/zip/${data.bulletin_id}`);
            }
        };
    } else {
        resultTitleHeader.textContent = "歸檔完成！資料夾已自動建置";
        if (folderPathBlock) folderPathBlock.classList.remove("hidden");
        if (btnOpenFolder) {
            btnOpenFolder.textContent = "開啟資料夾";
            btnOpenFolder.onclick = null;
        }
        btnDownloadZip.onclick = null;
        btnDownloadZip.href = getApiUrl(`/api/zip/${data.bulletin_id}`);
    }

    if (data.needs_login) {
        internalNoticeAlert.classList.remove("hidden");
    } else {
        internalNoticeAlert.classList.add("hidden");
    }

    const files = data.downloaded_files || data.files || [];
    const attFiles = files.filter(f => f.type === "公告附件");
    fileCountBadge.textContent = `共 ${files.length} 個檔案`;
    downloadedFilesList.innerHTML = "";

    // 1. If attachments were successfully downloaded
    if (attFiles.length > 0) {
        const attDiv = document.createElement("div");
        attDiv.className = "col-span-full p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center justify-between";
        attDiv.innerHTML = `
            <span class="font-bold flex items-center space-x-1.5 text-emerald-800">
                <svg class="w-4 h-4 text-emerald-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                </svg>
                <span>已成功下載並封裝 ${attFiles.length} 個官方附件（PDF / 文件）！</span>
            </span>
            <span class="text-emerald-700 font-mono text-[11px] font-bold">附件下載成功</span>
        `;
        downloadedFilesList.appendChild(attDiv);
    }
    // 2. If announcement attachment is RESTRICTED ("限簽收人員下載")
    else if (data.is_restricted_attachment || (lastOcrResult && lastOcrResult.is_restricted_attachment)) {
        const rfn = data.restricted_attachment_name || (lastOcrResult && lastOcrResult.attachment_name) || "研習實施計畫等官方附檔";
        const signer = data.school_signer || (lastOcrResult && lastOcrResult.school_signer) || "何奕潔 老師";
        const user = data.logged_in_user || "西港成功國小 謝佩純 老師";

        const restrDiv = document.createElement("div");
        restrDiv.className = "col-span-full p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 space-y-2.5 shadow-sm";
        restrDiv.innerHTML = `
            <div class="font-bold flex items-center space-x-1.5 text-rose-800 text-sm">
                <svg class="w-4 h-4 text-rose-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path>
                </svg>
                <span>【公文附檔屬「限簽收人員下載」】</span>
            </div>
            <div class="text-rose-900 space-y-1 leading-relaxed">
                <p>經查本公告官方夾帶附檔：<b class="text-rose-950 font-mono bg-rose-100/70 px-1.5 py-0.5 rounded">${rfn}</b></p>
                <p>臺南市教育局官方設定此附檔為<b>「限簽收人員下載」</b>（貴校本案簽收主管：<b>${signer}</b>）。</p>
                <p class="text-slate-600 text-[11px]">目前登入之教網帳號（<b>${user}</b>）非本案簽收人，因此官方系統未釋出下載鏈結。系統已先行為您完整歸檔簽收聯與公文文字摘要！</p>
            </div>
            <div class="pt-1 flex flex-wrap gap-2 items-center">
                <a href="https://bulletin.tn.edu.tw/ViewDetail.aspx?bid=${data.bulletin_id}" target="_blank" class="inline-flex items-center px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold shadow-sm transition-colors text-xs">
                    <svg class="w-3.5 h-3.5 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"></path></svg>
                    前往官方公告頁面
                </a>
                <button type="button" id="btnOpenSignerSettings" class="inline-flex items-center px-3 py-1.5 bg-white border border-rose-300 text-rose-700 hover:bg-rose-100/70 rounded-lg font-bold transition-colors text-xs">
                    切換簽收人帳號登入
                </button>
            </div>
            <div id="supplementDropZone" class="mt-2 p-3 border-2 border-dashed border-rose-300 rounded-xl bg-white/80 hover:bg-rose-100/40 cursor-pointer text-center transition-colors">
                <p class="font-bold text-rose-700 text-xs">📥 手動已取得該附檔？點此選擇檔案或拖曳進此處，自動補入本公告資料夾！</p>
                <input type="file" id="supplementFileInput" class="hidden" />
            </div>
        `;
        downloadedFilesList.appendChild(restrDiv);

        setTimeout(() => {
            const dropBox = document.getElementById("supplementDropZone");
            const fileInputElem = document.getElementById("supplementFileInput");
            const btnOpenSigner = document.getElementById("btnOpenSignerSettings");

            if (btnOpenSigner) {
                btnOpenSigner.addEventListener("click", () => {
                    if (btnSettings) btnSettings.click();
                });
            }

            if (dropBox && fileInputElem) {
                dropBox.addEventListener("click", () => fileInputElem.click());
                fileInputElem.addEventListener("change", (e) => {
                    if (e.target.files && e.target.files[0]) {
                        handleSupplementalFile(e.target.files[0], data.bulletin_id);
                    }
                });
                dropBox.addEventListener("dragover", (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    dropBox.classList.add("bg-rose-100");
                });
                dropBox.addEventListener("dragleave", (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    dropBox.classList.remove("bg-rose-100");
                });
                dropBox.addEventListener("drop", (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    dropBox.classList.remove("bg-rose-100");
                    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
                        handleSupplementalFile(e.dataTransfer.files[0], data.bulletin_id);
                    }
                });
            }
        }, 50);
    }
    // 3. Genuine Text-Only Announcement
    else if (data.is_text_only || (attFiles.length === 0 && !data.isStaticNotice)) {
        const textOnlyDiv = document.createElement("div");
        textOnlyDiv.className = "col-span-full p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-1";
        textOnlyDiv.innerHTML = `
            <div class="font-bold flex items-center space-x-1 text-amber-800">
                <svg class="w-4 h-4 text-amber-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                </svg>
                <span>【官方公告狀態：純文字公文，無夾帶附檔】</span>
            </div>
            <p class="text-amber-800 leading-relaxed">
                經查臺南市教育局官方系統，公告 <b>[${data.bulletin_id}]</b> 官方權限設定為「<b>下載 X</b>」，公文發佈單位<b>本來就沒有上傳任何附件檔案</b>。<br>
                系統已自動為您完整歸檔「簽收聯截圖」與「公文內容文字摘要」！
            </p>
        `;
        downloadedFilesList.appendChild(textOnlyDiv);
    }

    // 2. If static notice on GitHub Pages
    if (data.isStaticNotice) {
        const noticeDiv = document.createElement("div");
        noticeDiv.className = "col-span-full p-4 bg-indigo-50 border border-indigo-200 rounded-xl text-xs text-indigo-900 space-y-2";
        noticeDiv.innerHTML = `
            <div class="font-bold flex items-center space-x-1.5 text-indigo-800 text-sm">
                <svg class="w-4 h-4 text-indigo-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                </svg>
                <span>💡 GitHub Pages 純前端模式附檔說明</span>
            </div>
            <p class="text-indigo-800 leading-relaxed">
                GitHub Pages 純前端網頁受限於瀏覽器跨網域安全政策 (CORS)，無法在前端無伺服器下直接抓取教育局官方附檔。<br>
                <b>【解決方式】</b>：若本公告含有附檔，請點擊下方按鈕前往官方頁面下載；若需手機/線上「全自動抓取附檔打包 ZIP」，建議將本專案 1 鍵免費部署到 Vercel 雲端伺服器！
            </p>
            <div class="pt-1 flex flex-wrap gap-2">
                <a href="https://bulletin.tn.edu.tw/ViewDetail.aspx?bid=${data.bulletin_id}" target="_blank" class="inline-flex items-center px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold shadow-sm transition-colors">
                    <svg class="w-3.5 h-3.5 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"></path></svg>
                    前往官方公告頁面下載附檔
                </a>
            </div>
        `;
        downloadedFilesList.appendChild(noticeDiv);
    }

    files.forEach(f => {
        const fileDiv = document.createElement("div");
        fileDiv.className = "flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs hover:bg-blue-50/50 transition-colors";
        
        let iconColor = "text-blue-500";
        if (f.filename.endsWith(".pdf")) iconColor = "text-rose-500";
        else if (f.filename.endsWith(".txt")) iconColor = "text-emerald-500";
        else if (f.filename.endsWith(".jpg") || f.filename.endsWith(".png")) iconColor = "text-purple-500";

        fileDiv.innerHTML = `
            <div class="flex items-center space-x-2 truncate pr-2">
                <svg class="w-4 h-4 ${iconColor} flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"></path>
                </svg>
                <span class="truncate font-medium text-slate-800" title="${f.filename}">${f.filename}</span>
            </div>
            <span class="text-[11px] text-slate-400 font-mono whitespace-nowrap">${formatBytes(f.size)}</span>
        `;
        downloadedFilesList.appendChild(fileDiv);
    });

    resultCard.classList.remove("hidden");
    resultCard.scrollIntoView({ behavior: "smooth" });
}

function loadHistory() {
    if (!isServerMode || isCloudBackend) {
        historyList.innerHTML = `<div class="text-center py-6 text-slate-400 text-xs">線上模式請於瀏覽器下載紀錄中檢視 ZIP 檔案</div>`;
        return;
    }
    historyList.innerHTML = `<div class="text-center py-6 text-slate-400 text-xs">載入歷史紀錄中...</div>`;
    fetch(getApiUrl("/api/history"))
        .then(r => r.json())
        .then(data => {
            const list = data.history || [];
            if (list.length === 0) {
                historyList.innerHTML = `<div class="text-center py-6 text-slate-400 text-xs">目前尚無歸檔紀錄</div>`;
                return;
            }

            historyList.innerHTML = "";
            list.forEach(item => {
                const itemDiv = document.createElement("div");
                itemDiv.className = "p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between text-xs hover:border-blue-300 transition-colors";
                itemDiv.innerHTML = `
                    <div class="space-y-1 truncate pr-4">
                        <div class="flex items-center space-x-2">
                            <span class="px-2 py-0.5 bg-blue-100 text-blue-800 font-bold rounded font-mono text-[11px]">${item.bulletin_id}</span>
                            <span class="font-bold text-slate-800 truncate">${item.title || item.folder_name}</span>
                        </div>
                        <p class="text-[11px] text-slate-400 truncate">${item.folder_path}</p>
                    </div>
                    <div class="flex items-center space-x-2 flex-shrink-0">
                        <button class="btn-open-hist px-3 py-1.5 bg-white border border-slate-300 hover:bg-blue-50 hover:text-blue-600 rounded-lg text-slate-700 font-medium transition-colors" data-path="${item.folder_path}">
                            開啟
                        </button>
                        <a href="${getApiUrl('/api/zip/' + item.bulletin_id)}" class="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 rounded-lg text-slate-700 font-medium transition-colors">
                            ZIP
                        </a>
                    </div>
                `;
                historyList.appendChild(itemDiv);
            });

            document.querySelectorAll(".btn-open-hist").forEach(btn => {
                btn.addEventListener("click", () => {
                    const fpath = btn.getAttribute("data-path");
                    fetch(getApiUrl("/api/open-folder"), {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ folder_path: fpath })
                    });
                });
            });
        })
        .catch(err => {
            historyList.innerHTML = `<div class="text-center py-4 text-red-500 text-xs">載入紀錄失敗: ${err}</div>`;
        });
}

function resetInterface() {
    if (autoDownloadBadge) autoDownloadBadge.classList.add("hidden");
    fileInput.value = "";
    uploadPrompt.classList.remove("hidden");
    previewContainer.classList.add("hidden");
    step2Card.classList.add("hidden");
    resultCard.classList.add("hidden");
    downloadProgress.classList.add("hidden");
    lastOcrResult = null;
    currentScreenshotPath = null;
    currentImageBase64 = null;
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

// ==========================================
// Batch Processing Engine
// ==========================================
let isBatchRunning = false;
let currentBatchList = [];

function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = (err) => reject(err);
        reader.readAsDataURL(file);
    });
}

function runClientOcrPromise(dataUrl) {
    if (typeof Tesseract === "undefined") {
        return Promise.resolve({ success: false, bulletin_id: "" });
    }
    return recognizeBulletinInBrowser(dataUrl, null)
        .catch(() => ({ success: false, bulletin_id: "" }));
}

function getStatusBadgeHtml(item) {
    switch (item.status) {
        case 'queued':
            return `<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-200 text-slate-700 whitespace-nowrap">⏳ 排隊中</span>`;
        case 'ocr':
            return `<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-100 text-blue-700 animate-pulse whitespace-nowrap">🔍 辨識中...</span>`;
        case 'downloading':
            return `<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-700 animate-pulse whitespace-nowrap">📥 下載中...</span>`;
        case 'success':
            const attCount = (item.downloaded_files || []).filter(f => f.type === "公告附件").length;
            return `<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 whitespace-nowrap">✅ 歸檔完成 (${attCount} 附檔)</span>`;
        case 'restricted':
            return `<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300 whitespace-nowrap" title="限簽收人員下載（${item.school_signer || '指定主管'}）">⚠️ 附檔受限（限簽收人）</span>`;
        case 'text_only':
            return `<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300 whitespace-nowrap">ℹ️ 純文字公文</span>`;
        case 'error':
            return `<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-red-100 text-red-700 border border-red-300 whitespace-nowrap" title="${item.error_msg}">❌ 異常</span>`;
        default:
            return `<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-200 text-slate-700 whitespace-nowrap">等待中</span>`;
    }
}

function getBatchRowInnerHtml(item) {
    const badgeHtml = getStatusBadgeHtml(item);
    let actionsHtml = "";
    if (item.folder_path && isServerMode && !isCloudBackend) {
        actionsHtml += `
            <button type="button" class="btn-batch-open px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg text-xs font-bold text-slate-700 transition-colors shadow-sm whitespace-nowrap" data-path="${item.folder_path}">
                📂 開啟
            </button>
        `;
    }
    if (item.bulletin_id) {
        actionsHtml += `
            <a href="${getApiUrl('/api/zip/' + item.bulletin_id)}" class="px-2.5 py-1 bg-blue-50 border border-blue-200 hover:bg-blue-100 text-blue-700 rounded-lg text-xs font-bold transition-colors shadow-sm whitespace-nowrap">
                ZIP
            </a>
            <a href="https://bulletin.tn.edu.tw/ViewDetail.aspx?bid=${item.bulletin_id}" target="_blank" class="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-xs font-semibold transition-colors" title="前往官方公告頁面">
                ↗
            </a>
        `;
    }

    return `
        <div class="flex items-center space-x-3 truncate">
            <img src="${item.thumbUrl}" alt="截圖" class="w-12 h-12 object-cover rounded-lg border border-slate-200 shadow-sm flex-shrink-0 bg-white">
            <div class="space-y-0.5 truncate pr-2">
                <div class="flex items-center space-x-2">
                    <span class="text-xs font-bold text-slate-400 font-mono">#${item.index}</span>
                    ${item.bulletin_id ? `<span class="px-2 py-0.5 bg-blue-100 text-blue-800 font-bold rounded font-mono text-xs">${item.bulletin_id}</span>` : `<span class="px-2 py-0.5 bg-slate-200 text-slate-600 font-bold rounded font-mono text-xs">--</span>`}
                    <span class="font-bold text-xs text-slate-800 truncate" title="${item.title || item.name}">${item.title || item.name}</span>
                </div>
                <div class="text-[11px] text-slate-400 flex items-center space-x-2 truncate">
                    ${item.office ? `<span>${item.office}</span><span>•</span>` : ""}
                    <span class="truncate">${item.name} (${formatBytes(item.size)})</span>
                    ${item.school_signer ? `<span class="text-rose-600 font-semibold">• 簽收人: ${item.school_signer}</span>` : ""}
                    ${item.error_msg ? `<span class="text-red-500 font-semibold">• ${item.error_msg}</span>` : ""}
                </div>
            </div>
        </div>
        <div class="flex items-center space-x-2 flex-shrink-0 self-end sm:self-center">
            ${badgeHtml}
            ${actionsHtml}
        </div>
    `;
}

function renderBatchList() {
    if (!batchItemsList) return;
    batchItemsList.innerHTML = "";
    if (batchListCount) batchListCount.textContent = `共 ${currentBatchList.length} 筆`;

    currentBatchList.forEach(item => {
        const row = document.createElement("div");
        row.id = `batchRow_${item.index}`;
        row.className = "flex flex-col sm:flex-row sm:items-center justify-between p-3.5 bg-slate-50 border border-slate-200 rounded-xl gap-3 hover:border-indigo-300 transition-colors shadow-sm";
        row.innerHTML = getBatchRowInnerHtml(item);
        batchItemsList.appendChild(row);
    });
    bindBatchRowEvents();
}

function updateBatchItemRow(item) {
    const row = document.getElementById(`batchRow_${item.index}`);
    if (row) {
        row.innerHTML = getBatchRowInnerHtml(item);
        bindBatchRowEvents();
    }
}

function bindBatchRowEvents() {
    document.querySelectorAll(".btn-batch-open").forEach(btn => {
        btn.onclick = (e) => {
            e.stopPropagation();
            const p = btn.getAttribute("data-path");
            if (p) {
                fetch(getApiUrl("/api/open-folder"), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ folder_path: p })
                });
            }
        };
    });
}

function updateBatchStats() {
    const total = currentBatchList.length;
    const successCount = currentBatchList.filter(i => i.status === 'success' || i.status === 'text_only').length;
    const restrictedCount = currentBatchList.filter(i => i.status === 'restricted').length;
    const errorCount = currentBatchList.filter(i => i.status === 'error').length;

    if (batchBadgeTotal) batchBadgeTotal.textContent = `總計: ${total}`;
    if (batchBadgeSuccess) batchBadgeSuccess.textContent = `✅ 完成: ${successCount}`;
    if (batchBadgeRestricted) batchBadgeRestricted.textContent = `⚠️ 受限: ${restrictedCount}`;
    if (batchBadgeError) batchBadgeError.textContent = `❌ 異常: ${errorCount}`;
}

function updateBatchProgress(current, total, statusText) {
    const pct = (total === 0) ? 0 : Math.round((current / total) * 100);
    if (batchProgressPercent) batchProgressPercent.textContent = `${pct}%`;
    if (batchProgressBar) batchProgressBar.style.width = `${pct}%`;
    if (batchProgressStatus) {
        if (current >= total) {
            batchProgressStatus.innerHTML = `<span class="text-emerald-700 font-bold">${statusText}</span>`;
        } else {
            batchProgressStatus.innerHTML = `
                <svg class="animate-spin w-4 h-4 text-indigo-600 flex-shrink-0" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
                </svg>
                <span>${statusText}</span>
            `;
        }
    }
}

async function startBatchProcess(files) {
    if (isBatchRunning) {
        alert("目前已有批次任務正在執行中，請稍候...");
        return;
    }

    isBatchRunning = true;

    // Hide single mode views
    if (uploadPrompt) uploadPrompt.classList.remove("hidden");
    if (previewContainer) previewContainer.classList.add("hidden");
    if (step2Card) step2Card.classList.add("hidden");
    if (resultCard) resultCard.classList.add("hidden");
    if (downloadProgress) downloadProgress.classList.add("hidden");

    // Show batch dashboard & scroll to it
    if (batchDashboard) {
        batchDashboard.classList.remove("hidden");
        batchDashboard.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    currentBatchList = files.map((file, idx) => ({
        index: idx + 1,
        file: file,
        name: file.name,
        size: file.size,
        status: 'queued',
        statusText: '⏳ 排隊中...',
        bulletin_id: '',
        title: '',
        office: '',
        school_signer: '',
        restricted_name: '',
        downloaded_files: [],
        folder_path: '',
        error_msg: '',
        thumbUrl: URL.createObjectURL(file)
    }));

    updateBatchStats();
    renderBatchList();

    const total = currentBatchList.length;

    for (let i = 0; i < total; i++) {
        const item = currentBatchList[i];
        item.status = 'ocr';
        item.statusText = '🔍 OCR 辨識中...';
        updateBatchItemRow(item);
        updateBatchProgress(i, total, `正在辨識第 ${i + 1} / ${total} 張：${item.name}`);

        try {
            // 1. Read Base64 of image
            const base64Data = await readFileAsBase64(item.file);

            // 2. Run OCR
            let ocrRes = null;
            if (isServerMode && !isCloudBackend) {
                const ocrResp = await fetch(getApiUrl("/api/ocr"), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ image: base64Data })
                });
                ocrRes = await ocrResp.json();
            } else {
                ocrRes = await runClientOcrPromise(base64Data);
            }

            if (!ocrRes || !ocrRes.bulletin_id) {
                item.status = 'error';
                item.error_msg = "未能自動辨識出公告編號";
                item.statusText = "❌ 無法辨識編號";
                updateBatchItemRow(item);
                updateBatchStats();
                continue;
            }

            item.bulletin_id = ocrRes.bulletin_id;
            item.title = ocrRes.title || `公告_${item.bulletin_id}`;
            item.office = ocrRes.office || "";
            item.restricted_name = ocrRes.attachment_name || "";

            // 3. Download bulletin & attachments
            item.status = 'downloading';
            item.statusText = `📥 公告 [${item.bulletin_id}] 下載中...`;
            updateBatchItemRow(item);
            updateBatchProgress(i, total, `正在下載第 ${i + 1} / ${total} 篇：[${item.bulletin_id}] ${item.title.slice(0, 20)}...`);

            if (isServerMode) {
                const dlResp = await fetch(getApiUrl("/api/download"), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        bulletin_id: item.bulletin_id,
                        screenshot_base64: base64Data,
                        fallback_meta: ocrRes,
                        cookie: (currentConfig && currentConfig.cookie) || localStorage.getItem("bulletin_cookie") || ""
                    })
                });
                const dlData = await dlResp.json();

                if (dlData.success) {
                    item.folder_path = dlData.folder_path;
                    item.downloaded_files = dlData.downloaded_files || [];
                    item.school_signer = dlData.school_signer || "";

                    let savedDirNote = "";
                    if (dlData.zip_base64) {
                        const byteArray = base64ToUint8Array(dlData.zip_base64);
                        const blob = new Blob([byteArray], { type: "application/zip" });
                        const zipName = dlData.zip_filename || `[${item.bulletin_id}]_公告歸檔.zip`;
                        const subName = dlData.folder_name || zipName.replace(/\.zip$/i, "");
                        try {
                            const fsRes = await saveZipBlobToLocalDirectory(blob, subName, item.bulletin_id);
                            if (fsRes && fsRes.savedToFolder) {
                                item.folder_path = fsRes.displayPath;
                                savedDirNote = "・已直存資料夾";
                            } else {
                                saveAs(blob, zipName);
                            }
                        } catch {
                            saveAs(blob, zipName);
                        }
                    }

                    if (dlData.is_restricted_attachment) {
                        item.status = 'restricted';
                        item.statusText = `⚠️ 附檔受限 (${item.school_signer ? `簽收人：${item.school_signer}` : '限簽收人'})${savedDirNote}`;
                    } else if (dlData.is_text_only) {
                        item.status = 'text_only';
                        item.statusText = `ℹ️ 純文字公文${savedDirNote}`;
                    } else {
                        const attCount = item.downloaded_files.filter(f => f.type === "公告附件").length;
                        item.status = 'success';
                        item.statusText = `✅ 完成 (${attCount} 個附檔)${savedDirNote}`;
                    }
                } else {
                    item.status = 'error';
                    item.error_msg = dlData.error || "下載失敗";
                    item.statusText = `❌ 下載失敗: ${item.error_msg}`;
                }
            } else {
                item.status = 'success';
                item.statusText = "✅ 摘要已產出 (純前端模式)";
            }

        } catch (err) {
            item.status = 'error';
            item.error_msg = err.message || String(err);
            item.statusText = `❌ 錯誤: ${item.error_msg}`;
        }

        updateBatchItemRow(item);
        updateBatchStats();
    }

    isBatchRunning = false;
    updateBatchProgress(total, total, `🎉 批次處理完成！共處理 ${total} 份公告截圖。`);
}
