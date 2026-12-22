import base64
import io
import json
import os
import re
import sys
import tempfile
import urllib.parse
import zipfile
from http.server import BaseHTTPRequestHandler

# Add parent directory to path
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BASE_DIR not in sys.path:
    sys.path.append(BASE_DIR)

from bulletin_client import BulletinClient

bulletin_client = BulletinClient()

# Check config.json or env for saved cookies
CONFIG_PATH = os.path.join(BASE_DIR, "config.json")
initial_cookie = os.environ.get("BULLETIN_COOKIE", "")
if not initial_cookie and os.path.exists(CONFIG_PATH):
    try:
        with open(CONFIG_PATH, "r", encoding="utf-8") as f:
            c = json.load(f)
            initial_cookie = c.get("cookie", "")
    except:
        pass

if initial_cookie:
    bulletin_client.set_cookie_string(initial_cookie)

class handler(BaseHTTPRequestHandler):
    def _send_json(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Bulletin-Cookie")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Bulletin-Cookie")
        self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/config":
            self._send_json({
                "mode": "cloud",
                "can_download_attachments": True,
                "output_dir": "雲端動態打包 (ZIP 下載)",
                "auto_open": False,
                "has_cookie": bool(initial_cookie)
            })
            return

        if path.startswith("/api/bulletin/"):
            bid = path.replace("/api/bulletin/", "").strip()
            req_cookie = self.headers.get("X-Bulletin-Cookie", "").strip()
            if req_cookie:
                bulletin_client.set_cookie_string(req_cookie)
            info = bulletin_client.get_bulletin_detail(bid)
            self._send_json(info)
            return

        if path.startswith("/api/zip/"):
            bid = path.replace("/api/zip/", "").strip()
            # Generate zip in temp dir
            tmp_root = tempfile.mkdtemp()
            try:
                res = bulletin_client.download_bulletin(bid=bid, output_root=tmp_root)
                folder_p = res.get("folder_path")
                if not folder_p or not os.path.exists(folder_p):
                    self._send_json({"success": False, "error": "無法取得公告附件"}, 404)
                    return

                zip_buffer = io.BytesIO()
                with zipfile.ZipFile(zip_buffer, 'w', zipfile.ZIP_DEFLATED) as zf:
                    for root, _, files in os.walk(folder_p):
                        for file in files:
                            p = os.path.join(root, file)
                            rel_p = os.path.relpath(p, folder_p)
                            zf.write(p, rel_p)

                zip_data = zip_buffer.getvalue()
                safe_name = urllib.parse.quote(f"[{bid}]_公告附件包.zip")

                self.send_response(200)
                self.send_header("Content-Type", "application/zip")
                self.send_header("Content-Disposition", f"attachment; filename*=UTF-8\'\'{safe_name}")
                self.send_header("Content-Length", str(len(zip_data)))
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                self.wfile.write(zip_data)
            finally:
                import shutil
                shutil.rmtree(tmp_root, ignore_errors=True)
            return

        if path == "/api/check-auth":
            auth_info = bulletin_client.check_auth_status()
            self._send_json(auth_info)
            return

        if path.startswith("/api/batch-zip"):
            query = urllib.parse.parse_qs(parsed.query)
            bids_raw = query.get("bids", [""])[0]
            target_bids = [b.strip() for b in bids_raw.split(",") if b.strip().isdigit()]

            if not target_bids:
                self._send_json({"success": False, "error": "請指定公告編號"}, 400)
                return

            tmp_root = tempfile.mkdtemp()
            try:
                zip_buffer = io.BytesIO()
                with zipfile.ZipFile(zip_buffer, 'w', zipfile.ZIP_DEFLATED) as zf:
                    for b in target_bids:
                        res = bulletin_client.download_bulletin(bid=b, output_root=tmp_root)
                        folder_p = res.get("folder_path")
                        if folder_p and os.path.exists(folder_p):
                            folder_name = os.path.basename(folder_p)
                            for root, _, files in os.walk(folder_p):
                                for file in files:
                                    p = os.path.join(root, file)
                                    rel_p = os.path.relpath(p, folder_p)
                                    zf.write(p, os.path.join(folder_name, rel_p))

                zip_data = zip_buffer.getvalue()
                import datetime
                timestamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
                zip_filename = f"臺南市教育公告_批次歸檔_{timestamp}.zip"
                safe_name = urllib.parse.quote(zip_filename)

                self.send_response(200)
                self.send_header("Content-Type", "application/zip")
                self.send_header("Content-Disposition", f"attachment; filename*=UTF-8''{safe_name}")
                self.send_header("Content-Length", str(len(zip_data)))
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                self.wfile.write(zip_data)
            finally:
                import shutil
                shutil.rmtree(tmp_root, ignore_errors=True)
            return

        self._send_json({"success": False, "error": "API 未支援該路徑"}, 404)

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        content_len = int(self.headers.get("Content-Length", 0))
        post_body = self.rfile.read(content_len)

        try:
            req_data = json.loads(post_body.decode('utf-8')) if post_body else {}
        except:
            req_data = {}

        if path == "/api/bulletin":
            bid = str(req_data.get("bulletin_id", "")).strip()
            if not bid:
                self._send_json({"success": False, "error": "請提供公告編號"}, 400)
                return
            cookie_str = (req_data.get("cookie") or "").strip()
            if cookie_str:
                bulletin_client.set_cookie_string(cookie_str)
            info = bulletin_client.get_bulletin_detail(bid)
            self._send_json(info)
            return

        if path == "/api/download":
            bid = req_data.get("bulletin_id")
            if not bid:
                self._send_json({"success": False, "error": "請提供公告編號"}, 400)
                return

            tmp_root = tempfile.mkdtemp()
            screenshot_path = None
            img_b64 = req_data.get("screenshot_base64")
            raw_prefix = str(req_data.get("screenshot_prefix") or "").strip()
            screenshot_prefix = "公告畫面" if raw_prefix == "公告畫面" else "簽收聯"
            if img_b64:
                if "," in img_b64:
                    img_b64 = img_b64.split(",", 1)[1]
                try:
                    img_bytes = base64.b64decode(img_b64)
                    screenshot_path = os.path.join(tmp_root, f"{screenshot_prefix}_{bid}.jpg")
                    with open(screenshot_path, "wb") as f:
                        f.write(img_bytes)
                except:
                    pass

            fallback_meta = req_data.get("fallback_meta", {})
            cookie_str = req_data.get("cookie")

            try:
                res = bulletin_client.download_bulletin(
                    bid=bid,
                    output_root=tmp_root,
                    screenshot_path=screenshot_path,
                    fallback_meta=fallback_meta,
                    cookie_str=cookie_str
                )

                if not res.get("success"):
                    self._send_json(res)
                    return

                # Create ZIP of the downloaded files
                folder_p = res.get("folder_path")
                zip_buffer = io.BytesIO()
                with zipfile.ZipFile(zip_buffer, 'w', zipfile.ZIP_DEFLATED) as zf:
                    for root, _, files in os.walk(folder_p):
                        for file in files:
                            p = os.path.join(root, file)
                            rel_p = os.path.relpath(p, folder_p)
                            zf.write(p, rel_p)

                zip_b64 = base64.b64encode(zip_buffer.getvalue()).decode('utf-8')
                res["zip_base64"] = zip_b64
                res["zip_filename"] = f"{res.get('folder_name', bid)}.zip"
                res["is_cloud_download"] = True
                self._send_json(res)
            except Exception as e:
                self._send_json({"success": False, "error": str(e)}, 500)
            finally:
                import shutil
                shutil.rmtree(tmp_root, ignore_errors=True)
            return

        if path == "/api/login":
            user = req_data.get("username", "").strip()
            pwd = req_data.get("password", "").strip()
            cookie_str = req_data.get("cookie", "").strip()

            if cookie_str:
                bulletin_client.set_cookie_string(cookie_str)
                auth_res = bulletin_client.check_auth_status()
                if auth_res.get("authenticated"):
                    u_name = auth_res.get("user", "已登入教師")
                    self._send_json({
                        "success": True,
                        "message": f"Cookie 連線憑證有效！已驗證身分：{u_name}",
                        "user": u_name,
                        "cookie": cookie_str
                    })
                else:
                    self._send_json({"success": False, "error": "Cookie 憑證已過期或不完整，請從已登入教育局公告的瀏覽器中重新複製"})
                return

            if not user or not pwd:
                self._send_json({"success": False, "error": "請輸入帳號與密碼"}, 400)
                return

            login_res = bulletin_client.login(user, pwd)
            if login_res.get("success"):
                login_res["cookie"] = bulletin_client.get_cookies_string()
            self._send_json(login_res)
            return

        self._send_json({"success": False, "error": "未知 API"}, 404)
