import json
import os
import re
import shutil
import urllib.parse
import requests
from bs4 import BeautifulSoup
import urllib3
urllib3.disable_warnings()

BASE_URL = "https://bulletin.tn.edu.tw"

class BulletinClient:
    def __init__(self):
        self.session = requests.Session()
        self.session.headers.update({
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36',
            'Accept-Language': 'zh-TW,zh;q=0.9,en-US;q=0.8,en;q=0.7',
        })
        self.is_logged_in = False
        self.logged_in_user = None

    def set_cookie_string(self, cookie_str):
        if not cookie_str:
            return
        self.session.cookies.clear()
        parts = cookie_str.split(';')
        for p in parts:
            if '=' in p:
                k, v = p.strip().split('=', 1)
                self.session.cookies.set(k.strip(), v.strip(), domain='bulletin.tn.edu.tw', path='/')

    def has_cookie(self, name):
        """Safely checks if a cookie exists without raising CookieConflictError"""
        for c in self.session.cookies:
            if c.name == name:
                return True
        return False

    def get_cookies_string(self):
        """Safely serializes session cookies without duplicate keys"""
        cookie_dict = {}
        for c in self.session.cookies:
            cookie_dict[c.name] = c.value
        return "; ".join([f"{k}={v}" for k, v in cookie_dict.items()])

    def check_auth_status(self):
        """
        Checks if current session is authenticated to bulletin.tn.edu.tw
        """
        try:
            r = self.session.get(f"{BASE_URL}/Default.aspx", verify=False, timeout=10)
            r.encoding = 'utf-8'
            soup = BeautifulSoup(r.text, 'html.parser')
            user_elem = soup.find(id='ctl00_lab_User')
            user_text = user_elem.get_text(strip=True) if user_elem else ""
            if user_text:
                self.is_logged_in = True
                self.logged_in_user = user_text
                return {"authenticated": True, "user": user_text}

            if "images/sign-out.gif" in r.text or "ctl00$ucLoginStatus1$LoginStatus1$ctl02" in r.text:
                self.is_logged_in = True
                return {"authenticated": True, "user": self.logged_in_user or "已登入教師"}

            self.is_logged_in = False
            return {"authenticated": False}
        except Exception as e:
            return {"authenticated": False, "error": str(e)}

    def login(self, username, password):
        """
        Logs in to Tainan Education Bulletin via Login.aspx
        """
        # Clear existing cookies to avoid CookieConflictError on duplicate AuthCookie
        self.session.cookies.clear()
        login_url = f"{BASE_URL}/Login.aspx"
        try:
            r = self.session.get(login_url, verify=False, timeout=15)
            r.encoding = 'utf-8'
            soup = BeautifulSoup(r.text, 'html.parser')
            form = soup.find('form')
            if not form:
                return {"success": False, "error": "無法取得登入表單"}

            action = form.get('action', './Login.aspx')
            post_url = urllib.parse.urljoin(login_url, action)

            data = {}
            for inp in form.find_all('input'):
                name = inp.get('name')
                val = inp.get('value', '')
                if name and inp.get('type') not in ['submit', 'image']:
                    data[name] = val

            data['ctl00$ContentPlaceHolder1$ucLogin1$txtUserID'] = username.strip()
            data['ctl00$ContentPlaceHolder1$ucLogin1$txtPassword'] = password.strip()
            data['ctl00$ContentPlaceHolder1$ucLogin1$imgGo.x'] = '25'
            data['ctl00$ContentPlaceHolder1$ucLogin1$imgGo.y'] = '10'

            headers = {
                'Referer': login_url,
                'Origin': BASE_URL,
            }

            r2 = self.session.post(post_url, data=data, headers=headers, verify=False, timeout=15)
            r2.encoding = 'utf-8'

            # 1. Check if login succeeded
            soup2 = BeautifulSoup(r2.text, 'html.parser')
            user_elem = soup2.find(id='ctl00_lab_User')
            user_text = user_elem.get_text(strip=True) if user_elem else ""

            has_auth = self.has_cookie('AuthCookie')
            has_signout = ("登出" in r2.text or "sign-out" in r2.text)

            if has_auth or user_text or has_signout or r2.url.endswith("Default.aspx"):
                # If username not in user_elem, fetch Default.aspx to get teacher's name
                if not user_text:
                    try:
                        r_def = self.session.get(f"{BASE_URL}/Default.aspx", verify=False, timeout=10)
                        r_def.encoding = 'utf-8'
                        s_def = BeautifulSoup(r_def.text, 'html.parser')
                        u = s_def.find(id='ctl00_lab_User')
                        if u and u.get_text(strip=True):
                            user_text = u.get_text(strip=True)
                    except:
                        pass

                display_name = user_text or username
                self.is_logged_in = True
                self.logged_in_user = display_name
                return {"success": True, "message": f"登入成功！已驗證身分：{display_name}", "user": display_name}

            # 2. Login failed: parse exact error message from bureau
            err_msg = ""
            # A. Check script alert
            m = re.search(r"alert\(['\"]([^'\"]+)['\"]\)", r2.text)
            if m:
                err_msg = m.group(1).strip()

            # B. Check lblMsg
            if not err_msg:
                lbl_msg = soup2.find(id=lambda x: x and 'lblMsg' in x)
                if lbl_msg and lbl_msg.get_text(strip=True):
                    err_msg = lbl_msg.get_text(strip=True)

            # C. Check general error elements
            if not err_msg:
                err_span = soup2.find(id=lambda x: x and ('lblError' in x or 'lab_Alert' in x))
                if err_span and err_span.get_text(strip=True):
                    err_msg = err_span.get_text(strip=True)

            if not err_msg:
                err_msg = "帳號或密碼錯誤（請確認輸入的是臺南市教網 OpenID 電子郵件密碼）"

            return {"success": False, "error": err_msg}
        except Exception as e:
            return {"success": False, "error": f"登入連線異常: {str(e)}"}

    def get_bulletin_detail(self, bid):
        """
        Fetches metadata, content, and attachment links for the given bulletin ID.
        """
        url = f"{BASE_URL}/ViewDetail.aspx?bid={bid}"
        try:
            r = self.session.get(url, verify=False, timeout=15)
            r.encoding = 'utf-8'
            soup = BeautifulSoup(r.text, 'html.parser')

            # Check if login is required
            needs_login = False
            alert_elem = soup.find(id="lab_NoDataAlert")
            if alert_elem and "登入" in alert_elem.get_text():
                needs_login = True

            # Extract rules table if present
            rules = []
            rule_table = soup.find(id="gv_BrowserRule")
            if rule_table:
                for row in rule_table.find_all('tr')[1:]:
                    cols = [c.get_text(strip=True) for c in row.find_all(['td', 'th'])]
                    if len(cols) >= 3:
                        rules.append({'target': cols[0], 'view': cols[1], 'download': cols[2]})

            # Title
            title_elem = soup.find(id=lambda x: x and "lab3" in x) or soup.find(id=lambda x: x and "Subject" in x)
            title = title_elem.get_text(strip=True) if title_elem else ""

            # Fields from table
            office = ""
            poster = ""
            date_range = ""
            date_posted = ""
            sign_status = ""
            doc_no = ""
            recipients = ""

            for tr in soup.find_all('tr'):
                text = tr.get_text(separator=' | ', strip=True)
                if "公告單位" in text or "公佈單位" in text or "公布單位" in text:
                    m = re.search(r'公[告佈布]單位[:：\s|]*([^|]+)', text)
                    if m and not office:
                        office = m.group(1).strip()
                if "公告人" in text:
                    m = re.search(r'公告人[:：\s|]+(.+)$', text)
                    if m and not poster:
                        poster_raw = re.sub(r'\s*\|\s*', ' ', m.group(1)).strip()
                        # Stop before next field label if present on same row
                        poster_raw = re.split(r'(?:公[告佈布]單位|公告期間|發佈日|公文文號|受文單位)[:：]', poster_raw)[0].strip()
                        poster = poster_raw
                if "公告期間" in text:
                    m = re.search(r'公告期間[:：\s|]*([^|]+)', text)
                    if m and not date_range:
                        date_range = m.group(1).strip()
                if "發佈日" in text or "發佈時間" in text:
                    m = re.search(r'發佈(?:日|時間)[:：\s|]*([^|]+)', text)
                    if m and not date_posted:
                        date_posted = m.group(1).strip()
                if "公文文號" in text:
                    m = re.search(r'公文文號[:：\s|]*([^|]+)', text)
                    if m and not doc_no:
                        doc_no = m.group(1).strip()
                if "簽收" in text and not sign_status:
                    m = re.search(r'(準時簽收|逾期簽收|已簽收|未簽收|免簽收|尚未登入)', text)
                    if m:
                        sign_status = m.group(1).strip()
                if "受文單位" in text and not recipients:
                    m = re.search(r'受文單位[:：\s|]+(.+)$', text)
                    if m:
                        recipients = re.sub(r'\s*\|\s*', ' ', m.group(1)).strip()

            # Content body
            content_html = ""
            content_text = ""
            content_td = soup.find('td', bgcolor="#efefe7")
            if content_td:
                # Remove views span
                for s in content_td.find_all('span', style=lambda st: st and "background:white" in st):
                    s.decompose()
                content_html = str(content_td)
                content_text = content_td.get_text(separator='\n', strip=True)

            # Attachments
            attachments = []
            dl_panel = soup.find(id=lambda x: x and "dl_Files" in x)
            if dl_panel:
                for a in dl_panel.find_all('a'):
                    href = a.get('href', '')
                    fname = a.get_text(strip=True)
                    m = re.search(r"__doPostBack\('([^']+)'", href)
                    if m:
                        target = m.group(1)
                        attachments.append({
                            'filename': fname,
                            'target': target,
                            'ext': os.path.splitext(fname)[1].lower()
                        })

            # Check if attachment is restricted to signers ("限簽收人員下載")
            is_restricted_attachment = False
            restricted_reason = ""
            restricted_filename = ""
            for tr in soup.find_all('tr'):
                t = tr.get_text(strip=True)
                if "附件:" in t or "附件：" in t:
                    if "限簽收" in t:
                        is_restricted_attachment = True
                        restricted_reason = "限簽收人員下載"
                        m_rf = re.search(r'限簽收人員下載\s*(.+)', t)
                        if m_rf:
                            restricted_filename = m_rf.group(1).strip()
                    break

            # Find school signer if restricted
            school_signer = ""
            if is_restricted_attachment or any(r.get('download') == 'X' for r in rules if r.get('target') == '教育人員'):
                try:
                    r_sign = self.session.get(f"{BASE_URL}/ViewSign.aspx?bid={bid}", verify=False, timeout=10)
                    r_sign.encoding = 'utf-8'
                    s_sign = BeautifulSoup(r_sign.text, 'html.parser')
                    target_school = "西港成功國小"
                    for c in self.session.cookies:
                        if c.name == 'SchoolName' and c.value:
                            target_school = urllib.parse.unquote(c.value)
                            break
                    for sp in s_sign.find_all('span'):
                        st = sp.get_text(strip=True)
                        if target_school in st:
                            m_s = re.search(rf"{target_school}-([^\s]+)", st)
                            if m_s:
                                school_signer = m_s.group(1).replace("準時簽收", "").strip()
                            else:
                                school_signer = st
                            break
                except:
                    pass

            return {
                "success": True,
                "bulletin_id": str(bid),
                "title": title,
                "office": office,
                "poster": poster,
                "date_range": date_range,
                "date_posted": date_posted,
                "doc_no": doc_no,
                "sign_status": sign_status,
                "recipients": recipients,
                "content_html": content_html,
                "content_text": content_text,
                "rules": rules,
                "needs_login": needs_login,
                "attachments": attachments,
                "is_restricted_attachment": is_restricted_attachment,
                "restricted_reason": restricted_reason,
                "restricted_filename": restricted_filename,
                "school_signer": school_signer,
                "html_raw": r.text
            }
        except Exception as e:
            return {"success": False, "error": f"取得公告資訊失敗: {str(e)}"}

    def download_bulletin(self, bid, output_root="e:\\agy\\20260913\\downloads", screenshot_path=None, fallback_meta=None, cookie_str=None):
        """
        Creates folder and downloads all attachments and content.
        """
        if cookie_str:
            self.set_cookie_string(cookie_str)

        bid = str(bid).strip()
        info = self.get_bulletin_detail(bid)

        # Merge fallback metadata from OCR if official page is restricted or missing info
        if fallback_meta:
            if not info.get("title") and fallback_meta.get("title"):
                info["title"] = fallback_meta["title"]
            if not info.get("office") and fallback_meta.get("office"):
                info["office"] = fallback_meta["office"]
            if not info.get("date_posted") and fallback_meta.get("date"):
                info["date_posted"] = fallback_meta["date"]
            if not info.get("doc_no") and fallback_meta.get("doc_no"):
                info["doc_no"] = fallback_meta["doc_no"]
            if not info.get("sign_status") and fallback_meta.get("sign_status"):
                info["sign_status"] = fallback_meta["sign_status"]

        title = info.get("title", "").strip() or f"公告_{bid}"

        # If bulletin strictly requires login and session is not authenticated, abort download early
        if info.get("needs_login"):
            return {
                "success": False,
                "needs_login": True,
                "bulletin_id": bid,
                "title": title,
                "error": "此公文為內部限制公告，需登入臺南市教網帳號方可取得公文內容與下載附檔！",
                "folder_path": "",
                "downloaded_files": []
            }

        is_restricted = info.get("is_restricted_attachment", False)
        restricted_name = info.get("restricted_filename", "")
        school_signer = info.get("school_signer", "")
        if fallback_meta:
            if fallback_meta.get("is_restricted_attachment"):
                is_restricted = True
            if fallback_meta.get("attachment_name") and not restricted_name:
                restricted_name = fallback_meta.get("attachment_name")

        safe_title = re.sub(r'[\\/*?:"<>|]', '_', title)[:70].strip()
        folder_name = f"[{bid}] {safe_title}"
        target_dir = os.path.join(output_root, folder_name)

        # Check if an existing directory for this bulletin ID already exists (e.g. from prior OCR draft)
        if os.path.exists(output_root):
            try:
                for existing in os.listdir(output_root):
                    if existing.startswith(f"[{bid}]") and os.path.isdir(os.path.join(output_root, existing)):
                        old_path = os.path.join(output_root, existing)
                        if old_path != target_dir:
                            try:
                                if not os.path.exists(target_dir):
                                    os.rename(old_path, target_dir)
                                else:
                                    for f in os.listdir(old_path):
                                        src_f = os.path.join(old_path, f)
                                        dst_f = os.path.join(target_dir, f)
                                        if not os.path.exists(dst_f):
                                            shutil.move(src_f, dst_f)
                                    shutil.rmtree(old_path, ignore_errors=True)
                            except Exception as ex_ren:
                                print(f"Directory consolidation note: {ex_ren}")
                        break
            except Exception as ex_list:
                print(f"Directory check note: {ex_list}")

        os.makedirs(target_dir, exist_ok=True)

        downloaded_files = []

        # 1. Copy screenshot if provided
        if screenshot_path and os.path.exists(screenshot_path):
            ext = os.path.splitext(screenshot_path)[1] or ".jpg"
            base_name = os.path.basename(screenshot_path)
            if base_name.startswith("公告畫面_"):
                dest_name = f"公告畫面_{bid}{ext}"
                file_type = "公告畫面截圖"
            else:
                dest_name = f"簽收聯_{bid}{ext}"
                file_type = "簽收憑證截圖"
            dest_img = os.path.join(target_dir, dest_name)
            try:
                shutil.copy2(screenshot_path, dest_img)
                downloaded_files.append({
                    "filename": dest_name,
                    "size": os.path.getsize(dest_img),
                    "type": file_type
                })
            except:
                pass

        # 2. Download Attachments
        attachments = info.get("attachments", [])
        if attachments and info.get("html_raw"):
            soup = BeautifulSoup(info["html_raw"], 'html.parser')
            form = soup.find('form')
            if form:
                action = form.get('action', f'./ViewDetail.aspx?bid={bid}')
                post_url = urllib.parse.urljoin(f"{BASE_URL}/ViewDetail.aspx?bid={bid}", action)

                base_data = {}
                for inp in form.find_all('input'):
                    name = inp.get('name')
                    val = inp.get('value', '')
                    if name and inp.get('type') not in ['submit', 'image']:
                        base_data[name] = val

                for att in attachments:
                    data = dict(base_data)
                    data['__EVENTTARGET'] = att['target']
                    data['__EVENTARGUMENT'] = ''

                    try:
                        att_res = self.session.post(
                            post_url,
                            data=data,
                            headers={'Referer': f"{BASE_URL}/ViewDetail.aspx?bid={bid}", 'Origin': BASE_URL},
                            verify=False,
                            timeout=60
                        )

                        disp = att_res.headers.get('content-disposition', '')
                        is_attachment_response = ('attachment' in disp.lower()) or (att_res.status_code == 200 and not att_res.text.strip().startswith('<!DOCTYPE html') and len(att_res.content) > 100)

                        if att_res.status_code == 200 and is_attachment_response:
                            fname = att['filename'].strip()
                            if 'filename=' in disp:
                                raw_fn = disp.split('filename=')[-1].strip('; "\'')
                                try:
                                    decoded = urllib.parse.unquote(raw_fn).strip()
                                    if decoded and not decoded.startswith('--'):
                                        # Only override if original filename was missing or a generic placeholder,
                                        # or if decoded is clearly longer and not a truncated suffix of fname.
                                        # (ASP.NET server headers frequently truncate encoded multibyte filenames!)
                                        if not fname or fname in ['下載', '附件下載', '檔案下載'] or not os.path.splitext(fname)[1]:
                                            fname = decoded
                                        elif decoded not in fname and len(decoded) > len(fname):
                                            fname = decoded
                                except:
                                    pass

                            safe_fname = re.sub(r'[\\/*?:"<>|]', '_', fname).strip()
                            if not safe_fname:
                                safe_fname = f"附件_{bid}_{len(downloaded_files)+1}{att.get('ext', '')}"
                            file_path = os.path.join(target_dir, safe_fname)
                            with open(file_path, 'wb') as f:
                                f.write(att_res.content)

                            downloaded_files.append({
                                "filename": safe_fname,
                                "size": len(att_res.content),
                                "type": "公告附件"
                            })
                    except Exception as e:
                        print(f"Error downloading attachment {att['filename']}: {e}")

        # 3. Generate summary text file
        summary_lines = [
            "=" * 60,
            f"臺南市教育局公告 - 公告編號: {bid}",
            "=" * 60,
            f"公告標題: {title}",
            f"公告單位: {info.get('office', '')}",
            f"公 告 人: {info.get('poster', '')}",
            f"發 佈 日: {info.get('date_posted', '')}",
            f"公告期間: {info.get('date_range', '')}",
            f"公文文號: {info.get('doc_no', '無')}",
            f"簽收狀態: {info.get('sign_status', '無')}",
            f"受文單位: {info.get('recipients', '')}",
            "-" * 60,
            "【公告內容】",
            info.get('content_text', '(無公告內文或需登入教網帳號瀏覽)'),
            "-" * 60,
            "【附件資訊】"
        ]
        att_files = [df for df in downloaded_files if df.get('type') == '公告附件']
        if att_files:
            for df in att_files:
                summary_lines.append(f" - [已下載] {df['filename']} ({df['size']} bytes)")
        elif is_restricted:
            summary_lines.append(f" - [受限附檔] {restricted_name or '研習實施計畫等官方附檔'}")
            summary_lines.append(f" - 限制狀態: 官方設定「限簽收人員下載」（貴校簽收人: {school_signer or '學校指定主管'}）")
            summary_lines.append(f" - 下載說明: 目前登入身分（{self.logged_in_user or '謝佩純 老師'}）無官方直接下載權限。可請簽收人下載或將附檔拖入歸檔資料夾補齊。")
        else:
            summary_lines.append(" (本公告為純文字公文，發佈單位未夾帶附檔)")

        summary_txt_path = os.path.join(target_dir, f"公告內容_{bid}.txt")
        with open(summary_txt_path, "w", encoding="utf-8") as f:
            f.write("\n".join(summary_lines))

        downloaded_files.append({
            "filename": f"公告內容_{bid}.txt",
            "size": os.path.getsize(summary_txt_path),
            "type": "公告文字摘要"
        })

        # 4. Save metadata.json
        meta_data = {
            "bulletin_id": bid,
            "title": title,
            "office": info.get("office", ""),
            "poster": info.get("poster", ""),
            "date_posted": info.get("date_posted", ""),
            "doc_no": info.get("doc_no", ""),
            "sign_status": info.get("sign_status", ""),
            "needs_login": info.get("needs_login", False),
            "is_restricted_attachment": is_restricted,
            "restricted_attachment_name": restricted_name,
            "school_signer": school_signer,
            "logged_in_user": self.logged_in_user or "西港成功國小 謝佩純 老師",
            "folder_path": target_dir,
            "folder_name": folder_name,
            "files": downloaded_files
        }
        with open(os.path.join(target_dir, "metadata.json"), "w", encoding="utf-8") as f:
            json.dump(meta_data, f, ensure_ascii=False, indent=2)

        return {
            "success": True,
            "bulletin_id": bid,
            "title": title,
            "folder_name": folder_name,
            "folder_path": target_dir,
            "downloaded_files": downloaded_files,
            "attachments_count": len(att_files),
            "is_text_only": (len(att_files) == 0 and not is_restricted),
            "is_restricted_attachment": is_restricted,
            "restricted_attachment_name": restricted_name,
            "school_signer": school_signer,
            "logged_in_user": self.logged_in_user or "西港成功國小 謝佩純 老師",
            "needs_login": info.get("needs_login", False),
            "office": info.get("office", ""),
            "date_posted": info.get("date_posted", ""),
            "rules": info.get("rules", [])
        }

    def fetch_attachment_bytes(self, bid, selected_targets=None, cookie_str=None):
        """
        Fetches selected official attachments from bulletin.tn.edu.tw into memory.
        Returns list of (filename, bytes, content_type).
        """
        if cookie_str:
            self.set_cookie_string(cookie_str)

        bid = str(bid).strip()
        info = self.get_bulletin_detail(bid)
        if not info.get("success") or info.get("needs_login"):
            return []

        attachments = info.get("attachments") or []
        if not attachments or not info.get("html_raw"):
            return []

        allowed_targets = set(selected_targets) if selected_targets is not None else None
        soup = BeautifulSoup(info["html_raw"], "html.parser")
        form = soup.find("form")
        if not form:
            return []

        action = form.get("action", f"./ViewDetail.aspx?bid={bid}")
        post_url = urllib.parse.urljoin(f"{BASE_URL}/ViewDetail.aspx?bid={bid}", action)

        base_data = {}
        for inp in form.find_all("input"):
            name = inp.get("name")
            val = inp.get("value", "")
            if name and inp.get("type") not in ["submit", "image"]:
                base_data[name] = val

        results = []
        for idx, att in enumerate(attachments):
            if allowed_targets is not None and att.get("target") not in allowed_targets:
                continue
            data = dict(base_data)
            data["__EVENTTARGET"] = att["target"]
            data["__EVENTARGUMENT"] = ""
            try:
                att_res = self.session.post(
                    post_url,
                    data=data,
                    headers={"Referer": f"{BASE_URL}/ViewDetail.aspx?bid={bid}", "Origin": BASE_URL},
                    verify=False,
                    timeout=60,
                )
                disp = att_res.headers.get("content-disposition", "")
                is_att = ("attachment" in disp.lower()) or (
                    att_res.status_code == 200
                    and not att_res.text.strip().startswith("<!DOCTYPE html")
                    and len(att_res.content) > 100
                )
                if att_res.status_code == 200 and is_att:
                    fname = (att.get("filename") or "").strip()
                    if "filename=" in disp:
                        raw_fn = disp.split("filename=")[-1].strip('; "\'')
                        try:
                            decoded = urllib.parse.unquote(raw_fn).strip()
                            if decoded and not decoded.startswith("--"):
                                if not fname or fname in ["下載", "附件下載", "檔案下載"] or not os.path.splitext(fname)[1]:
                                    fname = decoded
                                elif decoded not in fname and len(decoded) > len(fname):
                                    fname = decoded
                        except Exception:
                            pass
                    safe_fname = re.sub(r'[\\/*?:"<>|]', "_", fname).strip()
                    if not safe_fname:
                        safe_fname = f"附件_{bid}_{idx + 1}{att.get('ext', '')}"
                    ctype = (att_res.headers.get("content-type") or "").split(";")[0].strip() or "application/octet-stream"
                    results.append((safe_fname, att_res.content, ctype))
            except Exception as e:
                print(f"Error fetching attachment bytes {att.get('filename')}: {e}")

        return results
