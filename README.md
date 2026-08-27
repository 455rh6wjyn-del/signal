# Body Signal

피부 · 바디 · 이너 케어를 매일 기록하고, 쌓인 기록에서 "무엇을 한 날에 트러블이 더 잦았나"
같은 상관 후보를 찾아 보여주는 개인 기록장이다.

**서버가 없다.** 기록은 전부 브라우저 안에 남고 어디로도 올라가지 않는다.

주소: <https://455rh6wjyn-del.github.io/signal/>

---

## 1. 기록이 어디에 저장되나

| 무엇 | 어디에 |
| --- | --- |
| 설정 · 하루 기록 · 제품 · 의심 목록 | `localStorage` (`bodysignal-v4` 키 하나에 JSON) |
| 주간 얼굴 사진 | `IndexedDB` (`bodysignal` DB → `photos` 스토어, 날짜별 Blob) |

사진을 IndexedDB 로 뺀 이유는 용량이다. localStorage 는 문자열로 5MB 남짓이라 사진 몇 장이면
꽉 찬다. 저장 전에 긴 변 520px · JPEG 품질 0.7 로 줄여 Blob 으로 넣고, 화면에는 `objectURL`
로 붙인다. `src/storage.js` 와 `src/photos.js` 가 그 두 저장소를 감싼다.

사파리 프라이빗 모드처럼 localStorage 가 막힌 환경에서는 메모리로 대체해 그 세션 동안은
정상 동작하고, 용량이 넘치면 토스트로 알린다.

> 기록이 기기에만 있으니 **기기를 바꾸기 전에 설정 → 데이터 관리에서 백업**해야 한다.
> JSON 백업에 사진은 담기지 않는다(날짜 목록만 들어간다).

---

## 2. PWA

`public/manifest.webmanifest` 와 `public/sw.js` 가 붙어 있어 홈 화면에 추가하면 주소창 없이
앱처럼 뜬다.

서비스워커는 이렇게 나눠 처리한다.

- **페이지 이동** — 네트워크 우선, 실패하면 캐시된 `index.html`. 그래서 오프라인에서도 열린다.
- **`assets/` 아래 해시 붙은 파일** — 캐시 우선. 이름이 바뀌면 새로 받으므로 재배포가 바로 반영된다.
- **그 밖의 같은 출처 파일 · 폰트 CDN** — 캐시를 먼저 주고 뒤에서 갱신.

아이콘은 `scripts/make-icons.mjs` 가 만든다. 외부 의존성 없이 PNG 를 직접 인코딩하므로,
색이나 모양을 바꾸고 싶으면 그 파일을 고치고 `npm run icons` 를 돌리면 된다.
`any` / `maskable` / `apple-touch` 세 종류가 함께 나온다.

### 홈 화면에 추가하기

- **아이폰(사파리)** — 공유 버튼(↑) → `홈 화면에 추가`
- **안드로이드(크롬)** — 우측 상단 `⋮` → `앱 설치` 또는 `홈 화면에 추가`

---

## 3. 로컬 개발

```bash
npm install
npm run dev      # http://localhost:5173/
npm run build    # dist/ 에 배포용 결과 생성
npm run preview  # 빌드 결과를 그대로 띄워 확인
```

vite `base` 가 `"./"` 라 빌드 결과가 상대 경로만 쓴다. `/signal/` 같은 하위 경로든 도메인
루트든 그대로 동작하므로, 저장소 이름을 바꿔도 설정을 손댈 필요가 없다.

---

## 4. 배포

`main` 에 푸시하면 `.github/workflows/deploy.yml` 이 빌드해서 깃허브 페이지스에 올린다.

### 최초 1회 준비

저장소 **Settings → Pages → Build and deployment → Source** 를 **GitHub Actions** 로
바꿔야 한다. 기본값(`Deploy from a branch`)으로 남아 있으면 워크플로가 배포 단계에서 실패한다.
따로 넣을 시크릿은 없다.

---

## 5. 음식 사진 → 태그 자동 분류

이너 탭의 식사 기록은 원래 모델 API 를 브라우저에서 직접 부르게 되어 있었는데, 정적 사이트에서는
API 키가 그대로 노출되고 CORS 로도 막힌다. 그래서 기본값은 **손으로 태그를 고르는 흐름**이고,
키를 들고 있는 중계 서버를 따로 띄웠다면 주소를 넣어 자동 분류를 켤 수 있다.

```bash
# .env.local
VITE_AI_ENDPOINT=https://내-중계-서버/messages
```

중계 서버는 받은 JSON 을 그대로 Anthropic Messages API 로 넘기고 응답을 돌려주면 된다
(`x-api-key` 는 서버에서 붙인다). 주소가 없으면 사진 첨부 버튼과 AI 호출은 화면에서 빠진다.

---

## 6. 구조

```
index.html            진입점 · PWA 메타 태그
vite.config.js        base "./" · react · tailwind
src/
  main.jsx            렌더 + 서비스워커 등록
  App.jsx             앱 전체 (탭 6개 · 분석 로직)
  storage.js          localStorage 래퍼
  photos.js           IndexedDB 사진 저장소
  index.css           tailwind + 최소 리셋
public/
  manifest.webmanifest
  sw.js               서비스워커
  icons/              make-icons.mjs 산출물
scripts/make-icons.mjs
```

`App.jsx` 안의 `DEFAULT` 상수가 첫 실행 때 들어가는 기본 항목(제품 · 근육 부위 · 괄사 도구 ·
주기 항목)이다. 화면에서도 전부 추가·수정·삭제할 수 있지만, 기본값 자체를 바꾸려면 여기를 고친다.
