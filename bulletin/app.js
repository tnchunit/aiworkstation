// Tainan Edu Bulletin Assistant - Dual-Mode Frontend Logic (Local / Vercel Cloud & GitHub Pages)

let isServerMode = false;
let isCloudBackend = false;
let currentConfig = {};
let lastOcrResult = null;
let currentScreenshotPath = null;
let currentImageBase64 = null;
let currentScreenshotPrefix = "簽收聯"; // "簽收聯" (uploaded image) | "公告畫面" (captured from URL)
let pendingUrlCaptureBid = null;
let isUrlCapturing = false;
let customApiBase = localStorage.getItem("custom_backend_url") || "";
const urlApiOverride = (() => {
    try {
        return (new URLSearchParams(window.location.search).get("api") || "").trim();
    } catch {
        return "";
    }
})();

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
const previewStatusLabel = document.getElementById("previewStatusLabel");
const imageFileInfo = document.getElementById("imageFileInfo");
const btnDownloadPreviewImg = document.getElementById("btnDownloadPreviewImg");
const btnChangeImage = document.getElementById("btnChangeImage");
const bulletinUrlInput = document.getElementById("bulletinUrlInput");
const btnPasteUrl = document.getElementById("btnPasteUrl");
const btnSubmitUrl = document.getElementById("btnSubmitUrl");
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
const btnDownloadSnapshotImg = document.getElementById("btnDownloadSnapshotImg");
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
    initSchoolRepostFeature();
});

function getApiUrl(endpoint) {
    if (customApiBase) {
        return customApiBase.replace(/\/+$/, "") + endpoint;
    }
    if (urlApiOverride) {
        return urlApiOverride.replace(/\/+$/, "") + endpoint;
    }
    if (window.location.protocol === 'file:') {
        return 'http://localhost:8088' + endpoint;
    }
    return endpoint;
}

function getSavedCookie() {
    return (currentConfig && currentConfig.cookie) || localStorage.getItem("bulletin_cookie") || "";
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

    if (btnDownloadPreviewImg) {
        btnDownloadPreviewImg.addEventListener("click", (e) => {
            e.stopPropagation();
            downloadCurrentSnapshotImage();
        });
    }

    if (btnDownloadSnapshotImg) {
        btnDownloadSnapshotImg.addEventListener("click", () => {
            downloadCurrentSnapshotImage();
        });
    }

    // Quick Bulletin URL Paste Bar (auto-trigger on paste, just like dragging an image in!)
    if (bulletinUrlInput) {
        const autoResizeUrlInput = () => {
            bulletinUrlInput.style.height = "auto";
            bulletinUrlInput.style.height = Math.min(120, Math.max(40, bulletinUrlInput.scrollHeight)) + "px";
        };
        bulletinUrlInput.addEventListener("input", autoResizeUrlInput);
        bulletinUrlInput.addEventListener("paste", () => {
            setTimeout(() => {
                autoResizeUrlInput();
                const val = bulletinUrlInput.value.trim();
                const bids = extractBulletinIdsFromText(val, true);
                if (bids.length > 0) {
                    handleIncomingBulletinUrls(bids, val);
                }
            }, 30);
        });
        bulletinUrlInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submitBulletinUrlInput();
            }
        });
    }

    if (btnSubmitUrl) {
        btnSubmitUrl.addEventListener("click", submitBulletinUrlInput);
    }

    if (btnPasteUrl) {
        btnPasteUrl.addEventListener("click", async () => {
            try {
                if (!navigator.clipboard || !navigator.clipboard.readText) {
                    if (bulletinUrlInput) {
                        bulletinUrlInput.focus();
                        alert("請直接在左側網址欄按 Ctrl+V 貼上公告網址！");
                    }
                    return;
                }
                const clipText = (await navigator.clipboard.readText() || "").trim();
                if (!clipText) {
                    alert("剪貼簿內目前沒有文字，請先複製公告網址後再試！");
                    return;
                }
                if (bulletinUrlInput) {
                    bulletinUrlInput.value = clipText;
                    bulletinUrlInput.dispatchEvent(new Event("input"));
                }
                const bids = extractBulletinIdsFromText(clipText, true);
                if (bids.length === 0) {
                    alert("剪貼簿內容未包含有效的臺南市教育局公告網址或公告編號：\n" + clipText.slice(0, 120));
                    return;
                }
                handleIncomingBulletinUrls(bids, clipText);
            } catch (err) {
                if (bulletinUrlInput) bulletinUrlInput.focus();
                alert("無法直接讀取剪貼簿（瀏覽器權限限制），請在左側網址欄按 Ctrl+V 貼上即可自動下載！");
            }
        });
    }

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
            return;
        }
        if (e.dataTransfer) {
            const droppedText = (e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain") || "").trim();
            const bids = extractBulletinIdsFromText(droppedText, false);
            if (bids.length > 0) {
                if (bulletinUrlInput) {
                    bulletinUrlInput.value = droppedText;
                    bulletinUrlInput.dispatchEvent(new Event("input"));
                }
                handleIncomingBulletinUrls(bids, droppedText);
            }
        }
    });

    // Clipboard Paste (Ctrl+V) anywhere on the page (supports both screenshots & bulletin URLs!)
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
            return;
        }

        // If user is typing/pasting inside another input (e.g. password, cookie, settings), do not hijack
        const activeEl = document.activeElement;
        if (activeEl && activeEl !== bulletinUrlInput) {
            const tag = (activeEl.tagName || "").toUpperCase();
            if (tag === "INPUT" || tag === "TEXTAREA" || activeEl.isContentEditable) {
                return;
            }
        }
        // Let bulletinUrlInput's own paste listener handle pastes directly into it
        if (activeEl === bulletinUrlInput) {
            return;
        }

        const pastedText = e.clipboardData ? (e.clipboardData.getData("text") || "").trim() : "";
        if (!pastedText) return;
        const bids = extractBulletinIdsFromText(pastedText, false);
        if (bids.length > 0) {
            e.preventDefault();
            if (bulletinUrlInput) {
                bulletinUrlInput.value = pastedText;
                bulletinUrlInput.dispatchEvent(new Event("input"));
            }
            handleIncomingBulletinUrls(bids, pastedText);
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
                    if (res.cookie) {
                        currentConfig.cookie = res.cookie;
                        localStorage.setItem("bulletin_cookie", res.cookie);
                    }
                    modalLoginMsg.className = "text-xs font-semibold text-emerald-600 flex-1 ml-3 text-right";
                    modalLoginMsg.textContent = res.message || "登入成功！";
                    detectEnvironment();
                    cfgPassword.value = "";
                    if (pendingUrlCaptureBid) {
                        const resumeBid = pendingUrlCaptureBid;
                        pendingUrlCaptureBid = null;
                        closeSettings();
                        setTimeout(() => handleBulletinUrlSingle(resumeBid), 250);
                    }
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
                    if (res.cookie || cookieVal) {
                        const cVal = res.cookie || cookieVal;
                        currentConfig.cookie = cVal;
                        localStorage.setItem("bulletin_cookie", cVal);
                    }
                    modalCookieMsg.className = "text-xs font-semibold text-emerald-600 mt-1";
                    modalCookieMsg.textContent = res.message || "Cookie 驗證成功並已儲存！";
                    detectEnvironment();
                    if (pendingUrlCaptureBid) {
                        const resumeBid = pendingUrlCaptureBid;
                        pendingUrlCaptureBid = null;
                        closeSettings();
                        setTimeout(() => handleBulletinUrlSingle(resumeBid), 250);
                    }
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
                    if (pendingUrlCaptureBid) {
                        const resumeBid = pendingUrlCaptureBid;
                        pendingUrlCaptureBid = null;
                        setTimeout(() => {
                            handleBulletinUrlSingle(resumeBid);
                        }, 200);
                    } else {
                        setTimeout(() => {
                            startDownloadProcess();
                        }, 200);
                    }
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
                    if (pendingUrlCaptureBid) {
                        const resumeBid = pendingUrlCaptureBid;
                        pendingUrlCaptureBid = null;
                        setTimeout(() => {
                            handleBulletinUrlSingle(resumeBid);
                        }, 200);
                    } else {
                        setTimeout(() => {
                            startDownloadProcess();
                        }, 200);
                    }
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

    currentScreenshotPrefix = "簽收聯";
    pendingUrlCaptureBid = null;

    const reader = new FileReader();
    reader.onload = (e) => {
        const dataUrl = e.target.result;
        currentImageBase64 = dataUrl;

        // Preview
        imagePreview.src = dataUrl;
        if (previewStatusLabel) previewStatusLabel.textContent = "圖檔載入成功";
        if (btnDownloadPreviewImg) btnDownloadPreviewImg.classList.remove("hidden");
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

// ==========================================
// Bulletin URL Paste -> Screen Capture & Auto-Download Engine
// ==========================================
function extractBulletinIdsFromText(rawText, allowBareIds = false) {
    const text = normalizeFullWidthDigits(rawText || "").trim();
    if (!text) return [];

    const ids = [];
    const seen = new Set();
    const pushId = (val) => {
        const clean = String(val || "").trim();
        if (/^[1-9]\d{4,6}$/.test(clean) && !seen.has(clean)) {
            seen.add(clean);
            ids.push(clean);
        }
    };

    // 1. Match full URLs (especially bulletin.tn.edu.tw or *.aspx?...)
    const urlMatches = text.match(/https?:\/\/[^\s"'<>，。；、）)】]+/gi) || [];
    for (const rawUrl of urlMatches) {
        const cleanedUrl = rawUrl.replace(/&amp;/gi, "&");
        // Prioritize bbid= first because Default.aspx links use ViewDetail.aspx?Bid=-1&bbid=300637
        const mBbid = cleanedUrl.match(/[?&]bbid=(\d{4,7})(?:&|#|$)/i);
        if (mBbid) {
            pushId(mBbid[1]);
            continue;
        }
        const mBid = cleanedUrl.match(/[?&]bid=(\d{4,7})(?:&|#|$)/i);
        if (mBid) {
            pushId(mBid[1]);
            continue;
        }
        if (/bulletin\.tn\.edu\.tw/i.test(cleanedUrl)) {
            const mAny = cleanedUrl.match(/[?&](?:id|no)=(\d{4,7})(?:&|#|$)/i);
            if (mAny) pushId(mAny[1]);
        }
    }

    // 2. Match bare query fragments like "bbid=300637" or "bid=300625"
    if (ids.length === 0) {
        for (const m of text.matchAll(/(?:^|[?&\s])(?:bbid|bid)=(\d{4,7})(?=$|[&\s#])/gi)) {
            pushId(m[1]);
        }
    }

    // 3. When explicitly entered in the URL input box, also accept bare 5~7 digit IDs
    if (ids.length === 0 && allowBareIds) {
        const tokens = text.split(/[\s,，、;；]+/).filter(Boolean);
        for (const tok of tokens) {
            if (/^[1-9]\d{4,6}$/.test(tok)) {
                pushId(tok);
            }
        }
    }

    return ids;
}

function submitBulletinUrlInput() {
    if (!bulletinUrlInput) return;
    const raw = bulletinUrlInput.value.trim();
    if (!raw) {
        bulletinUrlInput.focus();
        alert("請貼上臺南市教育局公告網址（例如：https://bulletin.tn.edu.tw/ViewDetail.aspx?bid=300625）！");
        return;
    }
    const bids = extractBulletinIdsFromText(raw, true);
    if (bids.length === 0) {
        alert("無法從輸入內容解析出公告編號，請確認貼上的是臺南市教育局公告網址（含 bid= 或 bbid=）或 6 碼公告編號！");
        bulletinUrlInput.focus();
        return;
    }
    handleIncomingBulletinUrls(bids, raw);
}

function handleIncomingBulletinUrls(bids, rawText = "") {
    if (!bids || bids.length === 0) return;
    if (bids.length === 1 && !isBatchRunning) {
        if (batchDashboard) batchDashboard.classList.add("hidden");
        handleBulletinUrlSingle(bids[0], rawText);
    } else {
        startBatchUrlProcess(bids);
    }
}

function enrichBulletinInfoFromRawHtml(info) {
    if (!info || !info.html_raw || typeof DOMParser === "undefined") return info;
    try {
        const doc = new DOMParser().parseFromString(info.html_raw, "text/html");
        const rows = Array.from(doc.querySelectorAll("tr"));
        for (const tr of rows) {
            const parts = Array.from(tr.querySelectorAll("td, th"))
                .map(el => (el.textContent || "").replace(/\s+/g, " ").trim())
                .filter(Boolean);
            const joined = parts.join(" | ");
            if (!joined) continue;

            if (!info.office && /公[告佈布]單位/.test(joined)) {
                const m = joined.match(/公[告佈布]單位[:：\s|]*([^|]+)/);
                if (m) info.office = m[1].trim();
            }
            if (!info.poster && /公告人/.test(joined)) {
                const m = joined.match(/公告人[:：\s|]+(.+)$/);
                if (m) {
                    info.poster = m[1]
                        .replace(/\s*\|\s*/g, " ")
                        .split(/(?:公[告佈布]單位|公告期間|發佈日|公文文號|受文單位)[:：]/)[0]
                        .trim();
                }
            }
            if (!info.date_range && /公告期間/.test(joined)) {
                const m = joined.match(/公告期間[:：\s|]*([^|]+)/);
                if (m) info.date_range = m[1].trim();
            }
            if (!info.date_posted && /發佈(?:日|時間)/.test(joined)) {
                const m = joined.match(/發佈(?:日|時間)[:：\s|]*([^|]+)/);
                if (m) info.date_posted = m[1].trim();
            }
            if ((!info.doc_no || info.doc_no === "") && /公文文號/.test(joined)) {
                const m = joined.match(/公文文號[:：\s|]*([^|]+)/);
                if (m) info.doc_no = m[1].trim();
            }
            if (!info.sign_status && /簽收/.test(joined)) {
                const m = joined.match(/(準時簽收|逾期簽收|已簽收|未簽收|免簽收|尚未登入)/);
                if (m) info.sign_status = m[1].trim();
            }
            if (!info.recipients && /受文單位/.test(joined)) {
                const m = joined.match(/受文單位[:：\s|]+(.+)$/);
                if (m) info.recipients = m[1].replace(/\s*\|\s*/g, " ").trim();
            }
        }
    } catch (e) {
        console.warn("enrichBulletinInfoFromRawHtml skipped:", e);
    }
    return info;
}

async function fetchBulletinDetail(bid) {
    const cookie = getSavedCookie();
    if (isCloudBackend) {
        const res = await fetch(getApiUrl("/api/bulletin"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ bulletin_id: String(bid), cookie })
        });
        const data = await res.json();
        return enrichBulletinInfoFromRawHtml(data);
    }
    const headers = {};
    if (cookie && !isServerMode) headers["X-Bulletin-Cookie"] = cookie;
    const res = await fetch(getApiUrl("/api/bulletin/" + encodeURIComponent(bid)), { headers });
    const data = await res.json();
    return enrichBulletinInfoFromRawHtml(data);
}

function wrapCanvasText(ctx, text, maxWidth) {
    const out = [];
    const paragraphs = String(text || "").replace(/\r\n/g, "\n").split("\n");
    for (const para of paragraphs) {
        if (!para.trim()) {
            out.push("");
            continue;
        }
        let line = "";
        for (let i = 0; i < para.length; i++) {
            const ch = para[i];
            const test = line + ch;
            if (ctx.measureText(test).width > maxWidth && line.length > 0) {
                out.push(line);
                line = ch;
            } else {
                line = test;
            }
        }
        if (line) out.push(line);
    }
    return out;
}

function formatCaptureTimestamp() {
    const d = new Date();
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    const day = d.getDate();
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    const ss = String(d.getSeconds()).padStart(2, "0");
    return `${y}/${m}/${day} ${hh}:${mm}:${ss} 擷取備查`;
}

function renderBulletinSnapshotToDataUrl(info, sourceUrl = "") {
    const bid = String((info && info.bulletin_id) || "").trim();
    const title = (info && info.title) || `臺南市教育局公告 ${bid}`;
    const office = (info && info.office) || "--";
    const poster = (info && info.poster) || "--";
    const dateRange = (info && info.date_range) || "--";
    const datePosted = (info && info.date_posted) || "--";
    const docNo = (info && info.doc_no) || "無";
    const signStatus = (info && info.sign_status) || "線上擷取";
    const recipients = (info && info.recipients) || "";
    const contentText = (info && info.content_text) || "(本公告無文字內容或為純網頁連結模式)";
    const attachments = Array.isArray(info && info.attachments) ? info.attachments : [];
    const rules = Array.isArray(info && info.rules) ? info.rules : [];
    const isRestricted = Boolean(info && info.is_restricted_attachment);
    const restrictedFn = (info && info.restricted_filename) || "";
    const schoolSigner = (info && info.school_signer) || "";
    const officialUrl = `https://bulletin.tn.edu.tw/ViewDetail.aspx?bid=${bid}`;
    const captureStamp = formatCaptureTimestamp();

    const W = 1120;
    const PAD = 32;
    const INNER_W = W - PAD * 2;
    const FONT_FAMILY = `"Microsoft JhengHei", "PingFang TC", "Noto Sans TC", "Heiti TC", sans-serif`;

    // Measure pass using offscreen canvas
    const measureCanvas = document.createElement("canvas");
    const mctx = measureCanvas.getContext("2d");

    const titleFont = `700 22px ${FONT_FAMILY}`;
    const metaLabelFont = `700 15px ${FONT_FAMILY}`;
    const metaValFont = `500 15px ${FONT_FAMILY}`;
    const bodyFont = `400 16px ${FONT_FAMILY}`;
    const smallFont = `400 14px ${FONT_FAMILY}`;

    // Wrap title
    mctx.font = titleFont;
    const titleLines = wrapCanvasText(mctx, title, INNER_W - 150);
    const titleRowH = Math.max(54, titleLines.length * 32 + 24);

    // Wrap attachments text
    let attDisplay = "無（本公告未夾帶附件）";
    if (attachments.length > 0) {
        attDisplay = attachments.map((a, idx) => `📎 ${a.filename || `附件${idx + 1}`}`).join("　　");
    } else if (isRestricted) {
        attDisplay = `⚠️ 限簽收人員下載：${restrictedFn || "官方附檔"}${schoolSigner ? `（簽收人：${schoolSigner}）` : ""}`;
    }
    mctx.font = metaValFont;
    const attLines = wrapCanvasText(mctx, attDisplay, INNER_W - 150);
    const attRowH = Math.max(46, attLines.length * 24 + 22);

    // Wrap body content (clamp extreme length to keep canvas under browser limit)
    mctx.font = bodyFont;
    let bodyLines = wrapCanvasText(mctx, contentText, INNER_W - 44);
    if (bodyLines.length > 160) {
        bodyLines = bodyLines.slice(0, 160);
        bodyLines.push("……（內文過長，完整內容已同步存於 公告內容_" + bid + ".txt）");
    }
    const bodyRowH = Math.max(110, bodyLines.length * 27 + 44);

    // Wrap recipients (optional)
    let recLines = [];
    let recRowH = 0;
    if (recipients) {
        mctx.font = smallFont;
        recLines = wrapCanvasText(mctx, recipients, INNER_W - 150);
        if (recLines.length > 6) {
            recLines = recLines.slice(0, 6);
            recLines[5] = recLines[5].slice(0, -3) + "……";
        }
        recRowH = Math.max(44, recLines.length * 22 + 20);
    }

    const headerH = 66;
    const metaRowH = 44;
    const rulesRowH = rules.length > 0 ? 40 : 0;
    const footerH = 42;
    const totalH = Math.min(
        5600,
        PAD + headerH + metaRowH * 3 + titleRowH + attRowH + bodyRowH + recRowH + rulesRowH + footerH + PAD
    );

    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = W * scale;
    canvas.height = totalH * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);

    // Page background
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, totalH);

    // Outer table frame
    const tableTop = PAD;
    const tableH = totalH - PAD * 2;
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(PAD, tableTop, INNER_W, tableH);

    let y = tableTop;

    // 1. Header bar
    const grad = ctx.createLinearGradient(PAD, y, PAD + INNER_W, y);
    grad.addColorStop(0, "#1e3a8a");
    grad.addColorStop(1, "#2563eb");
    ctx.fillStyle = grad;
    ctx.fillRect(PAD, y, INNER_W, headerH);

    ctx.fillStyle = "#ffffff";
    ctx.font = `700 22px ${FONT_FAMILY}`;
    ctx.textBaseline = "middle";
    ctx.fillText("臺南市教育局教育公告", PAD + 20, y + headerH / 2);

    // Bulletin ID badge on header right
    const bidBadgeText = `公告編號：${bid}`;
    ctx.font = `700 18px ${FONT_FAMILY}`;
    const bidBadgeW = ctx.measureText(bidBadgeText).width + 28;
    const bidBadgeX = PAD + INNER_W - bidBadgeW - 18;
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.fillRect(bidBadgeX, y + 14, bidBadgeW, 38);
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.lineWidth = 1;
    ctx.strokeRect(bidBadgeX, y + 14, bidBadgeW, 38);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(bidBadgeText, bidBadgeX + 14, y + headerH / 2);

    y += headerH;

    // Helper for 2-column metadata rows
    const halfW = INNER_W / 2;
    const labelW = 118;
    const drawMetaPairRow = (l1, v1, l2, v2, options = {}) => {
        ctx.fillStyle = "#f1f5f9";
        ctx.fillRect(PAD, y, labelW, metaRowH);
        ctx.fillRect(PAD + halfW, y, labelW, metaRowH);

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(PAD + labelW, y, halfW - labelW, metaRowH);
        ctx.fillRect(PAD + halfW + labelW, y, halfW - labelW, metaRowH);

        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(PAD, y + metaRowH);
        ctx.lineTo(PAD + INNER_W, y + metaRowH);
        ctx.moveTo(PAD + labelW, y);
        ctx.lineTo(PAD + labelW, y + metaRowH);
        ctx.moveTo(PAD + halfW, y);
        ctx.lineTo(PAD + halfW, y + metaRowH);
        ctx.moveTo(PAD + halfW + labelW, y);
        ctx.lineTo(PAD + halfW + labelW, y + metaRowH);
        ctx.stroke();

        ctx.textBaseline = "middle";
        ctx.font = metaLabelFont;
        ctx.fillStyle = "#334155";
        ctx.fillText(l1, PAD + 14, y + metaRowH / 2);
        ctx.fillText(l2, PAD + halfW + 14, y + metaRowH / 2);

        ctx.font = metaValFont;
        ctx.fillStyle = "#0f172a";
        ctx.fillText(String(v1).slice(0, 42), PAD + labelW + 14, y + metaRowH / 2);

        if (options.rightStamp) {
            ctx.fillText(String(v2).slice(0, 18), PAD + halfW + labelW + 14, y + metaRowH / 2);
            // Red-bordered official capture timestamp stamp
            ctx.font = `600 13px ${FONT_FAMILY}`;
            const stW = ctx.measureText(options.rightStamp).width + 16;
            const stX = PAD + INNER_W - stW - 12;
            ctx.strokeStyle = "#b91c1c";
            ctx.lineWidth = 1.2;
            ctx.strokeRect(stX, y + 8, stW, metaRowH - 16);
            ctx.fillStyle = "#b91c1c";
            ctx.fillText(options.rightStamp, stX + 8, y + metaRowH / 2);
        } else {
            ctx.fillText(String(v2).slice(0, 42), PAD + halfW + labelW + 14, y + metaRowH / 2);
        }

        y += metaRowH;
    };

    drawMetaPairRow("公告單位", office, "公告人", poster);
    drawMetaPairRow("公告期間", dateRange, "發佈時間", datePosted);
    drawMetaPairRow("簽收狀態", signStatus, "公文文號", docNo, { rightStamp: captureStamp });

    // 2. Full-width Title Row
    ctx.fillStyle = "#eff6ff";
    ctx.fillRect(PAD, y, labelW, titleRowH);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(PAD + labelW, y, INNER_W - labelW, titleRowH);
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD, y + titleRowH);
    ctx.lineTo(PAD + INNER_W, y + titleRowH);
    ctx.moveTo(PAD + labelW, y);
    ctx.lineTo(PAD + labelW, y + titleRowH);
    ctx.stroke();

    ctx.font = metaLabelFont;
    ctx.fillStyle = "#1e3a8a";
    ctx.textBaseline = "middle";
    ctx.fillText("公告標題", PAD + 14, y + titleRowH / 2);

    ctx.font = titleFont;
    ctx.fillStyle = "#0f172a";
    ctx.textBaseline = "top";
    const titleStartY = y + (titleRowH - titleLines.length * 32) / 2 + 4;
    titleLines.forEach((line, idx) => {
        ctx.fillText(line, PAD + labelW + 16, titleStartY + idx * 32);
    });
    y += titleRowH;

    // 3. Attachments Row
    ctx.fillStyle = "#f1f5f9";
    ctx.fillRect(PAD, y, labelW, attRowH);
    ctx.fillStyle = isRestricted ? "#fff1f2" : "#ffffff";
    ctx.fillRect(PAD + labelW, y, INNER_W - labelW, attRowH);
    ctx.strokeStyle = "#cbd5e1";
    ctx.beginPath();
    ctx.moveTo(PAD, y + attRowH);
    ctx.lineTo(PAD + INNER_W, y + attRowH);
    ctx.moveTo(PAD + labelW, y);
    ctx.lineTo(PAD + labelW, y + attRowH);
    ctx.stroke();

    ctx.font = metaLabelFont;
    ctx.fillStyle = "#334155";
    ctx.textBaseline = "middle";
    ctx.fillText("公告附件", PAD + 14, y + attRowH / 2);

    ctx.font = metaValFont;
    ctx.fillStyle = attachments.length > 0 ? "#1d4ed8" : (isRestricted ? "#be123c" : "#64748b");
    ctx.textBaseline = "top";
    attLines.forEach((line, idx) => {
        ctx.fillText(line, PAD + labelW + 16, y + 12 + idx * 24);
    });
    y += attRowH;

    // 4. Bulletin Body Content (official #efefe7 warm background!)
    ctx.fillStyle = "#efefe7";
    ctx.fillRect(PAD, y, INNER_W, bodyRowH);
    ctx.strokeStyle = "#cbd5e1";
    ctx.beginPath();
    ctx.moveTo(PAD, y + bodyRowH);
    ctx.lineTo(PAD + INNER_W, y + bodyRowH);
    ctx.stroke();

    ctx.font = bodyFont;
    ctx.fillStyle = "#1e293b";
    ctx.textBaseline = "top";
    bodyLines.forEach((line, idx) => {
        ctx.fillText(line, PAD + 22, y + 20 + idx * 27);
    });
    y += bodyRowH;

    // 5. Optional Recipients Row
    if (recRowH > 0) {
        ctx.fillStyle = "#f1f5f9";
        ctx.fillRect(PAD, y, labelW, recRowH);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(PAD + labelW, y, INNER_W - labelW, recRowH);
        ctx.strokeStyle = "#cbd5e1";
        ctx.beginPath();
        ctx.moveTo(PAD, y + recRowH);
        ctx.lineTo(PAD + INNER_W, y + recRowH);
        ctx.moveTo(PAD + labelW, y);
        ctx.lineTo(PAD + labelW, y + recRowH);
        ctx.stroke();

        ctx.font = metaLabelFont;
        ctx.fillStyle = "#334155";
        ctx.textBaseline = "middle";
        ctx.fillText("受文單位", PAD + 14, y + recRowH / 2);

        ctx.font = smallFont;
        ctx.fillStyle = "#475569";
        ctx.textBaseline = "top";
        recLines.forEach((line, idx) => {
            ctx.fillText(line, PAD + labelW + 16, y + 10 + idx * 22);
        });
        y += recRowH;
    }

    // 6. Optional Permissions Row
    if (rulesRowH > 0) {
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(PAD, y, INNER_W, rulesRowH);
        ctx.strokeStyle = "#cbd5e1";
        ctx.beginPath();
        ctx.moveTo(PAD, y + rulesRowH);
        ctx.lineTo(PAD + INNER_W, y + rulesRowH);
        ctx.stroke();

        const rulesText = "權限設定：" + rules.map(r => `${r.target}（瀏覽 ${r.view} ／ 下載 ${r.download}）`).join("　｜　");
        ctx.font = smallFont;
        ctx.fillStyle = "#475569";
        ctx.textBaseline = "middle";
        ctx.fillText(rulesText, PAD + 16, y + rulesRowH / 2);
        y += rulesRowH;
    }

    // 7. Footer bar with official URL
    ctx.fillStyle = "#f1f5f9";
    ctx.fillRect(PAD, y, INNER_W, footerH);
    ctx.font = `500 13px Consolas, ${FONT_FAMILY}`;
    ctx.fillStyle = "#475569";
    ctx.textBaseline = "middle";
    ctx.fillText(`來源網址：${officialUrl}`, PAD + 16, y + footerH / 2);

    // Re-stroke outer border crisp on top
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(PAD, tableTop, INNER_W, tableH);

    return canvas.toDataURL("image/jpeg", 0.92);
}

function downloadCurrentSnapshotImage() {
    if (!currentImageBase64) return;
    const bid = (inputBulletinId && inputBulletinId.value.trim()) || (lastOcrResult && lastOcrResult.bulletin_id) || "公告";
    const fileName = `${currentScreenshotPrefix}_${bid}.jpg`;
    try {
        const b64 = currentImageBase64.includes(",") ? currentImageBase64.split(",")[1] : currentImageBase64;
        const bytes = base64ToUint8Array(b64);
        const blob = new Blob([bytes], { type: "image/jpeg" });
        if (typeof saveAs === "function") {
            saveAs(blob, fileName);
        } else {
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = fileName;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
    } catch (e) {
        alert("下載畫面圖檔失敗：" + e);
    }
}

async function syncSnapshotToLocalServerIfNeeded(dataUrl) {
    // Local 8088 server reads screenshot_path from disk (written by /api/ocr) instead of screenshot_base64
    if (!isServerMode || isCloudBackend || !dataUrl) return null;
    try {
        const resp = await fetch(getApiUrl("/api/ocr"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ image: dataUrl })
        });
        const data = await resp.json();
        return (data && data.temp_image_path) || null;
    } catch (e) {
        console.warn("Sync snapshot to local 8088 failed:", e);
        return null;
    }
}

async function handleBulletinUrlSingle(bid, rawUrl = "") {
    if (isUrlCapturing) return;
    isUrlCapturing = true;
    currentScreenshotPrefix = "公告畫面";
    currentImageBase64 = null;
    currentScreenshotPath = null;
    pendingUrlCaptureBid = null;

    if (uploadPrompt) uploadPrompt.classList.remove("hidden");
    if (previewContainer) previewContainer.classList.add("hidden");
    if (btnDownloadPreviewImg) btnDownloadPreviewImg.classList.add("hidden");
    step2Card.classList.add("hidden");
    resultCard.classList.add("hidden");
    downloadProgress.classList.add("hidden");
    if (inlineLoginBox) inlineLoginBox.classList.add("hidden");

    ocrLoading.classList.remove("hidden");
    ocrStatusText.textContent = `正在從公告網址擷取 [${bid}] 公告畫面與資訊...`;

    try {
        let info = null;
        if (isServerMode) {
            info = await fetchBulletinDetail(bid);
            if (!info || !info.success) {
                ocrLoading.classList.add("hidden");
                isUrlCapturing = false;
                alert("無法取得公告資訊：" + ((info && info.error) || "請檢查網址或網路連線"));
                return;
            }

            if (info.needs_login) {
                ocrLoading.classList.add("hidden");
                isUrlCapturing = false;
                pendingUrlCaptureBid = String(bid);
                lastOcrResult = {
                    success: true,
                    bulletin_id: String(bid),
                    title: "",
                    office: "",
                    date: "",
                    doc_no: "無",
                    sign_status: "需登入檢視"
                };
                inputBulletinId.value = String(bid);
                ocrTitleDisplay.textContent = "（此為內部限制公告，登入教網後將自動擷取畫面並下載附件）";
                ocrOfficeDisplay.textContent = "--";
                ocrDateDisplay.textContent = "--";
                ocrDocNoDisplay.textContent = "--";
                ocrSignDisplay.textContent = "需登入教網";
                step2Card.classList.remove("hidden");
                if (autoDownloadBadge) autoDownloadBadge.classList.add("hidden");
                if (ocrAttachmentStatus) {
                    ocrAttachmentStatus.innerHTML = `<span class="text-amber-700 font-bold">⚠️ 公告 [${bid}] 為內部限制公告，請先登入教網帳號，登入後將自動擷取公告畫面並下載附檔</span>`;
                }
                if (inlineLoginBox) {
                    inlineLoginBox.classList.remove("hidden");
                    const user = (currentConfig && currentConfig.username) || "chuntn";
                    const inlineUserEl = document.getElementById("inlineLoginUsername");
                    if (inlineUserEl) inlineUserEl.textContent = user;
                    if (inlinePasswordInput) {
                        inlinePasswordInput.value = "";
                        inlinePasswordInput.placeholder = `請輸入 ${user} 的教網 OpenID 密碼`;
                        inlinePasswordInput.focus();
                    }
                    inlineLoginBox.scrollIntoView({ behavior: "smooth", block: "center" });
                }
                return;
            }
        } else {
            // Pure static mode fallback
            info = {
                success: true,
                bulletin_id: String(bid),
                title: `臺南市教育局公告 ${bid}`,
                office: "臺南市教育局",
                poster: "--",
                date_range: "--",
                date_posted: "--",
                doc_no: "無",
                sign_status: "純前端網址模式",
                content_text: `官方公告網址：https://bulletin.tn.edu.tw/ViewDetail.aspx?bid=${bid}\n\n（目前為純前端靜態模式，請點擊下方按鈕前往官方頁面檢視完整內文與附件，或切換至雲端 Vercel／本機 8088 模式以自動抓取完整畫面與附件。）`,
                attachments: [],
                rules: []
            };
        }

        // Render high-res official bulletin screen snapshot image
        ocrStatusText.textContent = `正在繪製公告 [${bid}] 完整畫面圖檔...`;
        const snapshotDataUrl = renderBulletinSnapshotToDataUrl(info, rawUrl);
        currentImageBase64 = snapshotDataUrl;
        currentScreenshotPath = null;

        // Show preview just like dragging an image in!
        const approxKb = Math.max(1, Math.round((snapshotDataUrl.length * 0.75) / 1024));
        imagePreview.src = snapshotDataUrl;
        if (previewStatusLabel) previewStatusLabel.textContent = "公告畫面擷取成功";
        if (btnDownloadPreviewImg) btnDownloadPreviewImg.classList.remove("hidden");
        imageFileInfo.textContent = `公告畫面_${bid}.jpg (${approxKb} KB) • 來自公告網址`;
        uploadPrompt.classList.add("hidden");
        previewContainer.classList.remove("hidden");

        // Prepare structured metadata and enter the exact same Step 2 + auto-download flow!
        const ocrLikeData = {
            success: true,
            bulletin_id: String(bid),
            title: info.title || `公告_${bid}`,
            office: info.office || "--",
            date: info.date_posted || "--",
            doc_no: info.doc_no || "無",
            sign_status: info.sign_status || "線上擷取",
            attachment_name: info.restricted_filename || "",
            is_restricted_attachment: Boolean(info.is_restricted_attachment),
            school_signer: info.school_signer || "",
            from_url: true
        };

        ocrLoading.classList.add("hidden");
        isUrlCapturing = false;
        applyOcrResults(ocrLikeData);
    } catch (err) {
        ocrLoading.classList.add("hidden");
        isUrlCapturing = false;
        alert("擷取公告網址失敗：" + (err && err.message ? err.message : err));
    }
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
async function startDownloadProcess() {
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

        // If connected to local 8088 backend and image came from URL capture (no disk path yet),
        // persist the freshly captured snapshot image to local temp first so 8088 saves it cleanly.
        let screenshotPathToSend = currentScreenshotPath;
        if (!isCloudBackend && !screenshotPathToSend && currentImageBase64) {
            progressStatusText.textContent = `正在寫入公告 [${bid}] 擷取畫面至本機伺服器...`;
            screenshotPathToSend = await syncSnapshotToLocalServerIfNeeded(currentImageBase64);
            currentScreenshotPath = screenshotPathToSend;
            progressStatusText.textContent = `正在連線至臺南教育公告 [${bid}] 下載官方資料與附件...`;
        }

        fetch(getApiUrl("/api/download"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                bulletin_id: bid,
                screenshot_path: screenshotPathToSend,
                screenshot_base64: currentImageBase64,
                screenshot_prefix: currentScreenshotPrefix,
                fallback_meta: lastOcrResult || {},
                cookie: getSavedCookie()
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
            const imgFilename = `${currentScreenshotPrefix}_${bid}.jpg`;
            zipFolder.file(imgFilename, b64Data, { base64: true });
            files.push({
                filename: imgFilename,
                size: Math.round(b64Data.length * 0.75),
                type: currentScreenshotPrefix === "公告畫面" ? "公告畫面截圖" : "簽收憑證截圖"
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
    if (data && data.bulletin_id) {
        window.__lastDownloadedBulletin = data;
    }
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

    if (btnDownloadSnapshotImg) {
        if (currentImageBase64) {
            btnDownloadSnapshotImg.classList.remove("hidden");
        } else {
            btnDownloadSnapshotImg.classList.add("hidden");
        }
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
    if (bulletinUrlInput) {
        bulletinUrlInput.value = "";
        bulletinUrlInput.style.height = "auto";
    }
    uploadPrompt.classList.remove("hidden");
    previewContainer.classList.add("hidden");
    if (btnDownloadPreviewImg) btnDownloadPreviewImg.classList.add("hidden");
    if (btnDownloadSnapshotImg) btnDownloadSnapshotImg.classList.add("hidden");
    if (previewStatusLabel) previewStatusLabel.textContent = "圖檔載入成功";
    step2Card.classList.add("hidden");
    resultCard.classList.add("hidden");
    downloadProgress.classList.add("hidden");
    lastOcrResult = null;
    currentScreenshotPath = null;
    currentImageBase64 = null;
    currentScreenshotPrefix = "簽收聯";
    pendingUrlCaptureBid = null;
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

async function startBatchUrlProcess(bids) {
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

    if (batchDashboard) {
        batchDashboard.classList.remove("hidden");
        batchDashboard.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    const placeholderThumb = "data:image/svg+xml," + encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" rx="12" fill="#eff6ff"/><text x="48" y="54" text-anchor="middle" font-size="28">🔗</text></svg>`
    );

    currentBatchList = bids.map((bid, idx) => ({
        index: idx + 1,
        file: null,
        name: `ViewDetail.aspx?bid=${bid}`,
        size: 0,
        status: 'queued',
        statusText: '⏳ 排隊中...',
        bulletin_id: String(bid),
        title: `公告_${bid}`,
        office: '',
        school_signer: '',
        restricted_name: '',
        downloaded_files: [],
        folder_path: '',
        error_msg: '',
        thumbUrl: placeholderThumb
    }));

    updateBatchStats();
    renderBatchList();

    const total = currentBatchList.length;

    for (let i = 0; i < total; i++) {
        const item = currentBatchList[i];
        item.status = 'ocr';
        item.statusText = '🖼️ 擷取畫面中...';
        updateBatchItemRow(item);
        updateBatchProgress(i, total, `正在擷取第 ${i + 1} / ${total} 篇公告畫面：[${item.bulletin_id}]`);

        try {
            let info = null;
            if (isServerMode) {
                info = await fetchBulletinDetail(item.bulletin_id);
                if (!info || !info.success) {
                    item.status = 'error';
                    item.error_msg = (info && info.error) || "無法取得公告資訊";
                    item.statusText = "❌ 擷取失敗";
                    updateBatchItemRow(item);
                    updateBatchStats();
                    continue;
                }
                if (info.needs_login) {
                    item.status = 'error';
                    item.error_msg = "需登入教網帳號方可檢視與下載";
                    item.statusText = "🔒 需先登入教網";
                    updateBatchItemRow(item);
                    updateBatchStats();
                    continue;
                }
            } else {
                info = {
                    success: true,
                    bulletin_id: item.bulletin_id,
                    title: `臺南市教育局公告 ${item.bulletin_id}`,
                    office: "臺南市教育局",
                    content_text: `官方公告網址：https://bulletin.tn.edu.tw/ViewDetail.aspx?bid=${item.bulletin_id}`,
                    attachments: [],
                    rules: []
                };
            }

            item.title = info.title || `公告_${item.bulletin_id}`;
            item.office = info.office || "";
            item.restricted_name = info.restricted_filename || "";

            const snapshotDataUrl = renderBulletinSnapshotToDataUrl(info);
            item.thumbUrl = snapshotDataUrl;
            item.size = Math.round((snapshotDataUrl.length * 0.75));
            item.name = `公告畫面_${item.bulletin_id}.jpg`;

            item.status = 'downloading';
            item.statusText = `📥 公告 [${item.bulletin_id}] 下載中...`;
            updateBatchItemRow(item);
            updateBatchProgress(i, total, `正在下載第 ${i + 1} / ${total} 篇：[${item.bulletin_id}] ${item.title.slice(0, 20)}...`);

            if (isServerMode) {
                let screenshotPathToSend = null;
                if (!isCloudBackend) {
                    screenshotPathToSend = await syncSnapshotToLocalServerIfNeeded(snapshotDataUrl);
                }

                const dlResp = await fetch(getApiUrl("/api/download"), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        bulletin_id: item.bulletin_id,
                        screenshot_path: screenshotPathToSend,
                        screenshot_base64: snapshotDataUrl,
                        screenshot_prefix: "公告畫面",
                        fallback_meta: {
                            title: info.title || "",
                            office: info.office || "",
                            date: info.date_posted || "",
                            doc_no: info.doc_no || "無",
                            sign_status: info.sign_status || "線上擷取"
                        },
                        cookie: getSavedCookie()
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
                // Pure client-side mode: package snapshot + summary into ZIP
                const prevImg = currentImageBase64;
                const prevPrefix = currentScreenshotPrefix;
                const prevOcr = lastOcrResult;
                currentImageBase64 = snapshotDataUrl;
                currentScreenshotPrefix = "公告畫面";
                lastOcrResult = { bulletin_id: item.bulletin_id, title: item.title, office: item.office };
                await createClientSideZip(item.bulletin_id);
                currentImageBase64 = prevImg;
                currentScreenshotPrefix = prevPrefix;
                lastOcrResult = prevOcr;
                item.status = 'success';
                item.statusText = "✅ 畫面與摘要已打包 (純前端模式)";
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
    updateBatchProgress(total, total, `🎉 批次網址處理完成！共處理 ${total} 篇公告。`);
}

// ==========================================
// School Website Repost Engine (www.cges.tn.edu.tw XOOPS modules/school)
// ==========================================
const SCHOOL_COOKIE_KEY = "cges_school_cookie_v1";
let schoolAuthenticated = false;
let schoolLoggedInUser = "";
let schoolCurrentBid = "";
let schoolOfficialAttachments = [];
let schoolExtraFiles = [];

function getSavedSchoolCookie() {
    try {
        return (localStorage.getItem(SCHOOL_COOKIE_KEY) || "").trim();
    } catch {
        return "";
    }
}

function saveSchoolCookie(val) {
    try {
        if (val) localStorage.setItem(SCHOOL_COOKIE_KEY, val.trim());
        else localStorage.removeItem(SCHOOL_COOKIE_KEY);
    } catch {
        // ignore
    }
}

function escapeSchoolHtml(str) {
    return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

// ==========================================
// XOOPS WCAG 2.1 AA / Taiwan Accessibility Optimizer Engine
// ==========================================
const A11Y_VAGUE_LINK_RE = /^(?:點這[裡裏]|點此|按此|按這[裡裏]|這[裡裏]|連結|網址|詳情|更多|詳細內容|下載|查看|看更多|more|click\s*here|here|link|url|download|details?|read\s*more)$/i;
const A11Y_VAGUE_ALT_RE = /^(?:圖片|照片|圖示|圖檔|logo|image|img|photo|pic|picture|icon|banner|未命名|無|dsc[_-]?\d+|img[_-]?\d+|image\d+)(?:\.[a-z0-9]+)?$/i;

function parseCssColorToRgb(colorStr) {
    const s = String(colorStr || "").trim().toLowerCase();
    if (!s) return null;
    const named = {
        black: [0, 0, 0], white: [255, 255, 255], red: [255, 0, 0], yellow: [255, 255, 0],
        lime: [0, 255, 0], cyan: [0, 255, 255], aqua: [0, 255, 255], magenta: [255, 0, 255],
        silver: [192, 192, 192], gray: [128, 128, 128], grey: [128, 128, 128],
        orange: [255, 165, 0], pink: [255, 192, 203], gold: [255, 215, 0],
        blue: [0, 0, 255], green: [0, 128, 0], navy: [0, 0, 128], purple: [128, 0, 128],
        maroon: [128, 0, 0], teal: [0, 128, 128],
    };
    if (named[s]) return named[s];
    const hex3 = s.match(/^#([0-9a-f]{3})$/i);
    if (hex3) {
        const h = hex3[1];
        return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
    }
    const hex6 = s.match(/^#([0-9a-f]{6})$/i);
    if (hex6) {
        const h = hex6[1];
        return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    const rgb = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
    return null;
}

function calcWcagContrastRatio(rgb1, rgb2) {
    const lum = ([r, g, b]) => {
        const ch = [r, g, b].map(v => {
            const c = v / 255;
            return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
    };
    const l1 = lum(rgb1);
    const l2 = lum(rgb2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function inferAccessibleLinkLabel(href, rawText, nearbyContext, articleTitle) {
    const cleanUrl = String(href || "").trim();
    let label = String(rawText || "").replace(/（\s*另開新視窗\s*）|\(\s*另開新視窗\s*\)/g, "").trim();

    // Detect file extension badge
    const extMatch = cleanUrl.match(/\.(pdf|odt|ods|docx?|xlsx?|pptx?|zip|rar)(?:[?#]|$)/i);
    const extTag = extMatch ? `(${extMatch[1].toUpperCase().replace(/X$/, "")})` : "";

    const isBareUrl = /^https?:\/\//i.test(label) || /^www\./i.test(label);
    const isVague = !label || isBareUrl || A11Y_VAGUE_LINK_RE.test(label);

    if (isVague) {
        const ctx = String(nearbyContext || "").trim();
        const quoted = ctx.match(/[「『【《]([^」』】》]{2,28})[」』】》][^「『【《]{0,14}$/);
        const labeled = ctx.match(/([\u4e00-\u9fffA-Za-z0-9]{2,18})(?:網址|網站|連結|平臺|平台|系統|表單|專區|簡章|報名)[:：\s]*$/);
        let hostLabel = "";
        try {
            const u = new URL(cleanUrl);
            hostLabel = u.hostname.replace(/^www\./, "");
            if (hostLabel.includes("bulletin.tn.edu.tw")) {
                const mBid = cleanUrl.match(/[?&](?:bbid|bid)=(\d+)/i);
                hostLabel = mBid ? `臺南市教育局公告編號 ${mBid[1]}` : "臺南市教育局公告系統";
            } else if (hostLabel.includes("docs.google.com") || hostLabel.includes("forms.gle")) {
                hostLabel = "線上報名／填報表單";
            }
        } catch {
            hostLabel = "外部參考網頁";
        }

        if (quoted && quoted[1]) {
            label = `${quoted[1]}網頁`;
        } else if (labeled && labeled[1]) {
            label = `${labeled[1]}相關網頁`;
        } else if (articleTitle && hostLabel && !hostLabel.includes(".")) {
            label = hostLabel;
        } else {
            const shortTitle = String(articleTitle || "").replace(/[，,、\s]*(?:詳如說明[，,]?)?\s*請查照[。.]?\s*$/g, "").slice(0, 18);
            label = shortTitle ? `${shortTitle}相關網站（${hostLabel}）` : `${hostLabel} 網頁`;
        }
    }

    if (extTag && !label.toUpperCase().includes(extTag)) {
        label = `${label}${extTag}`;
    }
    return label;
}

function inferImplicitSectionHeading(bodyText) {
    const t = String(bodyText || "").trim();
    if (!t) return "";
    if (/跑馬燈|布告欄|網站.*宣導|方式宣導|宣導方式/.test(t)) return "宣導方式";
    if (/參考資源|宣導資源|教材.*連結|影片.*連結|網址如下/.test(t)) return "參考資源";
    if (/報名時間|報名方式|報名連結|上網報名|逕至.*報名/.test(t)) return "報名方式";
    if (/活動時間|辦理時間|研習時間|活動日期/.test(t)) return "活動時間";
    if (/聯絡人|聯絡電話|洽詢|如有疑問/.test(t)) return "聯絡資訊";
    if (/注意事項|配合事項|備註/.test(t)) return "注意事項";
    return "";
}

function normalizeParensZh(str) {
    return String(str || "").replace(/\(/g, "（").replace(/\)/g, "）").trim();
}

function buildCleanLinkTag(href, label) {
    const cleanHref = escapeSchoolHtml(String(href || "").trim());
    const cleanLabel = String(label || "").replace(/（\s*另開新視窗\s*）|\(\s*另開新視窗\s*\)/g, "").trim() || "相關網頁";
    const a11yTip = `${cleanLabel}（另開新視窗）`;
    return `<a href="${cleanHref}" target="_blank" rel="noopener noreferrer" title="${escapeSchoolHtml(a11yTip)}" aria-label="${escapeSchoolHtml(a11yTip)}" style="color:#1d4ed8; text-decoration:underline;">${escapeSchoolHtml(cleanLabel)}</a>`;
}

function parseLinkLabelItemLine(textWithoutMarker, href, articleTitle) {
    // Handles lines like:
    // "交通部交通安全入口網"
    // "大型看板文宣品(請各校於LED、電視等看板播放)"
    // "線上報名網址："
    let cleaned = String(textWithoutMarker || "").replace(/[:：\s\-—]+$/g, "").trim();
    let trailingNote = "";

    const parenMatch = cleaned.match(/^(.+?)\s*([（(][^）)]{2,60}[）)])\s*$/);
    if (parenMatch && parenMatch[1].trim().length >= 2) {
        cleaned = parenMatch[1].trim();
        trailingNote = normalizeParensZh(parenMatch[2]);
    }

    const extMatch = String(href || "").match(/\.(pdf|odt|ods|docx?|xlsx?|pptx?|zip|rar)(?:[?#]|$)/i);
    const extTag = extMatch ? `(${extMatch[1].toUpperCase().replace(/X$/, "")})` : "";

    let linkLabel = cleaned;
    if (!linkLabel || A11Y_VAGUE_LINK_RE.test(linkLabel) || /^https?:\/\//i.test(linkLabel)) {
        linkLabel = inferAccessibleLinkLabel(href, linkLabel, cleaned, articleTitle);
    } else if (extTag && !linkLabel.toUpperCase().includes(extTag)) {
        linkLabel = `${linkLabel}${extTag}`;
    }

    return buildCleanLinkTag(href, linkLabel) + (trailingNote ? trailingNote : "");
}

function buildSemanticHtmlFromPlainText(rawText, articleTitle) {
    const lines = String(rawText || "").replace(/\r\n/g, "\n").split("\n");
    const blocks = [];
    let listType = null; // "ul" | "ol-num"
    let listItems = [];
    let cnItemIndex = 0;

    const flushList = () => {
        if (!listType || listItems.length === 0) return;
        if (listType === "ul") {
            blocks.push(`<ul style="margin:0.4em 0 0.85em 1.5em; padding-left:0.5em; list-style-type:disc;">\n${listItems.map(i => `  <li style="margin-bottom:0.3em;">${i}</li>`).join("\n")}\n</ul>`);
        } else {
            blocks.push(`<ol style="margin:0.4em 0 0.85em 1.5em; padding-left:0.5em;">\n${listItems.map(i => `  <li style="margin-bottom:0.3em;">${i}</li>`).join("\n")}\n</ol>`);
        }
        listType = null;
        listItems = [];
    };

    const linkifyPlainLine = (line) => {
        const str = String(line || "");
        const urlRe = /(https?:\/\/[^\s<>"'，。；、）)】]+)/gi;
        const matches = [...str.matchAll(urlRe)];
        if (matches.length === 0) return escapeSchoolHtml(str);

        // If the entire line is "<Short Label> [(Note)] <single URL>", merge <Label> directly into the hyperlink!
        if (matches.length === 1) {
            const m = matches[0];
            const before = str.slice(0, m.index).trim();
            const after = str.slice(m.index + m[0].length).replace(/^[。.\s]+$/, "").trim();
            const beforeCore = before.replace(/[（(][^）)]*[）)]/g, "").trim();
            if (beforeCore && beforeCore.length <= 36 && !/[。，；！？]/.test(beforeCore) && !after) {
                return parseLinkLabelItemLine(before, m[1], articleTitle);
            }
        }

        // Inline URLs inside a longer paragraph: if immediately preceded by 「網站名稱」[(備註)], turn that name into the link!
        const parts = [];
        let lastIdx = 0;
        for (const m of matches) {
            const rawUrl = m[1];
            let before = str.slice(lastIdx, m.index);
            const quotedBefore = before.match(/^(.*?)([「『【《])([^」』】》]{2,30})([」』】》])(\s*[（(][^）)]{1,24}[）)])?\s*[:：]?\s*$/);
            if (quotedBefore) {
                if (quotedBefore[1]) parts.push(escapeSchoolHtml(quotedBefore[1]));
                const siteName = quotedBefore[3].trim();
                const notePart = quotedBefore[5] ? normalizeParensZh(quotedBefore[5]) : "";
                parts.push(buildCleanLinkTag(rawUrl, siteName) + notePart);
            } else {
                if (before) parts.push(escapeSchoolHtml(before));
                const label = inferAccessibleLinkLabel(rawUrl, rawUrl, str.slice(Math.max(0, m.index - 40), m.index), articleTitle);
                parts.push(buildCleanLinkTag(rawUrl, label));
            }
            lastIdx = m.index + rawUrl.length;
        }
        if (lastIdx < str.length) {
            parts.push(escapeSchoolHtml(str.slice(lastIdx)));
        }
        return parts.join("");
    };

    const h2Html = (headingText) =>
        `<h2 style="font-size:1.35em; font-weight:600; margin:1.1em 0 0.45em 0; color:#0f172a;">${escapeSchoolHtml(headingText)}</h2>`;
    const pHtml = (innerHtml) =>
        `<p style="margin:0 0 0.7em 0;">${innerHtml}</p>`;

    for (const rawLine of lines) {
        const trimmed = rawLine.trim();
        if (!trimmed) {
            flushList();
            continue;
        }

        // 1. Bracketed short section titles: 【活動資訊】
        if (/^【[^】]{2,24}】$/.test(trimmed)) {
            flushList();
            blocks.push(h2Html(trimmed.slice(1, -1).trim()));
            continue;
        }

        // 2. Traditional Chinese official top-level items: 一、 / 二、 / 三、 ...
        const mCn = trimmed.match(/^[一二三四五六七八九十]+、\s*(.+)$/);
        if (mCn) {
            flushList();
            cnItemIndex++;
            const rest = mCn[1].trim();

            // 2a. Heading intro ending with "如下：" / "如下:" (e.g. "相關參考資源如下：" -> <h2>參考資源</h2>)
            const mIntro = rest.match(/^(?:相關|本案|活動|宣導|以下)?([^：:。，]{2,14}?)(?:如下|詳如下|列述如下|說明如下)[:：]?\s*$/);
            if (mIntro) {
                blocks.push(h2Html(mIntro[1].trim()));
                continue;
            }

            // 2b. Explicit "小標題：內容" (e.g. "活動時間：115年..." -> <h2>活動時間</h2> + <p>115年...</p>)
            const mLabelBody = rest.match(/^([^：:。，、；\s]{2,12})[:：]\s*(.+)$/);
            if (mLabelBody && !/^https?$/i.test(mLabelBody[1])) {
                blocks.push(h2Html(mLabelBody[1].trim()));
                blocks.push(pHtml(linkifyPlainLine(mLabelBody[2].trim())));
                continue;
            }

            // 2c. Short standalone heading (<= 14 chars, no period/comma, e.g. "徵選作品")
            if (rest.length <= 14 && !/[。，；！？]/.test(rest) && !/https?:\/\//i.test(rest)) {
                blocks.push(h2Html(rest));
                continue;
            }

            // 2d. First item (一、) -> clean lead paragraph without "一、"
            if (cnItemIndex === 1) {
                blocks.push(pHtml(linkifyPlainLine(rest)));
                continue;
            }

            // 2e. Subsequent items without explicit colon -> infer semantic <h2> when topic is clear!
            const inferredH2 = inferImplicitSectionHeading(rest);
            if (inferredH2) {
                blocks.push(h2Html(inferredH2));
            }
            blocks.push(pHtml(linkifyPlainLine(rest)));
            continue;
        }

        // 3. Unordered bullets OR sub-numbered items (1.xxx / 1. xxx / (1) xxx / (一) xxx / • xxx)
        const mUl = trimmed.match(/^(?:[•●▪■◆・]|[-*]\s+)\s*(.+)$/);
        if (mUl) {
            if (listType && listType !== "ul") flushList();
            listType = "ul";
            listItems.push(linkifyPlainLine(mUl[1].trim()));
            continue;
        }

        const mSubNum = trimmed.match(/^(?:\d{1,2}[\.\、\)]|[(（](?:\d{1,2}|[一二三四五六七八九十]+)[)）])\s*(.+)$/);
        if (mSubNum) {
            const itemText = mSubNum[1].trim();
            const hasUrl = /https?:\/\//i.test(itemText);
            // Resource/link lists look cleanest as bulleted <ul> (matching official accessible school pages!)
            const targetType = hasUrl ? "ul" : (listType === "ul" ? "ul" : "ol-num");
            if (listType && listType !== targetType) flushList();
            listType = targetType;
            listItems.push(linkifyPlainLine(itemText));
            continue;
        }

        flushList();
        blocks.push(pHtml(linkifyPlainLine(trimmed)));
    }
    flushList();
    return blocks.join("\n");
}

function extractLinesPreservingLinksFromSimpleHtml(htmlStr) {
    // Converts simple bulletin HTML (<p>, <br>, <div>, <a>, <span>) that has NO tables/images
    // into clean plain-text lines preserving every <a href="URL"> so the smart heading/list/link merger runs uniformly!
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div id="__src__">${htmlStr}</div>`, "text/html");
    const src = doc.getElementById("__src__");
    src.querySelectorAll("script, style").forEach(el => el.remove());

    // Replace <a href="...">text</a> with clean inline text + URL token if link text is bare URL or vague
    src.querySelectorAll("a[href]").forEach(a => {
        const href = (a.getAttribute("href") || "").trim();
        const txt = (a.textContent || "").trim();
        if (!/^https?:\/\//i.test(href)) return;
        const isBare = !txt || /^https?:\/\//i.test(txt) || A11Y_VAGUE_LINK_RE.test(txt);
        const replacement = isBare ? ` ${href} ` : `${txt} ${href} `;
        a.replaceWith(doc.createTextNode(replacement));
    });

    src.querySelectorAll("br").forEach(br => br.replaceWith(doc.createTextNode("\n")));
    src.querySelectorAll("p, div, li, tr, h1, h2, h3, h4, h5, h6").forEach(el => {
        el.appendChild(doc.createTextNode("\n"));
    });

    return (src.textContent || "")
        .replace(/\u00a0/g, " ")
        .replace(/[ \t]+/g, " ")
        .replace(/\n[ \t]+/g, "\n")
        .replace(/\n{2,}/g, "\n")
        .trim();
}

function optimizeXoopsAccessibleHtml(inputContent, options = {}) {
    const title = String(options.title || "").trim();
    const bid = String(options.bid || "").trim();
    const appendSourceLink = Boolean(options.appendSourceLink);
    const changes = [];
    const warnings = [];

    const rawStr = String(inputContent || "").trim();
    const looksLikeHtml = /<(?:p|div|table|tr|td|th|h[1-6]|ul|ol|li|a|img|br|span|strong|b|font)\b/i.test(rawStr);
    // Keep full DOM path if HTML has complex structures (tables, images, explicit headings, styled spans/fonts);
    // otherwise normalize simple bulletin <p>/<a> HTML through our smart web-article structurer!
    const hasComplexHtml = looksLikeHtml && /<(?:table|img|h[1-6]|font|b\b|i\b|strong|em)/i.test(rawStr);

    let initialHtml = "";
    if (!looksLikeHtml) {
        initialHtml = buildSemanticHtmlFromPlainText(rawStr, title);
    } else if (!hasComplexHtml) {
        const normalizedLines = extractLinesPreservingLinksFromSimpleHtml(rawStr);
        initialHtml = buildSemanticHtmlFromPlainText(normalizedLines, title);
        changes.push("已重整公文段落與網址結構，轉為清晰易讀的網頁標題階層與項目符號清單");
    } else {
        initialHtml = rawStr;
    }

    if (!hasComplexHtml && rawStr) {
        if (/<h2\b/i.test(initialHtml)) {
            changes.push("已自動建立語意化 <h2> 段落標題階層（符合頁面 h1 → h2 循序規範）");
        }
        if (/<(?:ol|ul)\b/i.test(initialHtml)) {
            changes.push("已將條列與資源連結整理為語意化 <ul> / <ol> 搭配 <li> 清單");
        }
    }

    if (appendSourceLink && bid) {
        const officialUrl = `https://bulletin.tn.edu.tw/ViewDetail.aspx?bid=${encodeURIComponent(bid)}`;
        initialHtml += `\n<p style="margin-top:1em;">相關資訊請參閱：${buildCleanLinkTag(officialUrl, `臺南市教育局公告（編號 ${bid}）`)}</p>`;
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div id="__a11y_root__">${initialHtml}</div>`, "text/html");
    const root = doc.getElementById("__a11y_root__");

    root.querySelectorAll("script, style, iframe, object, embed").forEach(el => el.remove());

    if (root.children.length === 1 && root.firstElementChild.tagName === "TD") {
        const td = root.firstElementChild;
        while (td.firstChild) root.insertBefore(td.firstChild, td);
        td.remove();
        changes.push("已移除教育局原網頁外層排版儲存格（<td>），改以語意化區塊呈現");
    }

    // Rule 5a: Replace deprecated HTML tags (<b> -> <strong>, <i> -> <em>, <font> -> <span>)
    let deprecatedCount = 0;
    root.querySelectorAll("b, i, font").forEach(el => {
        const tag = el.tagName.toLowerCase();
        const newTag = tag === "b" ? "strong" : (tag === "i" ? "em" : "span");
        const repl = doc.createElement(newTag);
        if (tag === "font" && el.getAttribute("color")) {
            repl.style.color = el.getAttribute("color");
        }
        while (el.firstChild) repl.appendChild(el.firstChild);
        el.replaceWith(repl);
        deprecatedCount++;
    });
    if (deprecatedCount > 0) {
        changes.push(`已將 ${deprecatedCount} 個舊式表現標籤（<b>/<i>/<font>）轉換為語意標籤（<strong>/<em>/<span>）`);
    }

    // Rule 1: Heading hierarchy (XOOPS main title is <h1>; body must start at <h2> and never skip levels)
    let prevHeadingLevel = 1;
    const headingAdjusts = [];
    root.querySelectorAll("h1, h2, h3, h4, h5, h6").forEach(h => {
        const origLevel = Number(h.tagName.slice(1));
        let targetLevel = origLevel;
        if (origLevel === 1) {
            targetLevel = 2;
        } else if (origLevel > prevHeadingLevel + 1) {
            targetLevel = prevHeadingLevel + 1;
        }
        if (targetLevel !== origLevel) {
            const newH = doc.createElement(`h${targetLevel}`);
            Array.from(h.attributes).forEach(attr => newH.setAttribute(attr.name, attr.value));
            while (h.firstChild) newH.appendChild(h.firstChild);
            h.replaceWith(newH);
            headingAdjusts.push(`<h${origLevel}>→<h${targetLevel}>`);
        }
        prevHeadingLevel = targetLevel;
    });
    if (headingAdjusts.length > 0) {
        changes.push(`已修正標題階層跳階／主標衝突：${headingAdjusts.join("、")}（符合 h1→h2→h3 循序規範）`);
    }

    // Rule 2: Images Alt Text
    let imgAutoAltCount = 0;
    let imgDecorativeCount = 0;
    let imgIdx = 0;
    root.querySelectorAll("img").forEach(img => {
        imgIdx++;
        const w = Number(img.getAttribute("width") || 0);
        const h = Number(img.getAttribute("height") || 0);
        const src = img.getAttribute("src") || "";
        const origAlt = (img.getAttribute("alt") || "").trim();

        if ((w > 0 && w <= 24 && h > 0 && h <= 24) || /spacer|dot|blank|bullet|icon/i.test(src)) {
            img.setAttribute("alt", "");
            img.setAttribute("role", "presentation");
            imgDecorativeCount++;
            return;
        }

        if (!origAlt || A11Y_VAGUE_ALT_RE.test(origAlt)) {
            const titleAttr = (img.getAttribute("title") || "").trim();
            const shortTitle = (title || "本公告").replace(/[，,、\s]*(?:詳如說明[，,]?)?\s*請查照[。.]?\s*$/g, "").slice(0, 20);
            const betterAlt = (titleAttr && !A11Y_VAGUE_ALT_RE.test(titleAttr))
                ? titleAttr
                : `${shortTitle}相關圖說（圖 ${imgIdx}）`;
            img.setAttribute("alt", betterAlt);
            imgAutoAltCount++;
        }
        img.style.maxWidth = "100%";
        img.style.height = "auto";
    });
    if (imgAutoAltCount > 0) {
        changes.push(`已為 ${imgAutoAltCount} 張資訊性圖片補齊具描述性的 alt 替代文字（排除空白或「圖片／照片」等模糊字眼）`);
        warnings.push(`內文含 ${imgAutoAltCount} 張圖片已自動代入情境替代文字，發佈前建議確認 alt 是否精準描述圖片內容`);
    }
    if (imgDecorativeCount > 0) {
        changes.push(`已將 ${imgDecorativeCount} 張純裝飾性小圖標記為 alt="" 與 role="presentation"`);
    }

    // Rule 3: Table semantics (<caption>, <thead>/<tbody>, <th scope="col|row">, unwrap layout tables)
    let tableFixedCount = 0;
    let layoutTableUnwrapped = 0;
    let tableIdx = 0;
    Array.from(root.querySelectorAll("table")).forEach(tbl => {
        const rows = Array.from(tbl.querySelectorAll("tr"));
        const maxCols = rows.reduce((m, r) => Math.max(m, r.querySelectorAll("td, th").length), 0);

        if (rows.length <= 1 || maxCols <= 1) {
            const frag = doc.createDocumentFragment();
            rows.forEach(r => {
                const text = (r.textContent || "").trim();
                if (text) {
                    const p = doc.createElement("p");
                    p.innerHTML = r.innerHTML;
                    frag.appendChild(p);
                }
            });
            tbl.replaceWith(frag);
            layoutTableUnwrapped++;
            return;
        }

        tableIdx++;
        ["bgcolor", "bordercolor", "cellpadding", "cellspacing", "width", "align"].forEach(a => tbl.removeAttribute(a));
        tbl.setAttribute("style", "width:100%; border-collapse:collapse; margin:0.75em 0; border:1px solid #94a3b8;");

        if (!tbl.querySelector("caption")) {
            const cap = doc.createElement("caption");
            const shortTitle = (title || "公告").replace(/[，,、\s]*(?:詳如說明[，,]?)?\s*請查照[。.]?\s*$/g, "").slice(0, 22);
            cap.textContent = `${shortTitle}資訊一覽表（表 ${tableIdx}）`;
            cap.setAttribute("style", "caption-side:top; text-align:left; font-weight:700; padding:0.4em 0; color:#0f172a;");
            tbl.insertBefore(cap, tbl.firstChild);
        }

        const firstRow = rows[0];
        if (firstRow) {
            let thead = tbl.querySelector("thead");
            if (!thead) {
                thead = doc.createElement("thead");
                const cap = tbl.querySelector("caption");
                if (cap && cap.nextSibling) tbl.insertBefore(thead, cap.nextSibling);
                else tbl.appendChild(thead);
                thead.appendChild(firstRow);
            }
            Array.from(firstRow.children).forEach(cell => {
                if (cell.tagName.toLowerCase() === "td") {
                    const th = doc.createElement("th");
                    Array.from(cell.attributes).forEach(attr => th.setAttribute(attr.name, attr.value));
                    th.innerHTML = cell.innerHTML;
                    cell.replaceWith(th);
                    cell = th;
                }
                cell.setAttribute("scope", "col");
                cell.setAttribute("style", "border:1px solid #94a3b8; padding:6px 10px; background-color:#f1f5f9; color:#0f172a; font-weight:700; text-align:left;");
            });
        }

        rows.slice(1).forEach(row => {
            Array.from(row.children).forEach((cell, cIdx) => {
                ["bgcolor", "width"].forEach(a => cell.removeAttribute(a));
                if (cell.tagName.toLowerCase() === "th") {
                    if (!cell.getAttribute("scope")) cell.setAttribute("scope", cIdx === 0 ? "row" : "col");
                    cell.setAttribute("style", "border:1px solid #94a3b8; padding:6px 10px; background-color:#f8fafc; color:#0f172a; font-weight:700; text-align:left;");
                } else {
                    cell.setAttribute("style", "border:1px solid #94a3b8; padding:6px 10px; color:#1e293b;");
                }
            });
        });

        tableFixedCount++;
    });
    if (tableFixedCount > 0) {
        changes.push(`已語意化 ${tableFixedCount} 個數據表格（補齊 <caption>、<thead> 與 <th scope="col/row">）`);
    }
    if (layoutTableUnwrapped > 0) {
        changes.push(`已移除 ${layoutTableUnwrapped} 個純排版表格，改以語意化段落呈現`);
    }

    // Rule 4: Links accessibility (clean meaningful link text, merge label text, screen-reader aria-label + title for new window)
    let linkEnhancedCount = 0;
    let linkTextFixedCount = 0;
    root.querySelectorAll("a[href]").forEach(a => {
        const href = (a.getAttribute("href") || "").trim();
        if (!href || href.startsWith("javascript:")) return;

        const origText = (a.textContent || "").trim();
        const prevNode = a.previousSibling;
        const prevText = (prevNode && prevNode.nodeType === 3) ? (prevNode.textContent || "") : "";
        const wasVagueOrUrl = !origText || /^https?:\/\//i.test(origText) || A11Y_VAGUE_LINK_RE.test(origText);

        let betterLabel = origText.replace(/（\s*另開新視窗\s*）|\(\s*另開新視窗\s*\)/g, "").trim();
        if (wasVagueOrUrl) {
            // If immediately preceded by a short descriptive label in the same block (e.g. "交通部交通安全入口網 "), merge it into the link!
            const trimmedPrev = prevText.trim();
            if (trimmedPrev && trimmedPrev.length <= 50 && !/[。；！？]/.test(trimmedPrev)) {
                const strippedPrev = trimmedPrev.replace(/^(?:\d{1,2}[\.\、\)]|[(（]\d{1,2}[)）]|[•●・])\s*/, "").replace(/[:：\s\-—]+$/, "").trim();
                const pm = strippedPrev.match(/^(.+?)\s*([（(][^）)]{2,60}[）)])\s*$/);
                if (pm && pm[1].trim().length >= 2) {
                    betterLabel = pm[1].trim();
                    prevNode.textContent = "";
                    a.insertAdjacentText("afterend", normalizeParensZh(pm[2]));
                } else if (strippedPrev.length >= 2) {
                    betterLabel = strippedPrev;
                    prevNode.textContent = "";
                } else {
                    betterLabel = inferAccessibleLinkLabel(href, origText, prevText, title);
                }
            } else {
                betterLabel = inferAccessibleLinkLabel(href, origText, prevText, title);
            }
            linkTextFixedCount++;
        }

        const extMatch = href.match(/\.(pdf|odt|ods|docx?|xlsx?|pptx?|zip|rar)(?:[?#]|$)/i);
        const extTag = extMatch ? `(${extMatch[1].toUpperCase().replace(/X$/, "")})` : "";
        if (extTag && !betterLabel.toUpperCase().includes(extTag)) {
            betterLabel = `${betterLabel}${extTag}`;
        }

        const opensNew = a.getAttribute("target") === "_blank" || /^https?:\/\//i.test(href);
        if (opensNew) {
            a.setAttribute("target", "_blank");
            a.setAttribute("rel", "noopener noreferrer");
            const srTip = betterLabel.includes("另開新視窗") ? betterLabel : `${betterLabel}（另開新視窗）`;
            a.textContent = betterLabel;
            a.setAttribute("title", srTip);
            a.setAttribute("aria-label", srTip);
        } else {
            a.textContent = betterLabel;
            a.setAttribute("title", betterLabel);
        }
        a.style.color = "#1d4ed8";
        a.style.textDecoration = "underline";
        linkEnhancedCount++;
    });
    if (linkTextFixedCount > 0) {
        changes.push(`已將 ${linkTextFixedCount} 個裸露網址／模糊連結直接整合為具明確語意的乾淨連結文字`);
    }
    if (linkEnhancedCount > 0) {
        changes.push(`已為 ${linkEnhancedCount} 個超連結補齊另開新視窗提示（title 與 aria-label）及高對比藍色底線`);
    }

    // Rule 5b: Color contrast audit & normalization (WCAG 2.1 AA >= 4.5:1 against white #ffffff)
    let contrastFixedCount = 0;
    root.querySelectorAll("[style]").forEach(el => {
        if (el.tagName.toLowerCase() === "a") return;
        const fg = el.style.color;
        const bg = el.style.backgroundColor;
        const bgRgb = parseCssColorToRgb(bg) || [255, 255, 255];
        if (fg) {
            const fgRgb = parseCssColorToRgb(fg);
            if (fgRgb && calcWcagContrastRatio(fgRgb, bgRgb) < 4.5) {
                if (fgRgb[0] > 180 && fgRgb[1] < 120 && fgRgb[2] < 120) {
                    el.style.color = "#b91c1c";
                } else if (fgRgb[2] > 170 && fgRgb[0] < 120) {
                    el.style.color = "#1d4ed8";
                } else {
                    el.style.color = "#1e293b";
                }
                contrastFixedCount++;
            }
        }
    });
    if (contrastFixedCount > 0) {
        changes.push(`已自動調整 ${contrastFixedCount} 處對比度不足 4.5:1 之文字色彩，符合 WCAG 2.1 AA 規範`);
    }

    root.querySelectorAll("p").forEach(p => {
        if (!p.querySelector("img, a, table, br") && !(p.textContent || "").replace(/\u00a0/g, "").trim()) {
            p.remove();
        }
    });

    if (changes.length === 0) {
        changes.push("標題階層、超連結語意、列表結構與色彩對比度皆已符合 WCAG 2.1 AA 無障礙規範");
    }

    const finalHtml = `<div lang="zh-Hant" style="color:#1e293b; line-height:1.8;">\n${root.innerHTML.trim()}\n</div>`;
    return { html: finalHtml, changes, warnings };
}

function convertPlainTextToSchoolHtml(rawText, bid, appendSourceLink, a11yOptions = null) {
    if (a11yOptions && a11yOptions.enabled) {
        return optimizeXoopsAccessibleHtml(rawText, {
            title: a11yOptions.title || "",
            bid,
            appendSourceLink
        }).html;
    }
    const lines = String(rawText || "").replace(/\r\n/g, "\n").split("\n");
    const paragraphs = lines.map(line => {
        const trimmed = line.trim();
        if (!trimmed) return "";
        const escaped = escapeSchoolHtml(trimmed).replace(
            /(https?:\/\/[^\s<>"'，。；、）)】]+)/gi,
            '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>'
        );
        return `<p>${escaped}</p>`;
    }).filter(Boolean);

    if (appendSourceLink && bid) {
        const officialUrl = `https://bulletin.tn.edu.tw/ViewDetail.aspx?bid=${encodeURIComponent(bid)}`;
        paragraphs.push(
            `<p><br></p><p>📌 相關資訊請參閱：<a href="${officialUrl}" target="_blank" rel="noopener noreferrer">臺南市教育局公告（編號 ${escapeSchoolHtml(bid)}）</a></p>`
        );
    }
    return paragraphs.join("\n");
}

function initSchoolRepostFeature() {
    const modal = document.getElementById("schoolRepostModal");
    if (!modal) return;

    const btnOpenStep2 = document.getElementById("btnOpenRepostStep2");
    const btnOpenResult = document.getElementById("btnOpenRepostResult");
    const btnClose = document.getElementById("btnCloseSchoolRepost");
    const btnCancel = document.getElementById("btnCancelSchoolRepost");

    const authBox = document.getElementById("schoolAuthBox");
    const authDot = document.getElementById("schoolAuthDot");
    const authText = document.getElementById("schoolAuthText");
    const authDetailText = document.getElementById("schoolAuthDetailText");
    const directAuthDetails = document.getElementById("schoolDirectAuthDetails");
    const bookmarkletLink = document.getElementById("schoolBookmarkletLink");
    const btnCopyAndOpen = document.getElementById("btnCopyAndOpenSchoolForm");
    const btnCopyTitle = document.getElementById("btnCopySchoolTitle");
    const btnCopyContent = document.getElementById("btnCopySchoolContent");
    const bookmarkletStatus = document.getElementById("schoolBookmarkletStatus");
    const btnToggleLogin = document.getElementById("btnToggleSchoolLoginPanel");
    const btnLogout = document.getElementById("btnSchoolLogout");

    const loginPanel = document.getElementById("schoolLoginPanel");
    const loginUser = document.getElementById("schoolLoginUser");
    const loginPwd = document.getElementById("schoolLoginPwd");
    const btnTogglePwd = document.getElementById("btnToggleSchoolPwd");
    const btnOpenIdLogin = document.getElementById("btnSchoolOpenIdLogin");
    const loginMsg = document.getElementById("schoolLoginMsg");
    const cookieInput = document.getElementById("schoolCookieInput");
    const btnApplyCookie = document.getElementById("btnSchoolApplyCookie");

    const metaLoading = document.getElementById("schoolMetaLoading");
    const publishResult = document.getElementById("schoolPublishResult");
    const publishResultTitle = document.getElementById("schoolPublishResultTitle");
    const publishResultDetail = document.getElementById("schoolPublishResultDetail");
    const publishedLink = document.getElementById("schoolPublishedLink");

    const boardSelect = document.getElementById("schoolBoardSelect");
    const posterSelect = document.getElementById("schoolPosterSelect");
    const titleInput = document.getElementById("schoolTitleInput");
    const btnTrimTitle = document.getElementById("btnTrimTitle");
    const btnPrefixForward = document.getElementById("btnPrefixForward");
    const contentInput = document.getElementById("schoolContentInput");
    const appendSourceChk = document.getElementById("schoolAppendSourceLink");
    const a11yOptimizeChk = document.getElementById("schoolA11yOptimize");
    const a11yBadge = document.getElementById("schoolA11yBadge");
    const btnRunA11yCheck = document.getElementById("btnRunSchoolA11yCheck");
    const useSourceHtmlRow = document.getElementById("schoolUseSourceHtmlRow");
    const useSourceHtmlChk = document.getElementById("schoolUseSourceHtml");
    const a11yReportDetails = document.getElementById("schoolA11yReportDetails");
    const a11yVisualPreview = document.getElementById("schoolA11yVisualPreview");
    const a11yChecklist = document.getElementById("schoolA11yChecklist");
    const a11yHtmlPreview = document.getElementById("schoolA11yHtmlPreview");
    const btnCopyA11yHtml = document.getElementById("btnCopyA11yHtml");
    const tagsContainer = document.getElementById("schoolTagsContainer");

    let schoolSourceContentHtml = "";
    let schoolOriginalPlainText = "";
    let lastA11yResult = null;

    function getPreparedSchoolContentHtml() {
        const curText = contentInput ? contentInput.value : "";
        const titleVal = (titleInput && titleInput.value.trim()) || "";
        const appendLink = Boolean(appendSourceChk && appendSourceChk.checked);
        const useA11y = !a11yOptimizeChk || a11yOptimizeChk.checked;
        const userEditedText = schoolOriginalPlainText && curText.trim() !== schoolOriginalPlainText.trim();
        const rawSource = (schoolSourceContentHtml && useSourceHtmlChk && useSourceHtmlChk.checked && !userEditedText)
            ? schoolSourceContentHtml
            : curText;

        if (useA11y) {
            const res = optimizeXoopsAccessibleHtml(rawSource, {
                title: titleVal,
                bid: schoolCurrentBid,
                appendSourceLink: appendLink
            });
            lastA11yResult = res;
            return res.html;
        }
        lastA11yResult = null;
        return convertPlainTextToSchoolHtml(curText, schoolCurrentBid, appendLink, { enabled: false });
    }

    function refreshSchoolA11yReport(openDetails = false) {
        const useA11y = !a11yOptimizeChk || a11yOptimizeChk.checked;
        if (!useA11y) {
            const rawHtml = getPreparedSchoolContentHtml();
            if (a11yBadge) {
                a11yBadge.textContent = "已停用";
                a11yBadge.className = "px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[10px] font-bold";
            }
            if (a11yVisualPreview) a11yVisualPreview.innerHTML = rawHtml;
            if (a11yChecklist) a11yChecklist.innerHTML = `<li>未啟用無障礙自動優化（將以原始格式送出）</li>`;
            if (a11yHtmlPreview) a11yHtmlPreview.textContent = rawHtml;
            return;
        }
        const html = getPreparedSchoolContentHtml();
        const res = lastA11yResult || { html, changes: [], warnings: [] };
        if (a11yVisualPreview) {
            a11yVisualPreview.innerHTML = res.html;
        }
        if (a11yBadge) {
            if (res.warnings.length > 0) {
                a11yBadge.textContent = `✅ 已優化 ${res.changes.length} 項・⚠️ ${res.warnings.length} 項待確認`;
                a11yBadge.className = "px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold";
            } else {
                a11yBadge.textContent = `✅ 已自動優化 ${res.changes.length} 項規範`;
                a11yBadge.className = "px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold";
            }
        }
        if (a11yChecklist) {
            const items = [
                ...res.changes.map(c => `<li class="text-emerald-800">✅ ${escapeSchoolHtml(c)}</li>`),
                ...res.warnings.map(w => `<li class="text-amber-700 font-semibold">⚠️ ${escapeSchoolHtml(w)}</li>`)
            ];
            a11yChecklist.innerHTML = items.join("");
        }
        if (a11yHtmlPreview) {
            a11yHtmlPreview.textContent = res.html;
        }
        if (openDetails && a11yReportDetails) {
            a11yReportDetails.open = true;
        }
    }

    if (btnRunA11yCheck) {
        btnRunA11yCheck.addEventListener("click", () => refreshSchoolA11yReport(true));
    }
    if (a11yOptimizeChk) {
        a11yOptimizeChk.addEventListener("change", () => refreshSchoolA11yReport(false));
    }
    if (useSourceHtmlChk) {
        useSourceHtmlChk.addEventListener("change", () => refreshSchoolA11yReport(false));
    }
    if (appendSourceChk) {
        appendSourceChk.addEventListener("change", () => refreshSchoolA11yReport(false));
    }
    if (contentInput) {
        contentInput.addEventListener("blur", () => refreshSchoolA11yReport(false));
    }
    if (btnCopyA11yHtml) {
        btnCopyA11yHtml.addEventListener("click", async () => {
            const html = getPreparedSchoolContentHtml();
            refreshSchoolA11yReport(false);
            const ok = await copyStringToClipboard(html);
            if (ok) {
                const orig = btnCopyA11yHtml.textContent;
                btnCopyA11yHtml.textContent = "✅ 已複製！";
                setTimeout(() => { btnCopyA11yHtml.textContent = orig; }, 1800);
            }
        });
    }
    const newTagsInput = document.getElementById("schoolNewTagsInput");

    const officialAttList = document.getElementById("schoolOfficialAttList");
    const extraFilesInput = document.getElementById("schoolExtraFilesInput");
    const extraFilesList = document.getElementById("schoolExtraFilesList");
    const snapshotAttRow = document.getElementById("schoolSnapshotAttRow");
    const includeSnapshotChk = document.getElementById("schoolIncludeSnapshot");

    const topTimeInput = document.getElementById("schoolTopTime");
    const disableTimeInput = document.getElementById("schoolDisableTime");

    const btnPublish = document.getElementById("btnConfirmSchoolPublish");
    const publishSpinner = document.getElementById("schoolPublishSpinner");
    const publishBtnText = document.getElementById("schoolPublishBtnText");

    const DEFAULT_CGES_TAGS = [
        { value: "4", label: "活動競賽" },
        { value: "5", label: "家長" },
        { value: "6", label: "宣導" },
        { value: "8", label: "重要" },
        { value: "13", label: "公告" },
        { value: "15", label: "研習" },
    ];

    // Configure 1-click CGES Bookmarklet v2 (auto-fills title, CKEditor HTML, tags, times AND real binary files into #content_files!)
    if (bookmarkletLink) {
        const bmCode = `javascript:(async()=>{try{const raw=await navigator.clipboard.readText();const P="__CGES_REPOST_V1__:";if(!raw||!raw.startsWith(P)){alert("剪貼簿內沒有公告轉貼資料，請先在「教育公告下載助手」點「複製內容與附件並開啟校網新增頁」！");return;}const d=JSON.parse(raw.slice(P.length));const t=document.querySelector("#content_title,input[name='title']");if(t){t.value=d.title||"";t.dispatchEvent(new Event("input",{bubbles:true}));t.dispatchEvent(new Event("change",{bubbles:true}));}const html=d.content_html||"";const ta=document.querySelector("#editor_content,textarea[name='content']");if(ta){ta.value=html;}if(window.CKEDITOR&&CKEDITOR.instances){const inst=CKEDITOR.instances.editor_content||Object.values(CKEDITOR.instances)[0];if(inst)inst.setData(html);}const en=document.querySelector("#content_enable");if(en&&typeof d.enable==="boolean"){en.checked=d.enable;en.dispatchEvent(new Event("change",{bubbles:true}));}if(Array.isArray(d.tags)&&d.tags.length){document.querySelectorAll("input[name='tags[]']").forEach(cb=>{cb.checked=d.tags.includes(cb.value);});}const nt=document.querySelector("input[name='new_tags']");if(nt&&d.new_tags){nt.value=d.new_tags;}const tt=document.querySelector("#floatingTopTime,input[name='top_time']");if(tt&&d.top_time){tt.value=d.top_time;}const dt=document.querySelector("#floatingDisableTime,input[name='disable_time']");if(dt&&d.disable_time){dt.value=d.disable_time;}let attachedNames=[];const cf=document.querySelector("#content_files,input[name='content_files[]']");if(cf&&Array.isArray(d.files)&&d.files.length>0){const dtObj=new DataTransfer();for(const f of d.files){if(!f||!f.base64)continue;const bin=atob(f.base64);const bytes=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);dtObj.items.add(new File([bytes],f.filename||"attachment",{type:f.mime||"application/octet-stream"}));attachedNames.push(f.filename||"attachment");}cf.files=dtObj.files;cf.dispatchEvent(new Event("change",{bubbles:true}));cf.style.outline="3px solid #10b981";cf.scrollIntoView({behavior:"smooth",block:"center"});}const msg=document.createElement("div");const skipNote=(Array.isArray(d.skipped)&&d.skipped.length)?("（另有 "+d.skipped.length+" 個大檔需手動拖入："+d.skipped.join("、")+"）"):"";msg.textContent=attachedNames.length?("✅ 已自動填入標題、內文與 "+attachedNames.length+" 個附件（"+attachedNames.join("、")+"）！"+skipNote+" 確認無誤後即可按「儲存」"):("✅ 已自動填入公告標題與內文！"+skipNote+" 確認無誤後即可按「儲存」");msg.style.cssText="position:fixed;top:16px;right:16px;max-width:460px;z-index:999999;background:#059669;color:#fff;padding:12px 18px;border-radius:12px;font-weight:700;font-size:14px;line-height:1.5;box-shadow:0 8px 24px rgba(0,0,0,.25)";document.body.appendChild(msg);setTimeout(()=>msg.remove(),8000);}catch(e){alert("自動填入失敗（請確認瀏覽器允許讀取剪貼簿）："+e);}})();`;
        bookmarkletLink.setAttribute("href", bmCode);
        bookmarkletLink.addEventListener("click", (e) => {
            e.preventDefault();
            alert("請用滑鼠「按住並拖曳」這顆黃色按鈕到瀏覽器最上方的書籤列（若有舊版書籤請先右鍵刪除，再拖這顆新版含附件功能）！\n\n之後按「複製內容與附件並開啟校網新增頁」，到校網點書籤列上的「⚡ 填入校網（含附件）」就會連同 PDF／ODT 附件一次填好！");
        });
    }

    function showBookmarkletNotice(msg, isHtml = false) {
        if (!bookmarkletStatus) return;
        if (isHtml) bookmarkletStatus.innerHTML = msg;
        else bookmarkletStatus.textContent = msg;
        bookmarkletStatus.classList.remove("hidden");
    }

    async function copyStringToClipboard(str) {
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(str);
                return true;
            }
        } catch {
            // fallback below
        }
        try {
            const tmp = document.createElement("textarea");
            tmp.value = str;
            tmp.style.position = "fixed";
            tmp.style.opacity = "0";
            document.body.appendChild(tmp);
            tmp.focus();
            tmp.select();
            const ok = document.execCommand("copy");
            tmp.remove();
            return Boolean(ok);
        } catch {
            return false;
        }
    }

    const btnCopyAndOpenText = document.getElementById("btnCopyAndOpenText");
    let lastPreparedBookmarkletPayload = "";

    if (btnCopyAndOpen) {
        btnCopyAndOpen.addEventListener("click", async () => {
            const title = (titleInput && titleInput.value.trim()) || "";
            if (!title) {
                alert("請先確認或輸入公告標題！");
                if (titleInput) titleInput.focus();
                return;
            }
            const { department_id, page_id, zone_id } = getSelectedBoardParts();
            const enableRadio = modal.querySelector('input[name="schoolEnableMode"]:checked');
            const enable = !enableRadio || enableRadio.value === "1";
            const selectedTags = Array.from(modal.querySelectorAll(".school-tag-chk:checked")).map(el => el.value);
            const selectedTargets = Array.from(modal.querySelectorAll(".school-att-chk:checked")).map(el => el.value);
            const contentHtml = getPreparedSchoolContentHtml();
            refreshSchoolA11yReport(false);
            const createUrl = `https://www.cges.tn.edu.tw/modules/school/index.php?op=school_content_create&department_id=${department_id}&zone_id=${zone_id}&page_id=${page_id}&category_id=&type=news`;

            btnCopyAndOpen.disabled = true;
            const bundledFiles = [];
            const skippedNames = [];

            // 1. Fetch checked official attachments one-by-one (avoids Vercel 4.5MB single response limit)
            if (selectedTargets.length > 0 && schoolCurrentBid && isServerMode) {
                for (let i = 0; i < selectedTargets.length; i++) {
                    if (btnCopyAndOpenText) {
                        btnCopyAndOpenText.textContent = `正在抓取附件 (${i + 1}/${selectedTargets.length})...`;
                    }
                    try {
                        const resp = await fetch(getApiUrl("/api/school/attachments"), {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                bulletin_id: schoolCurrentBid,
                                selected_attachment_targets: [selectedTargets[i]],
                                bulletin_cookie: getSavedCookie()
                            })
                        });
                        const attData = await resp.json();
                        if (attData && attData.success) {
                            if (Array.isArray(attData.files)) bundledFiles.push(...attData.files);
                            if (Array.isArray(attData.skipped)) {
                                attData.skipped.forEach(s => skippedNames.push(s.filename || "大檔"));
                            }
                        }
                    } catch (e) {
                        console.warn("Fetch attachment for bookmarklet failed:", e);
                    }
                }
            }

            // 2. Include optional snapshot image if checked
            if (includeSnapshotChk && includeSnapshotChk.checked && currentImageBase64) {
                const rawB64 = currentImageBase64.includes(",") ? currentImageBase64.split(",")[1] : currentImageBase64;
                bundledFiles.push({
                    filename: `${currentScreenshotPrefix}_${schoolCurrentBid || "公告"}.jpg`,
                    mime: "image/jpeg",
                    base64: rawB64
                });
            }

            // 3. Include any manually added local files
            for (const ef of schoolExtraFiles) {
                if (ef && ef.base64) {
                    const rawB64 = ef.base64.includes(",") ? ef.base64.split(",")[1] : ef.base64;
                    bundledFiles.push({
                        filename: ef.filename,
                        mime: ef.type || "application/octet-stream",
                        base64: rawB64
                    });
                }
            }

            const payloadStr = "__CGES_REPOST_V1__:" + JSON.stringify({
                title,
                content_html: contentHtml,
                enable,
                tags: selectedTags,
                new_tags: (newTagsInput && newTagsInput.value.trim()) || "",
                top_time: (topTimeInput && topTimeInput.value.trim()) || "",
                disable_time: (disableTimeInput && disableTimeInput.value.trim()) || "",
                files: bundledFiles,
                skipped: skippedNames
            });
            lastPreparedBookmarkletPayload = payloadStr;

            const copied = await copyStringToClipboard(payloadStr);

            btnCopyAndOpen.disabled = false;
            if (btnCopyAndOpenText) btnCopyAndOpenText.textContent = "複製內容與附件並開啟校網新增頁";

            const fileSummary = bundledFiles.length > 0
                ? `（含 ${bundledFiles.length} 個附件：${bundledFiles.map(f => f.filename).join("、")}）`
                : "（無夾帶附件）";
            const skipSummary = skippedNames.length > 0
                ? `；另有超過雲端單檔限制需手動拖入：${skippedNames.join("、")}`
                : "";

            if (copied) {
                window.open(createUrl, "_blank");
                showBookmarkletNotice(`✅ 已複製標題、內文${fileSummary}${skipSummary}並開啟校網新增頁！到新分頁點書籤列「⚡ 填入校網（含附件）」即可一次填入。`);
            } else {
                // If browser blocked clipboard after async fetch, give instant synchronous 1-click button
                showBookmarkletNotice(
                    `<div class="flex flex-wrap items-center justify-between gap-2">
                        <span>📦 附件已抓取完成${escapeSchoolHtml(fileSummary)}！請點右側按鈕完成複製並開校網：</span>
                        <button type="button" id="btnRetrySyncCopyOpen" class="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold">📋 立即複製並開啟校網</button>
                    </div>`,
                    true
                );
                const retryBtn = document.getElementById("btnRetrySyncCopyOpen");
                if (retryBtn) {
                    retryBtn.addEventListener("click", async () => {
                        await copyStringToClipboard(lastPreparedBookmarkletPayload);
                        window.open(createUrl, "_blank");
                        showBookmarkletNotice(`✅ 已複製標題、內文${fileSummary}${skipSummary}並開啟校網新增頁！到新分頁點書籤列「⚡ 填入校網（含附件）」即可一次填入。`);
                    });
                }
            }
        });
    }

    if (btnCopyTitle) {
        btnCopyTitle.addEventListener("click", async () => {
            const t = (titleInput && titleInput.value.trim()) || "";
            if (!t) return;
            try { await navigator.clipboard.writeText(t); showBookmarkletNotice("✅ 已複製公告標題到剪貼簿！"); } catch {}
        });
    }

    if (btnCopyContent) {
        btnCopyContent.addEventListener("click", async () => {
            let txt = (contentInput && contentInput.value.trim()) || "";
            if (appendSourceChk && appendSourceChk.checked && schoolCurrentBid) {
                txt += `\n\n📌 相關資訊請參閱：臺南市教育局公告（編號 ${schoolCurrentBid}） https://bulletin.tn.edu.tw/ViewDetail.aspx?bid=${schoolCurrentBid}`;
            }
            if (!txt) return;
            try { await navigator.clipboard.writeText(txt); showBookmarkletNotice("✅ 已複製公告內文到剪貼簿！"); } catch {}
        });
    }

    function updateSchoolAuthUI(isAuth, userName, errorHint = "") {
        schoolAuthenticated = Boolean(isAuth);
        schoolLoggedInUser = userName || "";
        if (schoolAuthenticated) {
            if (authBox) authBox.className = "p-2.5 rounded-lg border flex flex-wrap items-center justify-between gap-2 bg-emerald-50 border-emerald-300";
            authDot.className = "w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse";
            authText.textContent = `已連線校網：${schoolLoggedInUser || "已登入教職員"}（可直接後端發佈）`;
            authText.className = "font-bold text-emerald-800";
            if (authDetailText) authDetailText.textContent = "已驗證校網工作階段，可直接按下方「📢 確認轉貼至校網」自動上傳附件並發佈。";
            if (btnLogout) btnLogout.classList.remove("hidden");
            if (loginPanel) loginPanel.classList.add("hidden");
        } else {
            if (authBox) authBox.className = "p-2.5 rounded-lg border flex flex-wrap items-center justify-between gap-2 bg-white border-slate-200";
            authDot.className = "w-2.5 h-2.5 rounded-full bg-amber-500";
            authText.textContent = isCloudBackend
                ? "進階：本機模式後端直發設定（雲端請優先用上方 ⚡ 一鍵填入）"
                : "本機模式後端直發：尚未登入校網（點此展開登入）";
            authText.className = "font-bold text-slate-700";
            if (authDetailText) {
                authDetailText.textContent = errorHint || (isCloudBackend
                    ? "Vercel 雲端機房位於海外，會遭 OpenID 擋 403 且 XOOPS 綁定 IP，建議直接用上方「🚀 複製轉貼內容並開啟校網新增頁」。"
                    : "本機臺灣 IP 可直接登入並自動上傳附件，請輸入 OpenID 帳密。");
            }
            if (btnLogout) btnLogout.classList.add("hidden");
            if (loginPanel) loginPanel.classList.remove("hidden");
            if (directAuthDetails) {
                directAuthDetails.open = !isCloudBackend;
            }
        }
    }

    function renderSchoolTags(tags) {
        if (!tagsContainer) return;
        const list = (Array.isArray(tags) && tags.length > 0) ? tags : DEFAULT_CGES_TAGS;
        tagsContainer.innerHTML = "";
        list.forEach(t => {
            const label = document.createElement("label");
            label.className = "inline-flex items-center space-x-1.5 px-2.5 py-1 bg-white border border-slate-300 hover:border-emerald-400 rounded-full text-[11px] font-medium text-slate-700 cursor-pointer select-none transition-colors";
            label.innerHTML = `<input type="checkbox" class="school-tag-chk rounded text-emerald-600 focus:ring-emerald-500" value="${escapeSchoolHtml(t.value)}"><span>${escapeSchoolHtml(t.label)}</span>`;
            tagsContainer.appendChild(label);
        });
    }

    function renderSchoolPosters(posters, selectedUid) {
        if (!posterSelect) return;
        if (!Array.isArray(posters) || posters.length === 0) {
            posterSelect.innerHTML = `<option value="">（登入校網後自動帶入）</option>`;
            return;
        }
        posterSelect.innerHTML = "";
        posters.forEach(p => {
            const opt = document.createElement("option");
            opt.value = p.uid;
            opt.textContent = p.label;
            if (String(p.uid) === String(selectedUid) || p.selected) {
                opt.selected = true;
            }
            posterSelect.appendChild(opt);
        });
    }

    function renderOfficialAttachments(atts, restrictedInfo = null) {
        schoolOfficialAttachments = Array.isArray(atts) ? atts : [];
        if (!officialAttList) return;
        if (schoolOfficialAttachments.length === 0) {
            if (restrictedInfo && restrictedInfo.is_restricted_attachment) {
                officialAttList.innerHTML = `<p class="text-rose-600 text-[11px] font-semibold">⚠️ 此公告附件（${escapeSchoolHtml(restrictedInfo.restricted_filename || "受限附檔")}）屬「限簽收人員下載」，無法自動抓取；若您已手動取得檔案，可點右上角「+ 附加本機檔案」一併上傳。</p>`;
            } else {
                officialAttList.innerHTML = `<p class="text-slate-400 text-[11px]">（本公告無官方附件，如需附加檔案可點右上角「+ 附加本機檔案」）</p>`;
            }
            return;
        }
        officialAttList.innerHTML = "";
        schoolOfficialAttachments.forEach((att, idx) => {
            const row = document.createElement("label");
            row.className = "flex items-center space-x-2 p-2 bg-white border border-slate-200 rounded-lg cursor-pointer hover:border-emerald-300 transition-colors";
            row.innerHTML = `
                <input type="checkbox" class="school-att-chk rounded text-emerald-600 focus:ring-emerald-500" value="${escapeSchoolHtml(att.target)}" checked>
                <span class="truncate font-medium text-slate-800 flex-1" title="${escapeSchoolHtml(att.filename)}">${escapeSchoolHtml(att.filename || `附件${idx + 1}`)}</span>
                <span class="text-[10px] px-1.5 py-0.5 bg-blue-50 text-blue-700 rounded font-mono">自動抓檔上傳</span>
            `;
            officialAttList.appendChild(row);
        });
    }

    function renderExtraFiles() {
        if (!extraFilesList) return;
        if (schoolExtraFiles.length === 0) {
            extraFilesList.classList.add("hidden");
            extraFilesList.innerHTML = "";
            return;
        }
        extraFilesList.classList.remove("hidden");
        extraFilesList.innerHTML = "";
        schoolExtraFiles.forEach((ef, idx) => {
            const div = document.createElement("div");
            div.className = "flex items-center justify-between px-2.5 py-1.5 bg-blue-50 border border-blue-200 rounded-lg text-[11px]";
            div.innerHTML = `
                <span class="truncate font-medium text-blue-900 pr-2">📄 ${escapeSchoolHtml(ef.filename)} (${formatBytes(ef.size)})</span>
                <button type="button" class="text-rose-600 hover:text-rose-800 font-bold" data-remove-extra="${idx}">移除</button>
            `;
            extraFilesList.appendChild(div);
        });
        extraFilesList.querySelectorAll("[data-remove-extra]").forEach(btn => {
            btn.addEventListener("click", () => {
                const i = Number(btn.getAttribute("data-remove-extra"));
                schoolExtraFiles.splice(i, 1);
                renderExtraFiles();
            });
        });
    }

    function getSelectedBoardParts() {
        const val = (boardSelect && boardSelect.value) || "2:13";
        const [department_id = "2", page_id = "13"] = val.split(":");
        return { department_id, page_id, zone_id: "0" };
    }

    async function loadSchoolRepostMeta(loadBulletinToo = true) {
        if (metaLoading) metaLoading.classList.remove("hidden");
        const { department_id, page_id, zone_id } = getSelectedBoardParts();
        const payload = {
            school_cookie: getSavedSchoolCookie(),
            department_id,
            page_id,
            zone_id,
            bulletin_id: loadBulletinToo ? schoolCurrentBid : "",
            bulletin_cookie: getSavedCookie()
        };

        try {
            const res = await fetch(getApiUrl("/api/school/meta"), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (metaLoading) metaLoading.classList.add("hidden");

            if (data && data.authenticated) {
                updateSchoolAuthUI(true, data.user);
                renderSchoolPosters(data.posters, data.selected_uid);
                renderSchoolTags(data.tags);
            } else {
                updateSchoolAuthUI(false, "", data && data.error && getSavedSchoolCookie() ? data.error : "");
                renderSchoolPosters([], "");
                renderSchoolTags([]);
            }

            if (loadBulletinToo && data && data.bulletin && data.bulletin.success && !data.bulletin.needs_login) {
                const b = data.bulletin;
                if (b.title) titleInput.value = b.title;
                if (b.content_text) {
                    contentInput.value = b.content_text;
                    schoolOriginalPlainText = b.content_text;
                }
                schoolSourceContentHtml = b.content_html || "";
                const hasRichStructure = /<(?:table|img|a\s+href|h[1-6]|ul|ol)\b/i.test(schoolSourceContentHtml);
                if (useSourceHtmlRow) {
                    if (hasRichStructure) {
                        useSourceHtmlRow.classList.remove("hidden");
                        if (useSourceHtmlChk) useSourceHtmlChk.checked = true;
                    } else {
                        useSourceHtmlRow.classList.add("hidden");
                        if (useSourceHtmlChk) useSourceHtmlChk.checked = false;
                    }
                }
                renderOfficialAttachments(b.attachments || [], b);
                refreshSchoolA11yReport(false);

                // Suggest disable_time from date_range end date if present (e.g. "2026/12/22~2027/01/29")
                if (b.date_range && disableTimeInput && !disableTimeInput.value) {
                    const mEnd = b.date_range.match(/~\s*(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
                    if (mEnd) {
                        const y = mEnd[1];
                        const mo = String(mEnd[2]).padStart(2, "0");
                        const d = String(mEnd[3]).padStart(2, "0");
                        disableTimeInput.placeholder = `例如 ${y}-${mo}-${d} 23:59:59（留空則不下架）`;
                    }
                }
            } else if (loadBulletinToo && data && data.bulletin && data.bulletin.needs_login) {
                if (!contentInput.value.trim()) {
                    contentInput.value = "（此為教網內部公告，尚未在教育公告助手登入教網帳號，請先登入教網或直接於此編輯內文。）";
                }
            }
        } catch (err) {
            if (metaLoading) metaLoading.classList.add("hidden");
            updateSchoolAuthUI(false, "", "無法連線至校網 API（請確認目前為 Vercel 雲端或本機整合伺服器模式）");
        }
    }

    function openSchoolRepostModal() {
        const bid = (inputBulletinId && inputBulletinId.value.trim()) || (lastOcrResult && lastOcrResult.bulletin_id) || "";
        if (!bid) {
            alert("請先辨識或輸入公告編號，再轉貼至校網！");
            return;
        }
        schoolCurrentBid = bid;
        schoolExtraFiles = [];
        renderExtraFiles();

        if (publishResult) publishResult.classList.add("hidden");
        if (bookmarkletStatus) bookmarkletStatus.classList.add("hidden");
        if (loginMsg) loginMsg.textContent = "";
        if (loginUser) loginUser.value = (currentConfig && currentConfig.username) || "chuntn";
        if (loginPwd) loginPwd.value = "";
        if (cookieInput) cookieInput.value = "";
        if (newTagsInput) newTagsInput.value = "";
        if (topTimeInput) topTimeInput.value = "";
        if (disableTimeInput) disableTimeInput.value = "";

        // Pre-fill immediate fallback title & text from Step 2 / last downloaded bulletin / OCR
        const displayedTitle = ocrTitleDisplay ? ocrTitleDisplay.textContent.trim() : "";
        const cachedDlTitle = (window.__lastDownloadedBulletin && String(window.__lastDownloadedBulletin.bulletin_id) === String(bid))
            ? (window.__lastDownloadedBulletin.title || "")
            : "";
        titleInput.value = cachedDlTitle
            || ((displayedTitle && !displayedTitle.startsWith("（") && !displayedTitle.startsWith("(") && displayedTitle !== "--")
                ? displayedTitle
                : ((lastOcrResult && lastOcrResult.title) || ""));
        contentInput.value = "";
        schoolSourceContentHtml = "";
        schoolOriginalPlainText = "";
        if (useSourceHtmlRow) useSourceHtmlRow.classList.add("hidden");
        if (a11yReportDetails) a11yReportDetails.open = false;
        renderSchoolTags([]);
        renderOfficialAttachments([]);
        refreshSchoolA11yReport(false);

        if (snapshotAttRow) {
            if (currentImageBase64) {
                snapshotAttRow.classList.remove("hidden");
                if (includeSnapshotChk) includeSnapshotChk.checked = false;
            } else {
                snapshotAttRow.classList.add("hidden");
            }
        }

        document.body.classList.add("overflow-hidden");
        modal.classList.remove("hidden");
        loadSchoolRepostMeta(true);
    }

    function closeSchoolRepostModal() {
        document.body.classList.remove("overflow-hidden");
        modal.classList.add("hidden");
    }

    if (btnOpenStep2) btnOpenStep2.addEventListener("click", openSchoolRepostModal);
    if (btnOpenResult) btnOpenResult.addEventListener("click", openSchoolRepostModal);
    if (btnClose) btnClose.addEventListener("click", closeSchoolRepostModal);
    if (btnCancel) btnCancel.addEventListener("click", closeSchoolRepostModal);

    if (btnToggleLogin) {
        btnToggleLogin.addEventListener("click", () => {
            if (loginPanel) loginPanel.classList.toggle("hidden");
        });
    }

    if (btnLogout) {
        btnLogout.addEventListener("click", () => {
            saveSchoolCookie("");
            updateSchoolAuthUI(false);
            renderSchoolPosters([], "");
            renderSchoolTags([]);
        });
    }

    if (btnTogglePwd && loginPwd) {
        btnTogglePwd.addEventListener("click", () => {
            if (loginPwd.type === "password") {
                loginPwd.type = "text";
                btnTogglePwd.textContent = "🙈";
            } else {
                loginPwd.type = "password";
                btnTogglePwd.textContent = "👁️";
            }
        });
    }

    async function doSchoolLogin(payload, triggerBtn) {
        if (triggerBtn) triggerBtn.disabled = true;
        if (loginMsg) {
            loginMsg.className = "text-xs font-semibold text-blue-600 animate-pulse";
            loginMsg.textContent = "正在驗證西港成功國小校網登入...";
        }
        try {
            const res = await fetch(getApiUrl("/api/school/login"), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (triggerBtn) triggerBtn.disabled = false;

            if (data && data.success) {
                if (data.cookie) saveSchoolCookie(data.cookie);
                if (loginPwd) loginPwd.value = "";
                if (loginMsg) {
                    loginMsg.className = "text-xs font-semibold text-emerald-600";
                    loginMsg.textContent = data.message || "登入成功！";
                }
                await loadSchoolRepostMeta(false);
            } else {
                if (loginMsg) {
                    loginMsg.className = "text-xs font-semibold text-rose-600";
                    loginMsg.textContent = (data && data.error) || "登入失敗，請確認帳密或 Cookie";
                }
            }
        } catch (err) {
            if (triggerBtn) triggerBtn.disabled = false;
            if (loginMsg) {
                loginMsg.className = "text-xs font-semibold text-rose-600";
                loginMsg.textContent = "連線失敗：" + err;
            }
        }
    }

    if (btnOpenIdLogin) {
        btnOpenIdLogin.addEventListener("click", () => {
            const u = (loginUser && loginUser.value.trim()) || "";
            const p = (loginPwd && loginPwd.value.trim()) || "";
            if (!u || !p) {
                if (loginMsg) {
                    loginMsg.className = "text-xs font-semibold text-rose-600";
                    loginMsg.textContent = "請輸入 OpenID 帳號與密碼！";
                }
                if (loginPwd) loginPwd.focus();
                return;
            }
            doSchoolLogin({ username: u, password: p }, btnOpenIdLogin);
        });
    }

    if (loginPwd) {
        loginPwd.addEventListener("keydown", (e) => {
            if (e.key === "Enter" && btnOpenIdLogin) btnOpenIdLogin.click();
        });
    }

    if (btnApplyCookie) {
        btnApplyCookie.addEventListener("click", () => {
            const c = (cookieInput && cookieInput.value.trim()) || "";
            if (!c) {
                if (loginMsg) {
                    loginMsg.className = "text-xs font-semibold text-rose-600";
                    loginMsg.textContent = "請先貼上 PHPSESSID Cookie！";
                }
                if (cookieInput) cookieInput.focus();
                return;
            }
            doSchoolLogin({ cookie: c }, btnApplyCookie);
        });
    }

    if (cookieInput) {
        cookieInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter" && btnApplyCookie) btnApplyCookie.click();
        });
        cookieInput.addEventListener("paste", () => {
            setTimeout(() => {
                const v = cookieInput.value.trim();
                if (v && v.length >= 16 && btnApplyCookie) {
                    btnApplyCookie.click();
                }
            }, 60);
        });
    }

    if (boardSelect) {
        boardSelect.addEventListener("change", () => {
            if (schoolAuthenticated) loadSchoolRepostMeta(false);
        });
    }

    if (btnTrimTitle) {
        btnTrimTitle.addEventListener("click", () => {
            titleInput.value = titleInput.value
                .replace(/[，,、\s]*(?:詳如說明[，,]?)?\s*請查照[。.]?\s*$/g, "")
                .trim();
        });
    }

    if (btnPrefixForward) {
        btnPrefixForward.addEventListener("click", () => {
            const cur = titleInput.value.trim();
            if (cur && !cur.startsWith("【轉知】")) {
                titleInput.value = "【轉知】" + cur;
            }
        });
    }

    if (extraFilesInput) {
        extraFilesInput.addEventListener("change", async (e) => {
            const files = Array.from(e.target.files || []);
            for (const f of files) {
                try {
                    const b64 = await readFileAsBase64(f);
                    schoolExtraFiles.push({
                        filename: f.name,
                        type: f.type || "application/octet-stream",
                        size: f.size,
                        base64: b64
                    });
                } catch {
                    // ignore unreadable file
                }
            }
            extraFilesInput.value = "";
            renderExtraFiles();
        });
    }

    if (btnPublish) {
        btnPublish.addEventListener("click", async () => {
            if (!schoolAuthenticated || !getSavedSchoolCookie()) {
                if (isCloudBackend && btnCopyAndOpen) {
                    if (confirm("Vercel 雲端版因受限於校網 IP 綁定與 OpenID 防火牆，無法由雲端伺服器直接發文。\n\n是否改用「🚀 複製轉貼內容並開啟校網新增頁」（搭配書籤小工具一鍵填入）？")) {
                        btnCopyAndOpen.click();
                    }
                    return;
                }
                if (directAuthDetails) directAuthDetails.open = true;
                if (loginPanel) loginPanel.classList.remove("hidden");
                alert("請先展開上方「本機模式後端直發」並登入西港成功國小校網！");
                if (loginPwd) loginPwd.focus();
                return;
            }
            const title = (titleInput && titleInput.value.trim()) || "";
            if (!title) {
                alert("請輸入校網公告標題！");
                if (titleInput) titleInput.focus();
                return;
            }

            const { department_id, page_id, zone_id } = getSelectedBoardParts();
            const enableRadio = modal.querySelector('input[name="schoolEnableMode"]:checked');
            const enable = !enableRadio || enableRadio.value === "1";
            const selectedTags = Array.from(modal.querySelectorAll(".school-tag-chk:checked")).map(el => el.value);
            const selectedTargets = Array.from(modal.querySelectorAll(".school-att-chk:checked")).map(el => el.value);
            const contentHtml = getPreparedSchoolContentHtml();
            refreshSchoolA11yReport(false);

            btnPublish.disabled = true;
            if (publishSpinner) publishSpinner.classList.remove("hidden");
            if (publishBtnText) publishBtnText.textContent = "正在上傳附件並發佈至校網...";
            if (publishResult) publishResult.classList.add("hidden");

            try {
                const res = await fetch(getApiUrl("/api/school/publish"), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        school_cookie: getSavedSchoolCookie(),
                        bulletin_id: schoolCurrentBid,
                        bulletin_cookie: getSavedCookie(),
                        department_id,
                        page_id,
                        zone_id,
                        title,
                        content_html: contentHtml,
                        uid: (posterSelect && posterSelect.value) || "",
                        enable,
                        tags: selectedTags,
                        new_tags: (newTagsInput && newTagsInput.value.trim()) || "",
                        top_time: (topTimeInput && topTimeInput.value.trim()) || "",
                        disable_time: (disableTimeInput && disableTimeInput.value.trim()) || "",
                        selected_attachment_targets: selectedTargets,
                        include_snapshot_image: Boolean(includeSnapshotChk && includeSnapshotChk.checked && currentImageBase64),
                        snapshot_base64: (includeSnapshotChk && includeSnapshotChk.checked) ? currentImageBase64 : "",
                        snapshot_filename: `${currentScreenshotPrefix}_${schoolCurrentBid}.jpg`,
                        extra_files: schoolExtraFiles
                    })
                });
                const data = await res.json();
                btnPublish.disabled = false;
                if (publishSpinner) publishSpinner.classList.add("hidden");
                if (publishBtnText) publishBtnText.textContent = "📢 確認轉貼至校網";

                if (data && data.success) {
                    if (publishResult) publishResult.classList.remove("hidden");
                    if (publishResultTitle) {
                        publishResultTitle.textContent = data.enabled
                            ? "已成功發佈至西港成功國小校網！"
                            : "已存為校網停用草稿（不公開）！";
                    }
                    const uploaded = Array.isArray(data.uploaded_files) ? data.uploaded_files : [];
                    if (publishResultDetail) {
                        publishResultDetail.textContent = uploaded.length > 0
                            ? `已自動上傳 ${uploaded.length} 個附件：${uploaded.map(f => f.filename).join("、")}`
                            : "已完整送出公告標題與內文（無夾帶附件）。";
                    }
                    if (publishedLink && data.post_url) {
                        publishedLink.href = data.post_url;
                    }
                    publishResult.scrollIntoView({ behavior: "smooth", block: "nearest" });
                } else {
                    if (data && data.needs_login) {
                        saveSchoolCookie("");
                        updateSchoolAuthUI(false, "", data.error || "校網登入工作階段已過期，請重新登入");
                    }
                    alert("轉貼至校網失敗：" + ((data && data.error) || "未知錯誤"));
                }
            } catch (err) {
                btnPublish.disabled = false;
                if (publishSpinner) publishSpinner.classList.add("hidden");
                if (publishBtnText) publishBtnText.textContent = "📢 確認轉貼至校網";
                alert("轉貼連線異常：" + err);
            }
        });
    }
}
