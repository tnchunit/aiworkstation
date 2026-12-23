import mimetypes
import os
import re
import urllib.parse
import requests
from bs4 import BeautifulSoup
import urllib3

urllib3.disable_warnings()

SCHOOL_BASE_URL = "https://www.cges.tn.edu.tw"

DEFAULT_SCHOOL_BOARDS = [
    {"id": "2:13", "name": "教務處・校園公告", "department_id": "2", "page_id": "13", "zone_id": "0"},
    {"id": "3:23", "name": "總務處・校園公告", "department_id": "3", "page_id": "23", "zone_id": "0"},
    {"id": "4:33", "name": "人事室・校園公告", "department_id": "4", "page_id": "33", "zone_id": "0"},
    {"id": "5:43", "name": "會計室・校園公告", "department_id": "5", "page_id": "43", "zone_id": "0"},
    {"id": "6:52", "name": "幼兒園・校園公告", "department_id": "6", "page_id": "52", "zone_id": "0"},
]


def _extract_form_inputs(form):
    """Extract all non-submit/non-image inputs from a BeautifulSoup form."""
    data = {}
    for inp in form.find_all("input"):
        name = inp.get("name")
        if not name:
            continue
        itype = (inp.get("type") or "text").lower()
        if itype in ("submit", "image", "button", "reset", "file"):
            continue
        if itype in ("radio", "checkbox"):
            if inp.has_attr("checked"):
                data[name] = inp.get("value", "on")
        else:
            data[name] = inp.get("value", "")
    return data


class SchoolClient:
    """
    Client for reposting Tainan Education Bulletins to Tainan XOOPS School Website
    (https://www.cges.tn.edu.tw/modules/school/).
    """

    def __init__(self, base_url=SCHOOL_BASE_URL):
        self.base_url = base_url.rstrip("/")
        self.domain = urllib.parse.urlparse(self.base_url).hostname or "www.cges.tn.edu.tw"
        self.session = requests.Session()
        self.session.headers.update({
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
            "Accept-Language": "zh-TW,zh;q=0.9,en-US;q=0.8,en;q=0.7",
        })
        self.logged_in_user = ""

    def set_cookie_string(self, cookie_str):
        if not cookie_str:
            return
        cookie_str = cookie_str.strip()
        # Strip optional leading "Cookie:" header label if copied from DevTools Network tab
        if cookie_str.lower().startswith("cookie:"):
            cookie_str = cookie_str.split(":", 1)[1].strip()
        self.session.cookies.clear()
        # Allow pasting either "PHPSESSID=xxxx; ..." or raw PHPSESSID token directly
        if "=" not in cookie_str and re.fullmatch(r"[A-Za-z0-9,-]{16,128}", cookie_str):
            self.session.cookies.set("PHPSESSID", cookie_str, domain=self.domain, path="/")
            return
        for part in cookie_str.split(";"):
            if "=" in part:
                k, v = part.strip().split("=", 1)
                k = k.strip()
                v = v.strip()
                if k:
                    self.session.cookies.set(k, v, domain=self.domain, path="/")

    def get_cookies_string(self):
        cookie_dict = {}
        for c in self.session.cookies:
            if not c.domain or self.domain in c.domain or c.domain.lstrip(".") in self.domain:
                cookie_dict[c.name] = c.value
        return "; ".join([f"{k}={v}" for k, v in cookie_dict.items()])

    def _extract_user_name(self, soup, html_text):
        # 1. Navbar toggle: "歡迎：謝○純"
        m = re.search(r"歡迎[:：]\s*([^<\r\n\"'&]{1,24})", html_text)
        if m:
            return m.group(1).strip()
        # 2. Admin toolbar: "謝○純管理員您好："
        m2 = re.search(r"([^>\s]{2,12})管理員您好", html_text)
        if m2:
            return m2.group(1).strip()
        # 3. Selected poster in #uid select
        sel = soup.find("select", id="uid")
        if sel:
            opt = sel.find("option", selected=True)
            if opt and opt.get_text(strip=True):
                return opt.get_text(strip=True)
        return ""

    def _is_logged_in_html(self, html_text):
        if "使用臺南市OpenID認證系統登入" in html_text and "school_content_create" not in html_text:
            return False
        if (
            "school_content_create" in html_text
            or "school_content_store" in html_text
            or "歡迎：" in html_text
            or "管理員您好" in html_text
            or "XOOPS_TOKEN_REQUEST" in html_text
        ):
            return True
        return False

    def check_auth_status(self, department_id="2", page_id="13", zone_id="0"):
        url = (
            f"{self.base_url}/modules/school/index.php"
            f"?department_id={department_id}&zone_id={zone_id}&page_id={page_id}&type=news"
        )
        try:
            r = self.session.get(url, verify=False, timeout=15)
            r.encoding = "utf-8"
            if r.status_code >= 400:
                return {
                    "authenticated": False,
                    "blocked": r.status_code in (403, 451),
                    "http_status": r.status_code,
                    "error": f"校網回應 HTTP {r.status_code}（可能封鎖雲端海外 IP，建議切換為「本機模式」操作）",
                }
            soup = BeautifulSoup(r.text, "html.parser")
            if self._is_logged_in_html(r.text):
                user_name = self._extract_user_name(soup, r.text) or self.logged_in_user or "已登入教職員"
                self.logged_in_user = user_name
                return {"authenticated": True, "user": user_name}
            return {"authenticated": False, "http_status": r.status_code}
        except Exception as e:
            return {"authenticated": False, "error": str(e)}

    def login_openid(self, username, password):
        """
        Authenticates to cges.tn.edu.tw via Tainan Education OpenID (modules/tad_login).
        """
        username = (username or "").strip()
        if "@" in username:
            username = username.split("@", 1)[0].strip()
        password = (password or "").strip()
        if not username or not password:
            return {"success": False, "error": "請輸入臺南市教網 OpenID 帳號與密碼"}

        self.session.cookies.clear()
        start_url = f"{self.base_url}/modules/tad_login/index.php?login&op=tn"

        try:
            r = self.session.get(start_url, verify=False, timeout=20, allow_redirects=True)
            r.encoding = "utf-8"

            # Follow meta-refresh or simple JS redirect if tad_login uses client-side redirect
            for _ in range(2):
                if r.status_code == 200 and "<form" not in r.text.lower():
                    m_meta = re.search(r'<meta[^>]+http-equiv=["\']?refresh["\']?[^>]+url=([^"\'>\s]+)', r.text, re.I)
                    m_js = re.search(r'(?:window\.)?location(?:\.href)?\s*=\s*["\']([^"\']+)["\']', r.text, re.I)
                    next_url = (m_meta.group(1) if m_meta else (m_js.group(1) if m_js else "")).replace("&amp;", "&").strip()
                    if next_url:
                        r = self.session.get(urllib.parse.urljoin(r.url, next_url), verify=False, timeout=20, allow_redirects=True)
                        r.encoding = "utf-8"
                        continue
                break

            # Already redirected back as authenticated (unlikely on fresh session)
            if self.domain in r.url and self._is_logged_in_html(r.text):
                soup = BeautifulSoup(r.text, "html.parser")
                u = self._extract_user_name(soup, r.text) or username
                self.logged_in_user = u
                return {
                    "success": True,
                    "user": u,
                    "cookie": self.get_cookies_string(),
                    "message": f"校網 OpenID 登入成功！已驗證身分：{u}",
                }

            soup = BeautifulSoup(r.text, "html.parser")
            form = soup.find("form")
            if not form:
                page_title = soup.title.get_text(strip=True)[:40] if soup.title else ""
                host = urllib.parse.urlparse(r.url).hostname or r.url
                hint = ""
                if r.status_code in (403, 451) or "block" in r.text.lower() or "forbidden" in r.text.lower() or "denied" in r.text.lower():
                    hint = "（對方伺服器封鎖雲端海外 IP，請改用「💻 本機模式」或下方貼上 PHPSESSID Cookie）"
                elif host == self.domain:
                    hint = "（校網未成功導向 OpenID，請改用下方貼上 PHPSESSID Cookie 或切換至「💻 本機模式」）"
                return {
                    "success": False,
                    "http_status": r.status_code,
                    "final_url": r.url,
                    "error": f"無法取得臺南市 OpenID 登入表單 [HTTP {r.status_code} @ {host}{(' - ' + page_title) if page_title else ''}]{hint}",
                }

            action = form.get("action") or r.url
            post_url = urllib.parse.urljoin(r.url, action)
            data = _extract_form_inputs(form)
            data["ctl00$Main$login1$RadioButtonList1"] = "0"
            data["ctl00$Main$login1$UserName"] = username
            data["ctl00$Main$login1$Password"] = password
            data["ctl00$Main$login1$LoginButton"] = "下一步"

            r_cur = self.session.post(
                post_url,
                data=data,
                headers={"Referer": r.url, "Origin": "https://openid.tn.edu.tw"},
                verify=False,
                timeout=20,
                allow_redirects=True,
            )
            r_cur.encoding = "utf-8"

            # Handle OpenID intermediate consent / auto-submit forms (up to 4 hops)
            for _ in range(4):
                if self.domain in r_cur.url:
                    break
                cur_soup = BeautifulSoup(r_cur.text, "html.parser")

                # Check for explicit login error on openid.tn.edu.tw/op/login.aspx
                if "login.aspx" in r_cur.url.lower():
                    err_text = ""
                    m_alert = re.search(r"alert\(['\"]([^'\"]+)['\"]\)", r_cur.text)
                    if m_alert:
                        err_text = m_alert.group(1).strip()
                    if not err_text:
                        for span in cur_soup.find_all(["span", "div", "td", "p"]):
                            cls = " ".join(span.get("class") or []).lower()
                            sid = (span.get("id") or "").lower()
                            stxt = span.get_text(strip=True)
                            if stxt and any(k in (cls + " " + sid) for k in ("error", "fail", "msg", "alert", "warning")):
                                if len(stxt) < 120:
                                    err_text = stxt
                                    break
                    if not err_text:
                        err_text = "OpenID 帳號或密碼錯誤，請確認後重試"
                    return {"success": False, "error": err_text}

                cur_form = cur_soup.find("form")
                if not cur_form:
                    break

                cur_action = urllib.parse.urljoin(r_cur.url, cur_form.get("action") or r_cur.url)
                cur_data = _extract_form_inputs(cur_form)

                # Case 1: OpenID auto-post assertion form back to cges.tn.edu.tw
                if any(k.startswith("openid.") for k in cur_data.keys()) or self.domain in cur_action:
                    r_cur = self.session.post(
                        cur_action,
                        data=cur_data,
                        headers={"Referer": r_cur.url},
                        verify=False,
                        timeout=20,
                        allow_redirects=True,
                    )
                    r_cur.encoding = "utf-8"
                    continue

                # Case 2: OpenID decide.aspx consent button ("同意" / "yes" / "確定" / "下一步")
                consent_btn = None
                for btn in cur_form.find_all(["input", "button"]):
                    btype = (btn.get("type") or "").lower()
                    if btype not in ("submit", "image", ""):
                        continue
                    bname = (btn.get("name") or "").lower()
                    bval = (btn.get("value") or btn.get_text(strip=True) or "").strip()
                    if any(k in bname for k in ("yes", "allow", "accept", "ok", "confirm")) or any(
                        k in bval for k in ("同意", "確定", "是", "繼續", "允許", "Yes", "Allow")
                    ):
                        consent_btn = btn
                        break

                if consent_btn and consent_btn.get("name"):
                    cur_data[consent_btn.get("name")] = consent_btn.get("value") or "同意"
                    r_cur = self.session.post(
                        cur_action,
                        data=cur_data,
                        headers={"Referer": r_cur.url},
                        verify=False,
                        timeout=20,
                        allow_redirects=True,
                    )
                    r_cur.encoding = "utf-8"
                    continue
                break

            # Verify final authenticated status on cges.tn.edu.tw
            auth = self.check_auth_status()
            if auth.get("authenticated"):
                u = auth.get("user") or username
                return {
                    "success": True,
                    "user": u,
                    "cookie": self.get_cookies_string(),
                    "message": f"校網 OpenID 登入成功！已驗證身分：{u}",
                }

            return {
                "success": False,
                "error": f"OpenID 驗證未完成（目前頁面：{r_cur.url}），請確認帳密或改用貼上校網 PHPSESSID Cookie 方式登入。",
            }
        except Exception as e:
            return {"success": False, "error": f"校網 OpenID 登入連線異常：{str(e)}"}

    def get_create_form_meta(self, department_id="2", page_id="13", zone_id="0"):
        """
        Loads the logged-in XOOPS add-news form and extracts live CSRF token,
        poster list, tags, readable groups, and default timestamps.
        """
        form_url = (
            f"{self.base_url}/modules/school/index.php"
            f"?op=school_content_create&department_id={department_id}"
            f"&zone_id={zone_id}&page_id={page_id}&category_id=&type=news"
        )
        try:
            r = self.session.get(form_url, verify=False, timeout=15)
            r.encoding = "utf-8"
            if r.status_code >= 400:
                return {
                    "success": False,
                    "needs_login": True,
                    "http_status": r.status_code,
                    "error": f"校網回應 HTTP {r.status_code}（可能封鎖雲端海外 IP，請切換至「💻 本機模式」使用轉貼校網功能）",
                }
            soup = BeautifulSoup(r.text, "html.parser")
            form = soup.find("form", id="myForm")
            if not form:
                return {
                    "success": False,
                    "needs_login": True,
                    "error": "尚未登入西港成功國小校網或無該處室發佈權限，請先登入校網。",
                }

            token_inp = form.find("input", attrs={"name": "XOOPS_TOKEN_REQUEST"})
            token = token_inp.get("value", "") if token_inp else ""
            if not token:
                return {
                    "success": False,
                    "needs_login": True,
                    "error": "校網表單安全權杖無效，請重新登入校網。",
                }

            # Extract posters (<select id="uid">)
            posters = []
            selected_uid = ""
            uid_sel = form.find("select", id="uid") or form.find("select", attrs={"name": "uid"})
            if uid_sel:
                for opt in uid_sel.find_all("option"):
                    val = str(opt.get("value", "")).strip()
                    label = opt.get_text(strip=True)
                    is_sel = opt.has_attr("selected")
                    if val:
                        posters.append({"uid": val, "label": label, "selected": is_sel})
                        if is_sel:
                            selected_uid = val
                if not selected_uid and posters:
                    selected_uid = posters[0]["uid"]

            post_uid_inp = form.find("input", attrs={"name": "info[post_uid]"})
            if not selected_uid and post_uid_inp:
                selected_uid = str(post_uid_inp.get("value", "")).strip()

            # Extract tags (<input type="checkbox" name="tags[]">)
            tags = []
            for cb in form.find_all("input", attrs={"name": "tags[]"}):
                val = str(cb.get("value", "")).strip()
                lbl_text = ""
                cb_id = cb.get("id")
                if cb_id:
                    lbl = form.find("label", attrs={"for": cb_id})
                    if lbl:
                        lbl_text = lbl.get_text(strip=True)
                if not lbl_text and cb.parent:
                    lbl_text = cb.parent.get_text(strip=True)
                if val:
                    tags.append({"value": val, "label": lbl_text or f"標籤 {val}"})

            # Extract readable groups (<input type="checkbox" name="groups[]">)
            groups = []
            for cb in form.find_all("input", attrs={"name": "groups[]"}):
                val = str(cb.get("value", "")).strip()
                lbl_text = ""
                cb_id = cb.get("id")
                if cb_id:
                    lbl = form.find("label", attrs={"for": cb_id})
                    if lbl:
                        lbl_text = lbl.get_text(strip=True)
                if not lbl_text and cb.parent:
                    lbl_text = cb.parent.get_text(strip=True)
                if val:
                    groups.append({"value": val, "label": lbl_text or f"群組 {val}"})

            last_updated_inp = form.find("input", attrs={"name": "last_updated"})
            last_updated = last_updated_inp.get("value", "").strip() if last_updated_inp else ""

            user_name = self._extract_user_name(soup, r.text) or self.logged_in_user or "已登入教職員"
            self.logged_in_user = user_name

            return {
                "success": True,
                "authenticated": True,
                "user": user_name,
                "form_url": form_url,
                "action_url": urllib.parse.urljoin(form_url, form.get("action") or "/modules/school/index.php"),
                "token": token,
                "selected_uid": selected_uid,
                "posters": posters,
                "tags": tags,
                "groups": groups,
                "last_updated": last_updated,
                "department_id": str(department_id),
                "page_id": str(page_id),
                "zone_id": str(zone_id),
                "boards": DEFAULT_SCHOOL_BOARDS,
            }
        except Exception as e:
            return {"success": False, "error": f"取得校網發文表單失敗：{str(e)}"}

    def publish_news(
        self,
        title,
        content_html,
        department_id="2",
        page_id="13",
        zone_id="0",
        uid="",
        enable=True,
        tags=None,
        new_tags="",
        top_time="",
        disable_time="",
        groups=None,
        attachments=None,
    ):
        """
        Publishes a news announcement with optional attachments to cges.tn.edu.tw XOOPS modules/school.
        attachments: list of (filename, bytes, content_type)
        """
        title = (title or "").strip()
        if not title:
            return {"success": False, "error": "請輸入校網公告標題"}

        meta = self.get_create_form_meta(department_id=department_id, page_id=page_id, zone_id=zone_id)
        if not meta.get("success"):
            return meta

        chosen_uid = str(uid or meta.get("selected_uid") or "").strip()
        form_data = [
            ("title", title),
            ("uid", chosen_uid),
            ("info[post_uid]", chosen_uid),
            ("enable", "1" if enable else "0"),
            ("content", content_html or ""),
            ("new_tags", (new_tags or "").strip()),
        ]

        for t in (tags or []):
            t_str = str(t).strip()
            if t_str:
                form_data.append(("tags[]", t_str))

        form_data.extend([
            ("last_updated", meta.get("last_updated") or ""),
            ("top_time", (top_time or "").strip()),
            ("disable_time", (disable_time or "").strip()),
        ])

        for g in (groups or []):
            g_str = str(g).strip()
            if g_str:
                form_data.append(("groups[]", g_str))

        form_data.extend([
            ("XOOPS_TOKEN_REQUEST", meta["token"]),
            ("department_id", str(department_id)),
            ("zone_id", str(zone_id)),
            ("page_id", str(page_id)),
            ("content_id", "0"),
            ("op", "school_content_store"),
            ("type", "news"),
        ])

        multipart_files = []
        uploaded_names = []
        for att in (attachments or []):
            fname, fbytes, fmime = att
            safe_fn = re.sub(r'[\\/*?:"<>|]', "_", str(fname or "attachment")).strip() or "attachment"
            mime = fmime or mimetypes.guess_type(safe_fn)[0] or "application/octet-stream"
            multipart_files.append(("content_files[]", (safe_fn, fbytes, mime)))
            uploaded_names.append({"filename": safe_fn, "size": len(fbytes)})

        if not multipart_files:
            # Match browser empty <input type="file" name="content_files[]"> multipart submission
            multipart_files.append(("content_files[]", ("", b"", "application/octet-stream")))

        try:
            resp = self.session.post(
                meta["action_url"],
                data=form_data,
                files=multipart_files,
                headers={
                    "Referer": meta["form_url"],
                    "Origin": self.base_url,
                },
                verify=False,
                timeout=90,
                allow_redirects=True,
            )
            resp.encoding = "utf-8"

            # Check for explicit XOOPS token/auth failure
            if "使用臺南市OpenID認證系統登入" in resp.text and "school_content_create" not in resp.text:
                return {"success": False, "needs_login": True, "error": "校網登入工作階段已過期，請重新登入後再試。"}
            if "權杖" in resp.text and ("錯誤" in resp.text or "失效" in resp.text):
                return {"success": False, "error": "校網安全權杖驗證失敗，請再試一次。"}

            board_url = (
                f"{self.base_url}/modules/school/index.php"
                f"?department_id={department_id}&zone_id={zone_id}&page_id={page_id}&type=news"
            )
            post_url = resp.url if "content_id=" in resp.url else ""

            # If XOOPS redirected back to board list or meta-refresh page, try locating the newly created content_id
            if not post_url:
                m_refresh = re.search(r"url=([^\"'>\s]+content_id=\d+[^\"'>\s]*)", resp.text, re.I)
                if m_refresh:
                    post_url = urllib.parse.urljoin(self.base_url, m_refresh.group(1).replace("&amp;", "&"))

            if not post_url:
                soup_res = BeautifulSoup(resp.text, "html.parser")
                short_title = title[:18]
                for a in soup_res.find_all("a", href=True):
                    if "content_id=" in a["href"] and short_title in a.get_text(strip=True):
                        post_url = urllib.parse.urljoin(self.base_url, a["href"])
                        break

            # Fallback: fetch board list once to grab the latest matching article URL
            if not post_url:
                try:
                    r_list = self.session.get(board_url, verify=False, timeout=15)
                    r_list.encoding = "utf-8"
                    soup_list = BeautifulSoup(r_list.text, "html.parser")
                    short_title = title[:18]
                    for a in soup_list.find_all("a", href=True):
                        if "content_id=" in a["href"] and short_title in a.get_text(strip=True):
                            post_url = urllib.parse.urljoin(self.base_url, a["href"])
                            break
                except Exception:
                    pass

            status_label = "已成功發佈至校網" if enable else "已存為校網停用草稿（不公開）"
            return {
                "success": True,
                "message": f"{status_label}！共附上 {len(uploaded_names)} 個檔案。",
                "post_url": post_url or board_url,
                "board_url": board_url,
                "uploaded_files": uploaded_names,
                "enabled": bool(enable),
                "title": title,
            }
        except Exception as e:
            return {"success": False, "error": f"送出校網公告失敗：{str(e)}"}
