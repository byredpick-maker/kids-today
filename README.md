# 아이와 오늘 어디가지?

삼송·고양에서 **아이와 오늘 갈 곳**을 거리순으로 보여주는 모바일 웹앱입니다.
정적 HTML/CSS/JS만으로 동작하고, 서버·API 키·결제가 없습니다.

- 운영 주소(배포 후): `https://kids-today.pages.dev`
- 저장소: `byredpick-maker/kids-today` (비공개)
- 기준 데이터 확인일: **2026-12-03**

## 기능

1. **내 주변 반경 검색**
   - 기본 기준점은 삼송역. `내 위치` 버튼으로 GPS 위치를 쓰면 거리를 다시 계산합니다.
   - Haversine 거리 계산, `3km / 5km / 10km / 전체` 반경 필터.
2. **필터 · 찜**
   - 실내/야외, 무료/유료, 아이 나이(0–3·4–7·초등), 주차 가능, 방문 요일(월~일).
   - 고른 요일에 문을 닫는 곳은 목록에서 빠집니다.
   - 하트(찜)는 브라우저 `localStorage`에 저장됩니다.
3. **인스타에서 본 곳 킵**
   - 캡처 사진 + 장소명 · 지역/주소 · 한 줄 메모 · 태그를 넣어 내 장소에 저장.
   - 사진은 브라우저에서 1000px·JPEG로 줄여 저장합니다.
   - 내 장소는 JSON으로 **내보내기 / 불러오기**(백업·복원)할 수 있습니다.
4. **길찾기**
   - 카카오맵 길찾기, 네이버지도 검색 링크. 상세 시트에서 영업시간·요금·주차·출처 확인.

## 파일 구조

```
index.html            화면 골격 (탭 3개 + 시트 3개)
css/style.css         디자인 (ChatGPT 원본 시안 이식, 390px 모바일 우선)
js/places.js          장소 시드 데이터 10곳 (photo 경로 포함)
js/app.js             거리 계산 · 필터 · 찜 · 저장 · 백업
manifest.webmanifest  홈 화면 추가용
assets/icon.svg       앱 아이콘
assets/places/        장소 카드 사진 10장 (디자인 시안용 생성 이미지)
```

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

## 디자인 (2026-12-03 이식)

- ChatGPT `모바일 테스트 사이트 제작` 시안 계열(2열 카드 · 사진 위 원형 하트 · 사진 아래에서 빼꼼 보는 두 눈 캐릭터 · 파스텔 카드 바탕 · 초록 라운드 탭 · 민트 해시태그 · 하단 파도 탭바)을 그대로 이식했습니다.
- 제목은 Jua, 본문은 Noto Sans KR. 카드 본문은 크림/연하늘 2색 교차, 하트는 흰 원 + 빨강 채움.
- 장소 사진 10장은 **디자인 시안용 생성 이미지**이며 실제 장소 사진이 아닙니다. 카드와 상세에 `사진은 시안용`으로 표기합니다.
- 다크 모드는 없습니다(원본 시안과 동일하게 라이트 단일).

## 확인한 것 (2026-12-03)

- 390×844 모바일 뷰포트에서 목록·반경 필터·필터 시트·킵 추가·내 장소·찜·상세·백업/복원·GPS 재계산·360px 화면 확인.
- 자동 점검 31개 항목 통과, 콘솔 오류 없음. 스크린샷은 `shots/v2-*.png`.
