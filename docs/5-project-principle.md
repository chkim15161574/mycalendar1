# mycalendar 프로젝트 구조 설계 원칙

| 항목        | 내용                                                                                                                                                                                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 문서 버전   | v0.9                                                                                                                                                                                                                                                         |
| 상태        | 초안                                                                                                                                                                                                                                                         |
| 최종 수정일 | 2026-12-04                                                                                                                                                                                                                                                   |
| 참조 문서   | [1-domain-definition.md](1-domain-definition.md) (v0.8, 이하 "도메인 정의서"), [2-PRD.md](2-PRD.md) (v0.9, 이하 "PRD"), [3-user-scenario.md](3-user-scenario.md) (v0.5, 이하 "사용자 시나리오"), [4-wireframes.md](4-wireframes.md) (v0.3, 이하 "와이어프레임") |

### 변경 이력

| 버전 | 일자       | 변경 내용      | 작성자       |
| ---- | ---------- | -------------- | ------------ |
| v0.1 | 2026-12-02 | 최초 초안 작성 | chkim1516154 |
| v0.2 | 2026-12-02 | 프론트·백엔드 분리 배포 반영: 백엔드 CORS 필수 설정(`CORS_ORIGIN`), 프론트 API 주소 환경 변수(`VITE_API_BASE_URL`), Vite 프록시 제거, `cors` 패키지 허용, PP-04 변경 | chkim1516154 |
| v0.3 | 2026-12-02 | 토큰 유효기간 환경 변수를 초 단위 정수(`ACCESS_TOKEN_TTL_SEC`, `REFRESH_TOKEN_TTL_SEC`)로 바꾸고 JWT·쿠키·DB 만료 시각이 같은 값을 쓰도록 규칙 추가 | chkim1516154 |
| v0.4 | 2026-12-02 | 미결·가정 사항 가정안으로 확정: PP-01~PP-15, 연관 문구 정리(PP-02·03 PRD 반영, NFR-12 트랜잭션 흐름 표현) | chkim1516154 |
| v0.5 | 2026-12-02 | 문서 간 정합성 점검 반영: 4.3 통합 테스트 표 트랜잭션 행에 마지막 회차 "이 회차만" 삭제 시 시리즈 삭제 사례(BR-27, AD-03) 추가 | chkim1516154 |
| v0.6 | 2026-12-03 | 토큰 전달 방식 변경: AccessToken은 로그인·갱신 응답 JSON으로 전달하고 `Authorization: Bearer` 헤더로 보낸다(프론트는 메모리에만 보관). RefreshToken만 HttpOnly 쿠키 사용. 3.3 갱신 성공 코드 200, 5.2 인증·쿠키·CORS, 2.2 401 갱신·라우트 보호(앱 시작 시 갱신으로 세션 복원), 4.3 테스트, PP-03·PP-11 문구 수정 | chkim1516154 |
| v0.7 | 2026-12-03 | 구현 코드와 대조해 정정: 2.1 모듈 간 호출 예시, 2.3 개발 의존성, 3.3 헬스 체크 503, 4.1 시나리오 E2E·커버리지 기준, 5.2 JWT 페이로드, 5.5 로그 출력 위치·`logEvent` 규칙, 6.2 백엔드 디렉토리 구조·npm 스크립트 | chkim1516154 |
| v0.8 | 2026-12-03 | 구현 반영: 6.3 프론트 디렉토리 구조에 `ThemeToggle`, `lib/log.ts`, `lib/theme.ts`(테마 선택값 localStorage 저장, FR-22) 추가 | chkim1516154 |
| v0.9 | 2026-12-04 | 코드와 대조: P-05 Date 사용 범위, 2.1 모듈 간 호출 예외, 2.2 레이어 도식·authStore 필드, 2.3 개발 의존성, 3.4 400·404 사례, 3.5 user_id 조건 예외, 4.1 프론트 커버리지 기준, 5.1 시작 실패 조건, 5.2 BCRYPT_COST, 5.5 console 출력 위치, 6.3 프론트 디렉토리 구조(queryClient·validate·mapping) 정정 | chkim1516154 |

> 용어, 상태 판정(도메인 정의서 4장), BR, UC, FR, SC, NFR, US, 가정·미결(A, PA, SA, WA, OI, POI)은 참조 문서를 따른다. 이 문서는 ID로만 참조하고 규칙 내용을 반복하지 않는다. API 상세 명세와 DB DDL은 후속 설계 문서에서 정의한다(PRD 7장). 이 문서의 "해야 한다/하지 않는다"는 코드 리뷰와 DoD(4.5)에서 확인한다.

## 1. 공통 최상위 원칙

| ID   | 원칙                                                                                                                                                         | 근거                         |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------- |
| P-01 | 도메인 규칙을 구현한 코드와 그 테스트에는 docs ID(BR, US, NFR 등)를 남긴다. 규칙 내용을 코드 주석에 다시 쓰지 않는다.                                         | 도메인 정의서 5장, 사용자 시나리오 4장 |
| P-02 | 1인·2일 규모에 맞는 최소 구조로 만든다. DI 컨테이너, 클린 아키텍처 계층 풀세트, 모노레포 도구, 범용 베이스 클래스, "나중을 위한" 추상화를 만들지 않는다.        | PRD 8장, RK-01, RK-06        |
| P-03 | P0를 먼저 끝낸다. P1(FR-07, 14, 15, 16)용 코드·폴더·옵션을 미리 만들지 않는다.                                                                                | PRD 4장, KPI-05              |
| P-04 | 서버가 신뢰 경계다. 모든 입력 검증·소유자 검증·상태 판정·회차 생성은 서버에서 한다. 클라이언트 검증은 사용자 편의용 보조다.                                   | NFR-07, NFR-09, BR-05, BR-18 |
| P-05 | 일자·시각은 문자열(`YYYY-MM-DD`, `HH:mm`, now는 `YYYY-MM-DDTHH:mm`)로만 다룬다. 형식 검증(`isDate`)과 회차 계산(`occurrences.js`)에서만 UTC 기준 `Date`를 내부 계산에 쓰고, 로컬 시간대 `Date`로 변환하지 않는다.                                 | NFR-11, BR-19, RK-03         |
| P-06 | 도메인 로직은 시스템 시계를 읽지 않는다. 상태 판정의 now는 요청에서 받은 값만 쓴다. 서버 시계는 토큰 만료와 `created_at`/`updated_at`에만 쓴다.              | NFR-13, BR-19                |
| P-07 | 데이터 무결성은 DB 제약이 최종 보장한다. 애플리케이션 검증은 사용자에게 읽기 좋은 오류를 주기 위한 것이다.                                                    | NFR-10                       |
| P-08 | 한 규칙은 한 곳에만 구현한다(상태 판정, 회차 생성, 토큰 갱신, 오류 응답 형식). 같은 규칙을 프론트·백엔드에 중복 구현하지 않는다.                                | NFR-13, BR-23                |
| P-09 | 비밀값(비밀번호, 해시, 토큰, 서명 키, DB 접속 정보)은 응답·로그·저장소에 남기지 않는다.                                                                       | NFR-05, NFR-08, NFR-16       |
| P-10 | 성능 기본값(커넥션 풀, 인덱스, 기간 조회, 쿼리 캐시)은 M1~M2에서 처음부터 적용한다. 측정 없이 캐시 서버(Redis 등)를 추가하지 않는다.                            | NFR-01~04, RK-02, PA-04      |

## 2. 의존성/레이어 원칙

### 2.1 백엔드 레이어

```
routes(+핸들러) → services → repositories(SQL) → db(pool)
        ↑ middleware(auth, 오류, 로깅)는 app에서 routes 앞뒤에 연결
```

| 레이어       | 책임                                                                                  | 하지 않는 것                                        |
| ------------ | ------------------------------------------------------------------------------------- | --------------------------------------------------- |
| routes       | 경로·메서드 정의, `req`에서 값 추출, 입력 검증 호출, service 호출, 상태코드·JSON 응답 | SQL 실행, 비즈니스 규칙 판단, 트랜잭션 시작         |
| services     | 유스케이스 흐름, 비즈니스 규칙(BR), 트랜잭션 경계, 다른 모듈 service/repository 호출  | `req`/`res` 접근, SQL 문자열 작성                   |
| repositories | 테이블당 SQL 작성·실행, 행 → camelCase 객체 반환                                      | 비즈니스 판단, 다른 repository 호출, 트랜잭션 시작  |
| db           | `pg.Pool` 생성, 타입 파서, `withTransaction` 헬퍼                                     | 도메인 지식                                         |

- 의존은 위 화살표 방향만 허용한다. 역방향(repository → service 등)과 계층 건너뛰기(routes → repository)는 금지한다.
- 모듈 간 비즈니스 호출은 service에서만 한다. 예외로 routes는 공용 `parseId`(schedules.validate)·RefreshToken 쿠키 상수(auth/tokens)를, 인증 미들웨어는 `users.repository`를 직접 쓴다(예: schedules service → recurrence의 회차 생성 함수, auth service → users·categories repository). 순환 의존이 생기면 호출하는 쪽 service로 로직을 옮긴다.
- 별도 controller 파일은 두지 않는다. 핸들러는 routes 파일 안에 둔다(P-02).

| 항목              | 규칙                                                                                                                                                                       | 근거           |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| 트랜잭션 경계     | service에서 `withTransaction(async (client) => {...})`로만 연다. repository 함수는 첫 인자로 실행 주체(`pool` 또는 트랜잭션 `client`)를 받는다. NFR-12의 모든 흐름은 반드시 트랜잭션이다. | NFR-12         |
| 연결 반환         | `pool.connect()`는 `withTransaction` 안에서만 호출하고 `finally`에서 `release()`한다. 그 외에는 `pool.query`만 쓴다.                                                       | NFR-02, KPI-04 |
| 소유자 검증       | 인증 미들웨어가 `req.userId`를 설정한다. 모든 일정·카테고리·시리즈 repository 함수는 `userId`를 필수 인자로 받아 WHERE에 넣는다. "먼저 조회 후 소유자 비교" 방식은 쓰지 않는다. 결과 0행이면 service가 404를 던진다. | NFR-07, BR-05, US-17 |
| 카테고리 소유 확인 | 일정 등록·수정 service에서 `categoryId`를 `userId` 조건으로 조회해 확인한다(PP-06).                                                                                       | BR-18          |
| 상태 판정         | `backend/src/modules/schedules/status.js`의 순수 함수 한 곳에서만 한다. 프론트엔드는 API 응답의 `status`를 표시만 한다. SQL에 상태 판정 조건을 쓰지 않는다(PP-01).          | 4장, NFR-13    |
| 회차 생성         | `backend/src/modules/recurrence/occurrences.js`의 순수 함수 한 곳에서만 한다(PP-02).                                                                                       | BR-23~25       |
| 토큰 발급·검증    | `backend/src/modules/auth/tokens.js` 한 곳에서만 한다. 인증 미들웨어도 이 모듈을 쓴다.                                                                                      | NFR-08, NFR-18 |

### 2.2 프론트엔드 레이어

```
pages → features/<도메인>/*.tsx(컴포넌트) → features/<도메인>/hooks.ts(TanStack Query) → api/<도메인>.ts → api/client.ts
                 ↘ components(공통 UI), stores(Zustand), lib(날짜 문자열 유틸)
```

| 레이어      | 책임                                                                  | 하지 않는 것                                    |
| ----------- | --------------------------------------------------------------------- | ----------------------------------------------- |
| pages       | 화면(SC-xx) 하나당 하나. 라우트 파라미터 해석, 컴포넌트 배치            | `fetch` 직접 호출, 상태 판정                    |
| components  | 표시와 입력. 데이터는 props나 hooks로 받는다                          | `fetch`·`api/` 직접 호출                        |
| hooks       | `useQuery`/`useMutation`, 쿼리 키, 변경 후 무효화                     | UI 렌더링                                       |
| api         | 엔드포인트 함수, 요청/응답 타입, 공통 `client`                        | React 훅 사용, 화면 이동 외의 UI 처리           |

| 항목                    | 규칙                                                                                                                                                                                       | 근거            |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------- |
| 서버 상태               | 일정·카테고리·내 정보는 TanStack Query 캐시에만 둔다. Zustand에 복사하지 않는다.                                                                                                            | NFR-04, PRD 7장 |
| 클라이언트 상태         | Zustand는 `authStore`(AccessToken, 로그인 사용자 `id`·`name`, 세션 복원 확인 여부 `isSessionChecked`. 인증 여부는 `accessToken !== null`로 판단)와 `uiStore`(목록 필터, 캘린더 뷰·기준일)만 둔다.                                                                               | PRD 7장         |
| 쿼리 키                 | 도메인 이름으로 시작한다: `['schedules', ...]`, `['categories']`, `['me']`. 일정 변경 후 `['schedules']`, 카테고리 추가 후 `['categories']`만 무효화한다. 로그아웃·탈퇴 시 `queryClient.clear()`. | NFR-04, WA-11   |
| now 전달                | 목록 조회 queryFn 실행 시점에 `lib/dates.ts`의 함수로 로컬 now를 만들어 보낸다. now를 쿼리 키에 넣지 않는다.                                                                               | NFR-13, BR-19   |
| 캘린더 조회             | 화면에 보이는 기간(`from`, `to`)만 요청한다. 기간을 쿼리 키에 넣는다.                                                                                                                      | NFR-03          |
| AccessToken 보관·첨부   | AccessToken은 `authStore`(메모리)에만 둔다. `localStorage`·`sessionStorage`·쿠키에 저장하지 않는다. `api/client.ts` 한 곳에서 보호 API 요청마다 `Authorization: Bearer <accessToken>` 헤더를 붙인다. 로그인·갱신 응답 JSON의 `accessToken`을 `authStore`에 저장한다. | NFR-08, FR-02 |
| 401 갱신 인터셉터       | `api/client.ts` 한 곳에만 둔다. 401이면 갱신 요청을 1회 보내고(동시 401은 진행 중인 갱신 Promise 하나를 공유) 응답의 새 `accessToken`을 `authStore`에 저장한 뒤 원래 요청을 1회 재시도한다. 갱신 실패 시 `authStore`를 비우고 캐시를 지운 뒤 SC-01로 이동한다. 로그인·갱신 요청 자체의 401에는 갱신을 시도하지 않는다. 모든 요청은 `credentials: 'include'`로 보낸다(RefreshToken 쿠키의 설정·전송·삭제가 교차 출처에서 동작하도록). | NFR-18, FR-21, US-18, WA-10 |
| 라우트 보호             | 라우터의 `RequireAuth`/`GuestOnly` 래퍼 한 곳에서 처리한다. 앱 시작(새로고침) 시 메모리의 AccessToken이 없으므로 먼저 `POST /api/auth/token/refresh`(RefreshToken 쿠키)로 AccessToken을 복원한 뒤 `GET /api/users/me`로 로그인 여부를 확인한다. 갱신이 401이면 비로그인 상태로 본다(RefreshToken 쿠키는 HttpOnly라 JS로 읽을 수 없음).                                    | FR-04, US-03, WA-10 |

### 2.3 외부 패키지 추가 기준

- PRD 7장 스택 외 패키지는 다음을 모두 만족할 때만 추가한다: (1) 직접 구현이 50줄을 넘거나 보안·정확성 위험이 있다, (2) 유지보수 중인 패키지다, (3) 추가 사유를 커밋 메시지에 쓴다.
- 허용 목록(추가 승인 불필요): 백엔드 `express`, `pg`, `jsonwebtoken`, `bcrypt`, `cookie-parser`, `cors`, `date-fns`. 프론트 PRD 7장 항목 + `@fullcalendar/*`. 개발용 `eslint`, `@eslint/js`, `globals`, `prettier`, `supertest`, `vitest`, `@testing-library/*`, `swagger-ui-express`, `yaml`(5.6 API 문서).
- 금지: ORM·쿼리 빌더(Prisma, Sequelize, TypeORM, Knex 등), 백엔드 TypeScript 도구, 상태 관리 라이브러리 추가(Redux 등), UI 키트 전체 도입, 검증 스키마 라이브러리(PP-07).
- `dotenv`는 쓰지 않는다. Node.js `--env-file` 옵션으로 `.env`를 읽는다.

## 3. 코드/네이밍 원칙

### 3.1 파일·폴더·식별자

| 대상                         | 규칙                                         | 예                                              |
| ---------------------------- | -------------------------------------------- | ----------------------------------------------- |
| 폴더                         | 소문자, 도메인은 복수형                      | `schedules/`, `categories/`, `recurrence/`      |
| 백엔드 파일                  | `<도메인>.<레이어>.js`, 순수 로직은 기능명   | `schedules.service.js`, `status.js`             |
| 백엔드 모듈 형식             | ESM(`"type": "module"`), named export만      | `export function getStatus(...)`                |
| React 컴포넌트·페이지 파일   | PascalCase, 파일 하나에 컴포넌트 하나        | `ScheduleListPage.tsx`, `ConfirmDialog.tsx`     |
| 훅                           | `use` + PascalCase                           | `useSchedules`, `useCreateSchedule`             |
| 그 외 TS 파일                | camelCase                                    | `client.ts`, `authStore.ts`, `dates.ts`         |
| 변수·함수                    | camelCase, 함수는 동사로 시작                | `findSchedulesByRange`, `createSeries`          |
| 상수                         | UPPER_SNAKE_CASE                             | `MAX_OCCURRENCES`                               |
| boolean                      | `is`/`has` 접두                              | `isCompleted`, `isDefault`                      |
| 테스트 파일                  | 대상 파일명 + `.test`                        | `status.test.js`, `client.test.ts`              |

### 3.2 DB ↔ JS/TS 매핑

| 항목         | 규칙                                                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 테이블       | snake_case 복수형: `users`, `categories`, `schedules`, `recurrence_series`, `refresh_tokens`, `schema_migrations`                         |
| 컬럼         | snake_case. FK는 `<단수>_id`(`user_id`, `series_id`), boolean은 `is_`, 시각 기록은 `created_at`/`updated_at`(timestamptz)                    |
| 매핑 위치    | repository의 SELECT에서 별칭으로 변환한다: `start_date AS "startDate"`. 자동 변환 유틸을 만들지 않는다. `SELECT *`는 쓰지 않는다.            |
| DATE         | `pg.types.setTypeParser(1082, v => v)`로 문자열 그대로 받는다(`db/pool.js` 한 곳).                                                         |
| TIME         | `to_char(start_time, 'HH24:MI') AS "startTime"`으로 `HH:mm` 문자열을 반환한다. 종일 일정은 `null`.                                          |
| 노출 금지    | `password_hash`, `refresh_tokens.token_hash`는 사용자 정보 SELECT 목록에 넣지 않는다(인증 확인용 쿼리 제외).                                 |
| API JSON     | 키는 camelCase. 엔티티 속성명은 도메인 정의서 3장 이름을 그대로 쓴다.                                                                     |

### 3.3 API 경로·메서드·상태코드

- 모든 경로는 `/api` 아래, 리소스는 복수형 명사, 현재 사용자는 `/me`. 동사 경로는 인증 동작에만 쓴다.

| 기능                      | 메서드·경로                              | 성공 | 관련                  |
| ------------------------- | ---------------------------------------- | ---- | --------------------- |
| 회원가입                  | `POST /api/auth/signup`                  | 201  | FR-01, SA-01          |
| 로그인(본문 `accessToken`, `user`) | `POST /api/auth/login`          | 200  | FR-02                 |
| 토큰 갱신(본문 `accessToken`) | `POST /api/auth/token/refresh`       | 200  | FR-21, NFR-18, PP-03  |
| 로그아웃                  | `DELETE /api/auth/token`                 | 204  | FR-03, NFR-18, PP-03  |
| 내 정보 조회·이름 수정    | `GET` / `PATCH /api/users/me`            | 200  | FR-05                 |
| 비밀번호 변경             | `PUT /api/users/me/password`             | 204  | FR-05, BR-04          |
| 회원 탈퇴                 | `DELETE /api/users/me` (본문 `password`) | 204  | FR-20, WA-07, PP-11   |
| 카테고리 조회·추가        | `GET` / `POST /api/categories`           | 200/201 | FR-06              |
| 카테고리 이름 변경(P1)    | `PATCH /api/categories/:id` (본문 `name`) | 200  | FR-07, BR-11, BR-12, PL-06 |
| 카테고리 삭제(P1)         | `DELETE /api/categories/:id`             | 204  | FR-07, BR-11, BR-13, NFR-12, PL-06 |
| 일정 목록·기간 조회       | `GET /api/schedules?now=&from=&to=&categoryId=&status=` | 200 | FR-12, FR-13, NFR-03, NFR-13 |
| 일정 단건 조회            | `GET /api/schedules/:id`                 | 200  | FR-09                 |
| 일정 등록(반복 포함)      | `POST /api/schedules` (선택 `recurrence: { frequency, untilDate }`) | 201 | FR-08, FR-17, FR-18 |
| 일정 수정                 | `PUT /api/schedules/:id`                 | 200  | FR-09, BR-26          |
| 완료 처리·해제            | `PATCH /api/schedules/:id/completion`    | 200  | FR-11                 |
| 일정(이 회차만) 삭제      | `DELETE /api/schedules/:id`              | 204  | FR-10, BR-27          |
| 시리즈 전체 삭제          | `DELETE /api/series/:id`                 | 204  | FR-19, BR-27          |
| 헬스 체크                 | `GET /api/health`                        | 200/503 | 5.6                |

| 상태코드 | 사용                                                                                                   | 근거                 |
| -------- | ------------------------------------------------------------------------------------------------------ | -------------------- |
| 400      | 입력 검증 실패, 현재 비밀번호 불일치(비밀번호 변경·탈퇴), 회차 수 초과, 기본 카테고리 이름 변경·삭제(BR-11) | NFR-09, BR-04, BR-25, PP-05 |
| 401      | `Authorization: Bearer` 헤더 없음·형식 오류·AccessToken 무효·만료·탈퇴 사용자(모두 같은 401), RefreshToken 무효·만료·폐기, 로그인 실패(같은 메시지)          | NFR-07, NFR-08, NFR-18 |
| 404      | 없는 리소스와 타인 리소스(구분하지 않음), 타인 카테고리 지정, 경로 id가 정수가 아니거나 integer 범위 밖 | NFR-07, US-17, SA-07(PP-06) |
| 409      | 이메일 중복, 같은 사용자 카테고리 이름 중복                                                            | BR-02, BR-12         |
| 500      | 그 밖의 서버 오류. 내부 메시지·스택을 응답에 넣지 않는다                                               | NFR-16               |

- 403은 쓰지 않는다(권한 차이는 404로 숨김).
- 로그인 외 요청에서 "비밀번호가 틀림"을 401로 응답하지 않는다. 401은 갱신 인터셉터를 발동시키기 때문이다(PP-05).

### 3.4 오류 응답 형식

모든 4xx·5xx 응답은 아래 형식 하나만 쓴다. 생성은 `middleware/errorHandler.js` 한 곳에서 한다.

```json
{ "error": { "code": "VALIDATION_FAILED", "message": "입력값을 확인하세요.", "fields": { "title": "제목을 입력하세요." } } }
```

- `code`는 UPPER_SNAKE_CASE 고정 문자열(`VALIDATION_FAILED`, `UNAUTHORIZED`, `NOT_FOUND`, `EMAIL_TAKEN`, `CATEGORY_NAME_TAKEN`, `INVALID_PASSWORD`, `INTERNAL_ERROR`). 프론트는 `code`로 분기하고 `message`는 표시만 한다.
- `fields`는 400 검증 오류일 때만 넣는다. 키는 요청 JSON 키와 같다(WA-04 필드별 표시).
- service는 `AppError(status, code, message, fields)`를 던진다. routes에서 `res.status(4xx)`를 직접 만들지 않는다.
- PostgreSQL 유일 제약 위반(23505)은 제약 이름으로 409 코드에 대응시키고, 나머지 DB 오류는 500으로 처리한다.

### 3.5 SQL 작성 규칙

| 규칙                                                                                                                    | 근거           |
| ----------------------------------------------------------------------------------------------------------------------- | -------------- |
| 값은 `$1, $2 ...` 파라미터 바인딩만 쓴다. 템플릿 리터럴·`+`로 사용자 입력을 SQL에 넣지 않는다.                           | NFR-06         |
| 동적 SQL은 코드 안의 고정 문자열 조각(컬럼·정렬)만 조합하고, 값은 항상 바인딩한다. 필터는 `($2::int IS NULL OR category_id = $2)` 형태를 우선한다. | NFR-06         |
| 회차 다건 INSERT는 `unnest($1::date[], $2::date[], ...)` 또는 바인딩 자리표시자 생성으로 한 번에 실행한다. 회차마다 쿼리하지 않는다. | NFR-06, NFR-12 |
| 사용자 소유 테이블 쿼리는 `user_id = $n` 조건을 반드시 포함한다(INSERT, 만료 RefreshToken 정리 작업 제외).                                            | NFR-07         |
| SQL은 repository 함수 안 템플릿 문자열 상수로 둔다. SQL 키워드는 대문자, 식별자는 소문자.                                | 3.2            |
| 목록·기간 조회는 사용자·일자 범위 조건을 DB에서 건다. 전체를 읽어 JS에서 기간 필터하지 않는다(상태 필터는 PP-01).        | NFR-03         |

### 3.6 주석 규칙

- 코드가 보여주지 못하는 이유만 한 줄로 쓴다. 규칙 구현에는 ID만 단다: `// BR-24: 없는 날짜는 건너뜀`.
- 알려진 한계가 있는 단순화는 `// shortcut: <한계>, <개선 시점>` 형식으로 남긴다.
- 주석 처리한 코드, TODO 없이 남은 임시 코드는 커밋하지 않는다.

## 4. 테스트/품질 원칙

### 4.1 테스트 피라미드(2일 규모)

| 층            | 범위                                                     | 도구(권장)                                                    | 작성 시점 |
| ------------- | -------------------------------------------------------- | ------------------------------------------------------------- | --------- |
| 단위          | 순수 함수(상태 판정, 회차 생성, 입력 검증), 갱신 인터셉터 | 백엔드 `node:test`(또는 Vitest/Jest), 프론트 Vitest           | 해당 기능 구현과 같은 마일스톤 |
| API 통합      | Express 앱 + 실제 PostgreSQL 테스트 DB                   | `node:test` + `supertest`                                      | M1~M3     |
| 시나리오      | US-01~18 기본·예외 흐름                                  | 브라우저 수동 확인(UI), API는 `backend/test/scenario.e2e.js`(실행 중 서버 대상, `npm test` 미포함) | 각 마일스톤 완료 시 |
| 부하          | KPI-01~04                                                | k6                                                             | M4        |

- 통합 테스트는 DB를 모의하지 않는다. 별도 테스트 DB(`DATABASE_URL`을 테스트용으로 지정)에 마이그레이션을 적용하고 테스트마다 데이터를 비운다(PP-09).
- 컴포넌트 렌더링 테스트는 필수가 아니다. 백엔드는 `npm run test:coverage`로 `src/**`·`scripts/**`의 라인·분기·함수 커버리지 90% 이상을 확인하고(프론트도 `npm run test:coverage`로 lib·stores·api·components·features·router의 커버리지 90% 이상을 확인한다. pages는 제외), 아래 필수 대상은 모든 분기를 통과해야 한다. 테스트는 `--test-concurrency=1`로 실행한다(DB 공유).
- 테스트 이름에 docs ID를 넣는다: `test('US-14 경계: 2026-12-06 00:00 S1 지연', ...)`.

### 4.2 필수 단위 테스트

| 대상                       | 반드시 포함할 사례                                                                      | 근거                       |
| -------------------------- | --------------------------------------------------------------------------------------- | -------------------------- |
| `status.js`                | 4장 우선순위 4가지, 경계 3종, 사용자 시나리오 1.4 세트 S 판정, US-14 경계 표 전체           | 4장, BR-14, BR-19, US-14   |
| `occurrences.js`           | 주 반복 요일 유지, 월 31일·연 2월 29일 건너뛰기, 기간 일정 길이 유지, 366개 허용·367개 거부, 반복 종료일 당일 포함 | BR-23~25, US-09 A1~A4·E3 |
| 일정 입력 검증             | 필수값 누락, endAt < startAt, 시각 하나만, 형식 오류(`25:00` 등), 허용 외 주기, now 형식  | BR-06, 07, 22, 23, NFR-09, US-07·08·09 E |
| `api/client.ts` 갱신 로직  | 401 → 갱신 1회 → 재시도 성공, 동시 401 3건에 갱신 1회, 갱신 실패 시 로그인 이동           | NFR-18, US-18              |

### 4.3 필수 API 통합 테스트

| 대상                 | 확인 내용                                                                                          | 근거                    |
| -------------------- | -------------------------------------------------------------------------------------------------- | ----------------------- |
| 소유자 검증          | US-17 1~5단계 전부 404, E1 타인 카테고리 지정 거부, 목록·기간 조회에 타인 데이터 없음                | US-17, NFR-07, BR-18    |
| 인증·토큰            | Authorization 헤더 없음·형식 오류·변조·만료 401, 로그인 응답 JSON에 `accessToken`과 `refreshToken` 쿠키만 설정(AccessToken 쿠키 없음), 갱신 성공 200 + 새 `accessToken`(RefreshToken 쿠키 재설정 없음), 로그아웃 후 갱신 401, 탈퇴 사용자 401   | US-03, 04, 16, 18, NFR-07, NFR-18 |
| 트랜잭션             | 가입 시 기본 카테고리 생성, 반복 등록 거부 시 시리즈·회차 미생성, 시리즈 전체 삭제, 마지막 회차 '이 회차만' 삭제 시 시리즈도 삭제(BR-27, AD-03), 탈퇴 CASCADE | NFR-12, BR-27, AD-03, US-01, 09, 13, 16 |
| 중복                 | 이메일(대소문자 무시) 409, 카테고리 이름 409                                                       | BR-02, BR-12, PA-06     |
| 응답 비노출          | 내 정보 응답에 비밀번호·해시·토큰 값 없음, 로그인 응답에 비밀번호·해시·RefreshToken 값 없음(AccessToken만 본문에 포함) | BR-04, NFR-05, NFR-16   |
| CORS                 | 허용 출처의 preflight(`OPTIONS`)에 `Access-Control-Allow-Origin`=해당 출처·`Allow-Credentials: true`, `Access-Control-Allow-Headers`에 `Authorization` 포함, 허용 안 된 출처에는 CORS 헤더 없음 | PP-04                   |

- 토큰 만료 테스트는 `ACCESS_TOKEN_TTL_SEC`·`REFRESH_TOKEN_TTL_SEC` 환경 변수를 짧게(예: 2, 5) 지정해 실행한다(US-18 사전 조건). 시계를 조작하지 않는다.

### 4.4 부하 테스트

- k6 스크립트는 `loadtest/`에 두고 PA-01 부하 모델(1000 VU, 10초당 1회 요청, 10분)을 그대로 쓴다.
- 조회(목록·기간)와 쓰기(등록·수정·삭제·완료, 반복 등록 포함)를 시나리오로 분리해 KPI-01·02를 따로 측정한다.
- 결과(p95, 오류율, 풀 고갈·재시작 횟수, 환경 사양)를 `loadtest/results/`에 날짜별 파일로 기록한다(NFR-01, RK-05).
- 시간이 부족하면 조회 API 중심으로 축소해 수행한다(PRD 8장).

### 4.5 린트·포맷 최소 규칙

- Prettier 기본 설정 + `printWidth: 100`, `singleQuote: true`. 설정 변경 논쟁을 하지 않는다.
- ESLint flat config `recommended`만 쓴다(프론트는 `typescript-eslint` recommended + `react-hooks`). 추가 규칙: `eqeqeq`, `no-unused-vars` 오류.
- 프론트 `tsconfig`는 `strict: true`. `any`는 쓰지 않는다(외부 라이브러리 경계에서 불가피하면 `unknown` 후 좁힌다).
- 커밋 전 `npm run lint`와 `npm test`를 각 패키지에서 통과시킨다. pre-commit 훅 도구는 도입하지 않는다.

### 4.6 완료 정의(DoD)

기능(FR) 하나는 다음을 모두 만족해야 완료다.

1. 관련 US의 기본·예외 흐름을 수동으로 확인했다(사용자 시나리오 2장).
2. 4.2·4.3 중 해당 기능의 필수 테스트가 통과한다.
3. 린트·타입 검사가 통과한다.
4. 새 테이블·컬럼은 번호 붙은 마이그레이션 파일로 추가했다(5.4).
5. 응답·로그에 비밀값이 없고, 오류는 3.4 형식이다.
6. 커밋 메시지에 FR/US ID를 적었다.

## 5. 설정/보안/운영 원칙

### 5.1 환경 변수

| 이름                  | 용도                                               | 기본값(.env.example)        | 필수 |
| --------------------- | -------------------------------------------------- | --------------------------- | ---- |
| `NODE_ENV`            | `development` / `test` / `production`              | `development`               |      |
| `PORT`                | 백엔드 포트                                        | `3000`                      |      |
| `DATABASE_URL`        | PostgreSQL 접속 문자열                             | (예시 값만)                 | ●    |
| `DB_POOL_MAX`         | 커넥션 풀 최대 크기                                | `20`                        |      |
| `JWT_ACCESS_SECRET`   | AccessToken 서명 키                                | (비움)                      | ●    |
| `JWT_REFRESH_SECRET`  | RefreshToken 서명 키(ACCESS와 달라야 함)           | (비움)                      | ●    |
| `ACCESS_TOKEN_TTL_SEC` | AccessToken 유효기간(초, 양의 정수)               | `3600` (1시간, NFR-08)      |      |
| `REFRESH_TOKEN_TTL_SEC` | RefreshToken 유효기간(초, 양의 정수)            | `86400` (1일, NFR-08)       |      |
| `BCRYPT_COST`         | bcrypt cost                                        | `10`                        |      |
| `COOKIE_SECURE`       | RefreshToken 쿠키 Secure 속성(로컬 HTTP 개발만 `false`)         | `true`                      |      |
| `CORS_ORIGIN`         | 허용할 프론트 출처(스킴+호스트+포트, 끝 `/` 없음, 쉼표로 여러 개)(PP-04) | `http://localhost:5173`     | ●    |
| `VITE_API_BASE_URL`   | 프론트가 호출할 API 기준 주소(`frontend/.env`, `/api`까지 포함)(PP-04) | `http://localhost:3000/api` | ●    |

- `backend/src/config.js` 한 곳에서만 `process.env`를 읽는다. 필수 값이 없거나 두 서명 키가 같거나 TTL·`PORT`·`DB_POOL_MAX`·`BCRYPT_COST`가 양의 정수가 아니거나 `ACCESS_TOKEN_TTL_SEC` ≥ `REFRESH_TOKEN_TTL_SEC`이거나 `CORS_ORIGIN`에 `*`가 있거나 쉼표 분리 후 비어 있으면 서버 시작을 실패시킨다.
- 프론트는 `api/client.ts` 한 곳에서만 `import.meta.env.VITE_API_BASE_URL`을 읽어 모든 요청 앞에 붙인다. 값이 없으면 앱 시작 시 오류를 던진다. Vite 환경 변수는 빌드 시점에 번들에 박히므로 API 주소가 바뀌면 프론트를 다시 빌드한다. `VITE_` 변수에는 비밀 값을 넣지 않는다(브라우저에 그대로 노출됨).
- 서명 키는 32바이트 이상 무작위 값으로 만든다.
- 토큰 유효기간은 `config.js`의 두 TTL 값으로만 정한다. 코드에 `3600`, `'1h'` 같은 상수를 쓰지 않는다. 같은 값으로 JWT `expiresIn`(초), RefreshToken 쿠키 `maxAge`(초×1000), `refresh_tokens.expires_at`(`now() + TTL초`)을 모두 계산해 셋이 어긋나지 않게 한다(`ACCESS_TOKEN_TTL_SEC`은 AccessToken JWT `expiresIn`에만 쓴다). 값을 바꿀 때 코드 수정은 필요 없고 서버 재시작만 하면 된다. 운영 기본값은 NFR-08(1시간/1일)을 따르며, 다르게 운영하려면 PRD NFR-08·BR-29도 함께 고친다.
- `.env`, `.env.*`(`.env.example` 제외)는 `.gitignore`에 넣고 커밋하지 않는다. 각 패키지에 `.env.example`을 제공한다(NFR-16).

### 5.2 인증·쿠키·CORS

| 항목            | 규칙                                                                                                                                         | 근거             |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| AccessToken 전달 | 로그인·갱신 응답 JSON의 `accessToken`으로만 내려주고 쿠키로 설정하지 않는다. 보호 API는 `Authorization: Bearer <accessToken>` 헤더로만 인증한다. 헤더 없음·형식 오류·무효·만료·탈퇴 사용자는 모두 같은 401 `UNAUTHORIZED`다 | NFR-07, NFR-08 |
| 쿠키 속성       | 쿠키는 RefreshToken 하나만 쓴다. `HttpOnly`, `Secure`(COOKIE_SECURE), `SameSite=Lax`, `Max-Age`는 `REFRESH_TOKEN_TTL_SEC`과 같게                       | NFR-08           |
| 쿠키 경로       | RefreshToken `Path=/api/auth/token`(갱신·로그아웃만 수신)                                                                                     | NFR-08, PP-03    |
| 페이로드        | 직접 넣는 클레임은 `sub`(사용자 ID)뿐이다(`exp`·`iat`는 `jsonwebtoken`이 추가). 서명 알고리즘은 HS256 고정                                     | NFR-08           |
| RefreshToken 저장 | 토큰 원문의 SHA-256 해시만 `refresh_tokens`에 저장한다. 원문은 저장·로그하지 않는다(PP-08)                                                   | NFR-18, PA-08    |
| 갱신            | RefreshToken(쿠키) 서명·만료 + DB 존재 확인 후 AccessToken만 재발급해 200 JSON `{ accessToken }`으로 응답한다. RefreshToken 쿠키는 다시 설정하지 않는다. 실패는 401 | NFR-18, PA-03    |
| 로그아웃        | AccessToken 없이도 동작한다. RefreshToken 행 삭제 + RefreshToken 쿠키 삭제, 항상 204                                                          | NFR-18, US-04    |
| 비밀번호        | `bcrypt`로 해시, `BCRYPT_COST`는 10 이상으로 설정(config.js는 양의 정수만 검사). 이메일은 소문자로 정규화 후 저장·비교                                                                    | NFR-05, PA-06    |
| CORS            | 프론트·백엔드를 다른 출처로 배포하므로 항상 켠다. `app.js`에서 라우터보다 먼저 `cors({ origin: CORS_ORIGIN 목록, credentials: true, methods: GET·POST·PUT·PATCH·DELETE })`를 건다. 요청 헤더 `Authorization`·`Content-Type`을 허용해야 한다. 목록에 없는 출처는 CORS 헤더를 붙이지 않는다(`*`·요청 Origin 그대로 반사 금지). 프론트 `client.ts`는 모든 요청에 `credentials: 'include'`를 쓴다(로그인의 RT 설정, 갱신·로그아웃의 RT 전송, 로그아웃·탈퇴의 RT 삭제) | NFR-08, PP-04    |
| 배포 도메인     | 프론트와 API는 같은 사이트(같은 등록 도메인의 하위 도메인, 예: `app.example.com`·`api.example.com`)에 둔다. 그래야 `SameSite=Lax` RefreshToken 쿠키가 전송된다. 개발의 `localhost:5173`→`localhost:3000`도 같은 사이트다. 서로 다른 도메인(예: 각기 다른 호스팅 기본 도메인)에 두면 `SameSite=None`이 필요하고 브라우저의 서드파티 쿠키 차단으로 로그인이 깨질 수 있어 허용하지 않는다 | NFR-08, PP-04, POI-01 |
| 쿠키 도메인     | RefreshToken 쿠키에 `Domain`을 지정하지 않는다(API 호스트 전용 쿠키). 프론트 JS는 쿠키를 읽지 않으므로 충분하다 | NFR-08           |
| 요청 크기       | `express.json({ limit: '100kb' })`                                                                                                           | NFR-09           |

### 5.3 커넥션 풀

- `db/pool.js`에서 `pg.Pool` 하나만 만들고 모든 모듈이 공유한다. 요청마다 `Client`를 만들지 않는다(NFR-02).
- `max = DB_POOL_MAX`, `connectionTimeoutMillis = 5000`(대기열 무한 대기 대신 실패), `idleTimeoutMillis = 30000`.
- 풀 `error` 이벤트를 로그로 남기고 프로세스를 죽이지 않는다(KPI-04).
- 종료 신호(SIGTERM/SIGINT) 시 HTTP 서버를 닫고 `pool.end()`를 호출한다.

### 5.4 DB 마이그레이션

- `backend/db/migrations/`에 `NNN_설명.sql`(예: `001_init.sql`) 파일로 둔다. ORM·마이그레이션 도구를 쓰지 않는다.
- `backend/scripts/migrate.js`가 파일명 순서로 적용하고 `schema_migrations`에 기록한다. 파일 하나는 트랜잭션 하나로 적용한다.
- 적용된 파일은 수정하지 않는다. 변경은 새 번호 파일로 추가한다. 되돌리기(down) 파일은 만들지 않는다.
- NFR-10 제약과 NFR-03 인덱스는 `001_init.sql`에 처음부터 넣는다(RK-02). 제약 이름은 3.4의 409 대응에 쓰이므로 명시적으로 지정한다.
- 시드 데이터(사용자 시나리오 1.4)는 테스트 코드나 별도 `seed` 스크립트로 넣고 마이그레이션에 섞지 않는다.

### 5.5 로깅

- 요청 하나당 한 줄 JSON 로그: `method`, `path`(쿼리 문자열 제외), `status`, `durationMs`. 5xx는 오류 스택을 추가한다(NFR-16).
- 요청 본문, 쿠키, `Authorization`·`Cookie` 헤더, SQL 파라미터 값을 로그에 남기지 않는다(NFR-05, NFR-16).
- 주요 지점 이벤트는 `lib/log.js`의 `logEvent(level, msg, fields)`로 한 줄 JSON을 남긴다. `fields`에는 `userId`·`scheduleId`·`categoryId`·`seriesId`·`reason`만 넣고, 트랜잭션 안의 이벤트는 COMMIT 뒤에 남긴다. 비밀번호·해시·토큰·쿠키·이메일·본문·제목·설명은 넣지 않는다(P-09).
- `console` 출력은 `lib/log.js`, `middleware/requestLogger.js`, `server.js`, `db/pool.js`(풀 오류), `scripts/migrate.js`(CLI 출력)에서만 한다. 로깅 라이브러리는 도입하지 않는다.

### 5.6 헬스 체크·정리 작업

- `GET /api/health`는 의존성별 점검 결과를 `{ status: 'ok'|'error', checks: { db: 'ok'|'error' } }`로 반환한다. 모두 `ok`면 200, 하나라도 `error`면 503이다(공통 오류 형식 예외). 인증하지 않는다. 점검 항목은 현재 DB(`SELECT 1`)뿐이며, 외부 API를 연동하면 `checks`에 항목을 추가한다. 오류 상세는 응답에 넣지 않고 `health_check_failed` 이벤트 로그(`reason`에 오류 코드)로만 남긴다(NFR-16).
- API 문서: `NODE_ENV=development`일 때만 `/api/docs`에서 Swagger UI로 `backend/swagger.yaml`을 제공한다(`src/docs.js`, 동적 import). `swagger-ui-express`·`yaml`은 devDependencies이며 운영·테스트에서는 경로가 없어 404다.
- 만료 RefreshToken 정리: `server.js`에서 시작 시와 1시간마다 `DELETE FROM refresh_tokens WHERE expires_at < now()`를 실행한다(`setInterval(...).unref()`). 별도 스케줄러·크론을 두지 않는다(NFR-18).

## 6. 디렉토리 구조

### 6.1 저장소 최상위

```
mycalendar1/
├── docs/          # 요구·설계 문서(이 문서 포함). 코드보다 우선하는 출처
├── frontend/      # React 19 + TS + Vite 앱(자체 package.json)
├── backend/       # Node.js + Express + pg API 서버(자체 package.json, JS)
├── loadtest/      # k6 스크립트와 results/ 측정 기록
├── .gitignore     # node_modules, dist, .env, coverage
└── README.md      # 실행 방법(설치, 마이그레이션, 개발 서버, 테스트)
```

- 루트 `package.json`, 워크스페이스, 모노레포 도구를 두지 않는다. 각 패키지에서 `npm` 명령을 따로 실행한다.
- 프론트·백엔드 간 공유 코드 폴더를 두지 않는다(백엔드는 JS, PP-14).

### 6.2 백엔드

```
backend/
├── package.json            # "type": "module", scripts: dev, start, migrate, migrate:test, test, test:coverage, lint
├── .env.example
├── .prettierrc, eslint.config.js
├── swagger.yaml            # API 명세(OpenAPI 3.0.3)
├── db/
│   └── migrations/         # 001_init.sql ... 번호 붙은 SQL
├── scripts/
│   └── migrate.js          # 마이그레이션 적용기
├── src/
│   ├── server.js           # listen, 정리 작업 타이머, 종료 처리
│   ├── app.js              # express 앱 조립(requestLogger → cors → json → cookie-parser → health → docs(개발) → 라우터 → 404 → errorHandler). 테스트가 import
│   ├── config.js           # 환경 변수 읽기·검증(유일한 process.env 접근 지점)
│   ├── docs.js             # 개발 모드 전용 Swagger UI(/api/docs)
│   ├── db/
│   │   └── pool.js         # pg.Pool, DATE 타입 파서, withTransaction
│   ├── middleware/
│   │   ├── auth.js         # requireAuth: Authorization Bearer AccessToken 검증 + 사용자 존재 확인 → req.userId
│   │   ├── errorHandler.js # AppError/DB 오류 → 3.4 형식 응답
│   │   └── requestLogger.js
│   ├── lib/
│   │   ├── errors.js       # AppError, validationError·unauthorizedError·notFoundError
│   │   ├── log.js          # logEvent(level, msg, fields)
│   │   └── validate.js     # 공통 형식 검사(YYYY-MM-DD, HH:mm, now, 문자열 길이)
│   └── modules/
│       ├── auth/           # auth.routes.js, auth.service.js, auth.validate.js, refreshTokens.repository.js, tokens.js
│       ├── users/          # users.routes.js, users.service.js, users.repository.js, users.validate.js
│       ├── categories/     # categories.routes.js, categories.service.js, categories.repository.js, categories.validate.js
│       ├── schedules/      # schedules.routes.js, schedules.service.js, schedules.repository.js, schedules.validate.js, status.js
│       └── recurrence/     # series.routes.js, series.service.js, series.repository.js, occurrences.js
└── test/
    ├── unit/               # status, occurrences, 입력 검증, tokens, config, errorHandler, log, migrations
    ├── integration/        # supertest + 테스트 DB
    ├── helpers.js          # DB 비우기, 로그인 후 AccessToken(응답 JSON)·RefreshToken(쿠키) 얻기, 시드(사용자 시나리오 1.4)
    └── scenario.e2e.js     # US-01~18 API 시나리오(실행 중 서버 대상, npm test 미포함)
```

### 6.3 프론트엔드

```
frontend/
├── package.json
├── index.html
├── .env.example            # VITE_API_BASE_URL=http://localhost:3000/api
├── vite.config.ts          # 프록시 없음(API는 VITE_API_BASE_URL로 직접 호출, PP-04)
├── tsconfig.json
└── src/
    ├── main.tsx            # QueryClientProvider, RouterProvider
    ├── router.tsx          # 경로 정의, RequireAuth/GuestOnly
    ├── queryClient.ts      # QueryClient 단일 인스턴스(main·client 공유)
    ├── api/
    │   ├── client.ts       # fetch 래퍼(VITE_API_BASE_URL, credentials: 'include', 오류 → ApiError, 401 갱신·재시도)
    │   ├── types.ts        # API 요청·응답 타입(유일한 DTO 정의)
    │   └── auth.ts, users.ts, categories.ts, schedules.ts, series.ts
    ├── features/
    │   ├── auth/           # LoginForm, SignupForm, hooks.ts(로그인·가입·로그아웃 mutation), validate.ts(보조 검증)
    │   ├── users/          # MyInfoForm, PasswordForm, WithdrawSection, hooks.ts
    │   ├── categories/     # CategoryList, CategoryAddForm, hooks.ts
    │   ├── schedules/      # ScheduleFilters, ScheduleItem, ScheduleForm, DeleteDialogs, hooks.ts, validate.ts(보조 검증·오류 매핑)
    │   └── calendar/       # ScheduleCalendar(FullCalendar 래핑), hooks.ts(기간 조회), mapping.ts(이벤트·기간 변환)
    ├── pages/              # 화면 1개당 파일 1개(6.4 표)
    ├── components/         # 공통 UI: AppLayout(내비게이션), ConfirmDialog, FieldError, ThemeToggle(테마 전환)
    ├── stores/
    │   ├── authStore.ts
    │   └── uiStore.ts
    ├── lib/
    │   ├── dates.ts        # 로컬 now 문자열, 표시 포맷(date-fns)
    │   ├── log.ts          # logEvent: 개발 모드(import.meta.env.DEV)에서만 console 출력
    │   └── theme.ts        # 테마 결정·적용(<html data-theme>), 선택값 localStorage 저장(FR-22, 토큰 아님)
    └── styles/             # 전역 CSS, 반응형 구간 변수(NFR-14)
```

- 반복(recurrence) 전용 프론트 feature 폴더는 두지 않는다. 반복 입력·회차 삭제 범위 선택은 `features/schedules`에 둔다(SC-04 안의 요소이므로).
- 테스트 파일은 대상 파일 옆에 둔다(`client.test.ts`).

### 6.4 도메인 모듈과 화면 대응

| 도메인 모듈 | 백엔드 `modules/` | 프론트 `features/` | 페이지(`pages/`)와 경로                                                  | 화면           | 주요 US                     |
| ----------- | ----------------- | ------------------ | ------------------------------------------------------------------------ | -------------- | --------------------------- |
| auth        | `auth/`           | `auth/`            | `LoginPage` `/login`, `SignupPage` `/signup`                             | SC-01, SC-02, 공통(로그아웃) | US-01~04, US-18   |
| users       | `users/`          | `users/`           | `MyInfoPage` `/me`                                                       | SC-06          | US-05, US-16                |
| categories  | `categories/`     | `categories/`      | `CategoryPage` `/categories`                                             | SC-07          | US-06                       |
| schedules   | `schedules/`      | `schedules/`, `calendar/` | `ScheduleListPage` `/`, `ScheduleFormPage` `/schedules/new`·`/schedules/:id/edit`, `CalendarPage` `/calendar` | SC-03, SC-04, SC-05 | US-07, 08, 10~12, 14, 15 |
| recurrence  | `recurrence/`     | (`schedules/`에 포함) | (SC-04 반복 영역, 대화상자 4.2)                                          | SC-03, SC-04   | US-09, US-13                |
| 공통        | `middleware/`     | `components/`, `api/client.ts` | `AppLayout`(SC-03~07 공통)                                   | 공통 내비게이션 | US-03, US-17, US-18        |

## 7. 가정·미결 (PP-xx)

이미 정의된 가정·미결은 새로 만들지 않고 참조한다(확정된 항목은 해당 문서의 확정 결과를 따른다): 비밀번호 정책 OI-02·PA-07, 목록 정렬 OI-03, 카테고리 색상 OI-04, 가입 후 이동 SA-01, 이메일 변경 처리 SA-03, 카테고리 이름 길이·대소문자 SA-04, 회차 일자 이동 SA-05, 주 시작 요일 SA-06, 탈퇴 비밀번호 검증 시점 WA-07, 배포 환경 POI-01.

| ID    | 내용                                                                                                                                                                                                           | 관련                       | 상태 |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ---- |
| PP-01 | 상태 판정은 백엔드 JS(`status.js`)에서만 한다. 목록 조회는 SQL로 사용자·카테고리·기간을 거른 뒤 JS에서 상태를 계산·필터한다(PA-05로 사용자당 수천 건 이하 가정). 응답의 각 일정에 `status`를 넣는다. `status` 필터를 보내면서 `now`가 없으면 400. | 4장, NFR-03, NFR-13, PA-05 | 확정 |
| PP-02 | 반복 회차 날짜 계산은 백엔드(`occurrences.js`)에서만 한다. 서버 검증(BR-25)과 중복을 피하려 프론트는 회차를 계산하지 않으며, PRD 7장 date-fns 역할에서도 회차 계산을 제거했다(PRD v0.6). 백엔드도 date-fns를 쓸 수 있다. | PRD 7장, BR-23~25, NFR-09  | 확정 |
| PP-03 | 로그아웃이 폐기할 RefreshToken을 받아야 하므로 RefreshToken 쿠키 경로를 `/api/auth/token`으로 두고 갱신(`POST /api/auth/token/refresh`)과 로그아웃(`DELETE /api/auth/token`)을 그 아래에 둔다. PRD NFR-08도 "토큰 엔드포인트로만"으로 수정했다(PRD v0.6). 이후 AccessToken은 쿠키가 아닌 응답 JSON·`Authorization` 헤더로 전달하도록 바꿔(v0.6) 쿠키는 RefreshToken 하나만 남았다. | NFR-08, NFR-18, FR-03      | 확정 |
| PP-04 | 프론트와 백엔드는 분리 배포한다(정적 호스팅 + API 서버). 프론트는 `VITE_API_BASE_URL`로 API를 직접 호출하고, 백엔드는 `CORS_ORIGIN`에 지정한 출처만 자격 증명 포함으로 허용한다. Vite 프록시·리버스 프록시는 쓰지 않는다. 쿠키 `SameSite=Lax`를 유지하려면 두 도메인이 같은 사이트여야 한다(5.2). | NFR-08, POI-01 | 확정 |
| PP-05 | 비밀번호 변경·탈퇴의 현재 비밀번호 불일치는 400 `INVALID_PASSWORD`로 응답한다(401이면 갱신 인터셉터가 동작함). 로그인 실패는 401이며 인터셉터 대상에서 제외한다.                                                 | BR-04, BR-28, NFR-18       | 확정 |
| PP-06 | SA-07은 권장안대로 타인(또는 없는) 카테고리 지정을 404 `NOT_FOUND`로 응답한다.                                                                                                                                  | SA-07, BR-18, NFR-07       | 확정 |
| PP-07 | 입력 검증은 검증 라이브러리 없이 모듈별 `*.validate.js` 함수로 작성한다. 길이 상한 등 세부 값은 API 명세에서 정한다(SA-04 포함).                                                                                | NFR-09, SA-04              | 확정 |
| PP-08 | RefreshToken 해시는 bcrypt가 아닌 SHA-256을 쓴다(무작위 고엔트로피 토큰이고, 갱신마다 조회해야 하므로). 정리 작업은 앱 내부 1시간 타이머로 한다.                                                                | NFR-18, PA-08              | 확정 |
| PP-09 | API 통합 테스트는 모의 DB 없이 실제 PostgreSQL 17 테스트 DB를 쓴다. 개발자 PC에 테스트 DB가 준비되어 있다고 가정한다.                                                                                            | NFR-06, NFR-10             | 확정 |
| PP-10 | 기본 키는 `integer GENERATED ALWAYS AS IDENTITY`로 한다(pg가 `bigint`를 문자열로 반환하는 문제 회피, 사용자 규모상 충분).                                                    | NFR-07, PRD 7장            | 확정 |
| PP-11 | 회원 탈퇴는 `DELETE /api/users/me`에 본문 `{ password }`를 담아 보내며, WA-07 확정대로 최종 확인 시점에 한 번 검증한다. 성공 시 서버가 RefreshToken 쿠키를 지운다.                                                         | FR-20, BR-28, WA-07        | 확정 |
| PP-12 | 백엔드는 Node.js LTS + ESM + Express 5를 쓴다(async 핸들러 오류가 오류 미들웨어로 자동 전달). Express 4를 써야 하면 routes에서 async 오류를 `next`로 넘기는 래퍼 하나만 둔다.                                    | PRD 7장                    | 확정 |
| PP-13 | 일정 응답에는 반복 회차 표시용 `seriesId`와 시리즈 `frequency`를 함께 담는다(시리즈 JOIN). 반복 회차 표시 형식은 WA-05를 따른다.                                                                               | WA-05, FR-19               | 확정 |
| PP-14 | 백엔드가 JS라 프론트·백엔드 타입을 공유하지 않는다. 프론트 `api/types.ts`가 API 명세를 손으로 반영한 유일한 타입 정의다. API 변경 시 같은 커밋에서 함께 고친다.                                                  | PRD 7장 제약               | 확정 |
| PP-15 | 로그인 시도 횟수 제한(rate limit)과 보안 헤더 라이브러리는 PRD 범위에 없어 MVP에서 제외한다. 운영 배포 전 POI-01과 함께 재검토한다.                                                                             | NFR-08, POI-01             | 확정 |
