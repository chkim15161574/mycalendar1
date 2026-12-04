# mycalendar 기술 아키텍처 다이어그램

| 항목        | 내용                                                                                                                                                                                                                                                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 문서 버전   | v0.6                                                                                                                                                                                                                                                                                                                                       |
| 상태        | 초안                                                                                                                                                                                                                                                                                                                                       |
| 최종 수정일 | 2026-12-04                                                                                                                                                                                                                                                                                                                                 |
| 참조 문서   | [1-domain-definition.md](1-domain-definition.md) (v0.8, 이하 "도메인 정의서"), [2-PRD.md](2-PRD.md) (v0.9, 이하 "PRD"), [3-user-scenario.md](3-user-scenario.md) (v0.5, 이하 "사용자 시나리오"), [4-wireframes.md](4-wireframes.md) (v0.3, 이하 "와이어프레임"), [5-project-principle.md](5-project-principle.md) (v0.7, 이하 "설계 원칙") |

### 변경 이력

| 버전 | 일자       | 변경 내용                                                                                                             | 작성자       |
| ---- | ---------- | --------------------------------------------------------------------------------------------------------------------- | ------------ |
| v0.1 | 2026-12-02 | 최초 초안 작성                                                                                                        | chkim1516154 |
| v0.2 | 2026-12-02 | 미결·가정 사항 가정안으로 확정: AD-01~AD-05, 연관 문구 정리                                                           | chkim1516154 |
| v0.3 | 2026-12-02 | 문서 간 정합성 점검 반영: 참조 문서 버전 표기 갱신(PRD v0.7, 사용자 시나리오 v0.4, 와이어프레임 v0.3, 설계 원칙 v0.5) | chkim1516154 |
| v0.4 | 2026-12-03 | 토큰 전달 방식 변경 반영: AccessToken은 로그인·갱신 응답 JSON과 `Authorization: Bearer` 헤더, RefreshToken만 쿠키. 1장 설명, 3.1·3.2·3.3·3.6 시퀀스 수정, 참조 문서 버전 갱신(PRD v0.8, 사용자 시나리오 v0.5, 설계 원칙 v0.6) | chkim1516154 |
| v0.5 | 2026-12-03 | 구현 코드와 대조: 3.1 JWT 클레임 표현 정정, 참조 문서 버전 갱신(설계 원칙 v0.7) | chkim1516154 |
| v0.6 | 2026-12-04 | 코드와 대조: 토큰 갱신 시퀀스의 RefreshToken 조회 조건, 목록 응답 항목 필드(categoryName, now 있을 때만 status) 정정 | chkim1516154 |

> 용어, 상태 판정(도메인 정의서 4장), BR, UC, FR, SC, NFR, US, 가정·미결(A, PA, SA, WA, OI, POI, PP)은 참조 문서를 따른다. 이 문서는 구조와 흐름만 그리고 규칙 내용은 ID로만 참조한다. 문서 간 충돌 시 설계 원칙을 따른다. API 상세 명세와 DB DDL은 후속 설계 문서에서 정의한다.

## 1. 전체 아키텍처·배포 구성

```mermaid
flowchart LR
    USER(["사용자 브라우저"])

    subgraph FEHOST["정적 호스팅 app.example.com"]
        SPA["React SPA 번들<br/>(React 19, Zustand, TanStack Query)"]
    end

    subgraph APIHOST["API 서버 api.example.com (Node.js + Express 5, 단일 인스턴스)"]
        MW["미들웨어<br/>cors, json, cookie-parser, 로깅, auth.js"]
        APP["routes → services → repositories"]
        PURE["순수 로직<br/>status.js, occurrences.js, tokens.js"]
        POOL["db/pool.js<br/>(pg.Pool)"]
        TIMER["만료 RT 정리 타이머<br/>(1시간)"]
    end

    DB[("PostgreSQL 17")]

    USER -->|"1. 정적 파일 GET"| SPA
    USER -->|"2. fetch VITE_API_BASE_URL<br/>credentials: include, HTTPS"| MW
    MW --> APP
    APP --> PURE
    APP --> POOL
    TIMER --> POOL
    POOL -->|"SQL (파라미터 바인딩)"| DB
```

- 프론트와 API는 분리 배포하고 프록시 없이 브라우저가 API를 직접 호출한다. API는 `CORS_ORIGIN` 출처만 자격 증명 포함으로 허용하며, 두 호스트는 같은 사이트여야 `SameSite=Lax` RefreshToken 쿠키가 전송된다. CORS는 `Authorization` 요청 헤더도 허용한다(PP-04, 설계 원칙 5.2).
- AccessToken은 응답 JSON으로 받아 SPA 메모리(`authStore`)에만 두고 `Authorization: Bearer` 헤더로 보낸다. RefreshToken은 HttpOnly 쿠키라 SPA가 읽지 않는다. 새로고침으로 AccessToken이 사라지면 앱 시작 시 갱신 요청(RT 쿠키)으로 복원하고 `GET /api/users/me`로 로그인 여부를 확인한다(FR-04, 설계 원칙 2.2).
- 단일 Node 인스턴스 + 단일 PostgreSQL, 커넥션 풀 공유, 캐시 서버 없음(PA-04, NFR-02, P-10). 호스팅 사양은 미결(POI-01).
- 관련: PP-04, NFR-02, NFR-08, NFR-16, NFR-18, POI-01

## 2. 레이어 구조

```mermaid
flowchart LR
    subgraph FE["프론트엔드"]
        direction LR
        PG["pages"] --> CMP["features/*/components"] --> HK["features/*/hooks<br/>(TanStack Query)"] --> API["api/*.ts"] --> CL["api/client.ts<br/>(401 갱신·재시도)"]
        CMP -.-> ST["stores<br/>(authStore, uiStore)"]
    end

    subgraph BE["백엔드"]
        direction LR
        RT["routes<br/>(+핸들러, 입력 검증)"] --> SV["services<br/>(BR, 트랜잭션)"] --> RP["repositories<br/>(SQL, userId 조건)"] --> PL["db/pool.js"]
        SV --> PU["status.js / occurrences.js / tokens.js"]
    end

    CL -->|"HTTP JSON"| RT
```

- 의존은 화살표 방향만 허용하며 계층 건너뛰기·역방향을 금지한다. 트랜잭션은 service의 `withTransaction`에서만 연다(설계 원칙 2.1, NFR-12).
- 상태 판정·회차 생성·토큰 처리는 각각 한 파일의 순수 함수에서만 하고 프론트에 중복 구현하지 않는다(P-08, PP-01, PP-02).
- 서버 상태는 TanStack Query 캐시, 클라이언트 상태는 Zustand 두 스토어만 쓴다(설계 원칙 2.2, NFR-04).
- 관련: P-02, P-04, P-08, NFR-07, NFR-12

## 3. 시퀀스 다이어그램

참여자는 Frontend(SPA와 `api/client.ts`), API(미들웨어·routes·services), DB로 단순화한다. 실패 분기는 핵심만 표시한다.

### 3.1 로그인(토큰 발급)

```mermaid
sequenceDiagram
    autonumber
    participant FE as Frontend
    participant API as API (auth)
    participant DB as PostgreSQL

    FE->>API: POST /api/auth/login (email, password)
    API->>DB: SELECT 사용자 (소문자 정규화 email)
    DB-->>API: id, password_hash
    alt 사용자 없음 또는 bcrypt 불일치
        API-->>FE: 401 UNAUTHORIZED (같은 메시지)
        Note over FE: 로그인 요청은 갱신 인터셉터 제외, SC-01에 오류 표시
    else 일치
        API->>API: tokens.js로 AT, RT 서명 (서로 다른 키, 직접 넣는 클레임은 sub뿐)
        API->>DB: INSERT refresh_tokens (SHA-256 해시, expires_at)
        API-->>FE: 200 JSON accessToken, user(id, name) + Set-Cookie RT(Path=/api/auth/token)
        FE->>FE: authStore(메모리)에 accessToken, id, name 저장 후 SC-03 이동
    end
```

- 두 토큰의 유효기간은 `ACCESS_TOKEN_TTL_SEC`·`REFRESH_TOKEN_TTL_SEC`로 정한다. RT의 JWT·쿠키·DB 만료는 `REFRESH_TOKEN_TTL_SEC` 하나로 함께 계산한다(설계 원칙 5.1).
- 로그인 실패는 이메일 존재 여부를 드러내지 않는다(NFR-08, US-02).
- 관련: FR-02, BR-29, NFR-05, NFR-08, NFR-18, PP-03, PP-08, US-01, US-02

### 3.2 401 발생 시 토큰 갱신·재시도(단일 갱신)

```mermaid
sequenceDiagram
    autonumber
    participant FE as Frontend (api/client.ts)
    participant API as API (auth.js, auth)
    participant DB as PostgreSQL

    par 동시 요청 3건
        FE->>API: GET /api/schedules 외 2건 (Authorization Bearer AT)
        API-->>FE: 401 (AT 만료)
    end
    Note over FE: 진행 중인 갱신 Promise가 없을 때만 만들고 나머지 요청은 같은 Promise를 기다림
    FE->>API: POST /api/auth/token/refresh (RT 쿠키)
    API->>API: RT 서명·만료 검증
    API->>DB: SELECT refresh_tokens WHERE user_id, token_hash, expires_at > now()
    alt 서명·만료 실패 또는 행 없음 (로그아웃, 탈퇴)
        API-->>FE: 401
        FE->>FE: authStore 비움, queryClient.clear(), SC-01 이동
    else 유효
        API-->>FE: 200 JSON 새 accessToken (RT 쿠키는 재설정하지 않음)
        FE->>FE: authStore에 새 accessToken 저장
        FE->>API: 원래 요청 3건 각 1회 재시도 (새 Bearer AT)
        API->>DB: auth.js 사용자 존재 확인 후 요청 처리
        API-->>FE: 200
    end
```

- 갱신 로직은 `api/client.ts` 한 곳에만 두고, 로그인·갱신 요청 자체의 401은 갱신 대상에서 제외한다(설계 원칙 2.2).
- 페이지를 새로고침하면 메모리의 AT가 사라지므로 앱 시작 시에도 같은 갱신 요청으로 AT를 먼저 복원한다. 이 갱신이 401이면 비로그인 상태로 SC-01에 간다(설계 원칙 2.2).
- RT를 회전하지 않으므로 로그인 후 1일이 지나면 갱신이 실패해 다시 로그인한다(PA-03, BR-29). 재시도 후 다시 401이면 AD-02를 따른다.
- 관련: FR-21, NFR-07, NFR-18, PA-03, US-18, WA-10

### 3.3 일정 목록 조회와 상태 판정

```mermaid
sequenceDiagram
    autonumber
    participant FE as Frontend
    participant API as API (auth.js, schedules)
    participant DB as PostgreSQL

    FE->>FE: queryFn 실행 시점에 lib/dates.ts로 로컬 now 생성 (쿼리 키에는 넣지 않음)
    FE->>API: GET /api/schedules?now=...&categoryId=...&status=...
    API->>API: auth.js Authorization Bearer AT 검증
    API->>DB: SELECT users WHERE id (탈퇴 사용자 확인)
    alt 헤더 없음·AT 무효·만료 또는 사용자 없음
        API-->>FE: 401 (3.2 흐름)
    else 인증 성공
        API->>API: 입력 검증 (status 필터가 있는데 now 없으면 400)
        API->>DB: SELECT 일정 + 시리즈 JOIN WHERE user_id, categoryId, 기간
        DB-->>API: 일정 행 (DATE, TIME은 문자열)
        API->>API: status.js로 행마다 상태 판정 후 status 필터 적용
        API-->>FE: 200 일정 목록 (각 항목에 seriesId, frequency, categoryName, now가 있으면 status)
        FE->>FE: 응답 status를 그대로 표시
    end
```

- 상태는 저장하지 않고 요청의 now 기준으로 백엔드에서만 판정하며 SQL에 상태 조건을 쓰지 않는다(BR-14, BR-19, PP-01). 사용자·카테고리·기간은 DB에서 거른다(NFR-03).
- 캘린더 뷰도 같은 엔드포인트에 `from`·`to`만 바꿔 보낸다(NFR-03, BR-21).
- 관련: FR-12, FR-13, BR-19, BR-20, NFR-03, NFR-07, NFR-13, PP-01, PP-13, US-14, US-15, US-17

### 3.4 반복 일정 등록

```mermaid
sequenceDiagram
    autonumber
    participant FE as Frontend
    participant API as API (schedules service)
    participant DB as PostgreSQL

    FE->>API: POST /api/schedules (일정 + recurrence frequency, untilDate)
    API->>API: 입력 검증 (필수값, endAt 순서, 시각 쌍, 주기 값, untilDate)
    API->>DB: SELECT categories WHERE id AND user_id
    alt 검증 실패
        API-->>FE: 400 VALIDATION_FAILED (fields)
    else 타인 또는 없는 카테고리
        API-->>FE: 404 NOT_FOUND
    else 통과
        API->>API: occurrences.js로 회차 날짜 계산 (없는 날짜 건너뜀)
        alt 회차 366개 초과
            API-->>FE: 400 (시리즈, 회차 미생성)
        else 366개 이하
            API->>DB: BEGIN
            API->>DB: INSERT recurrence_series RETURNING id
            API->>DB: INSERT schedules SELECT FROM unnest(날짜 배열들) 1회
            API->>DB: COMMIT (오류 시 ROLLBACK)
            API-->>FE: 201
            FE->>FE: ['schedules'] 쿼리 무효화
        end
    end
```

- 회차 계산은 서버 `occurrences.js`에서만 하고 프론트는 계산하지 않는다(PP-02). 회차 INSERT는 회차마다 쿼리하지 않는다(NFR-12, 설계 원칙 3.5).
- 시리즈와 회차는 한 트랜잭션이라 거부·오류 시 아무것도 남지 않는다(US-09 E1~E4).
- 관련: FR-18, BR-18, BR-23, BR-24, BR-25, NFR-06, NFR-09, NFR-12, PP-06, US-09

### 3.5 반복 일정 삭제(이 회차만 / 시리즈 전체)

```mermaid
sequenceDiagram
    autonumber
    participant FE as Frontend
    participant API as API (schedules, series service)
    participant DB as PostgreSQL

    FE->>FE: 삭제 범위 선택 대화상자 (기본값 이 회차만)
    alt 이 회차만
        FE->>API: DELETE /api/schedules/:id
        API->>DB: BEGIN
        API->>DB: DELETE schedules WHERE id AND user_id RETURNING series_id
        API->>DB: 남은 회차가 0개면 DELETE recurrence_series
        API->>DB: COMMIT
    else 시리즈 전체
        FE->>API: DELETE /api/series/:id
        API->>DB: BEGIN
        API->>DB: DELETE schedules WHERE series_id AND user_id
        API->>DB: DELETE recurrence_series WHERE id AND user_id
        API->>DB: COMMIT
    end
    alt 0행 삭제 (없음 또는 타인 소유)
        API-->>FE: 404 NOT_FOUND
    else 삭제됨
        API-->>FE: 204
        FE->>FE: ['schedules'] 쿼리 무효화
    end
```

- 시리즈 전체 삭제는 완료·수정된 회차도 포함한다(BR-27, US-13). 마지막 회차 삭제 시 시리즈 정리는 AD-03을 따른다.
- 소유자 검증은 WHERE의 `user_id` 조건으로만 하고 결과 0행이면 404다(NFR-07, US-17).
- 관련: FR-10, FR-19, BR-16, BR-27, NFR-07, NFR-12, WA-06, US-13, US-17

### 3.6 회원 탈퇴

```mermaid
sequenceDiagram
    autonumber
    participant FE as Frontend
    participant API as API (auth.js, users service)
    participant DB as PostgreSQL

    FE->>FE: SC-06 비밀번호 입력 후 최종 확인 대화상자에서 탈퇴 선택
    FE->>API: DELETE /api/users/me (본문 password)
    API->>DB: SELECT password_hash WHERE id = req.userId
    alt 비밀번호 불일치
        API-->>FE: 400 INVALID_PASSWORD (401 아님)
        FE->>FE: 대화상자 닫고 SC-06에 오류 표시
    else 일치
        API->>DB: BEGIN, DELETE users WHERE id, COMMIT
        Note over DB: CASCADE로 카테고리, 일정, 반복 시리즈, refresh_tokens 삭제
        API-->>FE: 204 + RT 쿠키 삭제
        FE->>FE: authStore 비움, queryClient.clear(), SC-01 이동
    end
    Note over FE,API: 다른 브라우저의 메모리에 남은 AT는 auth.js 사용자 확인에서 401, 갱신도 RT 행이 없어 401
```

- 비밀번호는 최종 확인 시점에 한 번 검증한다(WA-07, PP-11). 불일치를 400으로 주는 이유는 갱신 인터셉터 오동작 방지다(PP-05).
- 데이터는 DB CASCADE로 즉시 영구 삭제되며 같은 이메일로 재가입할 수 있다(BR-28, NFR-10).
- 관련: FR-20, BR-28, NFR-07, NFR-10, NFR-12, PA-08, PP-05, PP-11, US-16

## 4. 작성 중 발견한 불일치·가정

| ID    | 내용                                                                                                                                  | 관련                           | 처리                                                                                                                |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| AD-01 | PRD 7장은 401 갱신·재시도를 TanStack Query 역할로 적었으나, 설계 원칙 2.2는 `api/client.ts`(fetch 래퍼)에 둔다.                       | PRD 7장, NFR-18, 설계 원칙 2.2 | **확정(v0.2)**: 설계 원칙을 따라 `api/client.ts`에 그림(3.2). PRD 7장 문구를 정정함(PRD v0.6)                       |
| AD-02 | 갱신 성공 후 재시도한 요청이 다시 401인 경우(예: 그 사이 탈퇴)의 동작이 정의되어 있지 않다.                                           | NFR-18, US-18                  | **확정(v0.2)**: 재갱신하지 않고 갱신 실패와 같이 처리(SC-01 이동). 무한 루프 방지                                   |
| AD-03 | "이 회차만" 삭제 시 마지막 회차면 시리즈도 삭제하는데(BR-27), NFR-12의 트랜잭션 목록에는 이 흐름이 없었다.                            | BR-27, NFR-12, US-13 A1        | **확정(v0.2)**: 회차 삭제와 빈 시리즈 삭제를 한 트랜잭션으로 묶는다(3.5). PRD NFR-12에 반영함(PRD v0.6)             |
| AD-04 | 반복 일정 등록 성공(201) 응답 본문(생성 회차 목록 또는 시리즈 요약)이 정의되어 있지 않다.                                             | FR-18, 설계 원칙 3.3           | **확정(v0.2)**: 프론트는 응답 본문에 의존하지 않고 `['schedules']` 무효화로 갱신한다(본문 형식은 API 명세에서 정함) |
| AD-05 | 시리즈 전체 삭제를 회차 DELETE + 시리즈 DELETE 두 문장으로 할지, `schedules.series_id` FK `ON DELETE CASCADE`로 할지 정해지지 않았다. | BR-27, NFR-10, NFR-12          | **확정(v0.2)**: 회차 DELETE + 시리즈 DELETE 두 문장을 한 트랜잭션으로 처리한다(3.5)                                 |
