// 사용자 시나리오(docs/3-user-scenario.md US-01~US-18) E2E 테스트.
// 실행 중인 백엔드 서버에 HTTP(fetch)로 요청해 시나리오 단계별 기대 결과를 확인한다.
//
// 실행: cd backend && E2E_BASE_URL=http://localhost:3000/api node --test test/scenario.e2e.js
//   (PowerShell: $env:E2E_BASE_URL='http://localhost:3000/api'; node --test test/scenario.e2e.js)
// 사전 조건: 서버 실행 중(npm run dev), DB 마이그레이션 완료(npm run migrate).
// - E2E_BASE_URL이 없으면 전체를 건너뛴다. `npm test`(node --test test/)가 이 파일도 집어 가지만
//   서버 없이 실행되지 않도록 하기 위함이다.
// - 실행마다 고유 이메일을 쓰고, 마지막에 두 사용자를 탈퇴시켜(US-16) DB에 데이터를 남기지 않는다.
// - 목록 조회에는 시나리오 기준 시각 now=2026-12-03T10:00을 보내 날짜와 무관하게 판정한다.
// - US-18 만료(2·3단계, E1)는 짧은 TTL 서버가 필요해 다루지 않는다(통합 테스트 tokenExpiry가 확인).
import { describe, test, after } from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.E2E_BASE_URL;
const NOW = '2026-12-03T10:00';
const RUN = Date.now();

const UNAUTHORIZED = 'UNAUTHORIZED';
const NOT_FOUND = { error: { code: 'NOT_FOUND', message: '요청한 항목을 찾을 수 없습니다.' } };

// 사용자별 토큰 저장소(NFR-08). AccessToken은 로그인·갱신 응답 본문에서 받아 Authorization 헤더로,
// RefreshToken은 HttpOnly 쿠키(Path=/api/auth/token)이므로 그 경로에만 보낸다.
function client() {
  const jar = new Map();
  const auth = { accessToken: undefined };
  async function req(method, path, body) {
    const headers = {};
    if (auth.accessToken) headers.authorization = `Bearer ${auth.accessToken}`;
    const cookie = [...jar]
      .filter(([k]) => k !== 'refreshToken' || path.startsWith('/auth/token'))
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
    if (cookie) headers.cookie = cookie;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(BASE + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookies = res.headers.getSetCookie();
    for (const sc of setCookies) {
      const pair = sc.split(';')[0];
      const i = pair.indexOf('=');
      const name = pair.slice(0, i).trim();
      const value = pair.slice(i + 1);
      if (value === '' || /expires=thu, 01 jan 1970/i.test(sc) || /max-age=0\b/i.test(sc)) {
        jar.delete(name);
      } else jar.set(name, value);
    }
    const text = await res.text();
    let json;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      json = text;
    }
    if (res.ok && typeof json?.accessToken === 'string') auth.accessToken = json.accessToken;
    // 로그아웃·탈퇴 성공 시 프론트엔드처럼 메모리의 AccessToken도 버린다
    if (res.status === 204 && method === 'DELETE' && ['/auth/token', '/users/me'].includes(path))
      auth.accessToken = undefined;
    return { status: res.status, body: json, setCookies };
  }
  return {
    jar,
    auth,
    req,
    get: (p) => req('GET', p),
    post: (p, b) => req('POST', p, b),
    put: (p, b) => req('PUT', p, b),
    patch: (p, b) => req('PATCH', p, b),
    del: (p, b) => req('DELETE', p, b),
  };
}

const qs = (params) => new URLSearchParams(params).toString();
const listOf = async (c, params = {}) => {
  const r = await c.get(`/schedules?${qs({ now: NOW, ...params })}`);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body;
};
const expectStatus = (r, status, code) => {
  assert.equal(r.status, status, JSON.stringify(r.body));
  if (code) assert.equal(r.body.error.code, code);
};
const login = (c, email, password) => c.post('/auth/login', { email, password });

describe('mycalendar 사용자 시나리오 E2E', { skip: !BASE && 'E2E_BASE_URL 미설정' }, () => {
  const u1 = {
    email: `u1-${RUN}@example.com`,
    password: 'password123',
    name: '김학생',
    c: client(),
  };
  const u2 = {
    email: `u2-${RUN}@example.com`,
    password: 'password456',
    name: '이직장',
    c: client(),
  };
  const cat = {}; // 이름 → id
  const S = {}; // S1~S7 → id
  const keyOf = (items) => items.map((i) => Object.keys(S).find((k) => S[k] === i.id) ?? i.id);
  let alarmId;
  let weekly; // US-09 주 반복 생성 결과
  const u2Data = {};

  // 실패로 중간에 멈춰도 dev DB에 남지 않도록 탈퇴를 한 번 더 시도한다(이미 탈퇴했으면 로그인 401로 끝)
  after(async () => {
    for (const u of [u1, u2]) {
      const c = client();
      if ((await login(c, u.email, u.password)).status === 200) {
        await c.del('/users/me', { password: u.password });
      }
    }
  });

  test('사전 확인: GET /health 200', async () => {
    const r = await client().get('/health');
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { status: 'ok', checks: { db: 'ok' } });
  });

  // ---------- US-01 ----------
  test('US-01 2단계: 회원가입 201, 쿠키·토큰 미발급(SA-01)', async () => {
    const r = await u1.c.post('/auth/signup', {
      email: u1.email,
      password: u1.password,
      name: u1.name,
    });
    expectStatus(r, 201);
    assert.equal(typeof r.body.id, 'number');
    assert.equal(r.body.name, u1.name);
    assert.equal(r.setCookies.length, 0);
    assert.ok(!('accessToken' in r.body));
    assert.ok(!('password' in r.body) && !('passwordHash' in r.body));
  });

  test('US-01 E1: 같은 이메일·대소문자만 다른 이메일 가입 409 EMAIL_TAKEN', async () => {
    for (const email of [u1.email, u1.email.toUpperCase()]) {
      expectStatus(
        await client().post('/auth/signup', { email, password: 'password123', name: 'x' }),
        409,
        'EMAIL_TAKEN',
      );
    }
  });

  test('US-01 E2: 빈 이메일·비밀번호·이름, 7자 비밀번호 400', async () => {
    const ok = { email: `e2-${RUN}@example.com`, password: 'password123', name: '이름' };
    const cases = [
      [{ ...ok, email: '' }, 'email'],
      [{ ...ok, password: '' }, 'password'],
      [{ ...ok, name: '' }, 'name'],
      [{ ...ok, password: 'pass123' }, 'password'],
    ];
    for (const [body, field] of cases) {
      const r = await client().post('/auth/signup', body);
      expectStatus(r, 400, 'VALIDATION_FAILED');
      assert.ok(field in r.body.error.fields, field);
    }
    // 검증 실패한 이메일로 가입된 사용자가 없어야 한다
    expectStatus(await login(client(), ok.email, ok.password), 401);
  });

  test('US-01 3단계: 로그인 200, AccessToken은 본문·RefreshToken만 HttpOnly 쿠키, 일정 0건', async () => {
    const r = await login(u1.c, u1.email, u1.password);
    expectStatus(r, 200);
    assert.deepEqual(Object.keys(r.body).sort(), ['accessToken', 'user']);
    assert.equal(typeof r.body.accessToken, 'string');
    assert.equal(r.body.user.name, u1.name);
    assert.equal(r.setCookies.length, 1);
    const refresh = r.setCookies.find((s) => s.startsWith('refreshToken='));
    assert.match(refresh, /Path=\/api\/auth\/token/);
    assert.match(refresh, /HttpOnly/i);
    assert.deepEqual(await listOf(u1.c), []);
  });

  test('US-01 4단계: 카테고리는 기본 1개(isDefault)', async () => {
    const r = await u1.c.get('/categories');
    expectStatus(r, 200);
    assert.equal(r.body.length, 1);
    assert.equal(r.body[0].name, '기본');
    assert.equal(r.body[0].isDefault, true);
    cat['기본'] = r.body[0].id;
  });

  // ---------- US-02 ----------
  test('US-02 1·2단계: 틀린 비밀번호·없는 이메일 모두 같은 401, 토큰 미발급', async () => {
    const a = await login(client(), u1.email, 'wrongpass1');
    const b = await login(client(), `nobody-${RUN}@example.com`, 'password123');
    expectStatus(a, 401, UNAUTHORIZED);
    expectStatus(b, 401, UNAUTHORIZED);
    assert.deepEqual(a.body, b.body);
    assert.equal(a.setCookies.length + b.setCookies.length, 0);
  });

  // ---------- US-03 ----------
  test('US-03 2단계: 인증 없이 보호 API 호출 401, 데이터 미반환', async () => {
    const c = client();
    for (const [m, p] of [
      ['GET', '/schedules'],
      ['GET', `/schedules?now=${NOW}`],
      ['GET', '/schedules/1'],
      ['POST', '/schedules'],
      ['GET', '/categories'],
      ['GET', '/users/me'],
      ['DELETE', '/series/1'],
    ]) {
      const r = await c.req(m, p, m === 'POST' ? {} : undefined);
      expectStatus(r, 401, UNAUTHORIZED);
      assert.deepEqual(Object.keys(r.body), ['error'], `${m} ${p}`);
    }
  });

  // ---------- US-04 ----------
  test('US-04 1·3·4단계: 로그아웃 204 → 쿠키 삭제, 목록 401, 이전 RefreshToken 갱신 401', async () => {
    const c = client();
    expectStatus(await login(c, u1.email, u1.password), 200);
    const oldRefresh = c.jar.get('refreshToken');
    const r = await c.del('/auth/token');
    expectStatus(r, 204);
    assert.equal(r.setCookies.length, 1);
    assert.equal(c.jar.size, 0);
    assert.equal(c.auth.accessToken, undefined);
    expectStatus(await c.get('/schedules'), 401, UNAUTHORIZED);
    const stale = client();
    stale.jar.set('refreshToken', oldRefresh);
    const rr = await stale.post('/auth/token/refresh');
    expectStatus(rr, 401, UNAUTHORIZED);
    assert.equal(rr.setCookies.length, 0);
  });

  test('US-04: 쿠키 없이 로그아웃해도 204', async () => {
    expectStatus(await client().del('/auth/token'), 204);
  });

  // ---------- US-18 ----------
  test('US-18 1·4단계: 토큰 갱신 200 { accessToken }, AccessToken만 재발급(RefreshToken 회전 없음)', async () => {
    const c = client();
    expectStatus(await login(c, u1.email, u1.password), 200);
    const refresh = c.jar.get('refreshToken');
    const access = c.auth.accessToken;
    await new Promise((r) => setTimeout(r, 1100)); // JWT iat(초)가 달라져야 새 토큰과 구분된다
    const r = await c.post('/auth/token/refresh');
    expectStatus(r, 200);
    assert.deepEqual(Object.keys(r.body), ['accessToken']);
    assert.equal(r.setCookies.length, 0);
    assert.notEqual(r.body.accessToken, access);
    assert.equal(c.auth.accessToken, r.body.accessToken);
    assert.equal(c.jar.get('refreshToken'), refresh);
    expectStatus(await c.get('/schedules'), 200);
    await c.del('/auth/token');
  });

  test('US-18 E2: RefreshToken 변조·없음 → 갱신 401', async () => {
    const c = client();
    expectStatus(await login(c, u1.email, u1.password), 200);
    const good = c.jar.get('refreshToken');
    c.jar.set('refreshToken', `${good.slice(0, -2)}xx`);
    expectStatus(await c.post('/auth/token/refresh'), 401, UNAUTHORIZED);
    expectStatus(await client().post('/auth/token/refresh'), 401, UNAUTHORIZED);
    c.jar.set('refreshToken', good);
    await c.del('/auth/token');
  });

  test('US-18 E3: AccessToken 변조 → 401', async () => {
    const c = client();
    c.auth.accessToken = `${u1.c.auth.accessToken.slice(0, -2)}xx`;
    expectStatus(await c.get('/schedules'), 401, UNAUTHORIZED);
    c.auth.accessToken = 'not-a-jwt';
    expectStatus(await c.get('/categories'), 401, UNAUTHORIZED);
    // NFR-08: AccessToken을 쿠키로만 보내면 인정하지 않는다
    c.auth.accessToken = undefined;
    c.jar.set('accessToken', u1.c.auth.accessToken);
    expectStatus(await c.get('/schedules'), 401, UNAUTHORIZED);
  });

  // ---------- US-05 ----------
  test('US-05 1단계: 내 정보 조회(이메일·이름·가입일, 비밀번호 없음)', async () => {
    const r = await u1.c.get('/users/me');
    expectStatus(r, 200);
    assert.deepEqual(Object.keys(r.body).sort(), ['createdAt', 'email', 'id', 'name']);
    assert.equal(r.body.email, u1.email);
    assert.equal(r.body.name, '김학생');
    assert.ok(!Number.isNaN(Date.parse(r.body.createdAt)));
  });

  test('US-05 2단계·E3: 이름 김대학으로 수정, 함께 보낸 email은 무시', async () => {
    const r = await u1.c.patch('/users/me', { name: '김대학', email: `hack-${RUN}@example.com` });
    expectStatus(r, 200);
    assert.equal(r.body.name, '김대학');
    assert.equal(r.body.email, u1.email);
    assert.equal((await u1.c.get('/users/me')).body.email, u1.email);
    expectStatus(await u1.c.patch('/users/me', { name: '' }), 400, 'VALIDATION_FAILED');
  });

  test('US-05 E1·E2: 현재 비밀번호 불일치 400 INVALID_PASSWORD, 새 비밀번호 7자 400', async () => {
    expectStatus(
      await u1.c.put('/users/me/password', {
        currentPassword: 'wrongpass1',
        newPassword: 'newpass123',
      }),
      400,
      'INVALID_PASSWORD',
    );
    const r = await u1.c.put('/users/me/password', {
      currentPassword: u1.password,
      newPassword: 'pass123',
    });
    expectStatus(r, 400, 'VALIDATION_FAILED');
    assert.ok('newPassword' in r.body.error.fields);
    expectStatus(await login(client(), u1.email, u1.password), 200); // 기존 비밀번호 유지
  });

  test('US-05 3·4단계: 비밀번호 변경 204 → 새 비밀번호 로그인 성공, 이전 비밀번호 401', async () => {
    expectStatus(
      await u1.c.put('/users/me/password', {
        currentPassword: u1.password,
        newPassword: 'newpass123',
      }),
      204,
    );
    const old = u1.password;
    u1.password = 'newpass123';
    expectStatus(await login(client(), u1.email, old), 401, UNAUTHORIZED);
    const c = client();
    const r = await login(c, u1.email, u1.password);
    expectStatus(r, 200);
    assert.equal(r.body.name, '김대학');
    const me = await c.get('/users/me');
    assert.equal(me.body.email, u1.email);
    await c.del('/auth/token');
  });

  // ---------- US-06 ----------
  test('US-06 2·3단계: 카테고리 학교·업무 추가 → 기본 먼저, id 순 3개', async () => {
    for (const name of ['학교', '업무']) {
      const r = await u1.c.post('/categories', { name });
      expectStatus(r, 201);
      assert.equal(r.body.name, name);
      assert.equal(r.body.isDefault, false);
      cat[name] = r.body.id;
    }
    const r = await u1.c.get('/categories');
    assert.deepEqual(
      r.body.map((c) => c.name),
      ['기본', '학교', '업무'],
    );
  });

  test('US-06 E1·E2·E3: 중복(학교·기본) 409, 빈 이름 400, 개수 변화 없음', async () => {
    for (const name of ['학교', '기본', '  학교  ']) {
      expectStatus(await u1.c.post('/categories', { name }), 409, 'CATEGORY_NAME_TAKEN');
    }
    for (const body of [{ name: '' }, { name: '   ' }, {}]) {
      const r = await u1.c.post('/categories', body);
      expectStatus(r, 400, 'VALIDATION_FAILED');
      assert.ok('name' in r.body.error.fields);
    }
    assert.equal((await u1.c.get('/categories')).body.length, 3);
  });

  // ---------- US-07 ----------
  test('US-07 2~4단계: 종일 일정 S1(학교)·S5(카테고리 생략→기본)·S3(과거) 등록', async () => {
    const s1 = await u1.c.post('/schedules', {
      title: '기말 프로젝트',
      startDate: '2026-12-01',
      endDate: '2026-12-05',
      categoryId: cat['학교'],
    });
    expectStatus(s1, 201);
    assert.equal(s1.body.categoryId, cat['학교']);
    assert.equal(s1.body.startTime, null);
    assert.equal(s1.body.endTime, null);
    assert.equal(s1.body.description, null);
    assert.equal(s1.body.seriesId, null);
    assert.equal(s1.body.frequency, null);
    assert.equal(s1.body.isCompleted, false);
    assert.ok(!('status' in s1.body));
    S.S1 = s1.body.id;

    const s5 = await u1.c.post('/schedules', {
      title: '독서 모임',
      startDate: '2026-12-04',
      endDate: '2026-12-04',
    });
    expectStatus(s5, 201);
    assert.equal(s5.body.categoryId, cat['기본']); // BR-09
    S.S5 = s5.body.id;

    const s3 = await u1.c.post('/schedules', {
      title: '보고서 제출',
      startDate: '2026-12-02',
      endDate: '2026-12-02',
      categoryId: cat['업무'],
    });
    expectStatus(s3, 201); // BR-08 과거 허용
    S.S3 = s3.body.id;

    const items = await listOf(u1.c);
    const st = Object.fromEntries(items.map((i) => [i.id, i.status]));
    assert.equal(st[S.S1], 'IN_PROGRESS');
    assert.equal(st[S.S5], 'NOT_STARTED');
    assert.equal(st[S.S3], 'OVERDUE');
    assert.equal(items.find((i) => i.id === S.S1).categoryName, '학교');
  });

  test('US-07 E1~E3: 제목 비움·일자 비움·종료일<시작일 400, 일정 미생성', async () => {
    const ok = { title: '기말 프로젝트', startDate: '2026-12-01', endDate: '2026-12-05' };
    const before = (await listOf(u1.c)).length;
    for (const [body, field] of [
      [{ ...ok, title: '' }, 'title'],
      [{ ...ok, title: '   ' }, 'title'],
      [{ ...ok, startDate: '' }, 'startDate'],
      [{ ...ok, endDate: undefined }, 'endDate'],
      [{ ...ok, startDate: '2026-12-05', endDate: '2026-12-01' }, 'endDate'],
      [{ ...ok, startDate: '2026-02-30', endDate: '2026-03-01' }, 'startDate'],
    ]) {
      const r = await u1.c.post('/schedules', body);
      expectStatus(r, 400, 'VALIDATION_FAILED');
      assert.ok(field in r.body.error.fields, `${field}: ${JSON.stringify(r.body)}`);
    }
    assert.equal((await listOf(u1.c)).length, before);
  });

  // ---------- US-08 ----------
  test('US-08 2~4단계: 시각 일정 S2·S7(여러 날)·알람 확인(start=end) 등록과 상태', async () => {
    const s2 = await u1.c.post('/schedules', {
      title: '팀 회의',
      startDate: '2026-12-03',
      endDate: '2026-12-03',
      startTime: '09:00',
      endTime: '10:00',
      categoryId: cat['업무'],
    });
    expectStatus(s2, 201);
    assert.equal(s2.body.startTime, '09:00');
    assert.equal(s2.body.endTime, '10:00');
    S.S2 = s2.body.id;

    const s7 = await u1.c.post('/schedules', {
      title: '워크숍',
      startDate: '2026-12-07',
      endDate: '2026-12-08',
      startTime: '13:00',
      endTime: '12:00',
      categoryId: cat['업무'],
    });
    expectStatus(s7, 201);
    S.S7 = s7.body.id;

    const alarm = await u1.c.post('/schedules', {
      title: '알람 확인',
      startDate: '2026-12-03',
      endDate: '2026-12-03',
      startTime: '10:00',
      endTime: '10:00',
    });
    expectStatus(alarm, 201);
    alarmId = alarm.body.id;

    const st = async (now, id) => (await listOf(u1.c, { now })).find((i) => i.id === id).status;
    assert.equal(await st(NOW, S.S2), 'IN_PROGRESS'); // 종료 시각 정각 포함
    assert.equal(await st(NOW, S.S7), 'NOT_STARTED');
    assert.equal(await st('2026-12-03T10:00', alarmId), 'IN_PROGRESS');
    assert.equal(await st('2026-12-03T10:01', alarmId), 'OVERDUE');
  });

  test('US-08 E1~E4: 시각 한쪽만·종료<시작·형식 오류 400, 일정 미생성', async () => {
    const ok = {
      title: '팀 회의',
      startDate: '2026-12-03',
      endDate: '2026-12-03',
      startTime: '09:00',
      endTime: '10:00',
    };
    const before = (await listOf(u1.c)).length;
    for (const body of [
      { ...ok, endTime: null },
      { ...ok, startTime: undefined },
      { ...ok, startTime: '15:00', endTime: '14:00' },
      { ...ok, endDate: '2026-12-02', endTime: '18:00' },
      { ...ok, startTime: '25:00' },
      { ...ok, startTime: '9시' },
      { ...ok, startTime: '9:00' },
    ]) {
      expectStatus(await u1.c.post('/schedules', body), 400, 'VALIDATION_FAILED');
    }
    assert.equal((await listOf(u1.c)).length, before);
  });

  test('검증: 잘못된 JSON 본문 400', async () => {
    const res = await fetch(`${BASE}/schedules`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${u1.c.auth.accessToken}`,
      },
      body: '{"title":',
    });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error.code, 'VALIDATION_FAILED');
  });

  // ---------- US-12 ----------
  test('US-12 2단계: 단일 일정 알람 확인 삭제 204 → 목록에서 사라지고 조회 404, 재삭제 404', async () => {
    expectStatus(await u1.c.get(`/schedules/${alarmId}`), 200);
    expectStatus(await u1.c.del(`/schedules/${alarmId}`), 204);
    assert.ok(!(await listOf(u1.c)).some((i) => i.id === alarmId));
    assert.deepEqual((await u1.c.get(`/schedules/${alarmId}`)).body, NOT_FOUND);
    expectStatus(await u1.c.del(`/schedules/${alarmId}`), 404, 'NOT_FOUND');
  });

  test('준비(1.4 세트 S): S4 치과 예약(기본)·S6 과제 1(학교, 완료) 등록', async () => {
    const s4 = await u1.c.post('/schedules', {
      title: '치과 예약',
      startDate: '2026-12-03',
      endDate: '2026-12-03',
      startTime: '14:00',
      endTime: '15:00',
      categoryId: cat['기본'],
    });
    expectStatus(s4, 201);
    S.S4 = s4.body.id;
    const s6 = await u1.c.post('/schedules', {
      title: '과제 1',
      startDate: '2026-11-30',
      endDate: '2026-12-01',
      categoryId: cat['학교'],
    });
    expectStatus(s6, 201);
    S.S6 = s6.body.id;
    const r = await u1.c.patch(`/schedules/${S.S6}/completion`, { isCompleted: true });
    expectStatus(r, 200);
    assert.equal(r.body.isCompleted, true);
  });

  // ---------- US-14 ----------
  test('US-14 1단계: 필터 없음 → S1~S7 7건(startDate·startTime·id 순), 항목 형식', async () => {
    const items = await listOf(u1.c);
    assert.deepEqual(keyOf(items), ['S6', 'S1', 'S3', 'S2', 'S4', 'S5', 'S7']);
    const s6 = items.find((i) => i.id === S.S6);
    assert.equal(s6.status, 'DONE');
    assert.equal(s6.categoryName, '학교');
    // now 없으면 status를 넣지 않는다
    const r = await u1.c.get('/schedules');
    expectStatus(r, 200);
    assert.equal(r.body.length, 7);
    assert.ok(r.body.every((i) => !('status' in i)));
  });

  const US14 = [
    [2, null, 'NOT_STARTED', ['S4', 'S5', 'S7']],
    [3, null, 'IN_PROGRESS', ['S1', 'S2']],
    [4, null, 'DONE', ['S6']],
    [5, null, 'OVERDUE', ['S3']],
    [6, '학교', null, ['S6', 'S1']],
    [7, '학교', 'IN_PROGRESS', ['S1']],
    [8, '업무', 'OVERDUE', ['S3']],
    [9, '학교', 'OVERDUE', []],
  ];
  for (const [step, catName, status, expected] of US14) {
    test(`US-14 ${step}단계: 카테고리 ${catName ?? '없음'}, 상태 ${status ?? '없음'} → ${expected.join(', ') || '0건'}`, async () => {
      const params = {};
      if (catName) params.categoryId = cat[catName];
      if (status) params.status = status;
      const items = await listOf(u1.c, params);
      assert.deepEqual(keyOf(items), expected);
      if (status) assert.ok(items.every((i) => i.status === status));
    });
  }

  const BOUNDARY = [
    ['2026-12-03T10:01', 'S2', 'OVERDUE'],
    ['2026-12-03T08:59', 'S2', 'NOT_STARTED'],
    ['2026-12-05T23:59', 'S1', 'IN_PROGRESS'],
    ['2026-12-06T00:00', 'S1', 'OVERDUE'],
    ['2026-12-07T13:00', 'S7', 'IN_PROGRESS'],
  ];
  for (const [now, key, expected] of BOUNDARY) {
    test(`US-14 경계: now=${now} → ${key} ${expected}`, async () => {
      const items = await listOf(u1.c, { now });
      assert.equal(items.find((i) => i.id === S[key]).status, expected);
      assert.equal(keyOf(await listOf(u1.c, { now, status: expected })).includes(key), true);
    });
  }

  test('US-14 검증: status만 있고 now 없음·잘못된 status·now 형식·from>to·from만 → 400', async () => {
    for (const q of [
      'status=OVERDUE',
      `now=${NOW}&status=LATE`,
      'now=2026-12-03T24:00',
      'now=2026-12-03',
      'from=2026-12-05&to=2026-12-01',
      'from=2026-12-01',
    ]) {
      expectStatus(await u1.c.get(`/schedules?${q}`), 400, 'VALIDATION_FAILED');
    }
    const r = await u1.c.get('/schedules?status=OVERDUE');
    assert.ok('now' in r.body.error.fields);
  });

  test('US-14 사후 조건: 목록 조회는 데이터를 바꾸지 않는다', async () => {
    const a = await listOf(u1.c);
    const b = await listOf(u1.c, { now: '2027-01-01T00:00' });
    assert.deepEqual(
      a.map(({ status, ...rest }) => (void status, rest)),
      b.map(({ status, ...rest }) => (void status, rest)),
    );
  });

  // ---------- US-15 ----------
  test('US-15 1·2단계: 월 뷰 2026-12 기간 조회 → S1~S7 모두(완료 S6 포함), 상태 필터 없음', async () => {
    const items = await listOf(u1.c, { from: '2026-12-01', to: '2026-12-31' });
    assert.deepEqual(keyOf(items), ['S6', 'S1', 'S3', 'S2', 'S4', 'S5', 'S7']);
    assert.deepEqual(await listOf(u1.c, { from: '2027-01-01', to: '2027-01-31' }), []);
  });

  test('US-15 3·4단계: 12-03 포함 주 → S1~S6(S2·S4 시각), 12-07 포함 주 → S7(SA-06 무관 구간)', async () => {
    // 일/월 시작 어느 쪽이든 포함되는 구간만 확인한다(SA-06)
    const week1 = await listOf(u1.c, { from: '2026-11-30', to: '2026-12-05' });
    assert.deepEqual(keyOf(week1), ['S6', 'S1', 'S3', 'S2', 'S4', 'S5']);
    const s2 = week1.find((i) => i.id === S.S2);
    assert.deepEqual([s2.startTime, s2.endTime], ['09:00', '10:00']);
    const s4 = week1.find((i) => i.id === S.S4);
    assert.deepEqual([s4.startTime, s4.endTime], ['14:00', '15:00']);
    const week2 = await listOf(u1.c, { from: '2026-12-07', to: '2026-12-12' });
    assert.deepEqual(keyOf(week2), ['S7']);
    assert.deepEqual(
      [week2[0].startDate, week2[0].startTime, week2[0].endDate, week2[0].endTime],
      ['2026-12-07', '13:00', '2026-12-08', '12:00'],
    );
  });

  test('US-15 5·6단계: 일 뷰 12-03 → S1, S2, S4 / 12-02 → S1, S3 / 12-08 → S7(종료일 겹침)', async () => {
    const day = (d) => listOf(u1.c, { from: d, to: d });
    assert.deepEqual(keyOf(await day('2026-12-03')), ['S1', 'S2', 'S4']);
    assert.deepEqual(keyOf(await day('2026-12-02')), ['S1', 'S3']);
    assert.deepEqual(keyOf(await day('2026-12-08')), ['S7']);
    assert.deepEqual(keyOf(await day('2026-12-01')), ['S6', 'S1']);
  });

  // ---------- US-09 ----------
  const seriesItems = async (seriesId, from = '2026-01-01', to = '2033-12-31') =>
    (await listOf(u1.c, { from, to })).filter((i) => i.seriesId === seriesId);

  test('US-09 1·2단계: 주 반복 자료구조 수업 → 시리즈 1개·회차 5개(모두 목요일), 12-03만 진행중', async () => {
    const r = await u1.c.post('/schedules', {
      title: '자료구조 수업',
      startDate: '2026-12-03',
      endDate: '2026-12-03',
      startTime: '09:00',
      endTime: '10:30',
      categoryId: cat['학교'],
      recurrence: { frequency: 'WEEKLY', untilDate: '2026-12-31' },
    });
    expectStatus(r, 201);
    assert.equal(r.body.frequency, 'WEEKLY');
    assert.equal(r.body.untilDate, '2026-12-31');
    assert.equal(r.body.occurrenceCount, 5);
    assert.equal(r.body.scheduleIds.length, 5);
    weekly = r.body;
    const items = await seriesItems(weekly.seriesId);
    assert.deepEqual(
      items.map((i) => i.startDate),
      ['2026-12-03', '2026-12-10', '2026-12-17', '2026-12-24', '2026-12-31'],
    );
    assert.deepEqual(
      items.map((i) => i.id),
      weekly.scheduleIds,
    );
    assert.ok(items.every((i) => new Date(`${i.startDate}T00:00Z`).getUTCDay() === 4));
    assert.ok(items.every((i) => i.frequency === 'WEEKLY' && i.startTime === '09:00'));
    assert.deepEqual(
      items.map((i) => i.status),
      ['IN_PROGRESS', 'NOT_STARTED', 'NOT_STARTED', 'NOT_STARTED', 'NOT_STARTED'],
    );
    const one = await u1.c.get(`/schedules/${weekly.scheduleIds[1]}`);
    assert.equal(one.body.seriesId, weekly.seriesId);
    assert.equal(one.body.frequency, 'WEEKLY');
  });

  const ALT = [
    [
      'A1 월 반복 31일 → 01-31, 03-31, 05-31',
      { startDate: '2027-01-31', endDate: '2027-01-31' },
      { frequency: 'MONTHLY', untilDate: '2027-06-30' },
      [['2027-01-31'], ['2027-03-31'], ['2027-05-31']],
    ],
    [
      'A2 연 반복 2028-02-29 → 2028·2032',
      { startDate: '2028-02-29', endDate: '2028-02-29' },
      { frequency: 'YEARLY', untilDate: '2032-12-31' },
      [['2028-02-29'], ['2032-02-29']],
    ],
    [
      'A3 기간 일정 주 반복 → 3회차, 각 2일(마지막 종료일은 반복 종료일 초과)',
      { startDate: '2026-12-05', endDate: '2026-12-06' },
      { frequency: 'WEEKLY', untilDate: '2026-12-19' },
      [
        ['2026-12-05', '2026-12-06'],
        ['2026-12-12', '2026-12-13'],
        ['2026-12-19', '2026-12-20'],
      ],
    ],
  ];
  for (const [name, dates, recurrence, expected] of ALT) {
    test(`US-09 ${name}`, async () => {
      const r = await u1.c.post('/schedules', { title: name.slice(0, 2), ...dates, recurrence });
      expectStatus(r, 201);
      assert.equal(r.body.occurrenceCount, expected.length);
      const items = await seriesItems(r.body.seriesId);
      assert.deepEqual(
        items.map((i) => [i.startDate, i.endDate]),
        expected.map(([s, e = s]) => [s, e]),
      );
      expectStatus(await u1.c.del(`/series/${r.body.seriesId}`), 204); // 세트 S 유지용 정리
    });
  }

  test('US-09 A4: 일 반복 2026-12-03~2027-12-03 → 366회차 허용', async () => {
    const r = await u1.c.post('/schedules', {
      title: 'A4',
      startDate: '2026-12-03',
      endDate: '2026-12-03',
      recurrence: { frequency: 'DAILY', untilDate: '2027-12-03' },
    });
    expectStatus(r, 201);
    assert.equal(r.body.occurrenceCount, 366);
    assert.equal((await seriesItems(r.body.seriesId)).length, 366);
    expectStatus(await u1.c.del(`/series/${r.body.seriesId}`), 204);
    expectStatus(await u1.c.get(`/schedules/${r.body.scheduleIds[0]}`), 404, 'NOT_FOUND');
  });

  test('US-09 E1~E4: 반복 종료일 비움·시작일보다 이름·367회차·HOURLY → 400, 시리즈·회차 미생성', async () => {
    const base = { title: 'E', startDate: '2026-12-03', endDate: '2026-12-03' };
    const before = (await listOf(u1.c, { from: '2026-01-01', to: '2033-12-31' })).length;
    for (const [recurrence, field] of [
      [{ frequency: 'WEEKLY' }, 'recurrence.untilDate'],
      [{ frequency: 'WEEKLY', untilDate: '' }, 'recurrence.untilDate'],
      [{ frequency: 'WEEKLY', untilDate: '2026-12-02' }, 'recurrence.untilDate'],
      [{ frequency: 'DAILY', untilDate: '2027-12-04' }, 'recurrence.untilDate'],
      [{ frequency: 'HOURLY', untilDate: '2026-12-31' }, 'recurrence.frequency'],
    ]) {
      const r = await u1.c.post('/schedules', { ...base, recurrence });
      expectStatus(r, 400, 'VALIDATION_FAILED');
      assert.ok(field in r.body.error.fields, `${field}: ${JSON.stringify(r.body)}`);
    }
    assert.equal((await listOf(u1.c, { from: '2026-01-01', to: '2033-12-31' })).length, before);
  });

  // ---------- US-10 ----------
  test('US-10 1·2단계: 독서 모임(S5) 조회 → 제목·학교·19:00~21:00로 수정, 시작 전', async () => {
    const g = await u1.c.get(`/schedules/${S.S5}`);
    expectStatus(g, 200);
    assert.equal(g.body.title, '독서 모임');
    assert.ok(!('status' in g.body));
    const r = await u1.c.put(`/schedules/${S.S5}`, {
      title: '독서 모임(2장)',
      startDate: '2026-12-04',
      endDate: '2026-12-04',
      startTime: '19:00',
      endTime: '21:00',
      categoryId: cat['학교'],
    });
    expectStatus(r, 200);
    assert.equal(r.body.title, '독서 모임(2장)');
    assert.equal(r.body.categoryId, cat['학교']);
    assert.deepEqual([r.body.startTime, r.body.endTime], ['19:00', '21:00']);
    assert.equal(r.body.createdAt, g.body.createdAt);
    assert.ok(Date.parse(r.body.updatedAt) >= Date.parse(g.body.updatedAt));
    assert.ok(!('status' in r.body));
    assert.equal((await listOf(u1.c)).find((i) => i.id === S.S5).status, 'NOT_STARTED');
  });

  test('US-10 3단계: 팀 회의(S2) 종일로 변경 → 시각 null, 진행중', async () => {
    const r = await u1.c.put(`/schedules/${S.S2}`, {
      title: '팀 회의',
      startDate: '2026-12-03',
      endDate: '2026-12-03',
      startTime: null,
      endTime: null,
      categoryId: cat['업무'],
    });
    expectStatus(r, 200);
    assert.deepEqual([r.body.startTime, r.body.endTime], [null, null]);
    assert.equal((await listOf(u1.c)).find((i) => i.id === S.S2).status, 'IN_PROGRESS');
  });

  test('US-10: categoryId 생략 수정 → 기본 카테고리, recurrence 키 → 400', async () => {
    const body = {
      title: '치과 예약',
      startDate: '2026-12-03',
      endDate: '2026-12-03',
      startTime: '14:00',
      endTime: '15:00',
    };
    const r = await u1.c.put(`/schedules/${S.S4}`, body);
    expectStatus(r, 200);
    assert.equal(r.body.categoryId, cat['기본']);
    const bad = await u1.c.put(`/schedules/${S.S4}`, {
      ...body,
      recurrence: { frequency: 'WEEKLY', untilDate: '2026-12-31' },
    });
    expectStatus(bad, 400, 'VALIDATION_FAILED');
  });

  test('US-10 A1: 12-10 회차 시각 10:00~11:30 수정 → 그 회차만 변경', async () => {
    const id = weekly.scheduleIds[1];
    const r = await u1.c.put(`/schedules/${id}`, {
      title: '자료구조 수업',
      startDate: '2026-12-10',
      endDate: '2026-12-10',
      startTime: '10:00',
      endTime: '11:30',
      categoryId: cat['학교'],
    });
    expectStatus(r, 200);
    assert.equal(r.body.seriesId, weekly.seriesId);
    const items = await seriesItems(weekly.seriesId);
    assert.deepEqual(
      items.map((i) => `${i.startDate} ${i.startTime}~${i.endTime}`),
      [
        '2026-12-03 09:00~10:30',
        '2026-12-10 10:00~11:30',
        '2026-12-17 09:00~10:30',
        '2026-12-24 09:00~10:30',
        '2026-12-31 09:00~10:30',
      ],
    );
  });

  test('US-10 A2: 같은 회차를 2026-12-11로 이동 → 시리즈 소속 유지(SA-05)', async () => {
    const id = weekly.scheduleIds[1];
    const r = await u1.c.put(`/schedules/${id}`, {
      title: '자료구조 수업',
      startDate: '2026-12-11',
      endDate: '2026-12-11',
      startTime: '10:00',
      endTime: '11:30',
      categoryId: cat['학교'],
    });
    expectStatus(r, 200);
    assert.equal(r.body.startDate, '2026-12-11');
    assert.equal(r.body.seriesId, weekly.seriesId);
    assert.equal(r.body.frequency, 'WEEKLY');
  });

  test('US-10 예외: US-07 E1~E3·US-08 E1~E3 입력으로 수정 → 400, 기존 값 유지', async () => {
    const before = (await u1.c.get(`/schedules/${S.S1}`)).body;
    const ok = {
      title: '기말 프로젝트',
      startDate: '2026-12-01',
      endDate: '2026-12-05',
      categoryId: cat['학교'],
    };
    for (const body of [
      { ...ok, title: '' },
      { ...ok, startDate: undefined },
      { ...ok, startDate: '2026-12-05', endDate: '2026-12-01' },
      { ...ok, startTime: '09:00' },
      {
        ...ok,
        startDate: '2026-12-03',
        endDate: '2026-12-03',
        startTime: '15:00',
        endTime: '14:00',
      },
      {
        ...ok,
        startDate: '2026-12-03',
        endDate: '2026-12-02',
        startTime: '09:00',
        endTime: '18:00',
      },
    ]) {
      expectStatus(await u1.c.put(`/schedules/${S.S1}`, body), 400, 'VALIDATION_FAILED');
    }
    assert.deepEqual((await u1.c.get(`/schedules/${S.S1}`)).body, before);
    expectStatus(await u1.c.put('/schedules/abc', ok), 404, 'NOT_FOUND');
  });

  // ---------- US-11 ----------
  const statusOf = async (id) => (await listOf(u1.c)).find((i) => i.id === id).status;

  test('US-11 1·2단계: 보고서 제출(S3) 완료 → 완료, 해제 → 지연', async () => {
    const r = await u1.c.patch(`/schedules/${S.S3}/completion`, { isCompleted: true });
    expectStatus(r, 200);
    assert.equal(r.body.isCompleted, true);
    assert.ok(!('status' in r.body));
    assert.equal(await statusOf(S.S3), 'DONE');
    expectStatus(await u1.c.patch(`/schedules/${S.S3}/completion`, { isCompleted: true }), 200); // 멱등
    expectStatus(await u1.c.patch(`/schedules/${S.S3}/completion`, { isCompleted: false }), 200);
    assert.equal(await statusOf(S.S3), 'OVERDUE');
  });

  test('US-11 3단계: 자료구조 수업 12-03 회차 완료 → 그 회차만 완료', async () => {
    expectStatus(
      await u1.c.patch(`/schedules/${weekly.scheduleIds[0]}/completion`, { isCompleted: true }),
      200,
    );
    const items = await seriesItems(weekly.seriesId);
    assert.deepEqual(
      items.map((i) => i.status),
      ['DONE', 'NOT_STARTED', 'NOT_STARTED', 'NOT_STARTED', 'NOT_STARTED'],
    );
  });

  test('US-11 4단계: 미래 일정 독서 모임 완료 → 완료, 해제 → 시작 전', async () => {
    expectStatus(await u1.c.patch(`/schedules/${S.S5}/completion`, { isCompleted: true }), 200);
    assert.equal(await statusOf(S.S5), 'DONE');
    expectStatus(await u1.c.patch(`/schedules/${S.S5}/completion`, { isCompleted: false }), 200);
    assert.equal(await statusOf(S.S5), 'NOT_STARTED');
  });

  test('US-11 검증: isCompleted가 boolean이 아니면 400, 없는 일정 404', async () => {
    for (const body of [{ isCompleted: 'true' }, { isCompleted: 1 }, {}]) {
      expectStatus(
        await u1.c.patch(`/schedules/${S.S5}/completion`, body),
        400,
        'VALIDATION_FAILED',
      );
    }
    expectStatus(
      await u1.c.patch('/schedules/999999999/completion', { isCompleted: true }),
      404,
      'NOT_FOUND',
    );
  });

  // ---------- US-13 ----------
  test('US-13 2단계: 12-17 회차 "이 회차만" 삭제 → 나머지 4개 유지', async () => {
    expectStatus(await u1.c.del(`/schedules/${weekly.scheduleIds[2]}`), 204);
    const items = await seriesItems(weekly.seriesId);
    assert.deepEqual(
      items.map((i) => i.startDate),
      ['2026-12-03', '2026-12-11', '2026-12-24', '2026-12-31'],
    );
  });

  test('US-13 3단계: "시리즈 전체" 삭제 → 완료·수정된 회차 포함 모두 삭제, 재삭제 404', async () => {
    expectStatus(await u1.c.del(`/series/${weekly.seriesId}`), 204);
    assert.deepEqual(await seriesItems(weekly.seriesId), []);
    for (const id of weekly.scheduleIds) {
      expectStatus(await u1.c.get(`/schedules/${id}`), 404, 'NOT_FOUND');
    }
    expectStatus(await u1.c.del(`/series/${weekly.seriesId}`), 404, 'NOT_FOUND');
  });

  test('US-13 A1: 회차가 1개 남은 시리즈에서 "이 회차만" 삭제 → 시리즈도 삭제', async () => {
    const r = await u1.c.post('/schedules', {
      title: 'A1 시리즈',
      startDate: '2026-12-03',
      endDate: '2026-12-03',
      recurrence: { frequency: 'WEEKLY', untilDate: '2026-12-10' },
    });
    expectStatus(r, 201);
    const [a, b] = r.body.scheduleIds;
    expectStatus(await u1.c.del(`/schedules/${a}`), 204);
    expectStatus(await u1.c.get(`/schedules/${b}`), 200);
    expectStatus(await u1.c.del(`/schedules/${b}`), 204);
    expectStatus(await u1.c.del(`/series/${r.body.seriesId}`), 404, 'NOT_FOUND');
  });

  // ---------- 카테고리 이름 변경·삭제(P1 FR-07, BE-18) ----------
  test('FR-07: 카테고리 이름 변경 200, 기본 변경 400, 중복 409, 없는 id 404', async () => {
    const r = await u1.c.patch(`/categories/${cat['업무']}`, { name: '회사' });
    expectStatus(r, 200);
    assert.deepEqual(r.body, { id: cat['업무'], name: '회사', isDefault: false });
    assert.equal((await listOf(u1.c)).find((i) => i.id === S.S3).categoryName, '회사');
    expectStatus(await u1.c.patch(`/categories/${cat['업무']}`, { name: '업무' }), 200);
    expectStatus(
      await u1.c.patch(`/categories/${cat['기본']}`, { name: '기본2' }),
      400,
      'VALIDATION_FAILED',
    );
    expectStatus(
      await u1.c.patch(`/categories/${cat['업무']}`, { name: '학교' }),
      409,
      'CATEGORY_NAME_TAKEN',
    );
    expectStatus(
      await u1.c.patch(`/categories/${cat['업무']}`, { name: '' }),
      400,
      'VALIDATION_FAILED',
    );
    expectStatus(await u1.c.patch('/categories/999999999', { name: 'x' }), 404, 'NOT_FOUND');
  });

  test('FR-07·BR-13: 카테고리 삭제 → 소속 일정·반복 회차가 기본으로 이동, 기본 삭제 400', async () => {
    const tmp = await u1.c.post('/categories', { name: '임시' });
    expectStatus(tmp, 201);
    const single = await u1.c.post('/schedules', {
      title: '임시 일정',
      startDate: '2026-12-10',
      endDate: '2026-12-10',
      categoryId: tmp.body.id,
    });
    const series = await u1.c.post('/schedules', {
      title: '임시 반복',
      startDate: '2026-12-10',
      endDate: '2026-12-10',
      categoryId: tmp.body.id,
      recurrence: { frequency: 'DAILY', untilDate: '2026-12-12' },
    });
    expectStatus(series, 201);
    expectStatus(await u1.c.del(`/categories/${tmp.body.id}`), 204);
    for (const id of [single.body.id, ...series.body.scheduleIds]) {
      assert.equal((await u1.c.get(`/schedules/${id}`)).body.categoryId, cat['기본']);
    }
    assert.ok(!(await u1.c.get('/categories')).body.some((c) => c.id === tmp.body.id));
    expectStatus(await u1.c.del(`/categories/${tmp.body.id}`), 404, 'NOT_FOUND');
    expectStatus(await u1.c.del(`/categories/${cat['기본']}`), 400, 'VALIDATION_FAILED');
    // 세트 S 외 데이터 정리
    expectStatus(await u1.c.del(`/schedules/${single.body.id}`), 204);
    expectStatus(await u1.c.del(`/series/${series.body.seriesId}`), 204);
  });

  // ---------- US-17 ----------
  test('US-17 준비: U2 가입·로그인, 카테고리 영업(Y)·일정 분기 보고(X)·반복 시리즈(Z)', async () => {
    expectStatus(
      await u2.c.post('/auth/signup', { email: u2.email, password: u2.password, name: u2.name }),
      201,
    );
    expectStatus(await login(u2.c, u2.email, u2.password), 200);
    const y = await u2.c.post('/categories', { name: '영업' });
    expectStatus(y, 201);
    const x = await u2.c.post('/schedules', {
      title: '분기 보고',
      startDate: '2026-12-03',
      endDate: '2026-12-03',
      categoryId: y.body.id,
    });
    expectStatus(x, 201);
    const z = await u2.c.post('/schedules', {
      title: '주간 영업 회의',
      startDate: '2026-12-01',
      endDate: '2026-12-01',
      recurrence: { frequency: 'WEEKLY', untilDate: '2026-12-29' },
    });
    expectStatus(z, 201);
    Object.assign(u2Data, {
      X: x.body.id,
      Y: y.body.id,
      Z: z.body.seriesId,
      zIds: z.body.scheduleIds,
    });
    // 학교는 U1·U2 따로 가질 수 있다(BR-12는 사용자 안 중복만)
    expectStatus(await u2.c.post('/categories', { name: '학교' }), 201);
  });

  test('US-17 1~5단계: U1이 U2의 일정 X·시리즈 Z에 조회·수정·완료·삭제 → 모두 같은 404', async () => {
    const { X, Z, zIds } = u2Data;
    const body = { title: '탈취', startDate: '2026-12-03', endDate: '2026-12-03' };
    for (const r of [
      await u1.c.get(`/schedules/${X}`),
      await u1.c.put(`/schedules/${X}`, body),
      await u1.c.patch(`/schedules/${X}/completion`, { isCompleted: true }),
      await u1.c.del(`/schedules/${X}`),
      await u1.c.del(`/schedules/${zIds[0]}`),
      await u1.c.del(`/series/${Z}`),
      await u1.c.get('/schedules/999999999'),
      await u1.c.del('/series/999999999'),
    ]) {
      assert.equal(r.status, 404);
      assert.deepEqual(r.body, NOT_FOUND);
    }
  });

  test('US-17 E1: U1이 U2 카테고리 Y로 등록·수정 → 404, 미생성·미변경 / Y 이름 변경·삭제 404', async () => {
    const { Y } = u2Data;
    const before = await listOf(u1.c);
    const body = { title: '침범', startDate: '2026-12-03', endDate: '2026-12-03', categoryId: Y };
    expectStatus(await u1.c.post('/schedules', body), 404, 'NOT_FOUND');
    expectStatus(
      await u1.c.post('/schedules', {
        ...body,
        recurrence: { frequency: 'DAILY', untilDate: '2026-12-05' },
      }),
      404,
      'NOT_FOUND',
    );
    expectStatus(await u1.c.put(`/schedules/${S.S1}`, body), 404, 'NOT_FOUND');
    expectStatus(await u1.c.patch(`/categories/${Y}`, { name: '탈취' }), 404, 'NOT_FOUND');
    expectStatus(await u1.c.del(`/categories/${Y}`), 404, 'NOT_FOUND');
    assert.deepEqual(await listOf(u1.c), before);
  });

  test('US-17 확인: U1 목록·캘린더·카테고리에 U2 데이터 없음, 카테고리 필터 Y → 빈 목록', async () => {
    assert.deepEqual(keyOf(await listOf(u1.c)), ['S6', 'S1', 'S3', 'S2', 'S4', 'S5', 'S7']);
    assert.deepEqual(keyOf(await listOf(u1.c, { from: '2026-12-01', to: '2026-12-31' })), [
      'S6',
      'S1',
      'S3',
      'S2',
      'S4',
      'S5',
      'S7',
    ]);
    assert.deepEqual(await listOf(u1.c, { categoryId: u2Data.Y }), []);
    assert.deepEqual(
      (await u1.c.get('/categories')).body.map((c) => c.name),
      ['기본', '학교', '업무'],
    );
  });

  test('US-17 사후 조건: U2 데이터는 그대로', async () => {
    const x = await u2.c.get(`/schedules/${u2Data.X}`);
    expectStatus(x, 200);
    assert.equal(x.body.title, '분기 보고');
    assert.equal(x.body.isCompleted, false);
    assert.equal(x.body.categoryId, u2Data.Y);
    const items = await listOf(u2.c);
    assert.equal(items.length, 1 + u2Data.zIds.length);
  });

  // ---------- US-16 ----------
  const b2 = client();

  test('US-16 E1: 틀린 비밀번호로 탈퇴 → 400 INVALID_PASSWORD, 데이터·로그인 유지', async () => {
    expectStatus(await login(b2, u1.email, u1.password), 200); // 브라우저 B2
    expectStatus(await u1.c.del('/users/me', { password: 'wrongpass1' }), 400, 'INVALID_PASSWORD');
    expectStatus(await u1.c.del('/users/me', {}), 400, 'VALIDATION_FAILED');
    assert.equal((await listOf(u1.c)).length, 7);
  });

  test('US-16 3단계: 탈퇴 204, RefreshToken 쿠키 삭제', async () => {
    const r = await u1.c.del('/users/me', { password: u1.password });
    expectStatus(r, 204);
    assert.equal(r.setCookies.length, 1);
    assert.equal(u1.c.jar.size, 0);
    assert.equal(u1.c.auth.accessToken, undefined);
  });

  test('US-16 4단계: B2의 유효한 AccessToken 요청 401, 갱신도 401', async () => {
    expectStatus(await b2.get('/schedules'), 401, UNAUTHORIZED);
    expectStatus(await b2.post('/auth/token/refresh'), 401, UNAUTHORIZED);
  });

  test('US-16 5단계: 탈퇴한 계정 로그인 → US-02와 같은 401', async () => {
    const a = await login(client(), u1.email, u1.password);
    const b = await login(client(), `nobody-${RUN}@example.com`, 'password123');
    expectStatus(a, 401, UNAUTHORIZED);
    assert.deepEqual(a.body, b.body);
  });

  test('US-16 6단계: 같은 이메일 재가입 → 일정 0건, 카테고리 기본 1개', async () => {
    u1.c = client();
    u1.password = 'password123';
    expectStatus(
      await u1.c.post('/auth/signup', { email: u1.email, password: u1.password, name: u1.name }),
      201,
    );
    expectStatus(await login(u1.c, u1.email, u1.password), 200);
    assert.deepEqual(await listOf(u1.c), []);
    const cats = (await u1.c.get('/categories')).body;
    assert.deepEqual(
      cats.map((c) => [c.name, c.isDefault]),
      [['기본', true]],
    );
    // 이전 계정의 일정 id는 새 계정에도 보이지 않는다
    expectStatus(await u1.c.get(`/schedules/${S.S1}`), 404, 'NOT_FOUND');
  });

  test('US-16 사후 조건: U2 데이터 영향 없음', async () => {
    assert.equal((await listOf(u2.c)).length, 1 + u2Data.zIds.length);
  });

  test('US-16 정리: 재가입 U1·U2 탈퇴 → 로그인 불가', async () => {
    for (const u of [u1, u2]) {
      expectStatus(await u.c.del('/users/me', { password: u.password }), 204);
      expectStatus(await login(client(), u.email, u.password), 401, UNAUTHORIZED);
    }
  });
});
