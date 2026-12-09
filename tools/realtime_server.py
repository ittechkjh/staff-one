#!/usr/bin/env python3
"""
쿠팡다나와 (CoupangVS) - 실시간 쿠팡파트너스 × 네이버쇼핑 가격비교 백엔드 서버
---------------------------------------------------------------------------
정적 웹페이지와 실시간 API 엔드포인트(/api/compare, /api/health)를 함께 제공합니다.
- 쿠팡파트너스 API 키만 있어도 실시간 쿠팡 상품 검색 + 타 쇼핑몰 바로비교 링크가 즉시 동작합니다.
- 네이버 쇼핑 API 키까지 함께 설정하면 타 쇼핑몰(네이버/11번가/G마켓/옥션/SSG/롯데온) 최저가 숫자까지 자동 비교됩니다.

실행 방법 (Windows PowerShell):
  $env:COUPANG_ACCESS_KEY="발급받은_액세스키"
  $env:COUPANG_SECRET_KEY="발급받은_시크릿키"
  # (선택) 네이버 쇼핑 API 키 추가 시 타몰 가격 자동 교차비교:
  # $env:NAVER_CLIENT_ID="네이버_클라이언트_ID"
  # $env:NAVER_CLIENT_SECRET="네이버_클라이언트_SECRET"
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
from fetch_deals import fetch_enuri_comparison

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


def build_coupang_only_item(product: dict) -> dict | None:
    title = (product.get("productName") or "").strip()
    cp_price = int(float(product.get("productPrice") or 0))
    if not title or cp_price <= 0:
        return None

    pid = product.get("productId")
    query = clean_naver_query(title) or title
    encoded = urllib.parse.quote(query)
    cp_direct_url = product.get("productUrl") or (
        f"https://www.coupang.com/vp/products/{pid}" if pid else f"https://www.coupang.com/np/search?q={encoded}"
    )

    # 네이버 API 키가 없어도 에누리 공개 가격비교 데이터에서 타 오픈마켓 실판매가 & 직접 상품 URL 자동 매칭
    enuri_comp = fetch_enuri_comparison(title, cp_price, cp_direct_url, bool(product.get("isRocket", False)))
    if enuri_comp:
        return {
            "id": f"live-{pid}",
            "title": title,
            "specs": f"{product.get('categoryName') or '쿠팡실시간'} · 오픈마켓({enuri_comp['competitorMall']} 등) 실시간 가격비교",
            "category": "all",
            "image": product.get("productImage") or "",
            "visualType": "earbuds",
            "brand": product.get("categoryName") or "쿠팡실시간",
            "regDate": "실시간",
            "coupangPrice": cp_price,
            "naverPrice": enuri_comp["naverPrice"],
            "competitorMall": enuri_comp["competitorMall"],
            "isRocket": bool(product.get("isRocket", False)),
            "isFreeShipping": bool(product.get("isFreeShipping", False)),
            "isLive": True,
            "coupangUrl": cp_direct_url,
            "naverUrl": enuri_comp["naverUrl"],
            "malls": enuri_comp["malls"],
            "trend": enuri_comp["trend"],
        }

    mall_rows = [
        {
            "id": "coupang",
            "name": "쿠팡",
            "price": cp_price,
            "shipping": 0,
            "shippingText": "로켓무료배송" if product.get("isRocket") else ("무료배송" if product.get("isFreeShipping") else "배송확인"),
            "cardDiscount": 0,
            "benefit": "쿠팡파트너스 실시간 API가",
            "url": cp_direct_url,
        },
        {
            "id": "naver",
            "name": "네이버쇼핑",
            "price": 0,
            "isDirectLinkOnly": True,
            "shipping": 0,
            "shippingText": "클릭 시 가격확인",
            "cardDiscount": 0,
            "benefit": "네이버 통합검색 비교",
            "url": build_mall_url("naver", "", encoded),
        },
        {
            "id": "11st",
            "name": "11번가",
            "price": 0,
            "isDirectLinkOnly": True,
            "shipping": 0,
            "shippingText": "클릭 시 가격확인",
            "cardDiscount": 0,
            "benefit": "11번가 직접 비교",
            "url": build_mall_url("11st", "", encoded),
        },
        {
            "id": "gmarket",
            "name": "G마켓",
            "price": 0,
            "isDirectLinkOnly": True,
            "shipping": 0,
            "shippingText": "클릭 시 가격확인",
            "cardDiscount": 0,
            "benefit": "G마켓 직접 비교",
            "url": build_mall_url("gmarket", "", encoded),
        },
        {
            "id": "ssg",
            "name": "SSG.COM",
            "price": 0,
            "isDirectLinkOnly": True,
            "shipping": 0,
            "shippingText": "클릭 시 가격확인",
            "cardDiscount": 0,
            "benefit": "SSG 직접 비교",
            "url": build_mall_url("ssg", "", encoded),
        },
    ]

    return {
        "id": f"live-{pid}",
        "title": title,
        "specs": f"{product.get('categoryName') or '쿠팡실시간'} / 쿠팡파트너스 실시간 Open API 조회 상품",
        "category": "all",
        "image": product.get("productImage") or "",
        "visualType": "earbuds",
        "brand": product.get("categoryName") or "쿠팡실시간",
        "regDate": "실시간",
        "coupangPrice": cp_price,
        "naverPrice": 0,
        "otherPrice": 0,
        "otherMall": "오픈마켓",
        "coupangOnlyLive": True,
        "isRocket": bool(product.get("isRocket", False)),
        "isFreeShipping": bool(product.get("isFreeShipping", False)),
        "isLive": True,
        "coupangUrl": cp_direct_url,
        "naverUrl": build_mall_url("naver", "", encoded),
        "malls": mall_rows,
    }


def search_naver_for_item(product: dict, naver_id: str, naver_secret: str) -> dict | None:
    if not (naver_id and naver_secret):
        return build_coupang_only_item(product)

    title = (product.get("productName") or "").strip()
    cp_price = int(float(product.get("productPrice") or 0))
    if not title or cp_price <= 0:
        return None

    query = clean_naver_query(title)
    if len(query) < 2:
        return build_coupang_only_item(product)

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
        return build_coupang_only_item(product)

    pid = product.get("productId")
    cp_direct_url = product.get("productUrl") or (
        f"https://www.coupang.com/vp/products/{pid}" if pid else f"https://www.coupang.com/np/search?q={encoded}"
    )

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
        lprice = int(float(item.get("lprice") or 0))
        mall_name = (item.get("mallName") or "").strip() or "네이버쇼핑"
        if lprice <= 0 or lprice < cp_price * 0.45:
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
        return build_coupang_only_item(product)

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
                "configured": bool(cp_ak and cp_sk),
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
            if not (cp_ak and cp_sk):
                self._send_json(400, {
                    "ok": False,
                    "error": "쿠팡파트너스 Access Key / Secret Key를 입력해 주세요.",
                })
                return

            try:
                cp_products = search_coupang_products(keyword, cp_ak, cp_sk, limit=12)
                with ThreadPoolExecutor(max_workers=8) as pool:
                    if nv_id and nv_sec:
                        results = list(pool.map(lambda p: search_naver_for_item(p, nv_id, nv_sec), cp_products))
                    else:
                        results = list(pool.map(build_coupang_only_item, cp_products))
                items = [r for r in results if r is not None]
                items.sort(key=lambda x: (x["naverPrice"] - x["coupangPrice"]) if x.get("naverPrice") else -999999999, reverse=True)

                self._send_json(200, {
                    "ok": True,
                    "query": keyword,
                    "coupangOnly": not bool(nv_id and nv_sec),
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
    print(f"[쿠팡다나와] 실시간 가격비교 서버 시작: http://127.0.0.1:{PORT}")
    print(f"  - 쿠팡파트너스 키: {'설정됨' if cp_ak else '미설정 (UI 또는 환경변수로 설정 가능)'}")
    print(f"  - 네이버쇼핑 키  : {'설정됨' if nv_id else '선택사항 (미설정 시 쿠팡 실시간 검색 + 타몰 바로비교 동작)'}")
    ThreadingHTTPServer(("127.0.0.1", PORT), RealtimeHandler).serve_forever()
