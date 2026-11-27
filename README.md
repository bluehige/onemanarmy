# 일인합격진 (一人合擊陣) 360° 하이브리드 비주얼 노블

무협 장편 소설 **「일인합격진」** 원작 기반의 **2D 수묵 그래픽 노블 × 360° 파노라마 하이브리드 웹 비주얼 노블** 전용 작업실입니다.

평상시 인물 서사와 대화(약 75~80%)는 고밀도 2D 수묵 그래픽 노블로 빠른 호흡을 유지하고, **'진사(陣師)의 눈'**이 작동하는 결정적 순간—사방위 포위 파악, 합격진 전개 정지 화면, 전장 직후 여운(약 20~25%)—에만 **360° 인터랙티브 파노라마**와 수묵 검진 임팩트 오버레이를 투입해 원작 특유의 입체적 공간감과 비장미를 극대화합니다.

- **웹 플레이 (GitHub Pages)**: https://bluehige.github.io/onemanarmy/
- **로컬 실행**: `npm ci && npm run dev` (또는 Windows에서 `EP01_플레이.cmd` 실행)
- **릴리스 검증**: `npm run validate:ep01:release && npm run typecheck && npm test && npm run build`

---

## 1. 참조 정본 및 기술 기반 경로

| 구분 | 경로 | 역할 |
|---|---|---|
| **원작 소설 정본 (SSOT, 읽기 전용)** | [`소설쓰기/일인합격진/01_프로젝트/캐논_레저.md`](file:///C:/Users/LDK-6248/Desktop/AI%EA%B0%9C%EB%B0%9C/%EC%86%8C%EC%84%A4%EC%93%B0%EA%B8%B0/%EC%9D%BC%EC%9D%B8%ED%95%A9%EA%B2%A9%EC%A7%84/01_%ED%94%84%EB%A1%9C%EC%A0%9D%ED%8A%B8/%EC%BA%90%EB%85%BC_%EB%A0%88%EC%A0%80.md) | 세계관·진법·인물·문체·금칙어(한자 금지 U16 등) 최상위 정본 |
| **원작 검 명부 (SSOT, 읽기 전용)** | [`소설쓰기/일인합격진/02_세계관/백팔검_명부.md`](file:///C:/Users/LDK-6248/Desktop/AI%EA%B0%9C%EB%B0%9C/%EC%86%8C%EC%84%A4%EC%93%B0%EA%B8%B0/%EC%9D%BC%EC%9D%B8%ED%95%A9%EA%B2%A9%EC%A7%84/02_%EC%84%B8%EA%B3%84%EA%B4%80/%EB%B0%B1%ED%8C%94%EA%B2%80_%EB%AA%85%EB%B6%80.md) | `1-01` 이정, `1-02` 조묵, `2-01` 정한, `2-02` 서진, `3-01` 석산 정사 데이터 |
| **원작 1부 완결 원고 (SSOT)** | [`소설쓰기/일인합격진/07_원고/아크01/001화_네_자루의_진.md`](file:///C:/Users/LDK-6248/Desktop/AI%EA%B0%9C%EB%B0%9C/%EC%86%8C%EC%84%A4%EC%93%B0%EA%B8%B0/%EC%9D%BC%EC%9D%B8%ED%95%A9%EA%B2%A9%EC%A7%84/07_%EC%9B%90%EA%B3%A0/%EC%95%84%ED%81%AC01/001%ED%99%94_%EB%84%A4_%EC%9E%90%EB%A3%8C%EC%9D%98_%EC%A7%84.md) 외 `002~020화` | EP01~EP06 시나리오 각색 원전 |
| **360° 뷰어·파노라마 파이프라인 기반** | [`360비주얼노블/src/viewer.ts`](file:///C:/Users/LDK-6248/Desktop/AI%EA%B0%9C%EB%B0%9C/%EC%96%B4%EC%8B%9C%EC%8A%A4%ED%8A%B8%ED%94%84%EB%A1%9C%EC%A0%9D%ED%8A%B8/360%EB%B9%84%EC%A3%BC%EC%96%BC%EB%85%B8%EB%B8%94/src/viewer.ts), [`scripts/panorama-patch.mjs`](file:///C:/Users/LDK-6248/Desktop/AI%EA%B0%9C%EB%B0%9C/%EC%96%B4%EC%8B%9C%EC%8A%A4%ED%8A%B8%ED%94%84%EB%A1%9C%EC%A0%9D%ED%8A%B8/360%EB%B9%84%EC%A3%BC%EC%96%BC%EB%85%B8%EB%B8%94/scripts/panorama-patch.mjs) | Pannellum 2.5.7 + 4방향 `BasicView` 폴백 + 구면 패치 도구 |
| **코어 디렉터·음향·TTS 참고 구현** | [`사각의방_BLIND_ROOM_360/src/core/`](file:///C:/Users/LDK-6248/Desktop/AI%EA%B0%9C%EB%B0%9C/%EC%96%B4%EC%8B%9C%EC%8A%A4%ED%8A%B8%ED%94%84%EB%A1%9C%EC%A0%9D%ED%8A%B8/360%EB%B9%84%EC%A3%BC%EC%96%BC%EB%85%B8%EB%B8%94/%EC%82%AC%EA%B0%81%EC%9D%98%EB%B0%A9_BLIND_ROOM_360/src/core/) | `viewer.ts`, `audio.ts`(`-16 LUFS` Gemini TTS), `horror.ts` 패턴 이식 대상 |
| **구 실패작 MVP 포스트모템 대상** | `https://github.com/bluehige/onemanarmy` (`main`, `codex/mvp-ch01-v1`, `codex/ch01-redesign-v2`) | 원작 괴리·Godot 패키징 마찰·E4 미실행 등 실패 원인 분석 대상 |

---

## 2. 전용 폴더 구조

```text
일인합격진_360_VN/
├── README.md                                          # 프로젝트 개요 및 로드맵 (본 문서)
├── 00_마스터_기획서/
│   ├── 01_일인합격진_360VN_종합기획서.md              # 포스트모템 · 캐논 계약 · 2D+360° 설계 · 기술/아트 파이프라인 · 시즌1 로드맵
│   └── 02_EP01_네_자루의_진_360연출_및_에셋설계서.md  # EP01 6막 씬 구성 · 360° 3장 방위/좌표 계약 · 에셋 발주 · JSON 스키마
│
├── [예정] 01_EP01_기획_및_대본/                       # EP01 확정 대본(한자 0% 한글 정본) 및 TTS 스크립트
├── [예정] content/                                    # EP01.json 및 ep01_asset_manifest.json
├── [예정] schemas/                                    # episode.schema.json, save.schema.json
├── [예정] src/                                        # Vite + TypeScript + Pannellum 2.5.7 하이브리드 런타임
├── [예정] public/                                     # 4096×2048 파노라마, 4방향 기본 보기, 2D 수묵 컷, 음원, vendor/pannellum
├── [예정] scripts/                                    # panorama-patch.mjs, validate-ep01.mjs (--release 게이트)
└── [예정] tests/                                      # 상태 전이·한자 린트·모바일 390×844 / 데스크톱 QA 테스트
```

---

## 3. 단계별 실행 로드맵

| 단계 | 목표 | 핵심 산출물 및 종료 기준 |
|---|---|---|
| **Step 1. 마스터 기획 확정 (현재 완료)** | 구 MVP 실패 원인 제거 및 2D+360° 하이브리드 설계 확정 | `01_일인합격진_360VN_종합기획서.md`, `02_EP01_네_자루의_진_360연출_및_에셋설계서.md` |
| **Step 2. EP01 잠금 대본 & 스키마 구축** | 원작 `001화` 기반 EP01 대사·지문·선택지·검 명부 JSON 잠금 | `content/EP01.json`, `schemas/episode.schema.json`, 한자 혼입 0건 린트 통과 |
| **Step 3. 웹 런타임 코어 & 플레이스홀더 완주** | `360비주얼노블` 엔진 이식 후 임시 에셋으로 EP01 처음~끝 플레이 | `src/core/` 구동, `BasicView` 폴백, 저장/복구, 과부하 1단계 FX 확인 |
| **Step 4. 최종 수묵 아트·360°·TTS 마스터링 & E4 테스트** | `Dry Ink & Blood` 2D/360° 아트 + `gemini-3.8-flash-tts` 탑재 및 사람 플레이테스트 | `validate-ep01.mjs --release` PASS + `EP01_플레이.cmd` / 웹 배포 실기기 E4 완주 |
