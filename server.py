import base64
import json
import mimetypes
import os
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from bulletin_client import BulletinClient
from school_client import SchoolClient, DEFAULT_SCHOOL_BOARDS

if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

PORT = int(os.environ.get("HUB_PORT", "8090"))
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
AGY_ROOT = os.path.dirname(BASE_DIR)

EXTERNAL_PDF_TOOL_DIR = os.path.join(AGY_ROOT, "20261214 pdf", "pdf-tool")
BUNDLED_PDF_TOOL_DIR = os.path.join(BASE_DIR, "pdf-tool")
PDF_TOOL_DIR = (
    EXTERNAL_PDF_TOOL_DIR
    if os.path.isfile(os.path.join(EXTERNAL_PDF_TOOL_DIR, "index.html"))
    else BUNDLED_PDF_TOOL_DIR
)
BULLETIN_DIR = os.path.join(AGY_ROOT, "20260913")
BULLETIN_SERVER = os.path.join(BULLETIN_DIR, "server.py")
BULLETIN_PORT = 8088
BULLETIN_URL = f"http://localhost:{BULLETIN_PORT}/"

EXTRA_MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".htm": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".wasm": "application/wasm",
    ".gz": "application/octet-stream",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
}


def is_port_open(port: int, host: str = "127.0.0.1", timeout: float = 0.5) -> bool:
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False


def is_bulletin_healthy(timeout: float = 2.0) -> bool:
    """Check 8088 using a clean HTTP GET (with Connection: close) instead of raw TCP connect/drop."""
    try:
        req = urllib.request.Request(
            f"http://127.0.0.1:{BULLETIN_PORT}/api/config",
            headers={"Connection": "close"},
            method="GET",
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status == 200
    except Exception:
        return False


def is_hub_already_running(port: int) -> bool:
    if not is_port_open(port):
        return False
    try:
        with urllib.request.urlopen(
            f"http://127.0.0.1:{port}/api/hub/status", timeout=1.0
        ) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return bool(data.get("hub"))
    except Exception:
        return False


def start_bulletin_server(wait_seconds: float = 6.0) -> tuple[bool, str]:
    if is_bulletin_healthy(timeout=1.5):
        return True, "臺南市教育公告助手伺服器已在執行中"

    if not os.path.isfile(BULLETIN_SERVER):
        return False, f"找不到公告助手伺服器檔案：{BULLETIN_SERVER}"

    try:
        kwargs = {
            "cwd": BULLETIN_DIR,
            "stdin": subprocess.DEVNULL,
            "stdout": subprocess.DEVNULL,
            "stderr": subprocess.DEVNULL,
        }
        if sys.platform == "win32":
            CREATE_NEW_PROCESS_GROUP = 0x00000200
            CREATE_NO_WINDOW = 0x08000000
            kwargs["creationflags"] = CREATE_NEW_PROCESS_GROUP | CREATE_NO_WINDOW

        subprocess.Popen([sys.executable, BULLETIN_SERVER], **kwargs)
    except Exception as exc:
        return False, f"啟動公告助手伺服器失敗：{exc}"

    deadline = time.time() + wait_seconds
    while time.time() < deadline:
        if is_bulletin_healthy(timeout=1.0):
            return True, "臺南市教育公告助手伺服器已啟動"
        time.sleep(0.3)

    return False, "已送出啟動指令，但 8088 連接埠尚未回應，請稍後重試"


def safe_resolve(root_dir: str, rel_path: str) -> str | None:
    rel_path = urllib.parse.unquote(rel_path).lstrip("/\\")
    if not rel_path:
        rel_path = "index.html"
    root_real = os.path.realpath(root_dir)
    target_real = os.path.realpath(os.path.join(root_real, rel_path))
    if target_real == root_real or target_real.startswith(root_real + os.sep):
        if os.path.isdir(target_real):
            target_real = os.path.join(target_real, "index.html")
        if os.path.isfile(target_real):
            return target_real
    return None


def guess_content_type(file_path: str) -> str:
    ext = os.path.splitext(file_path)[1].lower()
    if ext in EXTRA_MIME_TYPES:
        return EXTRA_MIME_TYPES[ext]
    mime, _ = mimetypes.guess_type(file_path)
    return mime or "application/octet-stream"


class HubRequestHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format, *args):
        sys.stderr.write(f"[Hub {self.log_date_time_string()}] {format % args}\n")

    def _send_json(self, payload: dict, status: int = 200):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def _send_file(self, file_path: str, head_only: bool = False):
        try:
            file_size = os.path.getsize(file_path)
            content_type = guess_content_type(file_path)
            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(file_size))
            ext = os.path.splitext(file_path)[1].lower()
            if ext in (".gz", ".wasm"):
                self.send_header("Cache-Control", "public, max-age=86400")
            else:
                self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            if not head_only:
                with open(file_path, "rb") as fh:
                    while True:
                        chunk = fh.read(65536)
                        if not chunk:
                            break
                        self.wfile.write(chunk)
        except BrokenPipeError:
            pass
        except ConnectionAbortedError:
            pass
        except Exception as exc:
            self._send_json({"error": str(exc)}, status=500)

    def _send_not_found(self, message: str = "Not Found"):
        body = message.encode("utf-8")
        self.send_response(404)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, HEAD, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_HEAD(self):
        self._handle_get(head_only=True)

    def do_GET(self):
        self._handle_get(head_only=False)

    def _proxy_to_bulletin(self, method: str, body: bytes | None = None):
        target_url = f"http://127.0.0.1:{BULLETIN_PORT}{self.path}"
        headers = {"Connection": "close"}
        if body is not None:
            headers["Content-Type"] = self.headers.get("Content-Type", "application/json; charset=utf-8")
        req = urllib.request.Request(target_url, data=body, headers=headers, method=method)
        req_timeout = 8 if self.path.startswith(("/api/config", "/api/history")) else 90
        try:
            with urllib.request.urlopen(req, timeout=req_timeout) as resp:
                resp_body = resp.read()
                self.send_response(resp.status)
                for h_name in ("Content-Type", "Content-Disposition", "Cache-Control"):
                    h_val = resp.headers.get(h_name)
                    if h_val:
                        self.send_header(h_name, h_val)
                self.send_header("Content-Length", str(len(resp_body)))
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                if method != "HEAD":
                    self.wfile.write(resp_body)
        except urllib.error.HTTPError as err:
            err_body = err.read()
            self.send_response(err.code)
            self.send_header("Content-Type", err.headers.get("Content-Type", "application/json; charset=utf-8"))
            self.send_header("Content-Length", str(len(err_body)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            if method != "HEAD":
                self.wfile.write(err_body)
        except Exception as exc:
            self._send_json({"success": False, "error": f"本機公告助手 8088 連線失敗：{exc}"}, status=502)

    def _handle_get(self, head_only: bool = False):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/hub/status":
            self._send_json(
                {
                    "hub": True,
                    "port": PORT,
                    "bulletin_url": BULLETIN_URL,
                    "bulletin_online": is_bulletin_healthy(timeout=1.5),
                    "bulletin_server_exists": os.path.isfile(BULLETIN_SERVER),
                    "pdf_tool_available": os.path.isfile(
                        os.path.join(PDF_TOOL_DIR, "index.html")
                    ),
                    "pdf_tool_url": "/pdf-tool/index.html",
                }
            )
            return

        # Proxy bulletin helper API requests same-origin to local 8088 server
        if path.startswith("/api/") and not path.startswith("/api/hub/") and not path.startswith("/api/index.py"):
            self._proxy_to_bulletin("HEAD" if head_only else "GET")
            return

        if path == "/pdf-tool":
            self.send_response(302)
            self.send_header("Location", "/pdf-tool/index.html")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        if path == "/bulletin":
            self.send_response(302)
            self.send_header("Location", "/bulletin/index.html")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        if path == "/airename" or path == "/airename/":
            self.send_response(302)
            self.send_header("Location", "/airename/index.html")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        if path.startswith("/airename/"):
            rel = path[len("/airename/") :].lstrip("/") or "index.html"
            upstream_url = f"https://tnchunit.github.io/airename/{rel}"
            try:
                req = urllib.request.Request(
                    upstream_url,
                    headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/122.0.0.0"},
                    method="HEAD" if head_only else "GET",
                )
                with urllib.request.urlopen(req, timeout=20) as resp:
                    body = b"" if head_only else resp.read()
                    ctype = resp.headers.get("Content-Type") or guess_content_type(rel)
                    self.send_response(resp.status)
                    self.send_header("Content-Type", ctype)
                    self.send_header("Content-Length", str(len(body)))
                    self.send_header("Cache-Control", "no-cache")
                    self.end_headers()
                    if not head_only:
                        self.wfile.write(body)
            except Exception as exc:
                self._send_not_found(f"無法載入公文解壓縮工具（{upstream_url}）：{exc}")
            return

        if path.startswith("/pdf-tool/"):
            rel = path[len("/pdf-tool/") :]
            target = safe_resolve(PDF_TOOL_DIR, rel) or safe_resolve(
                BUNDLED_PDF_TOOL_DIR, rel
            )
            if target:
                self._send_file(target, head_only=head_only)
            else:
                self._send_not_found(f"找不到 PDF 工具檔案：{rel}")
            return

        # Prevent serving backend source files or local secrets directly
        blocked_paths = {
            "/server.py",
            "/bulletin_client.py",
            "/school_client.py",
            "/requirements.txt",
            "/vercel.json",
            "/config.json",
            "/啟動公務工具網站.bat",
        }
        if path in blocked_paths or path.startswith("/api/index.py"):
            self._send_not_found("Not Found")
            return

        target = safe_resolve(BASE_DIR, path)
        if target:
            self._send_file(target, head_only=head_only)
        else:
            self._send_not_found(f"找不到檔案：{path}")

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/hub/start-bulletin":
            ok, msg = start_bulletin_server()
            self._send_json(
                {
                    "success": ok,
                    "message": msg,
                    "bulletin_online": is_bulletin_healthy(timeout=1.5),
                    "bulletin_url": BULLETIN_URL,
                },
                status=200 if ok else 500,
            )
            return

        # Local Hub direct handlers for /api/school/* (matches Vercel api/index.py)
        if path.startswith("/api/school/"):
            content_len = int(self.headers.get("Content-Length", "0") or "0")
            raw_body = self.rfile.read(content_len) if content_len > 0 else b""
            try:
                req_data = json.loads(raw_body.decode("utf-8")) if raw_body else {}
            except Exception:
                req_data = {}
            self._handle_school_api(path, req_data)
            return

        # Proxy bulletin helper POST API requests same-origin to local 8088 server
        if path.startswith("/api/") and not path.startswith("/api/hub/") and not path.startswith("/api/index.py"):
            content_len = int(self.headers.get("Content-Length", "0") or "0")
            body = self.rfile.read(content_len) if content_len > 0 else b""
            self._proxy_to_bulletin("POST", body=body)
            return

        self._send_json({"success": False, "error": "Unknown endpoint"}, status=404)

    def _get_local_bulletin_cookie(self, provided_cookie: str = "") -> str:
        if provided_cookie:
            return provided_cookie.strip()
        cfg_path = os.path.join(BULLETIN_DIR, "config.json")
        if os.path.isfile(cfg_path):
            try:
                with open(cfg_path, "r", encoding="utf-8") as fh:
                    return (json.load(fh).get("cookie") or "").strip()
            except Exception:
                pass
        return ""

    def _handle_school_api(self, path: str, req_data: dict):
        if path == "/api/school/login":
            user = (req_data.get("username") or "").strip()
            pwd = (req_data.get("password") or "").strip()
            cookie_str = (req_data.get("cookie") or "").strip()

            sc = SchoolClient()
            if cookie_str:
                sc.set_cookie_string(cookie_str)
                auth_res = sc.check_auth_status()
                if auth_res.get("authenticated"):
                    u_name = auth_res.get("user", "已登入教職員")
                    self._send_json({
                        "success": True,
                        "message": f"校網 Cookie 驗證有效！已驗證身分：{u_name}",
                        "user": u_name,
                        "cookie": sc.get_cookies_string() or cookie_str,
                        "boards": DEFAULT_SCHOOL_BOARDS,
                    })
                else:
                    self._send_json({
                        "success": False,
                        "error": "校網 Cookie 憑證無效或已過期（PHPSESSID 為 HttpOnly，請從開發者工具 Application → Cookies 複製，或直接使用上方 OpenID 帳密登入）",
                    })
                return

            if not user or not pwd:
                self._send_json({"success": False, "error": "請輸入 OpenID 帳號與密碼"}, status=400)
                return

            login_res = sc.login_openid(user, pwd)
            if login_res.get("success"):
                login_res["boards"] = DEFAULT_SCHOOL_BOARDS
            self._send_json(login_res)
            return

        if path == "/api/school/meta":
            sc_cookie = (req_data.get("school_cookie") or req_data.get("cookie") or "").strip()
            dep_id = str(req_data.get("department_id") or "2").strip()
            page_id = str(req_data.get("page_id") or "13").strip()
            zone_id = str(req_data.get("zone_id") or "0").strip()
            bid = str(req_data.get("bulletin_id") or "").strip()
            b_cookie = self._get_local_bulletin_cookie(req_data.get("bulletin_cookie") or "")

            result = {"boards": DEFAULT_SCHOOL_BOARDS}
            if bid:
                bc = BulletinClient()
                if b_cookie:
                    bc.set_cookie_string(b_cookie)
                b_info = bc.get_bulletin_detail(bid)
                if b_info.get("success"):
                    b_info.pop("html_raw", None)
                result["bulletin"] = b_info

            if not sc_cookie:
                result.update({"success": True, "authenticated": False, "needs_login": True})
                self._send_json(result)
                return

            sc = SchoolClient()
            sc.set_cookie_string(sc_cookie)
            meta = sc.get_create_form_meta(department_id=dep_id, page_id=page_id, zone_id=zone_id)
            if meta.get("success"):
                meta.pop("token", None)
                result.update(meta)
                self._send_json(result)
            else:
                result.update({
                    "success": True,
                    "authenticated": False,
                    "needs_login": True,
                    "error": meta.get("error", "校網登入狀態已失效，請重新登入"),
                })
                self._send_json(result)
            return

        if path == "/api/school/publish":
            sc_cookie = (req_data.get("school_cookie") or "").strip()
            if not sc_cookie:
                self._send_json({"success": False, "needs_login": True, "error": "請先登入西港成功國小校網帳號"}, status=401)
                return

            title = (req_data.get("title") or "").strip()
            content_html = req_data.get("content_html") or ""
            dep_id = str(req_data.get("department_id") or "2").strip()
            page_id = str(req_data.get("page_id") or "13").strip()
            zone_id = str(req_data.get("zone_id") or "0").strip()
            uid = str(req_data.get("uid") or "").strip()
            enable = bool(req_data.get("enable", True))
            tags = req_data.get("tags") or []
            new_tags = (req_data.get("new_tags") or "").strip()
            top_time = (req_data.get("top_time") or "").strip()
            disable_time = (req_data.get("disable_time") or "").strip()
            groups = req_data.get("groups") or []

            upload_files = []
            bid = str(req_data.get("bulletin_id") or "").strip()
            selected_targets = req_data.get("selected_attachment_targets")
            b_cookie = self._get_local_bulletin_cookie(req_data.get("bulletin_cookie") or "")
            if bid and isinstance(selected_targets, list) and len(selected_targets) > 0:
                bc = BulletinClient()
                if b_cookie:
                    bc.set_cookie_string(b_cookie)
                upload_files.extend(bc.fetch_attachment_bytes(bid, selected_targets=selected_targets))

            if req_data.get("include_snapshot_image") and req_data.get("snapshot_base64"):
                img_b64 = req_data.get("snapshot_base64")
                if "," in img_b64:
                    img_b64 = img_b64.split(",", 1)[1]
                try:
                    img_bytes = base64.b64decode(img_b64)
                    snap_name = (req_data.get("snapshot_filename") or f"公告畫面_{bid or '截圖'}.jpg").strip()
                    upload_files.append((snap_name, img_bytes, "image/jpeg"))
                except Exception:
                    pass

            for ef in (req_data.get("extra_files") or []):
                fname = (ef.get("filename") or "").strip()
                fb64 = ef.get("base64") or ""
                if fname and fb64:
                    if "," in fb64:
                        fb64 = fb64.split(",", 1)[1]
                    try:
                        upload_files.append((fname, base64.b64decode(fb64), ef.get("type") or "application/octet-stream"))
                    except Exception:
                        pass

            sc = SchoolClient()
            sc.set_cookie_string(sc_cookie)
            pub_res = sc.publish_news(
                title=title,
                content_html=content_html,
                department_id=dep_id,
                page_id=page_id,
                zone_id=zone_id,
                uid=uid,
                enable=enable,
                tags=tags,
                new_tags=new_tags,
                top_time=top_time,
                disable_time=disable_time,
                groups=groups,
                attachments=upload_files,
            )
            self._send_json(pub_res)
            return

        if path == "/api/school/attachments":
            bid = str(req_data.get("bulletin_id") or "").strip()
            selected_targets = req_data.get("selected_attachment_targets")
            b_cookie = self._get_local_bulletin_cookie(req_data.get("bulletin_cookie") or "")
            if not bid:
                self._send_json({"success": False, "error": "請提供公告編號"}, status=400)
                return

            bc = BulletinClient()
            if b_cookie:
                bc.set_cookie_string(b_cookie)

            fetched = bc.fetch_attachment_bytes(bid, selected_targets=selected_targets)
            max_single_bytes = 15 * 1024 * 1024
            files_out = []
            skipped = []
            for fname, fbytes, fmime in fetched:
                if len(fbytes) > max_single_bytes:
                    skipped.append({
                        "filename": fname,
                        "size": len(fbytes),
                        "reason": "單檔超過 15MB 剪貼簿上限，請改由下載資料夾手動拖入"
                    })
                    continue
                files_out.append({
                    "filename": fname,
                    "mime": fmime or "application/octet-stream",
                    "size": len(fbytes),
                    "base64": base64.b64encode(fbytes).decode("ascii"),
                })

            self._send_json({"success": True, "files": files_out, "skipped": skipped})
            return

        self._send_json({"success": False, "error": "未知的校網 API 路徑"}, status=404)


def main():
    if is_hub_already_running(PORT):
        print(f"公務常用工具整合站已在 http://localhost:{PORT}/ 執行中。")
        return

    # Auto-start the bulletin helper server (port 8088) if not already running
    if not is_bulletin_healthy(timeout=1.5) and os.path.isfile(BULLETIN_SERVER):
        print("偵測到臺南市教育公告助手 (8088) 尚未啟動，正在背景自動啟動...")
        ok, msg = start_bulletin_server(wait_seconds=4.0)
        print(f"  -> {msg}")
    elif is_bulletin_healthy(timeout=1.5):
        print("偵測到臺南市教育公告助手 (8088) 已在執行中。")

    server = ThreadingHTTPServer(("127.0.0.1", PORT), HubRequestHandler)
    print("=" * 56)
    print(f"  公務常用工具整合站 已啟動：http://localhost:{PORT}/")
    print(f"  - 公文解壓縮重命名：https://tnchunit.github.io/airename/index.html")
    print(f"  - 臺南市教育公告助手：{BULLETIN_URL}")
    print(f"  - PDF 合併分割轉Word：http://localhost:{PORT}/pdf-tool/index.html")
    print("=" * 56)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n伺服器已關閉。")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
