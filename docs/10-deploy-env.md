# mycalendar 백엔드 운영 배포 환경 변수 가이드

| 항목        | 내용                                                                                                                                                                       |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 문서 버전   | v0.1                                                                                                                                                                       |
| 상태        | 초안                                                                                                                                                                       |
| 최종 수정일 | 2026-12-04                                                                                                                                                                 |
| 참조 문서   | [5-project-principle.md](5-project-principle.md) (v0.8, 이하 "설계 원칙") 5.1·5.2, [2-PRD.md](2-PRD.md) (v0.10) NFR-05·08, `backend/src/config.js`, `backend/.env.example` |

### 변경 이력

| 버전 | 일자       | 변경 내용      | 작성자       |
| ---- | ---------- | -------------- | ------------ |
| v0.1 | 2026-12-04 | 최초 초안 작성 | chkim1516154 |

> 이 문서는 백엔드 API를 운영 서버에 올릴 때 환경 변수를 **무엇으로, 어떻게** 넣는지만 다룬다. 변수의 정의는 설계 원칙 5.1을 따르고, 값의 검증 규칙은 `backend/src/config.js`가 기준이다.

## 1. 동작 방식

- 백엔드는 `backend/src/config.js` 한 곳에서만 `process.env`를 읽는다. 값이 잘못되면 **서버가 시작 단계에서 바로 종료**되며, 오류 메시지에는 변수 이름만 나오고 값은 나오지 않는다.
- `npm start`는 `node --env-file-if-exists=.env src/server.js`다. 즉 두 가지 방법 중 하나로 값을 넣는다.
  1. **(권장)** 호스팅 플랫폼·컨테이너·systemd의 환경 변수 설정 기능으로 주입한다. 이 경우 `.env` 파일이 없어도 된다.
  2. 서버의 `backend/.env` 파일에 둔다. 파일 권한을 실행 계정만 읽도록(`chmod 600`) 제한한다.
- 같은 변수가 실제 환경 변수와 `.env`에 모두 있으면 **실제 환경 변수가 우선**한다(Node `--env-file` 동작).
- `.env`, `.env.*`는 커밋하지 않는다(`.env.example`만 커밋, NFR-16).

## 2. 변수별 운영 설정값

| 이름                    | 필수 | 운영 권장값                                    | 설명·주의                                                                                                                                                                       |
| ----------------------- | ---- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`              |      | `production`                                   | `development`일 때만 Swagger UI(`/api/docs`)가 열린다. 운영에서는 반드시 `production`으로 둔다(비우면 `development`로 간주되어 문서가 노출되고, 운영 설치에는 Swagger 패키지가 없어 시작에 실패한다). |
| `PORT`                  |      | 플랫폼이 지정한 포트(없으면 `3000`)            | 양의 정수. 플랫폼이 `PORT`를 자동 주입하면 그 값을 그대로 쓴다.                                                                                                                  |
| `DATABASE_URL`          | ●    | `postgresql://<user>:<password>@<host>:5432/<db>` | 운영 DB 전용 계정을 쓴다. 관리형 DB가 TLS를 요구하면 끝에 `?sslmode=require`(인증서 검증까지 하려면 `?sslmode=verify-full`)를 붙인다. 코드에는 별도 SSL 설정이 없고 접속 문자열로만 정한다. 비밀번호에 `@`·`:`·`/` 등이 있으면 URL 인코딩한다. |
| `DB_POOL_MAX`           |      | `20` (아래 계산식 참고)                        | 인스턴스 1개당 최대 커넥션 수. `DB_POOL_MAX × 서버 인스턴스 수`가 DB의 `max_connections`(관리 작업 여유분 제외)보다 작아야 한다.                                                  |
| `JWT_ACCESS_SECRET`     | ●    | 32바이트 이상 무작위 값                        | AccessToken 서명 키. 아래 3장 방법으로 생성한다.                                                                                                                                 |
| `JWT_REFRESH_SECRET`    | ●    | 32바이트 이상 무작위 값(ACCESS와 다르게)       | 두 키가 같으면 시작에 실패한다.                                                                                                                                                  |
| `ACCESS_TOKEN_TTL_SEC`  |      | `3600` (1시간)                                 | NFR-08 기준값. 바꾸려면 PRD NFR-08·BR-29도 함께 고친다.                                                                                                                          |
| `REFRESH_TOKEN_TTL_SEC` |      | `86400` (1일)                                  | `ACCESS_TOKEN_TTL_SEC`보다 커야 한다. 쿠키 `Max-Age`와 DB 만료 시각도 이 값으로 계산된다.                                                                                         |
| `BCRYPT_COST`           |      | `10` ~ `12`                                    | NFR-05(10 이상). 값을 올리면 로그인·가입 응답이 느려지므로 운영 서버에서 로그인 응답 시간을 확인하고 정한다. 바꿔도 기존 해시는 그대로 검증된다.                                   |
| `COOKIE_SECURE`         |      | `true` (또는 설정하지 않음)                    | `false`라고 정확히 쓴 경우에만 꺼진다. 운영은 HTTPS가 전제이므로 **절대 `false`로 두지 않는다.**                                                                                |
| `CORS_ORIGIN`           | ●    | `https://app.example.com`                      | 운영 프론트 주소(스킴+호스트+포트, 끝 `/` 없음). 여러 개면 쉼표로 구분. `*`는 시작 실패. 개발 주소(`http://localhost:5173`)는 넣지 않는다.                                         |

`●` 표시 변수가 없거나 빈 값이면 서버가 시작되지 않는다. 나머지는 비우면 표의 기본값(`.env.example` 값)이 쓰인다.

### 2.1 도메인 배치 조건(필수)

RefreshToken 쿠키는 `SameSite=Lax`, `Path=/api/auth/token`, `Domain` 미지정이다(설계 원칙 5.2). 따라서:

- 프론트와 API는 **같은 사이트**(같은 등록 도메인의 하위 도메인)에 둔다. 예: 프론트 `https://app.example.com`, API `https://api.example.com`.
- 서로 다른 도메인(예: 각 호스팅 서비스의 기본 도메인 `*.vercel.app`과 `*.onrender.com`)에 두면 갱신 요청에 쿠키가 실리지 않아 **새로고침·1시간 경과 후 로그인이 풀린다.** 이 구성은 허용하지 않는다(PP-04).
- API 앞에 HTTPS를 처리하는 프록시·로드밸런서가 있어도 쿠키 `Secure`는 `COOKIE_SECURE`로만 정해지므로 추가 설정은 필요 없다.

### 2.2 프론트 쪽 짝 설정

프론트는 빌드 시점에 `frontend/.env`의 `VITE_API_BASE_URL`이 번들에 들어간다. 운영 빌드 전에 API 주소(`/api`까지 포함)로 맞추고, 백엔드 `CORS_ORIGIN`에는 그 프론트가 서비스되는 주소를 넣는다.

| 위치     | 변수                | 예                            |
| -------- | ------------------- | ----------------------------- |
| 백엔드   | `CORS_ORIGIN`       | `https://app.example.com`     |
| 프론트   | `VITE_API_BASE_URL` | `https://api.example.com/api` |

## 3. 비밀 값 생성과 보관

- 서명 키 생성(각각 따로 실행해 서로 다른 값을 쓴다):

  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```

- 서명 키와 DB 비밀번호는 플랫폼의 비밀 값(secret) 저장 기능에 넣는다. 저장소·이슈·채팅·로그에 붙여 넣지 않는다.
- 개발·테스트·운영은 서로 다른 키와 DB를 쓴다. 개발용 `.env` 값을 운영에 재사용하지 않는다.
- **키 교체 영향**: `JWT_ACCESS_SECRET`을 바꾸면 발급된 AccessToken이 모두 무효가 되고(다음 요청에서 자동 갱신), `JWT_REFRESH_SECRET`을 바꾸면 모든 사용자가 다시 로그인해야 한다. 키 유출이 의심되면 두 키를 모두 교체하고 재시작한다.

## 4. 배포 절차

1. 운영 DB를 만들고 `DATABASE_URL`을 준비한다.
2. 의존성 설치: `cd backend && npm ci --omit=dev` (Swagger 등 개발 의존성 제외).
3. 스키마 적용: `DATABASE_URL`을 넣은 상태에서 `node scripts/migrate.js`를 실행한다.
   - `npm run migrate`는 `.env` 파일이 반드시 있어야 하므로, 환경 변수를 플랫폼에서 주입하는 경우 위처럼 직접 실행한다.
   - 마이그레이션은 `DATABASE_URL`만 읽는다(JWT 키 불필요). 이미 적용한 파일은 건너뛴다.
   - 동시 실행 잠금이 없으므로 **인스턴스가 여러 개여도 한 번만** 실행한다.
4. 2장 표대로 환경 변수를 설정한다.
5. `npm start`로 시작한다. 정상 시작하면 `{"level":"info","msg":"listening","port":...}` 한 줄이 출력된다.
6. 확인: `GET https://api.example.com/api/health`가 `200`이면 DB 연결까지 정상이다(DB 장애 시 `503`). 운영에서 `GET /api/docs`는 `404`여야 한다.

Node.js는 개발·테스트에 쓴 버전(v26)과 같은 메이저 버전을 권장한다. `scripts/migrate.js`는 `import.meta.main`을 쓰므로 Node 24.2 이상이 필요하다.

## 5. 시작 실패 메시지와 조치

| 메시지                                                         | 원인·조치                                                       |
| -------------------------------------------------------------- | --------------------------------------------------------------- |
| `DATABASE_URL is required` (다른 필수 변수도 같은 형식)        | 해당 변수가 없거나 빈 값. 플랫폼 설정 또는 `.env` 확인          |
| `JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must differ`         | 두 서명 키가 같음. 각각 새로 생성                               |
| `<NAME> must be a positive integer`                            | `PORT`·`DB_POOL_MAX`·TTL·`BCRYPT_COST`에 숫자 외 값, 0, 음수    |
| `ACCESS_TOKEN_TTL_SEC must be less than REFRESH_TOKEN_TTL_SEC` | TTL 대소 관계 확인                                              |
| `CORS_ORIGIN must not contain *`                               | `*` 대신 프론트 주소를 명시                                     |
| `Cannot find package 'swagger-ui-express'`                     | `NODE_ENV`가 비었거나 `development`인 채 운영 설치함. `production`으로 설정 |
| `/api/health`가 `503`                                          | DB 접속 실패. `DATABASE_URL`의 호스트·계정·`sslmode`·방화벽 확인 |

## 6. 운영 설정 예시

```dotenv
NODE_ENV=production
PORT=3000
DATABASE_URL=postgresql://mycalendar_app:<비밀번호>@db.example.com:5432/mycalendar?sslmode=require
DB_POOL_MAX=20
JWT_ACCESS_SECRET=<64자리 hex, 3장 명령으로 생성>
JWT_REFRESH_SECRET=<다른 64자리 hex>
ACCESS_TOKEN_TTL_SEC=3600
REFRESH_TOKEN_TTL_SEC=86400
BCRYPT_COST=10
COOKIE_SECURE=true
CORS_ORIGIN=https://app.example.com
```

## 7. 배포 전 점검표

- [ ] `NODE_ENV=production`
- [ ] 필수 4개(`DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGIN`) 설정
- [ ] 두 서명 키가 32바이트 이상 무작위이고 서로 다르며 개발용과 다름
- [ ] `COOKIE_SECURE`가 `false`가 아님, API가 HTTPS로 서비스됨
- [ ] 프론트·API가 같은 사이트의 하위 도메인이고 `CORS_ORIGIN`·`VITE_API_BASE_URL`이 서로 맞음
- [ ] `DB_POOL_MAX × 인스턴스 수` < DB `max_connections`
- [ ] 마이그레이션 1회 실행 완료, `/api/health` 200, `/api/docs` 404
- [ ] 비밀 값이 저장소·로그에 없음

> 범위 밖(PP-15, POI-01): 로그인 시도 제한(rate limit), 보안 헤더, 서버 사양·관리형 DB 선택은 이 문서에서 정하지 않는다.
