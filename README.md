# 아이와 오늘 어디가지?

삼송·고양에서 **아이와 오늘 갈 곳**을 거리순으로 보여주는 모바일 웹앱입니다.
정적 HTML/CSS/JS로 동작하고, 장소·찜 데이터는 브라우저 `localStorage`에 저장합니다.
로그인만 Supabase Auth(카카오)를 씁니다.

- 운영 주소: `https://byredpick-maker.github.io/kids-today/`
- 저장소: `byredpick-maker/kids-today`
- 기준 데이터 확인일: **2026-12-03**

## 기능

1. **내 주변 · 반경**
   - 기본 기준점은 삼송역. `내 주변`·`현재 위치로 찾기`로 GPS 위치를 쓰면 거리를 다시 계산합니다.
   - Haversine 거리 계산. 반경(`3km / 5km / 10km / 전체`)은 `다른 위치 설정` 시트 안에 있습니다.
2. **조건 · 찜**
   - `조건` 시트: 공간(실내/야외), 비용(무료/유료), 아이 나이(0–3·4–7·초등), 주차, 방문 요일(월~일).
   - 고른 요일에 문을 닫는 곳은 목록에서 빠집니다.
   - 하트(찜)는 브라우저 `localStorage`에 저장됩니다.
3. **내 장소 담기 (킵)**
   - 캡처 사진 + 장소명 · 지역/주소 · 한 줄 메모 · 태그를 넣어 내 장소에 저장.
   - 사진은 브라우저에서 1000px·JPEG로 줄여 저장합니다.
   - 내 장소는 JSON으로 **내보내기 / 불러오기**(백업·복원)할 수 있습니다.
4. **길찾기**
   - 카카오맵 장소 링크(`kakaoUrl`, 없으면 길찾기 링크)와 네이버지도 검색 링크(장소명 + 주소). 상세 시트에서 영업시간·요금·주차·출처·사진 출처 확인.

## 파일 구조

```
index.html            화면 골격 (하단 탭 4개 + 시트 4개)
css/style.css         디자인 (라이브 사이트 DOM·CSS 그대로 이식, 390px 모바일 우선)
js/places.js          장소 시드 데이터 33곳 (photo·photoCredit·kakaoUrl 포함)
js/app.js             거리 계산 · 필터 · 찜 · 저장 · 백업 · 카카오 로그인
js/vendor/            supabase-js 2.58.0 (UMD, CDN 대신 저장소에 포함)
manifest.webmanifest  홈 화면 추가용
assets/header.jpg     상단 스트라이프 헤더 아트(라이브 /approved-design.jpg)
assets/friends.png    캐릭터 스프라이트(라이브 /friends-transparent.png)
assets/icon.svg       앱 아이콘
assets/places/        장소 카드 사진 22장 (공식 홈페이지·공공기관 제공 이미지)
```

## 로그인 (Supabase · 카카오)

`내 장소(MY)` 탭 상단의 계정 줄에서 카카오 로그인·로그아웃을 합니다. Supabase 세션이
있으면 브라우저에 저장돼 새로고침해도 유지되고, 없으면 로그인 없이 지금처럼 동작합니다.

- Project URL: `https://xrrnmfztrpwfqxbkdxqi.supabase.co`
- 로그인 방식: `supabase.auth.signInWithOAuth({ provider: 'kakao' })` (PKCE)
- 돌아올 주소: `https://byredpick-maker.github.io/kids-today/` (접속한 주소에서 자동 계산)

Supabase 대시보드에서 아래가 되어 있어야 카카오 로그인 화면으로 넘어갑니다.

1. **Authentication → Sign In / Providers → Kakao** 켜기, Client ID에 카카오 **REST API 키**,
   Client Secret에 카카오 Client Secret 입력
2. **Authentication → URL Configuration**: Site URL `https://byredpick-maker.github.io/kids-today/`,
   Redirect URLs에 같은 주소 추가
3. 카카오 Developers → **카카오 로그인** 활성화, Redirect URI에
   `https://xrrnmfztrpwfqxbkdxqi.supabase.co/auth/v1/callback` 등록

로그인만 연결돼 있고 Supabase 테이블(찜·내 장소 서버 저장)은 아직 없습니다.

## 로컬에서 보기

```bash
python3 -m http.server 8000
# http://localhost:8000
```

`file://`로 열면 위치 권한이 막히므로 로컬 서버로 확인하세요.

## Cloudflare Pages 연결 (다음 단계)

1. Cloudflare 대시보드 → **Workers & Pages → Create → Pages → Connect to Git**.
2. GitHub에서 `byredpick-maker/kids-today` 저장소 선택, `main` 브랜치 지정.
3. 빌드 설정:
   - Framework preset: **None**
   - Build command: **(비움)**
   - Build output directory: **`/`**
4. **Save and Deploy** → `https://kids-today.pages.dev` 발급.
5. 이후 `main`에 푸시할 때마다 자동 배포됩니다. 커스텀 도메인은 Pages → Custom domains에서 연결합니다.

> GitHub Pages는 비공개 저장소에서 유료 플랜이 필요하므로, 무료로 쓰려면 Cloudflare Pages를 권장합니다.

## 장소 데이터 고치기

`js/places.js`의 배열에 항목을 추가/수정하면 됩니다.

```js
{
  id: 'unique-id',
  name: '장소 이름',
  kind: 'indoor',              // indoor | outdoor
  lat: 37.6, lng: 126.8,       // 거리 계산용 좌표
  region: '덕양구 삼송동',
  address: '도로명 주소',
  hours: '10:00 – 18:00',      // 상세에 표시
  hoursShort: '10:00 – 18:00', // 카드에 표시
  closedDays: [1],             // 0=일 … 6=토 (휴무일 필터·오늘 휴무 표시)
  closedText: '월요일',
  fee: 'paid',                 // free | paid
  feeShort: '5,000원',
  feeFull: '1인 5,000원 · 36개월 미만 무료',
  parking: true,
  parkingShort: '지하주차장',
  parkingFull: '지하주차장 · 주말은 협소',   // 상세 시트에 표시(선택)
  ages: ['0-3', '4-7', 'elementary'],
  ageText: '영유아 ~ 초등',
  tags: ['실내', '수유실'],
  tip: '한 줄 팁',
  photo: 'assets/places/unique-id.jpg',   // 공식 이미지가 있을 때만
  photoCredit: '공식 홈페이지',            // 사진 출처 이름
  photoSource: 'https://…',                // 사진 출처 페이지
  kakaoUrl: 'http://place.map.kakao.com/…', // 카카오맵 장소 URL
  sourceName: '공식 홈페이지',
  sourceUrl: 'https://…'
}
```

영업시간·요금은 바뀌므로, 수정할 때 공식 안내를 확인하고 `index.html` 아래쪽 안내 문구의 기준일도 함께 바꿔 주세요.

## 개인정보 · 저장

- 서버가 없고, 로그인·결제·분석 도구를 쓰지 않습니다.
- 찜·내 장소·첨부 사진은 **그 브라우저의 localStorage에만** 저장됩니다.
- 기기를 바꾸면 데이터가 따라가지 않으므로, 내 장소 화면의 **내보내기**로 JSON 백업을 받아 두세요.
- 브라우저 저장 공간(약 5MB)을 넘으면 사진 저장이 실패할 수 있어, 실패 시 안내 문구를 띄웁니다.

## 디자인 (2026-12-03, 라이브 화면 그대로)

- 상단 헤더·필터 알약 3개·위치 바·하단 파도 탭바는 라이브 `where-with-kids-today.byredpick.chatgpt.site`의 DOM과 CSS를 그대로 옮겼습니다(헤더는 라이브가 쓰는 `approved-design.jpg` 아트, 캐릭터는 `friends-transparent.png` 스프라이트, 위치·하트·탭 아이콘은 lucide SVG).
- 폰트는 라이브와 같은 Gaegu 700 + Noto Sans KR 400·500·600·700·800·900.
- 카드는 `IMG_3167` 스타일(2열 · 사진 위 원형 하트 · 사진 아래에서 빼꼼 보는 캐릭터 · 크림/연하늘 교차 바탕 · 초록 라운드 탭 · 민트 해시태그 · `공식 사진`).
- 장소 사진 22장은 각 장소의 **공식 홈페이지·공공기관(지자체·한국관광공사 등)이 공개한 이미지**를 받아 900×640 JPEG로 맞춘 것입니다(인스타그램·개인 블로그 사진 사용 안 함). 각 장소의 `photoCredit`·`photoSource`에 출처를 적고, 상세 하단에 `사진 출처`로 표시합니다. 공식 이미지를 찾지 못한 11곳은 사진 없이 `사진 준비 중` 타일로 둡니다.
- 다크 모드는 없습니다(원본 시안과 동일하게 라이트 단일).

## 확인한 것 (2026-12-25)
- 캐릭터 8자리 배치(4번 아래 가운데 · 5~8번 사방 분산)와 빼꼼이 46×30 확대를 390/430px에서 실측: 사진 카드 22장 모두 바닥이 테두리 선에 붙고 접지 PASS, 콘솔 오류 0.
- 공식 사진 22장 로드 실패 0(로컬), 상세 하단 `사진 출처` 표시, 카카오맵 장소 링크(`kakaoUrl`)·네이버지도 링크(장소명+주소) 확인.

## 확인한 것 (2026-12-03)

- 390×844 모바일 뷰포트에서 목록·조건 시트·반경 시트·킵 추가·내 장소·찜·상세·백업/복원·GPS 재계산·360px 화면 확인.
- 라이브 사이트와 같은 뷰포트에서 헤더·알약·위치 바·목록 머리·탭바의 위치·크기·색·폰트가 픽셀 단위로 일치하는지 대조했습니다.
- 자동 점검 51개 항목 통과, 콘솔 오류 없음. 스크린샷은 `shots/v3-*.png` (`v3-home.png`가 홈).
