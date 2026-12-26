# 전국 파크골프 명품 100선 — 지도 웹앱

- 주소: https://kyj5705.github.io/sera-books/parkgolf/
- 책: 세라북스 『전국 파크골프 명품 100선』(저자 김용조) · 지도 앱 A안(GitHub Pages 정적 웹앱)
- 무료·로그인 없음. 방문 도장·방문일·타수·메모·글씨 크기는 브라우저 `localStorage`에만 저장됩니다.

## 파일

| 파일 | 설명 |
| --- | --- |
| `index.html` | 화면 뼈대(머리글·검색/필터·지도·목록·상세 시트) |
| `style.css` | 디자인(딥 그린 `#1B5E3C` + 골드/아이보리, 시니어 큰 글씨) |
| `app.js` | 데이터 로드·필터·검색·지도 마커·딥링크·도장 저장·길찾기 링크 |
| `data/parkgolf_100.json` | 검증 완료 100곳 데이터(19개 필드, `verified_at: 2026-12-26`) — `work/parkgolf/data/parkgolf_100.json`과 **동일본** |
| `vendor/leaflet/`, `vendor/leaflet-markercluster/` | Leaflet 1.9.4(BSD-2-Clause), Leaflet.markercluster 1.5.3(MIT) — CDN 대신 저장소에 포함 |
| `sw.js`, `manifest.webmanifest`, `icon-*.png`, `favicon.png`, `og-cover.png` | 오프라인 캐시·홈 화면 설치·공유 미리보기 |

## 동작 메모

- 지도 타일: OpenStreetMap 기본 → 타일 오류가 잇따르면 CARTO Voyager 대체 타일로 자동 전환, 둘 다 실패하면 목록·상세·길찾기는 그대로 쓰도록 안내 배너 표시. 외부 API 키 없음.
- 딥링크: `#001` ~ `#100`, `#parkgolf-001` 형식 모두 지원. 열면 해당 구장으로 지도 이동 + 상세 패널 자동 열림. 없는 번호는 무시.
- 필터: 권역 탭(전체/수도권/강원/충청/경상/전라/제주), `외지인 가능만`(62), `36홀 이상`(61), `방문 도장 완료만`, 키워드 검색(구장명·지역·주소·주변 명소·핵심 매력), `내 주변 거리순`(Geolocation, 거부/실패 시 안내 문구).
- 길찾기: 카카오맵 `map.kakao.com/link/to/이름,위도,경도` · 네이버지도 `map.naver.com/v5/search/이름` · 티맵 `tmap://route?...` · 구글지도 `google.com/maps/dir/?api=1&destination=위도,경도`.
- 외지인 이용 `관내전용` 2곳(015 하남 당정근린공원, 053 안동 강남)은 목록·지도·상세에 빨간 배지와 경고 안내로 표시합니다.

## 데이터를 고칠 때

1. `work/parkgolf/data/parkgolf_100.json`을 고친 뒤 이 폴더의 `data/parkgolf_100.json`에 그대로 복사합니다.
2. `sw.js`의 `CACHE` 이름 끝 `v1` 숫자를 올립니다(예: `parkgolf-v2-20270101`).
3. 커밋·푸시하면 GitHub Pages(main 브랜치 `/`)에 자동 반영됩니다(보통 1~2분).
