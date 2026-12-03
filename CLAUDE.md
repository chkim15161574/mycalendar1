## MyCalendar 애플리케이션 최상위 지침

## 반드시 준수할 사항

- 모든 응답은 한국어로 할 것
- 지시한 작업이외는 수행하지 말 것
- 오버엔지니어링 금지

## 문서 목록

| 문서                                                                     | 내용                                                                                           |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| [docs/1-domain-definition.md](docs/1-domain-definition.md)               | 도메인 정의서: 용어, 엔티티, 상태 규칙, 비즈니스 규칙(BR), 유스케이스(UC), 가정·미결           |
| [docs/2-PRD.md](docs/2-PRD.md)                                           | PRD: KPI, 범위, 기능 요구(FR), 화면(SC), 비기능 요구(NFR), 기술 스택, 마일스톤                 |
| [docs/3-user-scenario.md](docs/3-user-scenario.md)                       | 사용자 시나리오(US-01~18)와 테스트 데이터(U1·U2, S1~S7)                                        |
| [docs/4-wireframes.md](docs/4-wireframes.md)                             | 화면 SC-01~07 와이어프레임, 다이얼로그, 화면 흐름                                              |
| [docs/5-project-principle.md](docs/5-project-principle.md)               | 프로젝트 구조 설계 원칙: 레이어, 네이밍, API 경로, 오류 형식, 테스트, 환경 변수, 디렉토리 구조 |
| [docs/6-arch-diagram.md](docs/6-arch-diagram.md)                         | 기술 아키텍처 다이어그램과 주요 처리 시퀀스                                                    |
| [docs/7-erd.md](docs/7-erd.md)                                           | ERD: 테이블 정의, 제약·인덱스, 삭제·무결성 규칙                                                |
| [docs/8-plan.md](docs/8-plan.md)                                         | 작업 실행 계획(WBS): DB·BE·FE Task, 완료 조건, 선행 관계                                       |
| [docs/9-style.md](docs/9-style.md)                                       | 스타일 가이드: 색상·타이포그래피·컴포넌트·간격 토큰(와이어프레임의 시각 디자인 기준)          |
| [docs/usecase.md](docs/usecase.md)                                       | 유스케이스 다이어그램                                                                          |
| [docs/내정보.svg](docs/내정보.svg)                                       | SC-06 내 정보 화면 SVG 와이어프레임                                                            |
| [backend/db/migrations/001_init.sql](backend/db/migrations/001_init.sql) | DB 스키마 DDL (구 `backend/schema.sql`, DB-01에서 이관)                                        |
| [backend/swagger.yaml](backend/swagger.yaml)                             | API 명세 (OpenAPI 3.0.3)                                                                       |
| [backend/test/scenario.e2e.js](backend/test/scenario.e2e.js) | 사용자 시나리오(US-01~18) 기반 종합 API 테스트. 실행 중인 서버 대상이며 `npm test`에는 포함되지 않음. 실행: `cd backend && E2E_BASE_URL=http://localhost:3000/api node --test test/scenario.e2e.js` |
