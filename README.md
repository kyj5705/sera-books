# SERA Books · 홍보 페이지

김용조 작가의 세라북스(SERA Books) 시리즈 도서 홍보 랜딩 페이지 모음입니다.

| 경로 | 책 | 링크 |
|---|---|---|
| `/` , `/book2/` | 『시니어의 AI 활용 100일 도전』 (부크크 종이책 · 유페이퍼 전자책) | https://kyj5705.github.io/sera-books/ |
| `/book1/` | 『AI 음악 초보자에서 수익 창출까지』 (부크크 종이책 · 유페이퍼 전자책) | https://kyj5705.github.io/sera-books/book1/ |

- 각 페이지는 표지 이미지를 Base64로 내장한 단일 HTML 파일이라 별도 이미지 없이 그대로 열립니다.
- 공유 미리보기(카카오톡·문자·SNS)용 자산: `og-cover.png`(1200×630), `favicon.png`(64×64), `apple-touch-icon.png`(180×180). `<head>`에 `og:title`·`og:description`·`og:image`·`og:url`·`twitter:card`·`meta description`·`canonical`을 넣어 두었습니다.
- `/book2/`는 같은 내용의 중복 페이지라 `canonical`을 루트(`/`)로 지정해 검색 중복을 막습니다.
- 미리보기 문구·이미지를 바꾼 뒤에는 카카오톡이 예전 이미지를 캐시하므로, 카카오 디벨로퍼스 도구(https://developers.kakao.com/tool/clear/og)에서 URL을 넣어 캐시를 지워야 새로 보입니다.
- 새 책은 `book1/`, `vol13/` 처럼 폴더를 만들어 `index.html` 을 넣으면 `/book1/`, `/vol13/` 주소로 열립니다.
- 문의: kyj5705@gmail.com
