# 쿠팡싸다 (CoupangVS) — 쿠팡파트너스 × 네이버쇼핑 최저가 비교

> 쿠팡에서 판매 중인 상품 중 **네이버쇼핑 및 타 오픈마켓보다 실제로 더 저렴한 상품**만 골라 직관적으로 비교해 주는 웹 애플리케이션입니다.

- **라이브 사이트**: [https://ittechkjh.github.io/staff-one/](https://ittechkjh.github.io/staff-one/)
- **저장소**: [https://github.com/ittechkjh/staff-one](https://github.com/ittechkjh/staff-one)

---

## 주요 기능

1. **직관적인 가격 차이 시각화 카드**:
   - 상품별로 **쿠팡 최저가 vs 네이버 최저가** 금액과 가격 차이 그래프(`쿠팡이 N원 저렴`, `-N%`)를 한눈에 비교합니다.
2. **쿠팡이 더 싼 상품만 필터링**:
   - `쿠팡이 더 싼 상품만` 토글(기본 ON)과 카테고리 필터, 할인 금액/할인율/최저가 정렬을 지원합니다.
3. **쿠팡파트너스 × 네이버쇼핑 실시간 API 자동 수집기 (GitHub Actions)**:
   - `tools/fetch_deals.py` 및 `.github/workflows/update-deals.yml`을 통해 6시간마다 쿠팡파트너스 API(골드박스/베스트 상품)와 네이버 쇼핑 검색 API를 교차 조회하여 `data/deals.json`을 자동 갱신합니다.
4. **쿠팡파트너스 상품 직접 등록 모달**:
   - 운영자가 직접 찾은 쿠팡파트너스 단축 URL(`link.coupang.com`)과 비교 가격을 화면에서 바로 추가할 수 있습니다.

---

## 실제 API 데이터 자동 연동 방법

GitHub 저장소 **Settings > Secrets and variables > Actions**에 아래 4개의 Secret을 등록하면 `Actions` 탭에서 즉시 실제 데이터로 갱신됩니다.

- `COUPANG_ACCESS_KEY` (쿠팡파트너스 Open API Access Key)
- `COUPANG_SECRET_KEY` (쿠팡파트너스 Open API Secret Key)
- `NAVER_CLIENT_ID` (네이버 개발자센터 쇼핑 검색 API Client ID)
- `NAVER_CLIENT_SECRET` (네이버 개발자센터 쇼핑 검색 API Client Secret)
