# mycalendar 작업 실행 계획 (WBS)

| 항목        | 내용                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 문서 버전   | v0.5                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 상태        | 초안                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 최종 수정일 | 2026-12-04                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 참조 문서   | [1-domain-definition.md](1-domain-definition.md) (v0.8, 이하 "도메인 정의서"), [2-PRD.md](2-PRD.md) (v0.10, 이하 "PRD"), [3-user-scenario.md](3-user-scenario.md) (v0.5, 이하 "사용자 시나리오"), [4-wireframes.md](4-wireframes.md) (v0.4, 이하 "와이어프레임"), [5-project-principle.md](5-project-principle.md) (v0.8, 이하 "설계 원칙"), [6-arch-diagram.md](6-arch-diagram.md) (v0.5, 이하 "아키텍처"), [7-erd.md](7-erd.md) (v0.1, 이하 "ERD"), [usecase.md](usecase.md), `backend/db/migrations/001_init.sql`(ERD 기반 DDL, DB-01에서 `schema.sql` 이관), `backend/swagger.yaml`(API 명세) |

### 변경 이력

| 버전 | 일자       | 변경 내용      | 작성자       |
| ---- | ---------- | -------------- | ------------ |
| v0.1 | 2026-12-02 | 최초 초안 작성 | chkim1516154 |
| v0.2 | 2026-12-03 | 토큰 전달 방식 변경(PRD v0.8, 설계 원칙 v0.6) 반영: BE-03·05·06·07, FE-02·03·04 작업·완료 조건 문구에서 AccessToken 쿠키·갱신 204 표현을 응답 JSON·`Authorization: Bearer`·갱신 200으로 수정(체크 상태 변경 없음) | chkim1516154 |
| v0.3 | 2026-12-03 | 백엔드 코드와 대조: 참조 문서(001_init.sql·swagger.yaml), BE-01 test 스크립트, BE-03 app.js 조립 순서·CORS 옵션, BE-06 refreshTokens.repository 시그니처, PL-02 API 명세 출처 수정(체크 상태 변경 없음) | chkim1516154 |
| v0.4 | 2026-12-03 | 구현 반영: FE-19(P1 다크 모드, FR-22) 추가·완료 표시, BE-15 "프론트에 회차 계산 코드가 없다" 확인 체크, 합계 갱신 | chkim1516154 |
| v0.5 | 2026-12-04 | 코드와 대조: BE-01 npm 스크립트·개발 의존성, BE-18·PL-06 경로 반영 완료 표기, PL-05 주석 표기, FE-01 개발 의존성·경로 수·authStore 필드, FE-07 404 처리, FE-15 산출물 정정(체크 상태 변경 없음) | chkim1516154 |

> 용어, BR, UC, FR, SC, NFR, US, 가정·미결(A, PA, SA, WA, OI, POI, PP, AD, ERD)은 참조 문서를 따르며 이 문서는 ID로만 참조한다. 문서 간 충돌 시 설계 원칙을 따른다(아키텍처 머리말). 이 문서는 "무엇을 어떤 순서로 만들고 언제 끝났다고 보는지"만 정한다.

## 1. 개요

### 1.1 범위

| 구분 | 내용                                                                                                                                                                                                                                                                                                            |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 포함 | P0 FR 17개(FR-01~06, 08~13, 17~21)와 P1 FR 4개(FR-07, 14, 15, 16)의 데이터베이스·백엔드·프론트엔드 구현. 마이그레이션 적용·검증, 단위 테스트(설계 원칙 4.2), API 통합 테스트(설계 원칙 4.3), 각 Task의 US 수동 확인(설계 원칙 4.1 "시나리오(수동)"), 반응형 점검(NFR-14)                                                |
| 제외 | E2E 자동화 테스트, 부하 테스트(k6, KPI-01~04, 설계 원칙 4.4, PRD M4의 부하 테스트 항목), 배포·호스팅 설정(POI-01), 모니터링·운영 작업, README 외 운영 문서. PRD 3장 범위 밖 항목                                                                                                                                         |

### 1.2 Task ID 규칙

| 접두   | 영역         | 범위          | 비고                                                                                   |
| ------ | ------------ | ------------- | -------------------------------------------------------------------------------------- |
| DB-nn  | 데이터베이스 | DB-01 ~ DB-03 | 마이그레이션 파일·적용기·적용 검증                                                     |
| BE-nn  | 백엔드       | BE-01 ~ BE-18 | `backend/` (Node.js ESM, Express 5, pg)                                                |
| FE-nn  | 프론트엔드   | FE-01 ~ FE-18 | `frontend/` (React 19, TS, Vite)                                                       |

- 번호는 권장 착수 순서다. 한 Task는 0.5~3시간 규모이며 단독으로 완료·검증할 수 있다.
- **선행 Task**: 구현을 시작하려면 끝나 있어야 하는 Task. **연동 확인**: 구현은 먼저 할 수 있으나 US 수동 확인(브라우저)에 필요한 상대 영역 Task. 프론트 Task는 백엔드 완료를 기다리지 않도록 `api/types.ts`·`api/client.ts`(FE-02)를 설계 원칙 3.3 경로 정의에만 의존하게 했고, 백엔드 Task는 연동 확인으로만 참조한다.

### 1.3 우선순위 표기

- **P0**: 2일 내 필수(PRD 4장). KPI-05 대상.
- **P1**: P0 전체 완료 후 착수(PRD 8장, P-03). M3 종료 시 지연이면 착수하지 않는다. P1 Task는 제목에 `(P1)`을 붙인다.

### 1.4 모든 Task 공통 완료 조건

각 Task의 완료 조건에 아래를 매번 반복하지 않는다. 모든 Task는 개별 완료 조건과 함께 아래를 만족해야 한다(설계 원칙 4.5·4.6).

- [ ] 해당 패키지에서 `npm run lint`와 `npm test`가 통과한다(프론트는 `tsc --noEmit` 포함).
- [ ] 응답·로그에 비밀번호·해시·토큰·서명 키가 없고, 오류 응답은 설계 원칙 3.4 형식이다(P-09).
- [ ] 규칙 구현 코드와 테스트 이름에 docs ID(BR, US, NFR 등)를 남겼다(P-01, 설계 원칙 4.1).
- [ ] 커밋 메시지에 Task ID와 FR/US ID를 적었다.

## 2. Task 요약

| ID    | 이름                                              | 영역 | 선행 Task (연동 확인)              | 관련 FR / US                                   | 마일스톤 | 우선순위 |
| ----- | ------------------------------------------------- | ---- | ---------------------------------- | ---------------------------------------------- | -------- | -------- |
| DB-01 | 001_init.sql 이관                                 | DB   | -                                  | NFR-10, NFR-03                                 | M1       | P0       |
| DB-02 | 마이그레이션 적용기 migrate.js                    | DB   | DB-01, BE-01                       | NFR-10                                         | M1       | P0       |
| DB-03 | 개발·테스트 DB 적용과 제약·CASCADE 검증           | DB   | DB-02                              | NFR-10, BR-28, ERD-07 / US-16                  | M1       | P0       |
| BE-01 | 백엔드 골격과 config.js                           | BE   | -                                  | NFR-16                                         | M1       | P0       |
| BE-02 | 공통 인프라(pool, 오류, 로깅, 공통 검증)          | BE   | BE-01                              | NFR-02, 06, 09, 11, 16                         | M1       | P0       |
| BE-03 | 앱 조립·CORS·헬스 체크·서버·테스트 헬퍼           | BE   | BE-02, DB-03                       | NFR-08, NFR-18 / PP-04                         | M1       | P0       |
| BE-04 | 토큰 모듈 tokens.js와 인증 미들웨어               | BE   | BE-03                              | FR-04, FR-21 / US-03, US-18                    | M1       | P0       |
| BE-05 | 회원가입·로그인 API                               | BE   | BE-04                              | FR-01, FR-02 / US-01, US-02                    | M1       | P0       |
| BE-06 | 토큰 갱신·로그아웃 API                            | BE   | BE-05                              | FR-03, FR-04, FR-21 / US-03, US-04, US-18      | M1       | P0       |
| BE-07 | 회원 탈퇴 API                                     | BE   | BE-05                              | FR-20 / US-16                                  | M1       | P0       |
| BE-08 | 카테고리 조회·추가 API                            | BE   | BE-05                              | FR-06 / US-06, US-17                           | M2       | P0       |
| BE-09 | 상태 판정 status.js                               | BE   | BE-01                              | FR-12 / US-14                                  | M2       | P0       |
| BE-10 | 일정 입력 검증 schedules.validate.js              | BE   | BE-02                              | FR-08, 09, 12, 17, 18 / US-07, 08, 09          | M2       | P0       |
| BE-11 | 일정 등록(단일)·단건 조회·수정 API                | BE   | BE-08, BE-10                       | FR-08, 09, 17 / US-07, 08, 10, 17              | M2       | P0       |
| BE-12 | 일정 목록·기간 조회 API                           | BE   | BE-09, BE-11                       | FR-12, FR-13 / US-14, US-15, US-17             | M2       | P0       |
| BE-13 | 일정 삭제(이 회차만) API                          | BE   | BE-11                              | FR-10, FR-19 / US-12, US-13, US-17             | M2       | P0       |
| BE-14 | 완료 처리·해제 API                                | BE   | BE-11                              | FR-11, FR-19 / US-11, US-17                    | M3       | P0       |
| BE-15 | 반복 회차 계산 occurrences.js                     | BE   | BE-01                              | FR-18 / US-09                                  | M3       | P0       |
| BE-16 | 반복 일정 등록 API                                | BE   | BE-11, BE-15                       | FR-18 / US-09, US-17                           | M3       | P0       |
| BE-17 | 시리즈 전체 삭제 API                              | BE   | BE-16                              | FR-19 / US-13, US-17                           | M3       | P0       |
| BE-18 | (P1) 카테고리 이름 변경·삭제 API                  | BE   | BE-08, BE-11                       | FR-07                                          | P1       | P1       |
| FE-01 | 프론트 골격·스토어·날짜 유틸                      | FE   | -                                  | NFR-13, NFR-14                                 | M1       | P0       |
| FE-02 | API 계층(types, client 401 갱신, 도메인 함수)     | FE   | FE-01                              | FR-21 / US-18                                  | M1       | P0       |
| FE-03 | 라우트 보호·공통 레이아웃·로그아웃                | FE   | FE-02 (연동: BE-06)                | FR-03, FR-04 / US-03, US-04                    | M1       | P0       |
| FE-04 | SC-01 로그인·SC-02 회원가입                       | FE   | FE-03 (연동: BE-05)                | FR-01, FR-02 / US-01, US-02                    | M1       | P0       |
| FE-05 | SC-06 회원 탈퇴 영역                              | FE   | FE-03 (연동: BE-07)                | FR-20 / US-16                                  | M1       | P0       |
| FE-06 | SC-07 카테고리 조회·추가                          | FE   | FE-03 (연동: BE-08)                | FR-06 / US-06                                  | M2       | P0       |
| FE-07 | SC-04 일정 등록/편집(단일·시각)                   | FE   | FE-06 (연동: BE-11)                | FR-08, 09, 17 / US-07, 08, 10                  | M2       | P0       |
| FE-08 | SC-03 목록 기본 표시·단일 삭제                    | FE   | FE-07 (연동: BE-12, BE-13)         | FR-10, FR-12 / US-07, 12                       | M2       | P0       |
| FE-09 | SC-03 완료 체크                                   | FE   | FE-08 (연동: BE-14)                | FR-11, FR-19 / US-11                           | M3       | P0       |
| FE-10 | 반복 일정 UI(등록 입력·회차 안내·삭제 범위)       | FE   | FE-07, FE-08 (연동: BE-16, BE-17)  | FR-18, FR-19 / US-09, 10, 13                   | M3       | P0       |
| FE-11 | SC-03 카테고리·상태 필터                          | FE   | FE-08 (연동: BE-12)                | FR-12 / US-14                                  | M3       | P0       |
| FE-12 | SC-05 캘린더 월/주/일                             | FE   | FE-03, FE-07 (연동: BE-12)         | FR-13 / US-15                                  | M4       | P0       |
| FE-13 | SC-06 내 정보 조회·이름·비밀번호 수정             | FE   | FE-05 (연동: BE-07)                | FR-05 / US-05                                  | M4       | P0       |
| FE-14 | 반응형 점검·보정                                  | FE   | FE-09, FE-10, FE-11, FE-12, FE-13  | NFR-14, NFR-15                                 | M4       | P0       |
| FE-15 | (P1) SC-07 카테고리 이름 변경·삭제                | FE   | FE-06, BE-18                       | FR-07                                          | P1       | P1       |
| FE-16 | (P1) 캘린더 클릭으로 편집·등록 이동               | FE   | FE-12                              | FR-14                                          | P1       | P1       |
| FE-17 | (P1) 캘린더 카테고리별 색상                       | FE   | FE-12                              | FR-15 (OI-04)                                  | P1       | P1       |
| FE-18 | (P1) 목록 정렬 기준 선택                          | FE   | FE-11                              | FR-16 (OI-03)                                  | P1       | P1       |
| FE-19 | (P1) 다크 모드 선택                               | FE   | FE-03, FE-14                       | FR-22                                          | P1       | P1       |

합계 40개: DB 3, BE 18(P1 1), FE 19(P1 5).

## 3. 의존 관계

구현 선행 관계만 그린다(연동 확인은 2장 표 참조).

```mermaid
flowchart LR
    subgraph DBG["데이터베이스"]
        DB01["DB-01"] --> DB02["DB-02"] --> DB03["DB-03"]
    end

    subgraph BEG["백엔드"]
        BE01["BE-01"] --> BE02["BE-02"] --> BE03["BE-03"] --> BE04["BE-04"] --> BE05["BE-05"]
        BE05 --> BE06["BE-06"]
        BE05 --> BE07["BE-07"]
        BE05 --> BE08["BE-08"]
        BE01 --> BE09["BE-09"]
        BE02 --> BE10["BE-10"]
        BE08 --> BE11["BE-11"]
        BE10 --> BE11
        BE09 --> BE12["BE-12"]
        BE11 --> BE12
        BE11 --> BE13["BE-13"]
        BE11 --> BE14["BE-14"]
        BE01 --> BE15["BE-15"]
        BE11 --> BE16["BE-16"]
        BE15 --> BE16
        BE16 --> BE17["BE-17"]
        BE08 --> BE18["BE-18 P1"]
        BE11 --> BE18
    end

    subgraph FEG["프론트엔드"]
        FE01["FE-01"] --> FE02["FE-02"] --> FE03["FE-03"]
        FE03 --> FE04["FE-04"]
        FE03 --> FE05["FE-05"]
        FE03 --> FE06["FE-06"] --> FE07["FE-07"] --> FE08["FE-08"]
        FE08 --> FE09["FE-09"]
        FE07 --> FE10["FE-10"]
        FE08 --> FE10
        FE08 --> FE11["FE-11"]
        FE07 --> FE12["FE-12"]
        FE05 --> FE13["FE-13"]
        FE09 --> FE14["FE-14"]
        FE10 --> FE14
        FE11 --> FE14
        FE12 --> FE14
        FE13 --> FE14
        FE06 --> FE15["FE-15 P1"]
        FE12 --> FE16["FE-16 P1"]
        FE12 --> FE17["FE-17 P1"]
        FE11 --> FE18["FE-18 P1"]
        FE14 --> FE19["FE-19 P1"]
    end

    BE01 --> DB02
    DB03 --> BE03
    BE18 --> FE15
```

## 4. 데이터베이스 Task 상세

### DB-01 001_init.sql 이관

- 목적: ERD 기반 DDL(`backend/schema.sql`)을 설계 원칙 5.4의 번호 붙은 마이그레이션 파일로 옮겨 스키마 출처를 하나로 만든다.
- 수행 작업:
  1. `backend/db/migrations/001_init.sql`을 만들고 `backend/schema.sql` 본문(테이블 5개, 제약, 인덱스)을 그대로 옮긴다. 제약·인덱스 이름은 바꾸지 않는다(ERD 3.1, ERD-06).
  2. 머리 주석의 `psql ... -f backend/schema.sql` 적용 안내를 `npm run migrate` 안내로 바꾼다. 파일 안에 `BEGIN`/`COMMIT`을 넣지 않는다(트랜잭션은 migrate.js가 연다).
  3. `backend/schema.sql`을 삭제한다(이중 관리 방지, `git mv`로 이력 보존).
  4. `schema_migrations` 테이블은 001_init.sql에 넣지 않는다(ERD 머리말, DB-02에서 생성).
- 산출물: `backend/db/migrations/001_init.sql`
- 완료 조건:
  - [x] 001_init.sql에 ERD 3.1 제약 18개와 3.2 인덱스 7개가 표의 이름 그대로 있다(NFR-10, NFR-03, ERD-06).
  - [x] `schedules_category_id_fkey`·`schedules_series_id_fkey`가 `ON DELETE NO ACTION`이고, 나머지 `user_id` FK는 모두 `ON DELETE CASCADE`다(ERD-07, BR-28).
  - [x] 모든 PK가 `integer GENERATED ALWAYS AS IDENTITY`다(PP-10).
  - [x] 저장소에 `backend/schema.sql`이 남아 있지 않고, 001_init.sql과 ERD 2장 컬럼 정의가 일치한다.
- 선행 Task: 없음
- 관련 ID: NFR-03, NFR-10, ERD-01~09, 설계 원칙 5.4

### DB-02 마이그레이션 적용기 migrate.js

- 목적: 마이그레이션 파일을 순서대로 한 번씩 적용하고 기록하는 스크립트를 만든다.
- 수행 작업:
  1. `backend/scripts/migrate.js`(ESM) 작성: `pg.Client`로 `DATABASE_URL`에 접속 → `CREATE TABLE IF NOT EXISTS schema_migrations (filename text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())` → `db/migrations/*.sql`을 파일명 오름차순으로 읽고 → 미적용 파일마다 `BEGIN` → 파일 실행 → `INSERT INTO schema_migrations` → `COMMIT`(오류 시 `ROLLBACK` 후 비정상 종료 코드).
  2. 적용·건너뜀 파일명을 콘솔에 한 줄씩 출력한다. SQL 내용과 접속 문자열은 출력하지 않는다(P-09).
  3. `backend/package.json` scripts에 `"migrate": "node --env-file=.env scripts/migrate.js"`와 테스트 DB용 `"migrate:test": "node --env-file=.env.test scripts/migrate.js"`를 추가한다.
- 산출물: `backend/scripts/migrate.js`, `package.json` scripts
- 완료 조건:
  - [x] 빈 DB에서 `npm run migrate` 실행 시 001_init.sql이 적용되고 `schema_migrations`에 1행이 기록된다(설계 원칙 5.4).
  - [x] 같은 명령을 다시 실행하면 아무 파일도 적용하지 않고 정상 종료한다.
  - [x] SQL 오류가 있는 임시 파일(예: `999_broken.sql`)로 실행하면 그 파일의 변경이 남지 않고(ROLLBACK) 종료 코드가 0이 아니다. 확인 후 임시 파일은 삭제한다.
  - [x] ORM·마이그레이션 도구 의존성이 없다(PRD 7장 제약, 설계 원칙 2.3).
- 선행 Task: DB-01, BE-01(package.json, `pg` 설치)
- 관련 ID: 설계 원칙 5.4, NFR-06, PL-03

### DB-03 개발·테스트 DB 적용과 제약·CASCADE 검증

- 목적: 개발 DB와 테스트 DB에 스키마를 적용하고, 통합 테스트 전에 DB 제약이 의도대로 동작하는지 SQL로 확인한다.
- 수행 작업:
  1. PostgreSQL 17에 개발 DB와 테스트 DB를 만들고 각각 `npm run migrate`, `npm run migrate:test`로 적용한다(PP-09).
  2. `psql`로 아래 완료 조건의 검증 SQL을 실행하고 결과를 확인한다. 검증 SQL은 커밋하지 않는다(같은 내용이 BE-05·BE-07·BE-11 통합 테스트로 자동화됨).
  3. ERD-07 탈퇴 CASCADE 확인: 사용자 1명 + 카테고리 2개(기본 포함) + 반복 시리즈 1개 + 회차 2개 + 단일 일정 1개 + refresh_tokens 1행을 INSERT한 뒤 `DELETE FROM users WHERE id = $1` 한 문장을 실행한다.
- 산출물: 마이그레이션이 적용된 개발·테스트 DB(코드 산출물 없음)
- 완료 조건:
  - [x] 두 DB 모두 `schema_migrations`에 `001_init.sql`이 기록되어 있다.
  - [x] 대문자 포함 이메일 INSERT는 `users_email_lower_chk`, 같은 이메일 두 번째 INSERT는 `users_email_key`(23505)로 거부된다(BR-02, PA-06, ERD-02).
  - [x] 같은 사용자의 같은 카테고리 이름은 `categories_user_id_name_key`, 두 번째 기본 카테고리는 `categories_one_default_per_user_uq`로 거부된다(BR-12, BR-10·11).
  - [x] 시각 하나만 있는 일정은 `schedules_time_pair_chk`, 2026-12-03 15:00~14:00 일정은 `schedules_period_chk`로 거부되고, 2026-12-03 10:00~10:00 일정은 허용된다(BR-07, BR-22, US-08).
  - [x] `frequency = 'HOURLY'` 시리즈는 `recurrence_series_frequency_chk`로 거부된다(BR-23, US-09 E4).
  - [x] 일정이 남아 있는 카테고리·시리즈를 직접 DELETE하면 FK(NO ACTION) 오류로 거부된다(BR-13, BR-27, ERD 4장).
  - [x] ERD-07: 사용자 DELETE 한 문장이 FK 오류 없이 성공하고, 그 사용자의 categories·recurrence_series·schedules·refresh_tokens 행이 0건이 된다. 다른 사용자 행은 그대로다(BR-28, NFR-10, US-16).
  - [x] `SELECT start_date` 결과가 서버 시간대와 무관하게 `YYYY-MM-DD`로 저장된 값과 같다(NFR-11, BE-02 타입 파서 적용 후 재확인).
- 선행 Task: DB-02
- 관련 ID: NFR-10, BR-02, 07, 10~13, 22, 23, 27, 28, ERD-07, US-16

## 5. 백엔드 Task 상세

### BE-01 백엔드 골격과 config.js

- 목적: 설계 원칙 6.2 구조의 백엔드 패키지와 환경 변수 단일 진입점을 만든다.
- 수행 작업:
  1. `backend/package.json`: `"type": "module"`, scripts `dev`(`node --watch --env-file=.env src/server.js`), `start`(`--env-file-if-exists=.env`), `test`(`node --env-file=.env.test --test --test-concurrency=1 test/`, 통합 테스트가 같은 DB를 공유하므로 직렬 실행), `test:coverage`, `lint`, `migrate`, `migrate:test`. 의존성 `express@5`, `pg`, `jsonwebtoken`, `bcrypt`, `cookie-parser`, `cors`(필요 시 `date-fns`), 개발 의존성 `eslint`, `@eslint/js`, `globals`, `prettier`, `supertest`, `swagger-ui-express`, `yaml`(설계 원칙 2.3, 5.6).
  2. ESLint flat config(recommended + `eqeqeq`, `no-unused-vars` 오류), `.prettierrc`(`printWidth: 100`, `singleQuote: true`)(설계 원칙 4.5).
  3. `backend/.env.example`: 설계 원칙 5.1 표의 백엔드 변수와 기본값(서명 키는 빈 값). 저장소 루트 `.gitignore`에 `node_modules`, `dist`, `.env`, `.env.*`(단 `!.env.example`), `coverage`.
  4. `src/config.js`: `process.env`를 읽는 유일한 파일. 설계 원칙 5.1 검증(필수값 누락, 두 서명 키 동일, TTL 양의 정수 아님, `ACCESS_TOKEN_TTL_SEC` ≥ `REFRESH_TOKEN_TTL_SEC`, `CORS_ORIGIN`에 `*`)에 해당하면 예외를 던진다. `CORS_ORIGIN`은 쉼표로 나눈 배열로 내보낸다.
  5. `test/unit/config.test.js`: 검증 실패 5종과 정상 1종.
- 산출물: `backend/package.json`, `eslint.config.js`, `.prettierrc`, `.env.example`, 루트 `.gitignore`, `src/config.js`, `test/unit/config.test.js`
- 완료 조건:
  - [x] `npm install`, `npm run lint`, `npm test`가 통과한다.
  - [x] config 단위 테스트가 설계 원칙 5.1의 시작 실패 조건 5종을 모두 거부하고 정상 값은 통과한다(NFR-16).
  - [x] `src/` 안에서 `process.env`를 쓰는 파일이 `config.js` 하나뿐이다(grep 확인).
  - [x] `.env`가 git 추적 대상이 아니고 `.env.example`은 추적된다(NFR-16).
  - [x] TypeScript·ORM·dotenv 의존성이 없다(PRD 7장, 설계 원칙 2.3).
- 선행 Task: 없음
- 관련 ID: NFR-16, 설계 원칙 2.3, 4.5, 5.1, 6.2

### BE-02 공통 인프라(pool, 오류, 로깅, 공통 검증)

- 목적: 모든 모듈이 공유하는 DB 풀·오류 응답·요청 로그·형식 검사를 한 곳에 만든다.
- 수행 작업:
  1. `src/db/pool.js`: `pg.Pool` 하나(`max = DB_POOL_MAX`, `connectionTimeoutMillis = 5000`, `idleTimeoutMillis = 30000`), `pg.types.setTypeParser(1082, v => v)`, 풀 `error` 이벤트 로그(프로세스 유지), `withTransaction(async (client) => ...)`(BEGIN/COMMIT/ROLLBACK, `finally` release)(설계 원칙 2.1, 5.3).
  2. `src/lib/errors.js`: `AppError(status, code, message, fields)`.
  3. `src/middleware/errorHandler.js`: AppError → 3.4 형식, pg 23505의 `constraint`가 `users_email_key`면 409 `EMAIL_TAKEN`, `categories_user_id_name_key`면 409 `CATEGORY_NAME_TAKEN`, 잘못된 JSON 본문은 400 `VALIDATION_FAILED`, 나머지는 500 `INTERNAL_ERROR`(메시지·스택 비노출, 로그에만 스택)(설계 원칙 3.4, ERD 3.1).
  4. `src/middleware/requestLogger.js`: 요청당 JSON 한 줄(`method`, 쿼리 제외 `path`, `status`, `durationMs`). 본문·쿠키·헤더 미기록(설계 원칙 5.5).
  5. `src/lib/validate.js`: `isDate('YYYY-MM-DD', 실존 날짜)`, `isTime('HH:mm', 00:00~23:59)`, `isNow('YYYY-MM-DDTHH:mm')`, `isNonEmptyString(value, maxLength)`, 길이 상한 상수(PL-04).
  6. `test/unit/validate.test.js`.
- 산출물: 위 5개 소스 파일, `test/unit/validate.test.js`
- 완료 조건:
  - [x] validate 단위 테스트: `2026-02-30`, `2026-13-01`, `25:00`, `9시`, `09:00:00`, `2026-12-03 10:00`(T 없음)이 거부되고 `2028-02-29`, `00:00`, `23:59`, `2026-12-03T10:00`이 통과한다(NFR-09, BR-22, US-08 E4).
  - [x] errorHandler 단위 테스트: AppError, 23505(두 제약 이름 각각), 다른 23505, 일반 Error가 각각 정해진 상태코드·`code`로 변환되고 500 응답 본문에 스택·내부 메시지가 없다(설계 원칙 3.4, NFR-16).
  - [x] `pool.connect()` 호출이 `withTransaction` 안에만 있다(설계 원칙 2.1).
  - [x] DATE 컬럼 조회 결과가 문자열 `YYYY-MM-DD`로 반환된다(NFR-11, P-05).
- 선행 Task: BE-01
- 관련 ID: NFR-02, 06, 09, 11, 16, KPI-04, 설계 원칙 3.4, 5.3, 5.5

### BE-03 앱 조립·CORS·헬스 체크·서버·테스트 헬퍼

- 목적: 테스트가 import할 Express 앱과 실행 진입점, 통합 테스트 기반을 만든다.
- 수행 작업:
  1. `src/app.js`: `requestLogger`(파싱 실패·preflight도 기록하려고 맨 앞) → `cors({ origin: 목록(config.corsOrigin)에 있는 출처만 허용하는 함수, credentials: true, methods: GET·POST·PUT·PATCH·DELETE })`(`allowedHeaders`는 지정하지 않아 요청 헤더를 따름) → `express.json({ limit: '100kb' })` → `cookie-parser` → `/api` 라우터 → 404 → `errorHandler`(설계 원칙 5.2). 라우터는 모듈별 routes 파일을 이후 Task에서 연결한다.
  2. `GET /api/health`: `SELECT 1` 성공 200, 실패 503, 인증 없음(설계 원칙 5.6).
  3. `src/server.js`: `listen(PORT)`, 시작 시와 1시간마다 `DELETE FROM refresh_tokens WHERE expires_at < now()`(`setInterval(...).unref()`), SIGTERM/SIGINT 시 서버 close 후 `pool.end()`(설계 원칙 5.3, 5.6, NFR-18).
  4. `test/helpers.js`: 테이블 비우기(`TRUNCATE users RESTART IDENTITY CASCADE`), 가입+로그인 후 AccessToken(응답 JSON)·RefreshToken(쿠키) 반환(BE-05 이후 사용), 사용자 시나리오 1.4 세트 S를 SQL로 넣는 시드 함수, 시리즈·회차 직접 INSERT 함수(BE-07·BE-13 테스트용).
  5. `.env.example`에 테스트 DB용 `.env.test`(git 제외) 작성 방법을 주석으로 추가한다(PP-09).
  6. `test/integration/app.test.js`: CORS·헬스 체크.
- 산출물: `src/app.js`, `src/server.js`, `test/helpers.js`, `test/integration/app.test.js`
- 완료 조건:
  - [x] `GET /api/health`가 DB 정상 시 200을 반환한다.
  - [x] 허용 출처(`CORS_ORIGIN`)의 `OPTIONS` preflight 응답에 `Access-Control-Allow-Origin`=해당 출처와 `Access-Control-Allow-Credentials: true`가 있고, 허용 안 된 출처에는 CORS 헤더가 없다(설계 원칙 4.3 CORS, PP-04).
  - [x] 100kb를 넘는 JSON 본문은 3.4 형식 오류로 거부된다(설계 원칙 5.2).
  - [x] `npm run dev`로 서버가 뜨고 요청마다 JSON 로그 한 줄이 출력되며 쿼리 문자열·쿠키가 로그에 없다(NFR-16).
  - [ ] SIGINT 시 프로세스가 오류 없이 종료된다.
- 선행 Task: BE-02, DB-03
- 관련 ID: NFR-08, NFR-16, NFR-18, PP-04, PP-09, 설계 원칙 5.2, 5.6

### BE-04 토큰 모듈 tokens.js와 인증 미들웨어

- 목적: 토큰 발급·검증 규칙을 한 파일에 두고 보호 라우트 공통 인증을 만든다.
- 수행 작업:
  1. `src/modules/auth/tokens.js`: `signAccessToken(userId)`, `signRefreshToken(userId)`(서로 다른 키, 페이로드 `sub`·`exp`만, `expiresIn` = 각 TTL 초), `verifyAccessToken`, `verifyRefreshToken`, `hashToken`(SHA-256 소문자 hex), RT 쿠키 옵션(`httpOnly`, `secure: COOKIE_SECURE`, `sameSite: 'lax'`, `maxAge = REFRESH_TOKEN_TTL_SEC×1000`, `path: '/api/auth/token'`, Domain 미지정. AT는 쿠키로 설정하지 않음)(설계 원칙 5.1·5.2, PP-08, ERD-05).
  2. `src/modules/users/users.repository.js`: `findUserById(db, id)`(id만 반환).
  3. `src/middleware/auth.js` `requireAuth`: `Authorization: Bearer` 헤더의 AT 검증 → 사용자 존재 확인 → `req.userId`. 헤더 없음·형식 오류·무효·만료·사용자 없음은 모두 401 `UNAUTHORIZED`(NFR-07, BR-28).
  4. `test/unit/tokens.test.js`.
- 산출물: `tokens.js`, `users.repository.js`(일부), `middleware/auth.js`, `test/unit/tokens.test.js`
- 완료 조건:
  - [x] tokens 단위 테스트: AT를 RT 키로 검증하면 실패하고 그 반대도 실패한다. 디코드한 페이로드 키가 `sub`, `exp`, `iat` 외에 없다(NFR-08).
  - [x] `exp - iat`가 `ACCESS_TOKEN_TTL_SEC`·`REFRESH_TOKEN_TTL_SEC`와 같고, RT 쿠키 `maxAge`도 `REFRESH_TOKEN_TTL_SEC`에서 계산된다. 코드에 `3600`, `'1h'` 같은 상수가 없다(설계 원칙 5.1).
  - [x] `hashToken` 결과가 64자 소문자 hex다(ERD-05).
  - [x] 토큰 서명·검증 코드가 `tokens.js` 외에 없다(설계 원칙 2.1, P-08).
- 선행 Task: BE-03
- 관련 ID: FR-04, FR-21, NFR-07, NFR-08, NFR-18, PA-08, PP-08

### BE-05 회원가입·로그인 API

- 목적: `POST /api/auth/signup`, `POST /api/auth/login`을 구현한다.
- 수행 작업:
  1. `modules/auth/auth.validate.js`(또는 auth.routes 내 검증 호출): 이메일 형식·필수, 비밀번호 8자 이상, 이름 필수·길이(PA-07, PL-04).
  2. `auth.service.js` `signup`: 이메일 소문자 정규화(PA-06) → bcrypt 해시(`BCRYPT_COST`) → `withTransaction`으로 `users` INSERT + 기본 카테고리 `기본`(`is_default = true`) INSERT(BR-10, NFR-12). 응답 201(본문은 PL-02).
  3. `auth.service.js` `login`: 사용자 조회(해시 포함 인증 전용 쿼리) → bcrypt 비교 → 실패 시 같은 메시지의 401 → AT·RT 발급, `refresh_tokens`에 해시·`expires_at = now() + TTL초` INSERT, RT 쿠키만 설정, 200 + `{ accessToken, user: { id, name } }`(아키텍처 3.1, PL-02).
  4. `users.repository.js`(insertUser, findUserForLogin), `categories.repository.js`(insertCategory), `refreshTokens.repository.js`(insertRefreshToken).
  5. `auth.routes.js`에 두 경로 연결(인증 불필요).
  6. `test/integration/auth.test.js`.
- 산출물: auth 모듈 routes/service/validate/repository, users·categories repository 일부, 통합 테스트
- 완료 조건:
  - [x] US-01: 가입 201 후 DB에 사용자 1명과 `기본`(`is_default = true`) 카테고리 1개가 생기고, `password_hash`가 평문과 다르다(BR-03, BR-10).
  - [x] US-01 E1: 같은 이메일, `Student@Example.com` 재가입이 409 `EMAIL_TAKEN`이고 사용자·카테고리 수가 늘지 않는다(BR-02, PA-06).
  - [x] US-01 E2: 이메일·비밀번호·이름 누락, 비밀번호 `pass123`(7자)이 400 `VALIDATION_FAILED`와 해당 `fields` 키를 반환한다(NFR-09, PA-07).
  - [x] 기본 카테고리 INSERT가 실패하면 사용자도 생성되지 않는다(트랜잭션 확인, NFR-12).
  - [x] 로그인 200 응답 본문에 `accessToken`이 있고, `Set-Cookie`에는 RT(`Path=/api/auth/token`) 하나만 있으며 `HttpOnly`, `SameSite=Lax`, `Max-Age`가 `REFRESH_TOKEN_TTL_SEC`와 같다. AT 쿠키는 없다(NFR-08).
  - [x] `refresh_tokens`에 저장된 값이 RT 원문이 아니라 SHA-256 해시다(PP-08).
  - [x] US-02: 틀린 비밀번호와 없는 이메일 로그인이 같은 상태코드(401)·같은 메시지이고 쿠키가 없다(NFR-08).
  - [x] 가입·로그인 응답 본문에 비밀번호·해시·토큰 값이 없다(설계 원칙 4.3 응답 비노출).
- 선행 Task: BE-04
- 관련 ID: FR-01, FR-02, BR-02, 03, 10, PA-06, PA-07, NFR-05, 08, 12, US-01, US-02

### BE-06 토큰 갱신·로그아웃 API

- 목적: `POST /api/auth/token/refresh`, `DELETE /api/auth/token`과 보호 라우트 401 동작을 완성한다.
- 수행 작업:
  1. 갱신: RT 쿠키 서명·만료 검증 → `token_hash`로 DB 행 존재 확인 → 200 + `{ accessToken }`(새 AT만, 쿠키 설정 없음). RT는 재발급하지 않는다(PA-03, NFR-18).
  2. 로그아웃: AT 없이 동작. RT 쿠키가 있으면 해시 행 DELETE, RT 쿠키 삭제(설정 시와 같은 `path`), 항상 204(설계 원칙 5.2).
  3. `refreshTokens.repository.js`: `findRefreshToken(db, { userId, tokenHash })`, `deleteRefreshToken(db, { userId, tokenHash })`, `deleteExpiredRefreshTokens(db)`(BE-03 타이머에서 사용).
  4. `test/integration/token.test.js`, 만료 확인용 `test/integration/tokenExpiry.test.js`(파일 첫 줄에서 `ACCESS_TOKEN_TTL_SEC=2`, `REFRESH_TOKEN_TTL_SEC=5`로 지정 후 앱을 동적 import, 실제 대기)(설계 원칙 4.3).
  5. 보호 라우트 확인용으로 `GET /api/users/me`의 최소 구현(BE-07 범위의 users.routes에 `requireAuth` + id·name·email·createdAt 반환)을 이 Task에서 먼저 연결한다.
- 산출물: auth.routes·auth.service 갱신·로그아웃, refreshTokens.repository, `users.routes.js`(GET /me), 통합 테스트 2개
- 완료 조건:
  - [x] US-03: `Authorization` 헤더 없이 `GET /api/users/me`·`GET /api/schedules` 경로 호출이 401 `UNAUTHORIZED`다(FR-04, NFR-07). (schedules 경로는 BE-12 이전에는 `requireAuth`만 연결된 상태로 확인)
  - [x] US-18 E3: 변조한 AT로 보호 경로 호출 시 401이다.
  - [x] US-18 2단계: 짧은 TTL에서 AT 만료 후 보호 경로 401 → 갱신 200(응답 본문에 새 `accessToken`, RT `Set-Cookie` 없음) → 새 Bearer로 같은 요청 재시도 200이다(FR-21, PA-03).
  - [x] US-18 E1·E2: RT 만료 후 갱신 401, 변조 RT 갱신 401이다(BR-29).
  - [x] US-04: 로그아웃 204 후 RT 쿠키가 만료 처리되고 DB 행이 삭제되며, 로그아웃 전 RT로 갱신하면 401이다(NFR-18).
  - [x] RT 쿠키와 `Authorization` 헤더가 모두 없어도 로그아웃이 204다.
  - [x] 만료 행 정리 함수 실행 후 `expires_at < now()` 행이 0건이다(NFR-18, 설계 원칙 5.6).
- 선행 Task: BE-05
- 관련 ID: FR-03, FR-04, FR-21, BR-29, NFR-07, NFR-18, PA-03, PP-03, US-03, US-04, US-18

### BE-07 회원 탈퇴 API

- 목적: `DELETE /api/users/me`(본문 `password`)를 구현하고 CASCADE 삭제를 자동 테스트로 고정한다.
- 수행 작업:
  1. `users.service.js` `withdraw`: 해시 조회 → bcrypt 비교 → 불일치 400 `INVALID_PASSWORD`(PP-05) → `withTransaction`으로 `DELETE FROM users WHERE id = $1`(BR-28, NFR-12) → RT 쿠키 삭제, 204(PP-11).
  2. `users.repository.js`: `findPasswordHash`, `deleteUser`.
  3. `test/integration/withdraw.test.js`: 일정·시리즈는 helpers의 직접 INSERT로 준비(BE-11·BE-16 이전에도 실행 가능).
- 산출물: users.service/routes/repository 탈퇴 부분, 통합 테스트
- 완료 조건:
  - [x] US-16 E1: 틀린 비밀번호는 400 `INVALID_PASSWORD`이고(401 아님) 데이터·쿠키가 유지된다(PP-05, WA-07).
  - [x] US-16 3단계 / ERD-07: 탈퇴 204 후 해당 사용자의 users·categories·recurrence_series·schedules·refresh_tokens 행이 0건이고, 다른 사용자(U2) 데이터는 그대로다(BR-28, NFR-10, 설계 원칙 4.3 트랜잭션).
  - [x] US-16 4단계: 탈퇴 전 발급받은 AT로 보호 경로 호출 시 401, 그 RT로 갱신 시 401이다(NFR-07, NFR-18, PA-08).
  - [x] US-16 5·6단계: 탈퇴한 이메일 로그인은 401, 같은 이메일 재가입은 201이고 카테고리는 `기본` 1개다(BR-28, BR-10).
- 선행 Task: BE-05
- 관련 ID: FR-20, BR-03, BR-28, NFR-07, 10, 12, PP-05, PP-11, ERD-07, US-16

### BE-08 카테고리 조회·추가 API

- 목적: `GET /api/categories`, `POST /api/categories`를 구현한다.
- 수행 작업:
  1. `categories.repository.js`: `findCategoriesByUser(db, userId)`(`id`, `name`, `isDefault`), `findCategoryById(db, userId, id)`(BE-11에서 BR-18 확인용), `insertCategory`.
  2. `categories.service.js`·`categories.routes.js`(`requireAuth`). 이름은 앞뒤 공백 제거 후 빈 값 400, 길이 상한 400(SA-04, PL-04). 중복은 DB 23505 → 409 `CATEGORY_NAME_TAKEN`.
  3. 목록 정렬은 기본 카테고리 먼저, 그다음 `id` 오름차순(PL-05).
  4. `test/integration/categories.test.js`.
- 산출물: categories 모듈 3개 파일, 통합 테스트
- 완료 조건:
  - [x] US-06: 가입 직후 조회 결과가 `기본` 1개(`isDefault: true`)이고, `학교`·`업무` 추가(201) 후 3개다(FR-06, BR-10).
  - [x] US-06 E1·E2: `학교` 재추가, `기본` 추가가 409 `CATEGORY_NAME_TAKEN`이고 개수가 그대로다(BR-12).
  - [x] US-06 E3: 빈 이름·공백만 있는 이름이 400 `VALIDATION_FAILED`(`fields.name`)다(SA-04).
  - [x] US-17 확인: U1의 조회 결과에 U2 카테고리가 없다(BR-05, NFR-07).
  - [x] 모든 categories SQL에 `user_id = $n` 조건이 있다(INSERT 제외, 설계 원칙 3.5).
- 선행 Task: BE-05
- 관련 ID: FR-06, BR-05, 10, 12, SA-04, US-06, US-17

### BE-09 상태 판정 status.js

- 목적: 도메인 정의서 4장 상태 판정을 순수 함수 하나로 구현하고 필수 단위 테스트를 통과시킨다.
- 수행 작업:
  1. `src/modules/schedules/status.js`: `getStatus({ startDate, endDate, startTime, endTime, isCompleted }, now)` → `'DONE' | 'OVERDUE' | 'IN_PROGRESS' | 'NOT_STARTED'`(값 이름은 PL-02). 문자열 비교만 사용하고 `Date`·시스템 시계를 쓰지 않는다(P-05, P-06). 종일 종료 시점은 "종료일자 23:59까지 진행중"으로 비교한다(분 단위, 4장 경계).
  2. `test/unit/status.test.js`.
- 산출물: `status.js`, `test/unit/status.test.js`
- 완료 조건:
  - [x] 우선순위 4가지(완료 > 지연 > 진행중 > 시작 전)가 각각 테스트된다(도메인 정의서 4장, BR-14).
  - [x] 경계 3종: 종일 종료일 23:59 진행중·다음 날 00:00 지연, 시각 일정 시작 정각·종료 정각 진행중·다음 분 지연, 시작=종료 일정 그 1분만 진행중(US-08 4단계)이 통과한다.
  - [x] 사용자 시나리오 1.4 세트 S(S1~S7)가 now `2026-12-03T10:00`에서 표의 판정 상태와 일치한다.
  - [x] US-14 경계 표 5행이 모두 통과한다.
  - [x] `status.js`에 `new Date`, `Date.now`가 없다(P-06).
- 선행 Task: BE-01
- 관련 ID: FR-12, BR-14, BR-19, NFR-13, PP-01, US-14

### BE-10 일정 입력 검증 schedules.validate.js

- 목적: 일정 등록·수정 본문과 목록 조회 쿼리의 서버 검증을 순수 함수로 만든다.
- 수행 작업:
  1. `src/modules/schedules/schedules.validate.js`:
     - `validateScheduleBody(body, { allowRecurrence })`: `title` 필수·길이, `description` 선택·길이, `startDate`·`endDate` 필수·형식, `startTime`·`endTime` 둘 다 또는 둘 다 null(BR-22), `HH:mm` 형식, endAt ≥ startAt(BR-07), `categoryId` 선택·양의 정수, `recurrence`는 등록에서만 허용하며 `frequency ∈ {DAILY, WEEKLY, MONTHLY, YEARLY}`, `untilDate` 필수·형식·`untilDate ≥ startDate`(BR-23). 실패 시 `fields`(요청 키와 같은 이름, `recurrence.untilDate`는 PL-02)를 담은 400.
     - `validateListQuery(query)`: `now` 형식, `status` 허용값, `status`가 있는데 `now` 없음 400(PP-01), `from`·`to`는 둘 다 또는 둘 다 없음·`from ≤ to`, `categoryId` 정수.
  2. `test/unit/schedules.validate.test.js`.
- 산출물: `schedules.validate.js`, 단위 테스트
- 완료 조건:
  - [x] 설계 원칙 4.2 입력 검증 사례가 모두 통과한다: 필수값 누락(US-07 E1·E2), endAt < startAt(US-07 E3, US-08 E2·E3), 시각 하나만(US-08 E1), 형식 오류 `25:00`·`9시`(US-08 E4), 허용 외 주기 `HOURLY`(US-09 E4), 반복 종료일 누락·시작일보다 이름(US-09 E1·E2), now 형식 오류.
  - [x] 2026-12-03 10:00~10:00(startAt = endAt)과 과거 날짜는 통과한다(US-08 4단계, BR-08).
  - [x] `status` 필터가 있고 `now`가 없으면 거부한다(PP-01).
  - [x] 수정용 검증(`allowRecurrence: false`)에서 `recurrence` 키가 오면 거부한다(BR-26).
- 선행 Task: BE-02
- 관련 ID: FR-08, 09, 12, 17, 18, BR-06, 07, 08, 22, 23, 26, NFR-09, PP-07

### BE-11 일정 등록(단일)·단건 조회·수정 API

- 목적: 반복 없는 일정의 `POST /api/schedules`, `GET /api/schedules/:id`, `PUT /api/schedules/:id`를 구현한다.
- 수행 작업:
  1. `schedules.repository.js`: `insertSchedule`, `findScheduleById(db, userId, id)`(시리즈 LEFT JOIN으로 `seriesId`·`frequency`, `to_char(start_time, 'HH24:MI') AS "startTime"`, PP-13), `updateSchedule(db, userId, id, fields)`(`updated_at = now()`, ERD-04). `SELECT *` 금지.
  2. `schedules.service.js`: `categoryId` 없으면 기본 카테고리 조회해 사용(BR-09), 있으면 `findCategoryById(userId, id)`로 소유 확인 후 없으면 404(BR-18, PP-06). 0행 갱신·조회는 404.
  3. `schedules.routes.js`(`requireAuth`)에 세 경로 연결. 이 Task에서는 본문에 `recurrence`가 있으면 BE-16 전까지 400으로 거부한다.
  4. `test/integration/schedules.crud.test.js`.
- 산출물: schedules repository/service/routes 일부, 통합 테스트
- 완료 조건:
  - [x] US-07: 종일 일정 등록 201, 카테고리 미지정 시 기본 카테고리로 저장(BR-09), 과거 날짜 허용(BR-08).
  - [x] US-08: 시각 일정이 `startTime: "09:00"` 형식으로 저장·반환되고, 여러 날 걸친 시각 일정과 startAt = endAt 일정이 등록된다(BR-22, NFR-11).
  - [x] US-07 E1~E3, US-08 E1~E4 입력은 400이고 일정이 생성되지 않는다.
  - [x] US-10: 제목·카테고리·종일↔시각 전환 수정이 반영되고 `updatedAt`이 바뀐다. 같은 검증 오류 입력은 400이고 기존 값이 유지된다.
  - [x] US-17 1·2·5단계: U2 일정 조회·수정, 없는 ID 조회가 모두 같은 404 `NOT_FOUND`다(NFR-07).
  - [x] US-17 E1: U2 카테고리를 지정한 등록·수정이 404이고 일정이 생성·변경되지 않는다(BR-18, PP-06).
  - [x] DATE 값이 서버 시간대와 무관하게 요청한 문자열 그대로 반환된다(NFR-11, RK-03).
- 선행 Task: BE-08, BE-10
- 관련 ID: FR-08, FR-09, FR-17, BR-05~09, 18, 22, NFR-07, 09, 11, PP-06, PP-13, US-07, 08, 10, 17

### BE-12 일정 목록·기간 조회 API

- 목적: `GET /api/schedules?now=&from=&to=&categoryId=&status=`를 구현한다(목록과 캘린더 공용).
- 수행 작업:
  1. `schedules.repository.js` `findSchedules(db, userId, { from, to, categoryId })`: `user_id = $1 AND ($2::date IS NULL OR start_date <= $3) AND ...` 형태로 기간 겹침(`start_date <= to AND end_date >= from`)·카테고리를 DB에서 거른다. 시리즈 LEFT JOIN, 카테고리 이름 JOIN(목록 표시용, PL-02). 정렬은 PL-05.
  2. `schedules.service.js`: `now`가 있으면 행마다 `getStatus`로 `status`를 붙이고, `status` 필터를 JS에서 적용한다(PP-01). `now`가 없으면 `status`를 넣지 않는다.
  3. `test/integration/schedules.list.test.js`: helpers의 세트 S 시드 사용.
- 산출물: 목록 조회 repository/service/routes, 통합 테스트
- 완료 조건:
  - [x] US-14 기본 흐름 표 9단계가 기대 결과와 정확히 일치한다(BR-20, A-12).
  - [x] US-14 경계 표 5행이 API 응답 `status`로도 일치한다(BR-19, NFR-13).
  - [x] `status`만 있고 `now`가 없으면 400이다(PP-01).
  - [x] `from=2026-12-01&to=2026-12-01`이면 S1(12-01~05), S6(11-30~12-01)이 포함되고 S7은 제외된다(기간 겹침, NFR-03, US-15).
  - [x] 반복 회차 행에 `seriesId`, `frequency`가 있고 단일 일정은 둘 다 `null`이다(PP-13).
  - [x] US-17 확인: U2 일정이 어떤 필터 조합에도 나오지 않는다(BR-05).
  - [x] SQL에 상태 판정 조건이 없다(PP-01, P-08).
- 선행 Task: BE-09, BE-11
- 관련 ID: FR-12, FR-13, BR-05, 14, 19, 20, 21, NFR-03, NFR-13, PP-01, PP-13, US-14, US-15, US-17

### BE-13 일정 삭제(이 회차만) API

- 목적: `DELETE /api/schedules/:id`를 마지막 회차 시 시리즈 정리까지 포함해 구현한다.
- 수행 작업:
  1. `schedules.service.js` `deleteSchedule`: `withTransaction` → `DELETE FROM schedules WHERE id = $1 AND user_id = $2 RETURNING series_id` → 0행이면 404 → `series_id`가 있고 남은 회차가 0개면 `series.repository.deleteSeries`(BR-27, AD-03, NFR-12).
  2. `src/modules/recurrence/series.repository.js`: `countSchedulesInSeries`, `deleteSeries(db, userId, id)`(이 Task에서 먼저 생성).
  3. `test/integration/schedules.delete.test.js`: 시리즈·회차는 helpers 직접 INSERT로 준비.
- 산출물: 삭제 service/routes, series.repository 일부, 통합 테스트
- 완료 조건:
  - [x] US-12: 삭제 204 후 같은 ID 조회가 404다(BR-16).
  - [x] US-13 2단계: 회차 5개 중 하나 삭제 후 나머지 4개와 시리즈가 남는다.
  - [x] US-13 A1: 회차가 1개 남은 시리즈에서 그 회차를 삭제하면 시리즈 행도 삭제된다(BR-27, AD-03, 설계 원칙 4.3 트랜잭션).
  - [x] US-17 4단계: U2 일정 삭제가 404이고 U2 데이터가 그대로다(NFR-07).
- 선행 Task: BE-11
- 관련 ID: FR-10, FR-19, BR-16, BR-27, NFR-12, AD-03, US-12, US-13, US-17

### BE-14 완료 처리·해제 API

- 목적: `PATCH /api/schedules/:id/completion`(본문 `{ isCompleted: boolean }`)을 구현한다.
- 수행 작업:
  1. `schedules.repository.js` `updateCompletion(db, userId, id, isCompleted)`(`updated_at = now()`).
  2. routes·service 연결, `isCompleted`가 boolean이 아니면 400. 응답 200은 갱신된 일정(PL-02).
  3. `test/integration/schedules.completion.test.js`.
- 산출물: 완료 처리 경로, 통합 테스트
- 완료 조건:
  - [x] US-11 1·2단계: 지연 일정 완료 후 목록(now 2026-12-03T10:00)에서 `DONE`, 해제 후 `OVERDUE`다(BR-14, BR-15).
  - [x] US-11 3단계: 반복 회차 하나를 완료해도 같은 시리즈 다른 회차의 `isCompleted`는 그대로다(BR-26).
  - [x] US-11 4단계: 시작 전 일정도 완료·해제된다.
  - [x] US-17 3단계: U2 일정 완료 처리가 404다.
- 선행 Task: BE-11
- 관련 ID: FR-11, FR-19, BR-14, 15, 26, US-11, US-17

### BE-15 반복 회차 계산 occurrences.js

- 목적: 반복 회차 날짜 계산을 순수 함수 하나로 구현하고 필수 단위 테스트를 통과시킨다.
- 수행 작업:
  1. `src/modules/recurrence/occurrences.js`: `buildOccurrences({ startDate, endDate, frequency, untilDate })` → `[{ startDate, endDate }]`. 시작일 기준 n번째 회차를 원 시작일에서 계산(누적 이동 금지, 월말 밀림 방지)하고, 해당 일이 없는 달·해는 건너뛴다(BR-24). 기간 길이(종료일자 − 시작일자)를 유지한다(BR-23). 회차가 `MAX_OCCURRENCES = 366`을 넘으면 계산을 멈추고 초과를 알린다(BR-25). 날짜 계산은 UTC 기준 순수 날짜 연산 또는 date-fns로 하며 문자열 입출력만 쓴다(P-05).
  2. `test/unit/occurrences.test.js`.
- 산출물: `occurrences.js`, 단위 테스트
- 완료 조건:
  - [x] US-09 기본: 2026-12-03 주 반복, 종료일 12-31 → 12-03, 10, 17, 24, 31(모두 목요일, 종료일 당일 포함).
  - [x] US-09 A1: 2027-01-31 월 반복, 종료일 2027-06-30 → 01-31, 03-31, 05-31.
  - [x] US-09 A2: 2028-02-29 연 반복, 종료일 2032-12-31 → 2028-02-29, 2032-02-29.
  - [x] US-09 A3: 12-05~06 주 반복, 종료일 12-19 → 3회차, 각 기간 2일, 마지막 종료일 12-20.
  - [x] US-09 A4·E3: 일 반복 2026-12-03~2027-12-03은 366개 허용, ~2027-12-04는 367개로 거부된다(BR-25).
  - [x] 프론트에 회차 계산 코드가 없다(PP-02, P-08).
- 선행 Task: BE-01
- 관련 ID: FR-18, BR-23, 24, 25, PP-02, US-09

### BE-16 반복 일정 등록 API

- 목적: `POST /api/schedules`에 `recurrence: { frequency, untilDate }`를 받아 시리즈와 전체 회차를 한 트랜잭션으로 만든다.
- 수행 작업:
  1. `series.repository.js` `insertSeries`, `schedules.repository.js` `insertOccurrences(db, { userId, categoryId, seriesId, title, description, startTime, endTime, starts[], ends[] })`: `INSERT ... SELECT FROM unnest($n::date[], $m::date[])` 한 문장(NFR-06, 설계 원칙 3.5).
  2. `schedules.service.js`: 검증(BE-10) → 카테고리 소유 확인(BR-18) → `buildOccurrences` → 366 초과 시 400 `VALIDATION_FAILED`(`fields`에 반복 종료일) → `withTransaction`(시리즈 INSERT → 회차 일괄 INSERT)(NFR-12, 아키텍처 3.4). 201 응답 본문은 AD-04대로 프론트가 의존하지 않는다(PL-02).
  3. BE-11에서 넣은 "recurrence 거부" 분기를 제거한다.
  4. `test/integration/schedules.recurrence.test.js`.
- 산출물: 반복 등록 service/repository, 통합 테스트
- 완료 조건:
  - [x] US-09 기본: 시리즈 1개와 회차 5개가 생기고 모두 같은 `seriesId`, 같은 제목·카테고리·시각(09:00~10:30)이다(BR-23).
  - [x] US-09 A1~A4가 단위 테스트와 같은 회차 수로 DB에 저장된다.
  - [x] US-09 E1~E4(종료일 누락, 시작일보다 이름, 367개, `HOURLY`)는 400이고 `recurrence_series`·`schedules` 행이 하나도 생기지 않는다(설계 원칙 4.3 트랜잭션).
  - [x] 회차 INSERT가 회차 수와 무관하게 쿼리 1회다(NFR-12, 코드 리뷰로 확인).
  - [x] U2 카테고리를 지정한 반복 등록은 404이고 시리즈가 생기지 않는다(US-17 E1).
  - [x] US-10 A1·A2: 회차 하나의 시각·일자 수정(BE-11 PUT)이 그 회차에만 반영되고 시리즈 소속이 유지된다(BR-26, SA-05).
- 선행 Task: BE-11, BE-15
- 관련 ID: FR-18, FR-19, BR-18, 23, 24, 25, 26, NFR-06, NFR-12, AD-04, SA-05, US-09, US-10, US-17

### BE-17 시리즈 전체 삭제 API

- 목적: `DELETE /api/series/:id`를 구현한다.
- 수행 작업:
  1. `src/modules/recurrence/series.service.js`·`series.routes.js`(`requireAuth`): `withTransaction`으로 `DELETE FROM schedules WHERE series_id = $1 AND user_id = $2` → `DELETE FROM recurrence_series WHERE id = $1 AND user_id = $2`, 시리즈 0행이면 404(BR-27, AD-05, 아키텍처 3.5).
  2. `test/integration/series.test.js`.
- 산출물: recurrence 모듈 routes/service, 통합 테스트
- 완료 조건:
  - [x] US-13 3단계: 완료·수정된 회차를 포함해 남은 회차 전부와 시리즈가 삭제되고 204다(BR-27, NFR-12).
  - [x] US-17 4단계: U2 시리즈 삭제가 404이고 U2 회차·시리즈가 그대로다(NFR-07).
  - [x] 없는 시리즈 ID 삭제가 같은 404다.
- 선행 Task: BE-16
- 관련 ID: FR-19, BR-27, NFR-07, NFR-12, AD-05, US-13, US-17

### BE-18 (P1) 카테고리 이름 변경·삭제 API

- 목적: FR-07(UC-05 나머지 수용 기준)을 구현한다. P0 전체 완료 후 착수한다.
- 수행 작업:
  1. 경로(설계 원칙 3.3에 반영됨, PL-06): `PATCH /api/categories/:id`(본문 `name`), `DELETE /api/categories/:id`.
  2. 이름 변경: 기본 카테고리는 400 거부(BR-11), 중복 409, 0행 404.
  3. 삭제: 기본 카테고리 거부(BR-11) → `withTransaction`으로 소속 일정(회차 포함) `category_id`를 기본 카테고리로 UPDATE → 카테고리 DELETE(BR-13, NFR-12, ERD 4장).
  4. 통합 테스트 추가.
- 산출물: categories routes/service/repository 확장, 통합 테스트
- 완료 조건:
  - [x] 이름 변경 성공, 중복 이름 409, 기본 카테고리 이름 변경 거부(BR-11, BR-12).
  - [x] 삭제 후 소속 일정·반복 회차가 모두 기본 카테고리로 이동하고 일정 수가 줄지 않는다(BR-13).
  - [x] 기본 카테고리 삭제 거부, 타인 카테고리 변경·삭제 404(BR-05, BR-11).
- 선행 Task: BE-08, BE-11
- 관련 ID: FR-07, UC-05, BR-11, 12, 13, NFR-12, PL-06

## 6. 프론트엔드 Task 상세

### FE-01 프론트 골격·스토어·날짜 유틸

- 목적: 설계 원칙 6.3 구조의 Vite 앱과 공통 기반(스토어, 날짜 유틸, 스타일 구간)을 만든다.
- 수행 작업:
  1. `frontend/`에 Vite React 19 + TS 앱 생성. 의존성 `react-router`, `@tanstack/react-query`, `zustand`, `date-fns`, `@fullcalendar/*`(FE-12에서 사용), 개발 의존성 `vitest`, `@vitest/coverage-v8`, `jsdom`, `@testing-library/*`, `typescript-eslint`, `@eslint/js`, `globals`, `eslint-plugin-react-hooks`, `prettier`.
  2. `tsconfig.json` `strict: true`, ESLint flat config, `.prettierrc`(설계 원칙 4.5). `vite.config.ts`는 프록시 없음(PP-04). `.env.example`에 `VITE_API_BASE_URL=http://localhost:3000/api`.
  3. `src/main.tsx`(QueryClientProvider, RouterProvider), `src/router.tsx`(6.4 경로 8개를 빈 페이지 컴포넌트로 등록), `src/pages/*.tsx` 7개 빈 파일(`LoginPage`, `SignupPage`, `ScheduleListPage`, `ScheduleFormPage`, `CalendarPage`, `MyInfoPage`, `CategoryPage`).
  4. `src/stores/authStore.ts`(`accessToken: string | null`(메모리 전용, 웹 저장소 사용 금지), `user: {id, name} | null`, `isSessionChecked`, `setAccessToken`, `setUser`, `setSessionChecked`, `clear`), `src/stores/uiStore.ts`(목록 필터 `categoryId`·`status`, 캘린더 `view`·`date`)(설계 원칙 2.2).
  5. `src/lib/dates.ts`: `getLocalNow()` → `YYYY-MM-DDTHH:mm`, 기간 표시 포맷(`formatPeriod`: 종일 `(종일)`, 같은 날 시각 `HH:mm ~ HH:mm`, 와이어프레임 3.3). `dates.test.ts`.
  6. `src/styles/`: 전역 CSS, 구간 변수(≤767, 768~1023, ≥1024)(NFR-14).
- 산출물: `frontend/` 골격, stores 2개, `lib/dates.ts`·테스트
- 완료 조건:
  - [x] `npm run dev`로 앱이 뜨고 6.4의 모든 경로가 빈 페이지로 열린다.
  - [x] `npm run lint`, `tsc --noEmit`, `npm test`가 통과하고 `any`가 없다(설계 원칙 4.5).
  - [x] `dates.test.ts`: `getLocalNow`가 주입한 시각을 `YYYY-MM-DDTHH:mm`으로 만들고, `formatPeriod`가 와이어프레임 3.3의 종일·시각·여러 날 예시 3가지와 같은 문자열을 만든다(NFR-13, FR-17).
  - [x] 스토어에 일정·카테고리·내 정보 같은 서버 데이터 필드가 없다(설계 원칙 2.2).
- 선행 Task: 없음
- 관련 ID: NFR-13, NFR-14, PP-04, 설계 원칙 2.2, 4.5, 6.3

### FE-02 API 계층(types, client 401 갱신, 도메인 함수)

- 목적: 모든 서버 호출이 지나는 fetch 래퍼와 DTO 타입, 경로별 함수를 만든다. 설계 원칙 3.3 경로 정의에만 의존하며 백엔드 완료를 기다리지 않는다.
- 수행 작업:
  1. `src/api/types.ts`: 설계 원칙 3.3 16개 행(18개 메서드·경로)의 요청·응답 타입, 오류 형식(3.4), `ScheduleStatus`, `Frequency`. 필드 이름은 도메인 정의서 3장 camelCase(PP-14, PL-02).
  2. `src/api/client.ts`: `VITE_API_BASE_URL`(없으면 시작 시 throw) + 보호 API 요청에 `Authorization: Bearer <authStore.accessToken>` 첨부 + 모든 요청에 `credentials: 'include'`(RT 쿠키 설정·전송·삭제) + JSON 처리, 4xx·5xx를 `ApiError(status, code, message, fields)`로 변환. 401 처리: 로그인·갱신 요청 제외, 진행 중인 갱신 Promise 하나를 공유해 `POST /auth/token/refresh` 1회 → 성공 시 응답의 `accessToken`을 `authStore`에 저장하고 원래 요청 1회 재시도, 재시도도 401이거나 갱신 실패면 `authStore.clear()`·`queryClient.clear()`·`/login` 이동(설계 원칙 2.2, AD-02). `queryClient`는 `src/queryClient.ts`로 분리해 main과 client가 공유한다.
  3. `src/api/auth.ts`, `users.ts`, `categories.ts`, `schedules.ts`, `series.ts`: 경로당 함수 하나(예: `login`, `refreshToken`은 client 내부, `getSchedules(params)`, `createSchedule`, `deleteSeries`).
  4. `src/api/client.test.ts`(fetch 모의).
- 산출물: `api/` 7개 파일, `queryClient.ts`, `client.test.ts`
- 완료 조건:
  - [x] 설계 원칙 4.2 필수 사례가 통과한다: 401 → 갱신 1회 → 재시도 성공, 동시 401 3건에 갱신 요청 1회·3건 모두 재시도 성공, 갱신 실패 시 authStore 비움·캐시 삭제·`/login` 이동(NFR-18, US-18).
  - [x] 로그인 요청의 401과 갱신 요청의 401에는 갱신을 시도하지 않는다(PP-05).
  - [x] 재시도한 요청이 다시 401이면 재갱신하지 않고 로그인 화면으로 이동한다(AD-02).
  - [x] 3.4 오류 본문이 `ApiError`의 `code`·`fields`로 전달된다(WA-04).
  - [x] `import.meta.env`와 `fetch` 호출이 `client.ts` 밖에 없다(grep 확인, 설계 원칙 5.1).
  - [x] types.ts에 설계 원칙 3.3의 모든 경로가 대응되고(헬스 체크 제외 가능) `any`가 없다.
- 선행 Task: FE-01
- 관련 ID: FR-21, NFR-04, NFR-18, AD-02, PP-14, WA-10, US-18

### FE-03 라우트 보호·공통 레이아웃·로그아웃

- 목적: 미인증 차단, 공통 내비게이션, 로그아웃, 공통 UI 컴포넌트를 만든다.
- 수행 작업:
  1. `features/users/hooks.ts` `useMe`(`['me']`, `GET /api/users/me`). `router.tsx`에 `RequireAuth`(로딩 중 대기, 401이면 `/login`. 앱 시작 시 메모리 AT가 없으므로 `useMe` 전에 갱신 요청으로 AT를 복원하고, 갱신이 401이면 `/login`)와 `GuestOnly`(로그인 상태면 `/`) 래퍼(설계 원칙 2.2, WA-10).
  2. `components/AppLayout.tsx`: 데스크톱 상단 내비게이션(목록·캘린더·카테고리·내 정보, 현재 항목 강조, 로그아웃), 모바일 하단 탭 + 상단 로그아웃(와이어프레임 2장, WA-08).
  3. `features/auth/hooks.ts` `useLogout`: `DELETE /api/auth/token` → `authStore.clear()` → `queryClient.clear()` → `/login`.
  4. `components/ConfirmDialog.tsx`(중앙 모달, 처리 중 버튼 비활성, 와이어프레임 4장), `components/FieldError.tsx`.
- 산출물: `router.tsx` 보호 래퍼, `AppLayout`, `ConfirmDialog`, `FieldError`, auth·users hooks 일부
- 완료 조건:
  - [x] US-03 1·3단계: 미인증 상태에서 `/`, `/calendar`, `/me`, `/categories` 직접 접근 시 `/login`으로 이동하고 `/login`, `/signup`은 열린다(FR-04).
  - [x] 로그인 상태에서 `/login`, `/signup` 접근 시 `/`로 이동한다(WA-10).
  - [x] US-04 1·2단계(연동 BE-06): 로그아웃 후 `/login`이 표시되고, 뒤로 가기로 보호 화면 데이터가 보이지 않는다(FR-03).
  - [x] 1024px·768px·360px에서 내비게이션이 와이어프레임 2.1·2.2 배치로 보인다(NFR-14).
- 선행 Task: FE-02 (연동 확인: BE-06)
- 관련 ID: FR-03, FR-04, BR-01, WA-08, WA-10, US-03, US-04

### FE-04 SC-01 로그인·SC-02 회원가입

- 목적: 방문자 화면 두 개를 만든다.
- 수행 작업:
  1. `features/auth/LoginForm.tsx`, `SignupForm.tsx`, hooks `useLogin`(성공 시 응답의 `accessToken`·`user`를 `authStore`에 저장 → `/`), `useSignup`(성공 시 `/login`, SA-01).
  2. `pages/LoginPage.tsx`, `pages/SignupPage.tsx`(와이어프레임 3.1·3.2). 클라이언트 보조 검증(필수, 비밀번호 8자), 서버 `fields`·`EMAIL_TAKEN`을 해당 필드 아래 표시(WA-04), 로딩 중 버튼 비활성.
- 산출물: auth feature 컴포넌트·hooks, 페이지 2개
- 완료 조건:
  - [x] US-01(연동 BE-05): 가입 → `/login` 이동 → 로그인 → SC-03 표시가 된다.
  - [x] US-01 E1: 중복 이메일 오류가 이메일 입력란 아래에 표시되고 입력값이 유지된다(BR-02).
  - [x] US-01 E2: 필수 누락·7자 비밀번호 오류가 필드 아래에 표시된다(PA-07).
  - [x] US-02: 틀린 비밀번호·없는 이메일에서 같은 실패 문구가 표시되고 로그인 화면에 머문다(NFR-08).
- 선행 Task: FE-03 (연동 확인: BE-05)
- 관련 ID: FR-01, FR-02, SA-01, WA-04, US-01, US-02

### FE-05 SC-06 회원 탈퇴 영역

- 목적: PRD M1 범위인 SC-06의 탈퇴 영역(비밀번호 재입력 → 최종 확인)을 만든다.
- 수행 작업:
  1. `pages/MyInfoPage.tsx`에 `features/users/WithdrawSection.tsx` 배치(내 정보 조회·수정은 FE-13).
  2. [회원 탈퇴] → 비밀번호 입력란 펼침 → [탈퇴 진행] → `ConfirmDialog`(와이어프레임 4.3) → [탈퇴] 시 `useWithdraw`(`DELETE /api/users/me`, 본문 `password`).
  3. 성공: `authStore.clear()`, `queryClient.clear()`, `/login`. `INVALID_PASSWORD`: 대화상자 닫고 SC-06 탈퇴 영역에 오류(WA-07).
- 산출물: `WithdrawSection.tsx`, `useWithdraw`, MyInfoPage 일부
- 완료 조건:
  - [x] US-16 1~3단계(연동 BE-07): 비밀번호 입력 → 최종 확인 → 탈퇴 → `/login` 표시.
  - [x] US-16 E1: 틀린 비밀번호면 대화상자가 닫히고 오류가 표시되며 로그인 상태가 유지된다(WA-07, PP-05).
  - [x] US-16 E2: 최종 확인 취소 시 요청이 나가지 않는다.
  - [x] US-16 4단계: 다른 브라우저 세션이 다음 요청에서 `/login`으로 이동한다(FE-02 갱신 실패 경로).
- 선행 Task: FE-03 (연동 확인: BE-07)
- 관련 ID: FR-20, BR-28, WA-07, PP-11, US-16

### FE-06 SC-07 카테고리 조회·추가

- 목적: 카테고리 관리 화면의 P0 부분을 만든다.
- 수행 작업:
  1. `features/categories/hooks.ts`: `useCategories`(`['categories']`), `useCreateCategory`(성공 시 `['categories']`만 무효화, 설계 원칙 2.2).
  2. `CategoryList.tsx`(기본 카테고리에 "(기본 카테고리)" 표시), `CategoryAddForm.tsx`(빈 이름·`CATEGORY_NAME_TAKEN` 오류 표시), `pages/CategoryPage.tsx`. P1 버튼은 만들지 않는다(P-03).
- 산출물: categories feature, CategoryPage
- 완료 조건:
  - [x] US-01 4단계·US-06(연동 BE-08): 가입 직후 `기본` 1개, `학교`·`업무` 추가 후 3개가 표시된다.
  - [x] US-06 E1~E3: 중복·`기본`·빈 이름 오류가 입력란 아래에 표시되고 목록이 그대로다(BR-12, SA-04).
  - [x] 추가 후 `['categories']` 외 쿼리가 무효화되지 않는다(NFR-04).
- 선행 Task: FE-03 (연동 확인: BE-08)
- 관련 ID: FR-06, BR-10, BR-12, NFR-04, SA-04, US-06

### FE-07 SC-04 일정 등록/편집(단일·시각)

- 목적: 반복을 제외한 일정 등록·편집 화면을 만든다.
- 수행 작업:
  1. `features/schedules/hooks.ts`: `useSchedule(id)`(`['schedules', 'detail', id]`), `useCreateSchedule`, `useUpdateSchedule`(성공 시 `['schedules']` 무효화).
  2. `features/schedules/ScheduleForm.tsx`: 제목·설명·카테고리 선택(미선택=기본, `useCategories`)·종일 토글(등록 기본 켜짐, 끄면 시각 입력 표시, 다시 켜면 시각 비움)·시작/종료 날짜(`<input type="date">`)·시각(`<input type="time">`). 초기값은 WA-03. 클라이언트 보조 검증 + 서버 `fields` 필드별 표시(WA-04).
  3. `pages/ScheduleFormPage.tsx`: `/schedules/new`, `/schedules/:id/edit`. 저장·취소 후 진입 화면으로 복귀(라우터 state의 `from`, 없으면 `/`)(WA-02). 404면 "일정을 찾을 수 없습니다"와 [목록으로] 링크 표시(자동 이동 없음).
- 산출물: ScheduleForm, ScheduleFormPage, schedules hooks 일부
- 완료 조건:
  - [x] US-07 1~4단계(연동 BE-11): 종일 일정 3건이 등록되고 카테고리 미선택 일정이 `기본`으로 저장된다(BR-09).
  - [x] US-08 1~4단계: 종일 해제 시 시각 입력란이 보이고 시각 일정이 등록된다(FR-17).
  - [x] US-07 E1~E3, US-08 E1~E3: 오류가 해당 필드 아래에 표시되고 저장되지 않는다(WA-04).
  - [x] US-10 1~3단계: 편집 모드에 기존 값이 채워지고, 시각↔종일 전환 저장이 반영된다(BR-22).
  - [x] 단일 일정 편집에 반복 영역이 없다(WA-05). 반복 입력은 FE-10에서 추가한다.
  - [x] 저장·취소 후 진입 화면으로 돌아간다(WA-02).
- 선행 Task: FE-06 (연동 확인: BE-11)
- 관련 ID: FR-08, FR-09, FR-17, BR-06~09, 22, WA-02~05, US-07, US-08, US-10

### FE-08 SC-03 목록 기본 표시·단일 삭제

- 목적: 일정 목록(홈)의 표시와 단일 일정 삭제를 만든다.
- 수행 작업:
  1. `features/schedules/hooks.ts`: `useSchedules(filters)`(쿼리 키 `['schedules', 'list', filters]`, queryFn 실행 시점에 `getLocalNow()`를 `now`로 전달, now는 키에 넣지 않음), `useDeleteSchedule`(성공 시 `['schedules']` 무효화).
  2. `ScheduleItem.tsx`: 완료 체크박스 자리(동작은 FE-09), 제목(편집 링크), 상태 배지, 카테고리 이름, 기간(`formatPeriod`), 반복 회차면 `[반복:주기]`(WA-05), [삭제].
  3. `DeleteDialogs.tsx`의 단일 삭제 확인(와이어프레임 4.1, `ConfirmDialog` 사용). SC-04 편집 화면의 [삭제] 버튼도 같은 대화상자를 쓰고 삭제 후 진입 화면으로 복귀한다.
  4. `pages/ScheduleListPage.tsx`: [+ 일정 등록], 로딩·빈 목록 상태(와이어프레임 3.3), 데스크톱 행/모바일 3줄 카드.
- 산출물: ScheduleItem, DeleteDialogs(단일), ScheduleListPage, hooks 일부
- 완료 조건:
  - [x] US-07·US-08(연동 BE-12): 등록한 일정이 SC-03에 기간·카테고리·상태 배지와 함께 표시되고 상태는 응답 `status`를 그대로 쓴다(P-08, PP-01).
  - [x] 일정 0건이면 "등록된 일정이 없습니다"와 [+ 일정 등록]이 보인다(US-01 3단계).
  - [x] US-12(연동 BE-13): SC-03·SC-04 [삭제] → 확인 → 목록에서 사라짐, 취소 시 유지(BR-16, US-12 A1).
  - [x] 목록 요청에 `now`가 `YYYY-MM-DDTHH:mm` 형식으로 포함되고 쿼리 키에는 없다(NFR-13, 설계 원칙 2.2).
  - [x] 프론트 코드에 상태 판정 로직이 없다(P-08).
- 선행 Task: FE-07 (연동 확인: BE-12, BE-13)
- 관련 ID: FR-10, FR-12, FR-17, BR-16, NFR-13, WA-05, US-01, US-07, US-08, US-12

### FE-09 SC-03 완료 체크

- 목적: 목록에서 완료 처리·해제를 할 수 있게 한다.
- 수행 작업:
  1. `useToggleCompletion`(`PATCH /api/schedules/:id/completion`, 성공 시 `['schedules']` 무효화로 목록 재조회, WA-11).
  2. `ScheduleItem` 체크박스 연결, 요청 중 비활성.
- 산출물: hook 1개, ScheduleItem 수정
- 완료 조건:
  - [x] US-11 1~4단계(연동 BE-14): 체크·해제 후 배지가 `완료` ↔ 재판정 상태로 바뀌고, 반복 회차는 그 행만 바뀐다(BR-15, BR-26).
  - [x] 상태 필터가 걸린 상태에서 체크하면 재조회 결과에 맞게 행이 사라지거나 남는다(WA-11).
- 선행 Task: FE-08 (연동 확인: BE-14)
- 관련 ID: FR-11, FR-19, BR-14, 15, 26, WA-11, US-11

### FE-10 반복 일정 UI(등록 입력·회차 안내·삭제 범위)

- 목적: SC-04 반복 입력, 회차 편집 안내, 반복 회차 삭제 범위 대화상자를 만든다.
- 수행 작업:
  1. `ScheduleForm`: 등록 모드에서만 반복 주기 선택(반복 안 함/일/주/월/년)과 반복 종료일 표시, 반복 선택 시 종료일 필수(보조 검증). 요청에 `recurrence: { frequency, untilDate }`. 366 초과 등 서버 `fields` 오류 표시(와이어프레임 3.4).
  2. 편집 모드에서 `seriesId`가 있으면 회차 안내문 표시, 반복 입력란 숨김(WA-05).
  3. `DeleteDialogs.tsx`에 반복 회차 삭제 범위 대화상자(와이어프레임 4.2, 기본 선택 "이 회차만", WA-06): "이 회차만" → `DELETE /api/schedules/:id`, "시리즈 전체" → `DELETE /api/series/:seriesId`(`useDeleteSeries`, 성공 시 `['schedules']` 무효화). SC-03·SC-04 [삭제]가 `seriesId` 유무로 4.1/4.2를 고른다.
- 산출물: ScheduleForm 확장, DeleteDialogs 확장, `useDeleteSeries`
- 완료 조건:
  - [x] US-09 기본·A1~A4(연동 BE-16): 등록 후 SC-03에 회차가 각각 `[반복:주기]`와 함께 표시된다.
  - [x] US-09 E1·E2·E3: 반복 종료일 누락·이른 날짜·367개 오류가 반복 종료일 아래에 표시되고 저장되지 않는다.
  - [x] US-10 A1: 회차 편집에 안내문이 있고 반복 입력란이 없으며, 저장 시 그 회차만 바뀐다(BR-26).
  - [x] US-13 1~3단계·A1·A2(연동 BE-13, BE-17): "이 회차만"/"시리즈 전체" 삭제와 취소가 시나리오대로 동작하고 기본 선택이 "이 회차만"이다(BR-27, WA-06).
  - [x] 프론트에 회차 날짜 계산 코드가 없다(PP-02).
- 선행 Task: FE-07, FE-08 (연동 확인: BE-16, BE-17)
- 관련 ID: FR-18, FR-19, BR-23, 25, 26, 27, WA-05, WA-06, PP-02, US-09, US-10, US-13

### FE-11 SC-03 카테고리·상태 필터

- 목적: 목록 필터와 필터 결과 0건 상태를 만든다.
- 수행 작업:
  1. `features/schedules/ScheduleFilters.tsx`: 카테고리(전체 + 사용자 카테고리), 상태(전체/시작 전/진행중/완료/지연), [필터 초기화]. 값은 `uiStore`에 둔다(설계 원칙 2.2).
  2. `useSchedules`에 `categoryId`·`status` 전달(쿼리 키 포함). 필터 결과 0건이면 "조건에 맞는 일정이 없습니다"와 [필터 초기화](와이어프레임 3.3).
- 산출물: ScheduleFilters, ScheduleListPage 수정
- 완료 조건:
  - [x] US-14 기본 흐름 표 9단계(연동 BE-12, 세트 S 데이터)가 화면 결과와 일치한다(BR-20).
  - [x] US-14 9단계: 0건 안내와 [필터 초기화]가 보이고 초기화 시 전체 목록으로 돌아간다.
  - [x] 다른 화면에 다녀와도 필터 값이 유지된다(uiStore).
  - [x] 360px에서 필터가 두 칸 배치로 가로 스크롤 없이 보인다(와이어프레임 3.3 모바일, NFR-14).
- 선행 Task: FE-08 (연동 확인: BE-12)
- 관련 ID: FR-12, BR-20, NFR-13, US-14

### FE-12 SC-05 캘린더 월/주/일

- 목적: FullCalendar로 월/주/일 캘린더를 만든다.
- 수행 작업:
  1. `features/calendar/hooks.ts` `useCalendarSchedules(from, to)`(키 `['schedules', 'range', from, to]`, `now`·`status` 없이 기간만 요청, NFR-03, BR-21).
  2. `features/calendar/ScheduleCalendar.tsx`: `dayGridMonth`·`timeGridWeek`·`timeGridDay`, 헤더 [<][오늘][>]와 월/주/일 전환, `datesSet`에서 화면 기간을 받아 `to`는 FullCalendar의 배타적 끝 −1일로 변환. 일정 매핑: 종일 일정은 `allDay: true`, `end = endDate + 1일`(배타적 끝), 시각 일정은 `start = startDate + 'T' + startTime`, `end = endDate + 'T' + endTime`(문자열 조합, `Date` 변환 없음, P-05). 제목만 표시·상태 배지 없음(WA-09), 클릭 동작 없음(WA-01). 주 시작 요일은 상수 하나(PL-07). 뷰·기준일은 `uiStore`.
  3. `pages/CalendarPage.tsx`: [+ 일정 등록](라우터 state `from: '/calendar'`, WA-02), 로딩 표시. 모바일에서 제목 말줄임(WA-08).
- 산출물: calendar feature, CalendarPage
- 완료 조건:
  - [x] US-15 1단계(연동 BE-12, 세트 S): 2026년 12월 월 뷰에서 S1이 12-01~12-05 모든 칸, S7이 12-07·08 칸, 완료된 S6도 표시된다(BR-17, BR-21).
  - [x] US-15 2단계: 목록 상태 필터와 무관하게 S1~S7이 모두 보인다(BR-21).
  - [x] US-15 3~6단계: 주 뷰 종일 영역·시간축 배치, S7의 날짜를 넘는 표시, 일 뷰 이동 결과가 시나리오와 같다(BR-17).
  - [x] 이전·다음 이동 시 화면 기간의 `from`·`to`로만 요청한다(네트워크 탭 확인, NFR-03).
  - [x] [+ 일정 등록] 후 저장하면 캘린더로 돌아오고 새 일정이 보인다(WA-02).
  - [x] US-15 사후 조건 / US-17: U2 일정이 어떤 뷰에도 없다(BR-05).
- 선행 Task: FE-03, FE-07 (연동 확인: BE-12)
- 관련 ID: FR-13, BR-05, 17, 21, NFR-03, WA-01, WA-02, WA-08, WA-09, SA-06, US-15

### FE-13 SC-06 내 정보 조회·이름·비밀번호 수정

- 목적: SC-06을 완성한다(PRD M4).
- 수행 작업:
  1. `features/users/MyInfoForm.tsx`: 이메일·가입일 읽기 전용, 이름 수정 `useUpdateMe`(`PATCH /api/users/me`, 성공 시 `['me']` 무효화와 `authStore` 이름 갱신, 완료 메시지).
  2. `features/users/PasswordForm.tsx`: 현재·새 비밀번호, `useChangePassword`(`PUT /api/users/me/password`), `INVALID_PASSWORD`는 현재 비밀번호 아래, 8자 미만은 새 비밀번호 아래 표시.
  3. `pages/MyInfoPage.tsx`에 FE-05 탈퇴 영역과 함께 배치(와이어프레임 3.6).
  4. 백엔드에 `PATCH /api/users/me`(이름만 반영, PL-08)와 `PUT /api/users/me/password`가 없으면 BE-07 users 모듈에 추가하고 통합 테스트를 함께 작성한다(아래 완료 조건 앞 3개).
- 산출물: MyInfoForm, PasswordForm, users hooks, (필요 시) users 경로 2개와 통합 테스트
- 완료 조건:
  - [x] [API] US-05 1단계: `GET /api/users/me` 응답에 `email`, `name`, `createdAt`이 있고 비밀번호·해시가 없다(BR-04, NFR-05).
  - [x] [API] US-05 3단계·E1·E2: 비밀번호 변경 204, 현재 비밀번호 불일치 400 `INVALID_PASSWORD`(401 아님, PP-05), 새 비밀번호 7자 400.
  - [x] [API] US-05 E3: 본문에 `email`을 넣어 `PATCH`해도 이메일이 바뀌지 않는다(SA-03, PL-08).
  - [x] US-05 1~4단계(화면): 조회·이름 변경 반영, 비밀번호 변경 후 새 비밀번호로만 로그인된다.
  - [x] US-05 E1·E2 오류가 해당 입력란 아래에 표시된다.
- 선행 Task: FE-05 (연동 확인: BE-07)
- 관련 ID: FR-05, BR-04, NFR-05, PP-05, SA-03, PA-07, US-05

### FE-14 반응형 점검·보정

- 목적: P0 전 화면이 NFR-14 폭 범위에서 쓸 수 있는지 확인하고 보정한다.
- 수행 작업:
  1. 브라우저 개발자 도구로 360, 768, 1024, 1920px에서 SC-01~07과 대화상자 4.1~4.3을 확인한다.
  2. 가로 스크롤·잘림이 있는 화면의 CSS를 `styles/` 구간 변수로 보정한다. 레이아웃 규칙은 와이어프레임 모바일 도식을 따른다.
  3. NFR-15 대상 브라우저 중 Chrome과 Firefox(또는 Safari)에서 P0 흐름을 한 번 확인한다.
- 산출물: `styles/` 보정
- 완료 조건:
  - [x] 360px에서 SC-01~07과 대화상자 3종에 가로 스크롤이 없고 모든 P0 버튼을 누를 수 있다(NFR-14).
  - [x] 768px·1024px 경계에서 내비게이션이 와이어프레임 2.1·2.2 규칙대로 바뀐다.
  - [x] SC-05 모바일 월·주 뷰는 제목 말줄임, 일 뷰는 한 열로 표시된다(WA-08).
  - [ ] 두 종류 이상 브라우저에서 로그인~일정 등록~목록~캘린더 흐름이 동작한다(NFR-15).
- 선행 Task: FE-09, FE-10, FE-11, FE-12, FE-13
- 관련 ID: NFR-14, NFR-15, WA-08

### FE-15 (P1) SC-07 카테고리 이름 변경·삭제

- 목적: FR-07 화면 요소를 추가한다.
- 수행 작업: `CategoryList`에 [이름 변경](인라인 입력)·[삭제](ConfirmDialog) 추가, 기본 카테고리에는 표시하지 않음. 삭제 성공 시 `['categories']`와 `['schedules']` 무효화(일정 카테고리 이동 반영).
- 산출물: CategoryList 확장, hooks 2개(api 함수는 기존 `renameCategory`·`deleteCategory` 사용)
- 완료 조건:
  - [ ] 이름 변경·중복 오류·삭제 후 목록 반영이 된다(BR-12).
  - [ ] 기본 카테고리에 두 버튼이 없다(BR-11).
  - [ ] 삭제한 카테고리의 일정이 SC-03에서 `기본`으로 표시된다(BR-13).
- 선행 Task: FE-06, BE-18
- 관련 ID: FR-07, BR-11, 12, 13

### FE-16 (P1) 캘린더 클릭으로 편집·등록 이동

- 목적: FR-14를 구현한다.
- 수행 작업: `ScheduleCalendar`의 `eventClick` → `/schedules/:id/edit`(state `from: '/calendar'`), `dateClick`(빈 날짜) → `/schedules/new`에 시작·종료일을 그 날짜로 채움. 이 경로에서만 WA-03의 "날짜 비움" 초기값 예외를 적용한다(FR-14 문구).
- 산출물: ScheduleCalendar·ScheduleForm 수정
- 완료 조건:
  - [ ] 캘린더 일정 클릭 시 해당 일정 편집 화면이 열리고 저장 후 캘린더로 돌아온다.
  - [ ] 빈 날짜 클릭 시 등록 화면의 시작·종료일이 그 날짜로 채워진다.
  - [ ] [+ 일정 등록] 경로의 초기값은 여전히 비어 있다(WA-03).
- 선행 Task: FE-12
- 관련 ID: FR-14, WA-01, WA-02, WA-03

### FE-17 (P1) 캘린더 카테고리별 색상

- 목적: FR-15를 구현한다. **OI-04 확정 전에는 착수하지 않는다.**
- 수행 작업: OI-04가 "자동 구분 색상"으로 확정되면 `categoryId`로 고정 팔레트에서 색을 골라 FullCalendar 이벤트 `backgroundColor`에 넣는다(DB 변경 없음, PL-09). 사용자 지정 색상으로 확정되면 이 Task 대신 DB(002 마이그레이션)·BE·FE Task를 새로 계획한다.
- 산출물: `ScheduleCalendar` 이벤트 색상 매핑
- 완료 조건:
  - [ ] 같은 카테고리 일정은 같은 색, 다른 카테고리는 다른 색으로 월/주/일 뷰에 표시된다.
  - [ ] OI-04 확정 내용과 근거 ID가 커밋 메시지에 있다.
- 선행 Task: FE-12
- 관련 ID: FR-15, OI-04, PL-09

### FE-18 (P1) 목록 정렬 기준 선택

- 목적: FR-16을 구현한다. **OI-03 확정 전에는 착수하지 않는다.**
- 수행 작업: OI-03에서 정한 정렬 기준들을 SC-03 정렬 선택(와이어프레임 3.3 "정렬 (P1)")으로 제공한다. PA-05(페이지네이션 없음)에 따라 응답 목록을 클라이언트에서 정렬하고 선택값은 `uiStore`에 둔다(PL-05).
- 산출물: 정렬 선택 컴포넌트, uiStore 필드
- 완료 조건:
  - [ ] 각 정렬 기준 선택 시 목록 순서가 기준대로 바뀐다.
  - [ ] 정렬과 필터를 함께 써도 필터 결과(US-14)가 바뀌지 않는다.
- 선행 Task: FE-11
- 관련 ID: FR-16, OI-03, PA-05, PL-05

### FE-19 (P1) 다크 모드 선택

- 목적: FR-22를 구현한다.
- 수행 작업: `styles/global.css`에 `:root[data-theme='dark']` 토큰 재정의(스타일 가이드 2.3), `lib/theme.ts`(`getInitialTheme`: localStorage 저장값 → 없으면 `prefers-color-scheme`, `applyTheme`: `<html data-theme>` 적용·저장), `main.tsx`에서 첫 렌더 전에 적용, `components/ThemeToggle.tsx`를 `AppLayout` 상단 바에 배치(와이어프레임 2.1·2.2).
- 산출물: `lib/theme.ts`, `components/ThemeToggle.tsx`, `ThemeToggle.test.tsx`, 전역 CSS
- 완료 조건:
  - [x] [다크 모드]를 누를 때마다 테마가 바뀌고 `aria-pressed`가 함께 바뀐다.
  - [x] 선택이 새로고침 후에도 유지되고, 저장값이 없으면 OS 설정을 따른다.
  - [x] 다크 모드에서 SC-03·SC-05와 대화상자의 배경·글자·상태 배지가 다크 토큰으로 표시되고, 라이트 모드 표시는 바뀌지 않는다.
  - [x] 저장소 접근이 막혀도 오류 없이 화면에 적용된다.
- 선행 Task: FE-03, FE-14
- 관련 ID: FR-22

## 7. 마일스톤 배치

PRD 8장 마일스톤에 맞춘다. 같은 마일스톤 안에서는 DB·BE와 FE를 번갈아 진행할 수 있다(FE는 FE-02 이후 백엔드와 독립).

| 시점       | 마일스톤 | DB / BE                                   | FE                         | 완료 기준(PRD 8장 대응)                                                                                                     |
| ---------- | -------- | ----------------------------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Day 1 오전 | M1       | DB-01, DB-02, DB-03, BE-01~BE-07          | FE-01~FE-05                | 가입·로그인·로그아웃·탈퇴 동작, AT 만료 후 자동 갱신, 미인증·만료·탈퇴 401. US-01~04, 16, 18 확인                            |
| Day 1 오후 | M2       | BE-08~BE-13                               | FE-06, FE-07, FE-08        | US-06, 07, 08, 10(단일), 12 확인, US-17 1·2·4(일정)·5·E1 확인                                                                 |
| Day 2 오전 | M3       | BE-14~BE-17                               | FE-09, FE-10, FE-11        | US-09, 10(회차), 11, 13, 14 확인(4장 경계·BR-24 포함), US-17 3·4(시리즈) 확인                                                 |
| Day 2 오후 | M4       | -                                         | FE-12, FE-13, FE-14        | US-05, 15 확인, NFR-14 확인, 전체 P0 완료(KPI-05). PRD M4의 부하 테스트는 이 계획 범위 밖                                    |
| M4 이후    | P1       | BE-18                                     | FE-15, FE-16, FE-17, FE-18 | M3가 지연되면 착수하지 않는다(PRD 8장). FE-17은 OI-04, FE-18은 OI-03 확정이 착수 조건                                         |

- PRD 8장과 다른 배치: 목록 조회 API(BE-12)와 SC-03 기본 표시(FE-08)를 M3가 아닌 M2에 둔다. M2 시나리오 US-07·08이 등록 결과를 SC-03의 상태 배지로 확인하기 때문이다. 필터 UI(FE-11)와 US-14 확인은 PRD대로 M3다.
- BE-09(status.js)와 BE-15(occurrences.js)는 BE-01만 있으면 되는 순수 함수라, 앞선 Task가 막혀 대기할 때 먼저 당겨 할 수 있다.

**크리티컬 패스**(P0, 구현 선행 기준):

```
BE-01 → DB-02(DB-01) → DB-03 → BE-03(BE-02) → BE-04 → BE-05 → BE-08 → BE-11 → BE-16(BE-15) → BE-17 → [연동 확인] FE-10 → FE-14
```

- 백엔드 인증 축(BE-03~05)이 M1 안에 끝나지 않으면 M2 이후 모든 백엔드 Task와 프론트 연동 확인이 밀린다. M1에서 FE-01~05 구현은 백엔드와 병행하되 연동 확인은 BE-05·06·07 완료 후 몰아서 한다.
- 지연 시 대응(PRD RK-06): M3에서 BE-17·FE-10의 "시리즈 전체" 삭제를 마지막에 처리하고 "이 회차만" 삭제(BE-13)를 먼저 확정한다.

## 8. 가정·리스크

문서에서 정할 수 없어 이 계획에서 가정한 것만 적는다. 확정되면 해당 Task 산출물과 이 표를 함께 고친다.

| ID    | 내용                                                                                                                                                                                                                                                                                                                                      | 관련                                 | 영향 Task                       |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ------------------------------- |
| PL-01 | `backend/schema.sql`은 001_init.sql로 옮긴 뒤 삭제한다. schema.sql 머리 주석의 `psql --single-transaction` 직접 적용 방식 대신 설계 원칙 5.4의 migrate.js만 쓴다.                                                                                                                                                                           | 설계 원칙 5.4, ERD 머리말            | DB-01, DB-02                    |
| PL-02 | 설계 원칙·아키텍처가 "API 명세에서 정함"으로 미룬 세부(응답 본문: 가입 201·로그인 200의 사용자 `id`·`name`, 반복 등록 201 본문(AD-04), 단건·완료 처리 응답, 상태 값 문자열 `NOT_STARTED`/`IN_PROGRESS`/`DONE`/`OVERDUE`, 쿠키 이름, `fields`의 중첩 키 표기, 목록 항목의 카테고리 이름 포함)는 `backend/swagger.yaml`(API 명세)에서 정하고 FE-02 `api/types.ts`가 이를 따른다(PP-14). 단건 조회·수정·완료 응답에는 `now`가 없으므로 `status`를 넣지 않는다. | PP-14, AD-04, SA-03, 설계 원칙 3.3   | FE-02, BE-05, BE-11~BE-16      |
| PL-03 | `scripts/migrate.js`는 `src/` 밖 독립 스크립트라 `config.js`(서명 키 등 전체 필수값 검증)를 import하지 않고 `DATABASE_URL`만 직접 읽는다. `schema_migrations` 컬럼(`filename`, `applied_at`)은 문서에 정의가 없어 이 계획에서 정한다.                                                                                                              | 설계 원칙 5.1, 5.4                   | DB-02                           |
| PL-04 | 문자열 길이 상한(SA-04 미결, PP-07·ERD-01은 API 명세로 미룸)은 `lib/validate.js` 상수로 한 곳에 두고 임시값(제목 100자, 설명 1,000자, 사용자 이름 50자, 카테고리 이름 30자, 이메일 254자)을 쓴다. 카테고리 이름은 앞뒤 공백을 제거해 저장하고 대소문자는 구분한다(DB UNIQUE 그대로). SA-04 확정 시 상수만 바꾼다.                                       | SA-04, PP-07, ERD-01, NFR-09         | BE-02, BE-05, BE-08, BE-10      |
| PL-05 | 목록 기본 정렬(OI-03 미결)은 API 결과를 결정적으로 만들기 위해 `start_date, start_time NULLS FIRST, id` 오름차순으로 임시 고정한다(`PL-05` ID 주석). 카테고리 목록은 기본 카테고리 먼저, 이후 `id` 순. FR-16(P1)은 OI-03 확정 후 클라이언트 정렬로 구현한다.                                                                                     | OI-03, FR-16, PA-05                  | BE-08, BE-12, FE-18             |
| PL-06 | FR-07(P1) API 경로는 3.3 명명 규칙에 따라 `PATCH`·`DELETE /api/categories/:id`로 정했고 설계 원칙 3.3에 반영되었다.                                                                                                                                                                                       | FR-07, 설계 원칙 3.3, P-03           | BE-18, FE-15                    |
| PL-07 | 캘린더 주 시작 요일(SA-06 미결)은 FullCalendar `firstDay` 상수 하나로 두고 와이어프레임 3.5 도식대로 월요일(1)로 가정한다. 테스트는 요일과 무관한 항목만 확인한다(SA-06 처리와 같음).                                                                                                                                                         | SA-06, FR-13                         | FE-12                           |
| PL-08 | `PATCH /api/users/me`는 `name`만 반영하고 본문의 다른 키(`email` 등)는 무시한다(SA-03은 "이메일이 바뀌지 않음"만 요구). 이 경로와 `PUT /api/users/me/password`는 BE Task로 따로 두지 않고 FE-13에서 백엔드 부분을 함께 구현한다(PRD M4 배치).                                                                                                 | SA-03, BR-04, PRD 8장 M4             | FE-13                           |
| PL-09 | FR-15(P1)는 OI-04가 "자동 구분 색상"으로 확정되는 경우만 이 계획에 포함한다(DB 변경 없음). 사용자 지정 색상이면 별도 계획이 필요하다.                                                                                                                                                                                                         | OI-04, FR-15                         | FE-17                           |
| PL-10 | 반복 회차 계산은 원 시작일 기준 n번째 주기로 계산한다(1월 31일 → 2월 건너뜀 → 3월 31일). 이전 회차에서 누적 이동하면 3월 28일이 되어 BR-24·US-09 A1과 어긋나기 때문이다.                                                                                                                                                                         | BR-24, US-09 A1                      | BE-15                           |

리스크:

| ID    | 리스크                                                                                                                               | 대응                                                                                                                |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| PL-11 | P0 Task 34개를 1인 2일(실작업 약 16시간)에 끝내기 빠듯하다(PRD RK-01, RK-06).                                                         | 7장 크리티컬 패스 우선, 순수 함수 Task(BE-09, BE-15)는 대기 시간에 당겨 처리. M3 지연 시 P1 미착수, 시리즈 삭제 후순위 |
| PL-12 | FullCalendar 종일 이벤트의 배타적 `end`와 `datesSet` 기간 처리 실수로 기간 일정이 하루 짧게 보이거나 경계 일정이 빠질 수 있다(RK-03). | FE-12 완료 조건에서 US-15 S1·S6·S7 표시를 반드시 확인                                                                |
| PL-13 | 토큰 만료 통합 테스트가 실제 대기(수 초)를 포함해 테스트 시간이 늘고, TTL 환경 변수 주입 순서가 틀리면 다른 테스트가 불안정해진다.     | 만료 테스트를 별도 파일(BE-06 `tokenExpiry.test.js`)로 분리해 그 파일에서만 짧은 TTL 사용                            |

