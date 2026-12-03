// 사용자 지시: 주요 지점 이벤트 로그(요청 로그와 같은 JSON 한 줄).
// P-09, NFR-16: fields에는 userId·scheduleId·categoryId·seriesId·reason만. 비밀번호·해시·토큰·쿠키·이메일·본문·제목·설명 금지
export function logEvent(level, msg, fields = {}) {
  console.log(JSON.stringify({ level, msg, ...fields }));
}
