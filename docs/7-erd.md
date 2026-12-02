# mycalendar ERD (PostgreSQL 17)

| 항목        | 내용                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 문서 버전   | v0.1                                                                                                                                                                                                                                                                                                                                                                                                       |
| 상태        | 초안                                                                                                                                                                                                                                                                                                                                                                                                       |
| 최종 수정일 | 2026-12-02                                                                                                                                                                                                                                                                                                                                                                                                 |
| 참조 문서   | [1-domain-definition.md](1-domain-definition.md) (v0.8, 이하 "도메인 정의서"), [2-PRD.md](2-PRD.md) (v0.7, 이하 "PRD"), [3-user-scenario.md](3-user-scenario.md) (v0.4, 이하 "사용자 시나리오"), [4-wireframes.md](4-wireframes.md) (v0.3, 이하 "와이어프레임"), [5-project-principle.md](5-project-principle.md) (v0.5, 이하 "설계 원칙"), [6-arch-diagram.md](6-arch-diagram.md) (v0.3, 이하 "아키텍처") |

### 변경 이력

| 버전 | 일자       | 변경 내용      | 작성자       |
| ---- | ---------- | -------------- | ------------ |
| v0.1 | 2026-12-02 | 최초 초안 작성 | chkim1516154 |

> 용어, BR, UC, FR, NFR, US, 가정·미결(A, PA, SA, WA, OI, POI, PP, AD)은 참조 문서를 따르며 이 문서는 ID로만 참조한다. 문서 간 충돌 시 설계 원칙을 따른다(아키텍처 머리말). 전체 DDL은 `backend/db/migrations/001_init.sql`에서 작성한다(설계 원칙 5.4). 마이그레이션 기록용 `schema_migrations` 테이블은 도메인 데이터가 아니므로 이 ERD에서 제외한다.

## 1. ERD

```mermaid
erDiagram
    users ||--|{ categories : owns
    users ||--o{ schedules : owns
    users ||--o{ recurrence_series : owns
    users ||--o{ refresh_tokens : holds
    categories ||--o{ schedules : classifies
    recurrence_series |o--|{ schedules : generates

    users {
        integer id PK
        text email UK "소문자 정규화"
        text password_hash
        text name
        timestamptz created_at
    }
    categories {
        integer id PK
        integer user_id FK, UK "UK는 (user_id, name)"
        text name UK
        boolean is_default "사용자당 true 1개"
    }
    recurrence_series {
        integer id PK
        integer user_id FK
        text frequency "DAILY WEEKLY MONTHLY YEARLY"
        date until_date
        timestamptz created_at
    }
    schedules {
        integer id PK
        integer user_id FK
        integer category_id FK
        integer series_id FK "반복 회차만, 그 외 NULL"
        text title
        text description "NULL 허용"
        date start_date
        date end_date
        time start_time "NULL이면 종일"
        time end_time "NULL이면 종일"
        boolean is_completed
        timestamptz created_at
        timestamptz updated_at
    }
    refresh_tokens {
        integer id PK
        integer user_id FK
        text token_hash UK "SHA-256 hex"
        timestamptz expires_at
    }
```

- 관계는 도메인 정의서 3장을 따르고, 인증용 `refresh_tokens`(설계 원칙 3.2·5.2, NFR-18)를 추가했다.
- `recurrence_series`는 회차가 1개 이상이어야 하나(도메인 정의서 3장 `||--|{`), 이는 DB가 아닌 트랜잭션 흐름으로 보장한다(BR-27, AD-03).
- 일정 상태(시작 전/진행중/완료/지연)는 컬럼이 없다. 조회 시 `status.js`에서 도출한다(BR-14, PP-01).

## 2. 테이블 정의

공통: 모든 PK는 `integer GENERATED ALWAYS AS IDENTITY`(PP-10). 테이블·컬럼은 snake_case, API·JS는 도메인 정의서 3장 camelCase 이름을 쓰며 repository SELECT 별칭으로 변환한다(설계 원칙 3.2). 문자열 길이 상한은 API 명세에서 정하므로(PP-07, SA-04) 문자열은 `text`로 둔다(ERD-01).

### 2.1 users (User)

| 컬럼          | 도메인 속성  | 타입        | NULL     | 기본값  | 제약                     | 설명 / 근거                                                              |
| ------------- | ------------ | ----------- | -------- | ------- | ------------------------ | ------------------------------------------------------------------------ |
| id            | id           | integer     | NOT NULL | IDENTITY | PK                       | PP-10                                                                    |
| email         | email        | text        | NOT NULL |         | UNIQUE, CHECK(소문자)    | 로그인 ID. 소문자 정규화 후 저장, 전체 유일(BR-02, PA-06, NFR-10, ERD-02) |
| password_hash | passwordHash | text        | NOT NULL |         |                          | bcrypt 해시(BR-03, NFR-05). 사용자 정보 SELECT에 넣지 않음(설계 원칙 3.2) |
| name          | name         | text        | NOT NULL |         |                          | 이름(UC-01, BR-04)                                                       |
| created_at    | createdAt    | timestamptz | NOT NULL | now()   |                          | 가입일(BR-04). 서버 시계 사용(P-06)                                      |

### 2.2 categories (Category)

| 컬럼       | 도메인 속성 | 타입    | NULL     | 기본값   | 제약                                   | 설명 / 근거                                                  |
| ---------- | ----------- | ------- | -------- | -------- | -------------------------------------- | ------------------------------------------------------------ |
| id         | id          | integer | NOT NULL | IDENTITY | PK                                     | PP-10                                                        |
| user_id    | userId      | integer | NOT NULL |          | FK → users.id CASCADE, UNIQUE(user_id, name) | 소유자(BR-05, BR-28)                                   |
| name       | name        | text    | NOT NULL |          | UNIQUE(user_id, name)                  | 사용자 안에서 유일(BR-12, A-04). 기본 카테고리는 `기본`(R-02, BR-10) |
| is_default | isDefault   | boolean | NOT NULL | false    | 부분 UNIQUE(user_id) WHERE is_default  | 사용자당 기본 카테고리 최대 1개(BR-10·11, NFR-10)            |

### 2.3 recurrence_series (RecurrenceSeries)

| 컬럼       | 도메인 속성 | 타입        | NULL     | 기본값   | 제약                         | 설명 / 근거                                                     |
| ---------- | ----------- | ----------- | -------- | -------- | ---------------------------- | --------------------------------------------------------------- |
| id         | id          | integer     | NOT NULL | IDENTITY | PK                           | PP-10                                                           |
| user_id    | userId      | integer     | NOT NULL |          | FK → users.id CASCADE        | 소유자(BR-05, BR-28)                                            |
| frequency  | frequency   | text        | NOT NULL |          | CHECK(허용값 4개)            | `DAILY`/`WEEKLY`/`MONTHLY`/`YEARLY`, 간격 1 고정(도메인 정의서 2장, BR-23, NFR-10) |
| until_date | untilDate   | date        | NOT NULL |          |                              | 반복 종료일(해당일 포함). 등록 후 변경 불가(BR-23, BR-26)        |
| created_at | createdAt   | timestamptz | NOT NULL | now()    |                              | 도메인 정의서 3장                                               |

### 2.4 schedules (Schedule)

| 컬럼         | 도메인 속성 | 타입        | NULL     | 기본값   | 제약                                    | 설명 / 근거                                                                   |
| ------------ | ----------- | ----------- | -------- | -------- | --------------------------------------- | ----------------------------------------------------------------------------- |
| id           | id          | integer     | NOT NULL | IDENTITY | PK                                      | PP-10                                                                         |
| user_id      | userId      | integer     | NOT NULL |          | FK → users.id CASCADE                   | 소유자(BR-05, BR-28)                                                          |
| category_id  | categoryId  | integer     | NOT NULL |          | FK → categories.id NO ACTION            | 반드시 하나의 카테고리(BR-09). 소유자 일치는 서비스에서 확인(BR-18, PP-06)    |
| series_id    | seriesId    | integer     | NULL     |          | FK → recurrence_series.id NO ACTION     | 반복 회차일 때만 값(도메인 정의서 3장). 회차 일자 이동 후에도 유지(SA-05)      |
| title        | title       | text        | NOT NULL |          |                                         | 필수(BR-06, A-06)                                                             |
| description  | description | text        | NULL     |          |                                         | 선택(BR-06, A-06)                                                             |
| start_date   | startDate   | date        | NOT NULL |          | CHECK(기간 순서)                        | `YYYY-MM-DD` 문자열로 수신(DATE 파서 1082, 설계 원칙 3.2, NFR-11)              |
| end_date     | endDate     | date        | NOT NULL |          | CHECK(기간 순서)                        | 해당일 포함(도메인 정의서 2장)                                                |
| start_time   | startTime   | time        | NULL     |          | CHECK(시각 쌍), CHECK(기간 순서)        | 시간대 없는 TIME, 분 단위(BR-19·22, NFR-11, ERD-03). `to_char(..., 'HH24:MI')`로 반환 |
| end_time     | endTime     | time        | NULL     |          | CHECK(시각 쌍), CHECK(기간 순서)        | 위와 같음. 두 시각 모두 NULL이면 종일 일정(BR-22)                             |
| is_completed | isCompleted | boolean     | NOT NULL | false    |                                         | 완료 여부. 상태는 저장하지 않음(BR-14·15)                                     |
| created_at   | createdAt   | timestamptz | NOT NULL | now()    |                                         | P-06                                                                          |
| updated_at   | updatedAt   | timestamptz | NOT NULL | now()    |                                         | 수정 SQL에서 `updated_at = now()`로 갱신(ERD-04)                              |

### 2.5 refresh_tokens

도메인 엔티티가 아닌 인증 저장소다(NFR-18, PA-08). API로 노출하지 않으므로 camelCase 대응은 repository 내부에서만 쓴다.

| 컬럼       | 타입        | NULL     | 기본값   | 제약                  | 설명 / 근거                                                                      |
| ---------- | ----------- | -------- | -------- | --------------------- | -------------------------------------------------------------------------------- |
| id         | integer     | NOT NULL | IDENTITY | PK                    | PP-10                                                                            |
| user_id    | integer     | NOT NULL |          | FK → users.id CASCADE | 탈퇴 시 함께 삭제(BR-28, NFR-10)                                                 |
| token_hash | text        | NOT NULL |          | UNIQUE                | RT 원문의 SHA-256 해시. 원문 저장 금지(PP-08, 설계 원칙 5.2). 갱신 시 이 값으로 조회(아키텍처 3.2, ERD-05) |
| expires_at | timestamptz | NOT NULL |          |                       | `now() + REFRESH_TOKEN_TTL_SEC`초(설계 원칙 5.1)                                 |

## 3. 제약·인덱스

### 3.1 제약

이름은 PostgreSQL 기본 명명 규칙(`<테이블>_<컬럼>_pkey/fkey/key/chk`)을 따르되 001_init.sql에 명시적으로 적는다(설계 원칙 5.4). 설계 원칙에 구체 이름이 없어 이 표가 기준이다(ERD-06).

| 이름                                     | 테이블            | 종류   | 정의                                                                                              | 근거                    |
| ---------------------------------------- | ----------------- | ------ | ------------------------------------------------------------------------------------------------- | ----------------------- |
| users_pkey                               | users             | PK     | (id)                                                                                              | PP-10                   |
| users_email_key                          | users             | UNIQUE | (email) → 23505 시 409 `EMAIL_TAKEN`                                                              | BR-02, 설계 원칙 3.4    |
| users_email_lower_chk                    | users             | CHECK  | `email = lower(email)`                                                                            | PA-06, P-07, ERD-02     |
| categories_pkey                          | categories        | PK     | (id)                                                                                              | PP-10                   |
| categories_user_id_fkey                  | categories        | FK     | (user_id) → users(id) ON DELETE CASCADE                                                           | BR-28, NFR-10           |
| categories_user_id_name_key              | categories        | UNIQUE | (user_id, name) → 23505 시 409 `CATEGORY_NAME_TAKEN`                                              | BR-12, 설계 원칙 3.4    |
| recurrence_series_pkey                   | recurrence_series | PK     | (id)                                                                                              | PP-10                   |
| recurrence_series_user_id_fkey           | recurrence_series | FK     | (user_id) → users(id) ON DELETE CASCADE                                                           | BR-28, NFR-10           |
| recurrence_series_frequency_chk          | recurrence_series | CHECK  | `frequency IN ('DAILY','WEEKLY','MONTHLY','YEARLY')`                                              | BR-23, NFR-10           |
| schedules_pkey                           | schedules         | PK     | (id)                                                                                              | PP-10                   |
| schedules_user_id_fkey                   | schedules         | FK     | (user_id) → users(id) ON DELETE CASCADE                                                           | BR-28, NFR-10           |
| schedules_category_id_fkey               | schedules         | FK     | (category_id) → categories(id) ON DELETE NO ACTION                                                | BR-09, BR-13, ERD-07    |
| schedules_series_id_fkey                 | schedules         | FK     | (series_id) → recurrence_series(id) ON DELETE NO ACTION                                           | BR-27, AD-05, ERD-07    |
| schedules_time_pair_chk                  | schedules         | CHECK  | `(start_time IS NULL) = (end_time IS NULL)`                                                       | BR-22, NFR-10           |
| schedules_period_chk                     | schedules         | CHECK  | `end_date + COALESCE(end_time, '00:00') >= start_date + COALESCE(start_time, '00:00')`            | BR-07, NFR-10           |
| refresh_tokens_pkey                      | refresh_tokens    | PK     | (id)                                                                                              | PP-10                   |
| refresh_tokens_user_id_fkey              | refresh_tokens    | FK     | (user_id) → users(id) ON DELETE CASCADE                                                           | BR-28, NFR-10           |
| refresh_tokens_token_hash_key            | refresh_tokens    | UNIQUE | (token_hash)                                                                                      | NFR-18, ERD-05          |

- `schedules_period_chk`: 종일 일정은 두 시각이 00:00으로 대체되어 `end_date >= start_date`와 같고, 시각 일정은 일자+시각을 비교한다(BR-07). `schedules_time_pair_chk`와 함께 쓰므로 한쪽만 NULL인 경우는 없다.
- 3.4의 409 대응은 `users_email_key`, `categories_user_id_name_key` 두 이름만 쓴다. 그 밖의 23505(예: 아래 `categories_one_default_per_user_uq`)는 정상 흐름에서 발생하지 않으므로 500으로 처리된다(설계 원칙 3.4).

### 3.2 인덱스

PK·UNIQUE 제약이 만드는 인덱스 외에 아래를 둔다. 모두 001_init.sql에 포함한다(NFR-03, RK-02, 설계 원칙 5.4).

| 이름                                  | 테이블            | 컬럼 / 조건                                | 용도                                                                                  | 근거                    |
| ------------------------------------- | ----------------- | ------------------------------------------ | ------------------------------------------------------------------------------------- | ----------------------- |
| categories_one_default_per_user_uq    | categories        | UNIQUE (user_id) WHERE is_default          | 사용자당 기본 카테고리 1개 보장, 기본 카테고리 조회(BR-09 미지정 시, BR-13 이동 대상)   | BR-10·11, NFR-10        |
| schedules_user_id_start_date_idx      | schedules         | (user_id, start_date, end_date)            | 사용자별 목록·기간 조회(`user_id = $1 AND start_date <= $to AND end_date >= $from`), 탈퇴 CASCADE 탐색 | NFR-03, 설계 원칙 3.5 |
| schedules_category_id_idx             | schedules         | (category_id)                              | 카테고리 필터, 카테고리 삭제 시 일정 이동 UPDATE, FK 검사                              | NFR-03, BR-13, BR-20    |
| schedules_series_id_idx               | schedules         | (series_id)                                | 시리즈 전체 삭제, 마지막 회차 확인(남은 회차 수), 시리즈 FK 검사                        | NFR-03, BR-27, AD-03    |
| recurrence_series_user_id_idx         | recurrence_series | (user_id)                                  | 탈퇴 CASCADE 탐색                                                                      | BR-28, ERD-08           |
| refresh_tokens_user_id_idx            | refresh_tokens    | (user_id)                                  | 탈퇴 CASCADE 탐색                                                                      | BR-28, ERD-08           |
| refresh_tokens_expires_at_idx         | refresh_tokens    | (expires_at)                               | 1시간 주기 만료 정리 `DELETE ... WHERE expires_at < now()`                             | NFR-18, 설계 원칙 5.6   |

- 카테고리의 (사용자) 기준 인덱스(NFR-03)는 `categories_user_id_name_key`의 선두 컬럼으로 충족하므로 따로 두지 않는다.
- 상태 필터용 인덱스는 두지 않는다. 상태 판정은 SQL이 아닌 JS에서 한다(PP-01).

## 4. 삭제·무결성 규칙 요약

| 대상                     | 처리                                                                                                                                       | 근거                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------- |
| 회원 탈퇴                | `DELETE FROM users` 한 문장(트랜잭션)으로 categories·schedules·recurrence_series·refresh_tokens가 FK CASCADE로 함께 삭제된다.               | BR-28, NFR-10, NFR-12, 아키텍처 3.6 |
| 카테고리 삭제            | 한 트랜잭션에서 소속 일정(회차 포함)의 `category_id`를 기본 카테고리로 UPDATE한 뒤 카테고리를 DELETE한다. 이동 누락 시 FK NO ACTION이 삭제를 막는다. | BR-13, NFR-12, FR-07(P1)     |
| 기본 카테고리            | 삭제·이름 변경 거부는 서비스에서 한다(DB는 사용자당 1개만 보장).                                                                           | BR-11, ERD-09                |
| 시리즈 전체 삭제         | 한 트랜잭션에서 `DELETE schedules WHERE series_id AND user_id` → `DELETE recurrence_series WHERE id AND user_id` 두 문장. FK CASCADE를 쓰지 않는다. | BR-27, AD-05, 아키텍처 3.5   |
| 회차 하나 삭제           | 한 트랜잭션에서 회차 DELETE 후 같은 `series_id`의 남은 회차가 0개면 시리즈도 DELETE한다.                                                    | BR-27, AD-03, NFR-12         |
| RefreshToken 정리        | 로그아웃 시 해당 `token_hash` 행 DELETE, 탈퇴 시 CASCADE, 서버 시작 시와 1시간마다 `expires_at < now()` 행 DELETE.                          | NFR-18, PP-08, 설계 원칙 5.6 |

## 5. 가정·미결

문서에서 정할 수 없어 ERD 작성 시 가정한 것만 적는다.

| ID     | 내용                                                                                                                                                                       | 관련                     | 상태 |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ---- |
| ERD-01 | 문자열 컬럼(email, name, title, description, 카테고리 name)은 길이 제한 없는 `text`로 두고 길이 상한은 API 검증에서만 건다(DB CHECK 없음).                                   | PP-07, SA-04, NFR-09     | 가정 |
| ERD-02 | 이메일 소문자 정규화는 애플리케이션이 하고(PA-06), DB는 `users_email_lower_chk`로 정규화되지 않은 값의 저장만 막는다. 그래서 대소문자 무시 유일성을 일반 UNIQUE로 보장한다.  | BR-02, PA-06, P-07       | 가정 |
| ERD-03 | 시각은 `time`(초 정밀도 지정 없음)으로 두고 분 단위(`HH:mm`)는 입력 검증으로 보장한다. 초가 0이 아닌 값을 막는 CHECK는 두지 않는다.                                          | BR-22, NFR-11            | 가정 |
| ERD-04 | `updated_at`은 트리거 없이 일정 수정·완료 처리 SQL에서 `now()`로 직접 갱신한다.                                                                                             | P-02, P-06               | 가정 |
| ERD-05 | `token_hash`는 SHA-256 결과를 소문자 hex 64자 `text`로 저장하고, 갱신·로그아웃 조회를 위해 UNIQUE로 둔다.                                                                   | PP-08, NFR-18            | 가정 |
| ERD-06 | 설계 원칙 3.4·5.4는 제약 이름을 명시하라고만 하고 구체 이름이 없어, 3.1 표의 이름(409 대응: `users_email_key`, `categories_user_id_name_key`)을 기준으로 정한다.             | 설계 원칙 3.4, 5.4       | 가정 |
| ERD-07 | `schedules.category_id`·`series_id` FK는 NO ACTION으로 둔다. RESTRICT는 탈퇴 시 users 기준 다중 CASCADE 경로에서 즉시 검사로 실패할 수 있어 쓰지 않는다. 탈퇴 CASCADE 통합 테스트(설계 원칙 4.3)로 확인한다. | BR-28, AD-05, NFR-10     | 가정 |
| ERD-08 | NFR-03에 없는 `recurrence_series(user_id)`, `refresh_tokens(user_id)` 인덱스를 탈퇴 CASCADE 시 전체 스캔을 피하려고 추가한다.                                               | BR-28, KPI-02            | 가정 |
| ERD-09 | 일정과 카테고리·시리즈의 소유자 일치(BR-18, `schedules.user_id = categories.user_id`)와 `until_date >= 첫 회차 start_date`(BR-23)는 테이블 간 조건이라 DB 제약 없이 서비스에서 검증한다. 기본 카테고리 이름 `기본` 고정·삭제 불가(BR-11)도 같다. | BR-11, BR-18, BR-23, PP-06 | 가정 |
