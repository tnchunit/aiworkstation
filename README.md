# 公務常用工具整合站（GitHub ＋ Vercel 雲端／本機雙模式）

將日常公務最常使用的三個工具整合在單一網頁中，支援分頁切換不中斷操作、雙工具並排檢視，並可**免費部署至 Vercel 雲端**（手機、平板、任何電腦皆可使用），同時保留**辦公室本機 `localhost:8088` 雙模式切換**。

## 內建三大工具
1. **公文解壓縮重命名**（`Alt+1`）：嵌入 `https://tnchunit.github.io/airename/index.html`
2. **教育公告下載助手**（`Alt+2`）：
   - **☁ 雲端模式（Vercel）**：透過 `api/index.py` Serverless Python 後端自動連線臺南市教育局抓取公文與附件，並打包成 ZIP 下載。
   - **💻 本機模式（`localhost:8088`）**：在辦公室電腦可一鍵切換回本機伺服器，使用 Windows 原生 WinRT OCR 與自動歸檔至本機資料夾。
3. **PDF 合併分割轉 Word**（`Alt+3`）：純瀏覽器端運算（檔案不會上傳至伺服器），支援拖曳合併、逐頁分割與 OCR 轉 `.docx`。

---

## ☁️ 3 步驟免費部署至 GitHub ＋ Vercel（推薦：單一網址全功能）

整個專案（含 `pdf-tool` 與 `bulletin`）總體積不到 **3 MB**，每個檔案皆遠小於 GitHub 網頁版 25 MB 限制，免裝 Git 指令也能直接拖曳上傳！

### 步驟 1：建立 GitHub 倉庫並上傳檔案
1. 登入 [GitHub](https://github.com/)，點擊右上角 **`+` ➔ `New repository`**。
2. 倉庫名稱可填例如 `gov-tools-hub`（公開 Public 或私人 Private 皆可，Vercel 兩者都支援），點 **`Create repository`**。
3. 點擊頁面中的 **`uploading an existing file`**，把本資料夾內的所有檔案與子資料夾（`index.html`、`styles.css`、`app.js`、`vercel.json`、`requirements.txt`、`bulletin_client.py`、`.gitignore`、`api/`、`bulletin/`、`pdf-tool/`）拖曳進去，點 **`Commit changes`**。
   > ⚠️ **安全確認**：本資料夾內不含任何 `config.json` 或個人下載紀錄，`.gitignore` 也已設定排除機密檔案。

### 步驟 2：連動免費 Vercel 一鍵上線
1. 前往 [Vercel](https://vercel.com/)，點擊 **`Continue with GitHub`** 登入。
2. 點擊 **`Add New...` ➔ `Project`**，找到剛剛建立的 `gov-tools-hub`，點 **`Import`**。
3. 保持預設設定，直接點擊 **`Deploy`**。
4. 等待約 30 秒，即可取得專屬 HTTPS 網址（例如 `https://gov-tools-hub.vercel.app`），點開就能直接使用全部三個工具！

### 步驟 3（選用）：下載「限簽收人員」內部公文
若雲端版需要抓取臺南市教育局「限簽收人員下載」的內部公告附件，有兩種方式：
- **方式 A（推薦）**：在 Vercel 專案頁面 ➔ `Settings` ➔ `Environment Variables` ➔ 新增 `BULLETIN_COOKIE` 並貼上已登入教網的 Cookie，存檔後重新 Deploy。
- **方式 B**：直接在網頁上的「教育公告下載助手 ➔ 設定」介面貼上 Cookie（僅儲存在你自己的瀏覽器 `localStorage`）。

---

## 🌐 如果想同時用 GitHub Pages？
也可以在同一個 GitHub 倉庫開啟 **Settings ➔ Pages**，取得 `https://<帳號>.github.io/<倉庫名>/`：
- 打開整合站右上角 **齒輪（工具管理）** ➔ 在「自訂雲端公告助手網址」填入你的 Vercel 網址（例如 `https://gov-tools-hub.vercel.app/bulletin/index.html`）並儲存即可！
- **小提醒**：直接把 Vercel 網址加入書籤是最簡單的用法，無須額外填寫任何設定。

---

## 💻 本機電腦使用方式
在辦公室電腦直接雙擊 **`啟動公務工具網站.bat`**，即可啟動本機整合伺服器（`http://localhost:8090/`），自動連動 `localhost:8088` 與本機離線 OCR 字庫。
