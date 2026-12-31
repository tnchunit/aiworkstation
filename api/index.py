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
from school_client import SchoolClient, DEFAULT_SCHOOL_BOARDS

bulletin_client = BulletinClient()
school_client = SchoolClient()

# Check config.json or env for saved cookies
CONFIG_PATH = os.path.join(BASE_DIR, "config.json")
initial_cookie = os.environ.get("BULLETIN_COOKIE", "")
initial_school_cookie = os.environ.get("SCHOOL_COOKIE", "")
if (not initial_cookie or not initial_school_cookie) and os.path.exists(CONFIG_PATH):
    try:
        with open(CONFIG_PATH, "r", encoding="utf-8") as f:
            c = json.load(f)
            if not initial_cookie:
                initial_cookie = c.get("cookie", "")
            if not initial_school_cookie:
                initial_school_cookie = c.get("school_cookie", "")
    except:
        pass

if initial_cookie:
    bulletin_client.set_cookie_string(initial_cookie)
if initial_school_cookie:
    school_client.set_cookie_string(initial_school_cookie)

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
                        "error": "校網 Cookie 憑證無效或已過期（注意：PHPSESSID 為 HttpOnly，請從開發者工具 Application → Cookies 複製，或直接使用上方 OpenID 帳密登入）",
                    })
                return

            if not user or not pwd:
                self._send_json({"success": False, "error": "請輸入 OpenID 帳號與密碼"}, 400)
                return

            login_res = sc.login_openid(user, pwd)
            if login_res.get("success"):
                login_res["boards"] = DEFAULT_SCHOOL_BOARDS
            self._send_json(login_res)
            return

        if path == "/api/school/meta":
            sc_cookie = (req_data.get("school_cookie") or req_data.get("cookie") or initial_school_cookie or "").strip()
            dep_id = str(req_data.get("department_id") or "2").strip()
            page_id = str(req_data.get("page_id") or "13").strip()
            zone_id = str(req_data.get("zone_id") or "0").strip()
            bid = str(req_data.get("bulletin_id") or "").strip()
            b_cookie = (req_data.get("bulletin_cookie") or initial_cookie or bulletin_client.get_cookies_string() or "").strip()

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
            sc_cookie = (req_data.get("school_cookie") or initial_school_cookie or "").strip()
            if not sc_cookie:
                self._send_json({"success": False, "needs_login": True, "error": "請先登入西港成功國小校網帳號"}, 401)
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

            # 1. Fetch selected official bulletin attachments directly from bulletin.tn.edu.tw
            bid = str(req_data.get("bulletin_id") or "").strip()
            selected_targets = req_data.get("selected_attachment_targets")
            b_cookie = (req_data.get("bulletin_cookie") or initial_cookie or bulletin_client.get_cookies_string() or "").strip()
            if bid and isinstance(selected_targets, list) and len(selected_targets) > 0:
                bc = BulletinClient()
                if b_cookie:
                    bc.set_cookie_string(b_cookie)
                upload_files.extend(bc.fetch_attachment_bytes(bid, selected_targets=selected_targets))

            # 2. Optional snapshot image attachment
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

            # 3. Optional extra user-selected local files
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
            b_cookie = (req_data.get("bulletin_cookie") or initial_cookie or bulletin_client.get_cookies_string() or "").strip()
            if not bid:
                self._send_json({"success": False, "error": "請提供公告編號"}, 400)
                return

            bc = BulletinClient()
            if b_cookie:
                bc.set_cookie_string(b_cookie)

            fetched = bc.fetch_attachment_bytes(bid, selected_targets=selected_targets)
            max_single_bytes = int(3.1 * 1024 * 1024)  # Stay safely under Vercel 4.5MB response cap after base64
            files_out = []
            skipped = []
            for fname, fbytes, fmime in fetched:
                if len(fbytes) > max_single_bytes:
                    skipped.append({
                        "filename": fname,
                        "size": len(fbytes),
                        "reason": "單檔超過雲端 3MB 傳輸限制，請改由下載資料夾手動拖入"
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

        self._send_json({"success": False, "error": "未知 API"}, 404)
