#!/usr/bin/env python3
"""
프라이스원 (PriceOne) - 로컬 네이버 쇼핑 오픈API CORS 프록시 서버 (선택 사항)
사용법:
  python tools/cors_proxy.py
실행 후 사이트 우측 상단 [API 연동]에서 Client ID / Secret을 입력하면
브라우저에서 실시간 네이버 쇼핑 API 검색 데이터(쿠팡·네이버·11번가·G마켓 등 입점 최저가)를 조회합니다.
"""

from http.server import BaseHTTPRequestHandler, HTTPServer
import urllib.parse
import urllib.request
import json

PORT = 8787


class NaverShopProxyHandler(BaseHTTPRequestHandler):
    def _send_cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header(
            "Access-Control-Allow-Headers",
            "Content-Type, X-Naver-Client-Id, X-Naver-Client-Secret",
        )

    def do_OPTIONS(self):
        self.send_response(204)
        self._send_cors()
        self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path != "/api/naver-shop":
            self.send_response(404)
            self._send_cors()
            self.end_headers()
            self.wfile.write(b'{"error":"Not Found"}')
            return

        client_id = self.headers.get("X-Naver-Client-Id", "").strip()
        client_secret = self.headers.get("X-Naver-Client-Secret", "").strip()
        if not client_id or not client_secret:
            self.send_response(400)
            self._send_cors()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.end_headers()
            self.wfile.write(
                json.dumps({"error": "Missing Naver API credentials"}).encode("utf-8")
            )
            return

        target_url = f"https://openapi.naver.com/v1/search/shop.json?{parsed.query}"
        req = urllib.request.Request(
            target_url,
            headers={
                "X-Naver-Client-Id": client_id,
                "X-Naver-Client-Secret": client_secret,
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=8) as resp:
                body = resp.read()
                self.send_response(resp.status)
                self._send_cors()
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.end_headers()
                self.wfile.write(body)
        except Exception as exc:
            self.send_response(502)
            self._send_cors()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.end_headers()
            self.wfile.write(json.dumps({"error": str(exc)}).encode("utf-8"))


if __name__ == "__main__":
    print(f"[PriceOne] Naver Shopping API CORS Proxy listening on http://localhost:{PORT}/api/naver-shop")
    HTTPServer(("127.0.0.1", PORT), NaverShopProxyHandler).serve_forever()
