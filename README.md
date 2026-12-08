# 쿠팡싸다 (CoupangVS) — 쿠팡파트너스 × 네이버쇼핑 실시간 최저가 비교

> 쿠팡에서 판매 중인 상품 중 **네이버쇼핑 및 타 오픈마켓보다 실제로 더 저렴한 상품**만 골라 직관적으로 비교해 주는 웹 애플리케이션입니다.

- **라이브 사이트**: [https://ittechkjh.github.io/staff-one/](https://ittechkjh.github.io/staff-one/)
- **저장소**: [https://github.com/ittechkjh/staff-one](https://github.com/ittechkjh/staff-one)

---

## 주요 기능

1. **실시간 쿠팡파트너스 × 네이버쇼핑 비교 검색 (`GET /api/compare?q=...`)**:
   - 검색창에 상품명을 입력하고 **비교검색(Enter)**을 누르면 쿠팡파트너스 검색 API와 네이버 쇼핑 API를 병렬 호출하여 쿠팡가와 네이버/타몰 최저가를 즉시 비교합니다.
2. **서버리스 Cloudflare Worker & 로컬 Python 백엔드 모두 지원**:
   - **GitHub Pages 연동용**: [tools/cloudflare-worker.js](file:///e:/staff/tools/cloudflare-worker.js)를 Cloudflare Workers(무료 티어)에 배포하고 Worker URL을 사이트의 **`[실시간 API 연결]`**에 입력하면 GitHub Pages에서도 실시간 비교가 작동합니다.
   - **로컬 실행용**: `python tools/realtime_server.py` 실행 후 `http://127.0.0.1:8787` 접속 시 바로 실시간 검색이 가능합니다.
3. **자동 주기적 업데이트 (GitHub Actions)**:
   - [tools/fetch_deals.py](file:///e:/staff/tools/fetch_deals.py)와 [.github/workflows/update-deals.yml](file:///e:/staff/.github/workflows/update-deals.yml)로 6시간마다 골드박스/베스트 상품의 쿠팡 vs 네이버 최저가를 자동 갱신합니다.
4. **직관적인 가격 차이 시각화 카드 & 상품 직접 등록**:
   - 쿠팡가 vs 네이버 최저가 막대 그래프, 절약 금액/할인율 뱃지, 쿠팡파트너스 상품 직접 등록 모달을 제공합니다.
