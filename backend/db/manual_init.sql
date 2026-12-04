-- mycalendar 스키마 수동 적용용 (PostgreSQL 17) — docs/7-erd.md v0.1 기준
-- SQL Editor 등에서 직접 실행할 때 쓴다. npm run migrate를 쓸 때는 이 파일을 실행하지 않는다.
-- DDL은 migrations/001_init.sql과 같으며, 끝의 schema_migrations 기록으로 이후 migrate.js가 001을 다시 적용하지 않게 한다.
BEGIN;

-- 2.1 users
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

-- 2.2 categories
CREATE TABLE categories (
    id         integer GENERATED ALWAYS AS IDENTITY,
    user_id    integer NOT NULL,
    name       text    NOT NULL,
    is_default boolean NOT NULL DEFAULT false,
    CONSTRAINT categories_pkey             PRIMARY KEY (id),
    CONSTRAINT categories_user_id_fkey     FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT categories_user_id_name_key UNIQUE (user_id, name)
);

-- 2.3 recurrence_series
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

-- 2.4 schedules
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
    CONSTRAINT schedules_category_id_fkey FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE NO ACTION,         -- ERD-07
    CONSTRAINT schedules_series_id_fkey   FOREIGN KEY (series_id) REFERENCES recurrence_series (id) ON DELETE NO ACTION, -- ERD-07
    CONSTRAINT schedules_time_pair_chk    CHECK ((start_time IS NULL) = (end_time IS NULL)),                              -- BR-22
    CONSTRAINT schedules_period_chk       CHECK (end_date + COALESCE(end_time, '00:00') >= start_date + COALESCE(start_time, '00:00')) -- BR-07
);

-- 2.5 refresh_tokens
CREATE TABLE refresh_tokens (
    id         integer GENERATED ALWAYS AS IDENTITY,
    user_id    integer     NOT NULL,
    token_hash text        NOT NULL,
    expires_at timestamptz NOT NULL,
    CONSTRAINT refresh_tokens_pkey           PRIMARY KEY (id),
    CONSTRAINT refresh_tokens_user_id_fkey   FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT refresh_tokens_token_hash_key UNIQUE (token_hash)
);

-- 3.2 인덱스
CREATE UNIQUE INDEX categories_one_default_per_user_uq ON categories (user_id) WHERE is_default;
CREATE INDEX schedules_user_id_start_date_idx ON schedules (user_id, start_date, end_date);
CREATE INDEX schedules_category_id_idx        ON schedules (category_id);
CREATE INDEX schedules_series_id_idx          ON schedules (series_id);
CREATE INDEX recurrence_series_user_id_idx    ON recurrence_series (user_id);
CREATE INDEX refresh_tokens_user_id_idx       ON refresh_tokens (user_id);
CREATE INDEX refresh_tokens_expires_at_idx    ON refresh_tokens (expires_at);

-- 마이그레이션 기록(scripts/migrate.js와 호환)
CREATE TABLE IF NOT EXISTS schema_migrations (filename text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
INSERT INTO schema_migrations (filename) VALUES ('001_init.sql');

COMMIT;
