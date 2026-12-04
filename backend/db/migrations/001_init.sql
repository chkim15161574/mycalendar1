-- mycalendar 초기 스키마 마이그레이션 (PostgreSQL 17)
-- 출처: docs/7-erd.md v0.1 (테이블 2장, 제약 3.1, 인덱스 3.2)
-- 적용: backend/에서 npm run migrate (테스트 DB는 npm run migrate:test). 트랜잭션은 scripts/migrate.js가 열므로 이 파일에 BEGIN/COMMIT을 넣지 않는다.
-- 적용된 뒤에는 수정하지 않고 새 번호 파일로 변경한다(설계 원칙 5.4).
-- 제약 이름은 409 매핑(설계 원칙 3.4)에 쓰이므로 바꾸지 않는다.

CREATE TABLE users (
    id            integer GENERATED ALWAYS AS IDENTITY,
    email         text        NOT NULL,
    password_hash text        NOT NULL,
    name          text        NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT users_pkey            PRIMARY KEY (id),
    CONSTRAINT users_email_key       UNIQUE (email),
    CONSTRAINT users_email_lower_chk CHECK (email = lower(email))
);

CREATE TABLE categories (
    id         integer GENERATED ALWAYS AS IDENTITY,
    user_id    integer NOT NULL,
    name       text    NOT NULL,
    is_default boolean NOT NULL DEFAULT false,
    CONSTRAINT categories_pkey              PRIMARY KEY (id),
    CONSTRAINT categories_user_id_fkey      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT categories_user_id_name_key  UNIQUE (user_id, name)
);

CREATE TABLE recurrence_series (
    id         integer GENERATED ALWAYS AS IDENTITY,
    user_id    integer     NOT NULL,
    frequency  text        NOT NULL,
    until_date date        NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT recurrence_series_pkey          PRIMARY KEY (id),
    CONSTRAINT recurrence_series_user_id_fkey  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT recurrence_series_frequency_chk CHECK (frequency IN ('DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'))
);

CREATE TABLE schedules (
    id           integer GENERATED ALWAYS AS IDENTITY,
    user_id      integer     NOT NULL,
    category_id  integer     NOT NULL,
    series_id    integer,
    title        text        NOT NULL,
    description  text,
    start_date   date        NOT NULL,
    end_date     date        NOT NULL,
    start_time   time,
    end_time     time,
    is_completed boolean     NOT NULL DEFAULT false,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT schedules_pkey             PRIMARY KEY (id),
    CONSTRAINT schedules_user_id_fkey     FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    -- NO ACTION: 카테고리 이동·시리즈 삭제는 서비스가 처리하고, 탈퇴 CASCADE는 통과시킨다(ERD-07)
    CONSTRAINT schedules_category_id_fkey FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE NO ACTION,
    CONSTRAINT schedules_series_id_fkey   FOREIGN KEY (series_id) REFERENCES recurrence_series (id) ON DELETE NO ACTION,
    -- 시각은 둘 다 있거나 둘 다 없다(둘 다 NULL = 종일, BR-22)
    CONSTRAINT schedules_time_pair_chk    CHECK ((start_time IS NULL) = (end_time IS NULL)),
    -- 종료 시점 >= 시작 시점(BR-07)
    CONSTRAINT schedules_period_chk       CHECK (end_date + COALESCE(end_time, '00:00') >= start_date + COALESCE(start_time, '00:00'))
);

CREATE TABLE refresh_tokens (
    id         integer GENERATED ALWAYS AS IDENTITY,
    user_id    integer     NOT NULL,
    token_hash text        NOT NULL,
    expires_at timestamptz NOT NULL,
    CONSTRAINT refresh_tokens_pkey           PRIMARY KEY (id),
    CONSTRAINT refresh_tokens_user_id_fkey   FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT refresh_tokens_token_hash_key UNIQUE (token_hash)
);

-- 사용자당 기본 카테고리 1개(BR-10, BR-11)
CREATE UNIQUE INDEX categories_one_default_per_user_uq ON categories (user_id) WHERE is_default;

CREATE INDEX schedules_user_id_start_date_idx ON schedules (user_id, start_date, end_date);
CREATE INDEX schedules_category_id_idx        ON schedules (category_id);
CREATE INDEX schedules_series_id_idx          ON schedules (series_id);
CREATE INDEX recurrence_series_user_id_idx    ON recurrence_series (user_id);
CREATE INDEX refresh_tokens_user_id_idx       ON refresh_tokens (user_id);
CREATE INDEX refresh_tokens_expires_at_idx    ON refresh_tokens (expires_at);

