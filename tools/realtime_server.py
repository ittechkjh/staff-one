#!/usr/bin/env python3
"""
쿠팡싸다 (CoupangVS) - 실시간 쿠팡파트너스 × 네이버쇼핑 가격비교 백엔드 서버
---------------------------------------------------------------------------
정적 웹페이지와 실시간 API 엔드포인트(/api/compare, /api/health)를 함께 제공합니다.

실행 방법 (Windows PowerShell):
  $env:COUPANG_ACCESS_KEY="발급받은_액세스키"
  $env:COUPANG_SECRET_KEY="발급받은_시크릿키"
  $env:NAVER_CLIENT_ID="네이버_클라이언트_ID"
  $env:NAVER_CLIENT_SECRET="네이버_클라이언트_SECRET"
  python tools/realtime_server.py

실행 후 브라우저에서 http://127.0.0.1:8787 접속 시 검색창에서 실시간 비교가 즉시 동작합니다.
"""

import os
import re
import hmac
import json
import hashlib
import urllib.parse
import urllib.request
from pathlib import Path
from datetime import datetime, timezone
from concurrent.futures import ThreadPoolExecutor
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get("PORT", "8787"))
ROOT_DIR = Path(__file__).resolve().parent.parent

COUPANG_DOMAIN = "https://api-gateway.coupang.com"
COUPANG_BASE = "/v2/providers/affiliate_open_api/apis/openapi/v1"


def coupang_auth_header(method: str, path_with_query: str, access_key: str, secret_key: str) -> str:
    parts = path_with_query.split("?", 1)
    path = parts[0]
    query = parts[1] if len(parts) > 1 else ""
    now_utc = datetime.now(timezone.utc)
    dt_gmt = now_utc.strftime("%y%m%d") + "T" + now_utc.strftime("%H%M%S") + "Z"
    message = dt_gmt + method.upper() + path + query
    signature = hmac.new(
        secret_key.encode("utf-8"),
        message.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return f"CEA algorithm=HmacSHA256, access-key={access_key}, signed-date={dt_gmt}, signature={signature}"


def search_coupang_products(keyword: str, access_key: str, secret_key: str, limit: int = 12) -> list:
    encoded = urllib.parse.quote(keyword)
    endpoint = f"{COUPANG_BASE}/products/search?keyword={encoded}&limit={limit}"
    auth = coupang_auth_header("GET", endpoint, access_key, secret_key)
    req = urllib.request.Request(
        f"{COUPANG_DOMAIN}{endpoint}",
        headers={
            "Authorization": auth,
            "Content-Type": "application/json;charset=UTF-8",
        },
    )
    with urllib.request.urlopen(req, timeout=12) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
        data = payload.get("data", {})
        if isinstance(data, dict):
            return data.get("productData", [])
        if isinstance(data, list):
            return data
        return []


def clean_naver_query(title: str) -> str:
    # 괄호 제거 후 핵심 단어 + 용량/수량 단위 보존
    t = re.sub(r"\[[^\]]*\]|\([^\)]*\)", " ", title)
    t = re.sub(r"[^\w\s가-힣a-zA-Z0-9\.\-]", " ", t)
    words = [w for w in t.split() if len(w) >= 1]
    return " ".join(words[:6])


def build_mall_url(mall_id: str, raw_link: str, encoded_q: str) -> str:
    if raw_link and (
        raw_link.startswith("https://smartstore.naver.com/")
        or raw_link.startswith("https://brand.naver.com/")
    ):
        return raw_link

    mall_urls = {
        "11st": f"https://search.11st.co.kr/pc/total-search?kwd={encoded_q}",
        "gmarket": f"https://www.gmarket.co.kr/n/search?keyword={encoded_q}",
        "auction": f"https://www.auction.co.kr/n/search?keyword={encoded_q}",
        "ssg": f"https://www.ssg.com/search.ssg?query={encoded_q}",
        "lotteon": f"https://www.lotteon.com/csearch/search/search?render=search&platform=pc&q={encoded_q}",
        "naver": f"https://search.naver.com/search.naver?where=nexearch&query={encoded_q}",
    }
    return mall_urls.get(mall_id, mall_urls["naver"])


def search_naver_for_item(product: dict, naver_id: str, naver_secret: str) -> dict | None:
    title = (product.get("productName") or "").strip()
    cp_price = int(product.get("productPrice") or 0)
    if not title or cp_price <= 0:
        return None

    query = clean_naver_query(title)
    if len(query) < 2:
        return None

    encoded = urllib.parse.quote(query)
    url = f"https://openapi.naver.com/v1/search/shop.json?query={encoded}&display=20&sort=asc"
    req = urllib.request.Request(
        url,
        headers={
            "X-Naver-Client-Id": naver_id,
            "X-Naver-Client-Secret": naver_secret,
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None

    pid = product.get("productId")
    cp_direct_url = product.get("productUrl") or (f"https://www.coupang.com/vp/products/{pid}" if pid else f"https://www.coupang.com/np/search?q={encoded}")

    items = payload.get("items", [])
    naver_lowest = None
    naver_link = f"https://search.naver.com/search.naver?where=nexearch&query={encoded}"
    other_lowest = None
    other_mall = ""
    mall_rows = [
        {
            "id": "coupang",
            "name": "쿠팡",
            "price": cp_price,
            "shipping": 0,
            "shippingText": "로켓무료배송" if product.get("isRocket") else ("무료배송" if product.get("isFreeShipping") else "배송확인"),
            "cardDiscount": 0,
            "benefit": "쿠팡파트너스 실시간가",
            "url": cp_direct_url,
        }
    ]
    seen_malls = {"쿠팡"}

    for item in items:
        lprice = int(item.get("lprice") or 0)
        mall_name = (item.get("mallName") or "").strip() or "네이버쇼핑"
        if lprice <= 0:
            continue
        # 쿠팡가의 45% 미만인 악세서리/소모품 오매칭 제외
        if lprice < cp_price * 0.45:
            continue
        if "쿠팡" in mall_name.lower() or "coupang" in mall_name.lower():
            continue

        mall_id = "naver"
        if "11번가" in mall_name:
            mall_id = "11st"
        elif "g마켓" in mall_name.lower() or "지마켓" in mall_name:
            mall_id = "gmarket"
        elif "옥션" in mall_name:
            mall_id = "auction"
        elif "ssg" in mall_name.lower() or "신세계" in mall_name or "이마트" in mall_name:
            mall_id = "ssg"
        elif "롯데" in mall_name or "하이마트" in mall_name:
            mall_id = "lotteon"

        safe_url = build_mall_url(mall_id, item.get("link") or "", encoded)

        if mall_name not in seen_malls and len(mall_rows) < 8:
            seen_malls.add(mall_name)
            mall_rows.append({
                "id": mall_id,
                "name": mall_name,
                "price": lprice,
                "shipping": 0,
                "shippingText": "쇼핑몰 확인",
                "cardDiscount": 0,
                "benefit": "실시간 최저가",
                "url": safe_url,
            })

        if mall_id != "naver":
            if other_lowest is None or lprice < other_lowest:
                other_lowest = lprice
                other_mall = mall_name
        else:
            if naver_lowest is None or lprice < naver_lowest:
                naver_lowest = lprice
                naver_link = safe_url

    if naver_lowest is None and other_lowest is not None:
        naver_lowest = other_lowest

    if naver_lowest is None:
        return None

    mall_rows.sort(key=lambda r: r["price"])

    return {
        "id": f"live-{pid}",
        "title": title,
        "specs": f"{product.get('categoryName') or '쿠팡실시간'} / 실시간 API 비교 결과",
        "category": "all",
        "image": product.get("productImage") or "",
        "visualType": "earbuds",
        "brand": product.get("categoryName") or "쿠팡실시간",
        "regDate": "실시간",
        "coupangPrice": cp_price,
        "naverPrice": naver_lowest,
        "otherPrice": other_lowest or round(naver_lowest * 1.03),
        "otherMall": other_mall or "오픈마켓",
        "isRocket": bool(product.get("isRocket", False)),
        "isFreeShipping": bool(product.get("isFreeShipping", False)),
        "isLive": True,
        "coupangUrl": cp_direct_url,
        "naverUrl": naver_link,
        "malls": mall_rows,
    }


class RealtimeHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT_DIR), **kwargs)

    def _send_cors_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header(
            "Access-Control-Allow-Headers",
            "Content-Type, X-Coupang-Access-Key, X-Coupang-Secret-Key, X-Naver-Client-Id, X-Naver-Client-Secret",
        )

    def _send_json(self, status: int, data: dict):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self._send_cors_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _get_keys(self):
        cp_ak = (self.headers.get("X-Coupang-Access-Key") or os.environ.get("COUPANG_ACCESS_KEY", "")).strip()
        cp_sk = (self.headers.get("X-Coupang-Secret-Key") or os.environ.get("COUPANG_SECRET_KEY", "")).strip()
        nv_id = (self.headers.get("X-Naver-Client-Id") or os.environ.get("NAVER_CLIENT_ID", "")).strip()
        nv_sec = (self.headers.get("X-Naver-Client-Secret") or os.environ.get("NAVER_CLIENT_SECRET", "")).strip()
        return cp_ak, cp_sk, nv_id, nv_sec

    def do_OPTIONS(self):
        self.send_response(204)
        self._send_cors_headers()
        self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)

        if parsed.path == "/api/health":
            cp_ak, cp_sk, nv_id, nv_sec = self._get_keys()
            self._send_json(200, {
                "ok": True,
                "configured": bool(cp_ak and cp_sk and nv_id and nv_sec),
                "hasCoupang": bool(cp_ak and cp_sk),
                "hasNaver": bool(nv_id and nv_sec),
            })
            return

        if parsed.path == "/api/compare":
            qs = urllib.parse.parse_qs(parsed.query)
            keyword = (qs.get("q", [""])[0] or "").strip()
            if not keyword:
                self._send_json(400, {"ok": False, "error": "검색어(q)를 입력해 주세요."})
                return

            cp_ak, cp_sk, nv_id, nv_sec = self._get_keys()
            if not all([cp_ak, cp_sk, nv_id, nv_sec]):
                self._send_json(400, {
                    "ok": False,
                    "error": "쿠팡파트너스 및 네이버 API 키가 설정되지 않았습니다.",
                })
                return

            try:
                cp_products = search_coupang_products(keyword, cp_ak, cp_sk, limit=12)
                with ThreadPoolExecutor(max_workers=8) as pool:
                    results = list(pool.map(lambda p: search_naver_for_item(p, nv_id, nv_sec), cp_products))

                items = [r for r in results if r is not None]
                items.sort(key=lambda x: x["naverPrice"] - x["coupangPrice"], reverse=True)
                self._send_json(200, {
                    "ok": True,
                    "query": keyword,
                    "count": len(items),
                    "items": items,
                })
            except Exception as exc:
                self._send_json(502, {"ok": False, "error": f"API 호출 오류: {exc}"})
            return

        super().do_GET()


if __name__ == "__main__":
    cp_ak = os.environ.get("COUPANG_ACCESS_KEY", "")
    nv_id = os.environ.get("NAVER_CLIENT_ID", "")
    print(f"[쿠팡싸다] 실시간 가격비교 서버 시작: http://127.0.0.1:{PORT}")
    print(f"  - 쿠팡파트너스 키: {'설정됨' if cp_ak else '미설정 (UI 또는 환경변수로 설정 가능)'}")
    print(f"  - 네이버쇼핑 키  : {'설정됨' if nv_id else '미설정 (UI 또는 환경변수로 설정 가능)'}")
    ThreadingHTTPServer(("127.0.0.1", PORT), RealtimeHandler).serve_forever()
