# mycalendar 유스케이스 다이어그램

출처: [1-domain-definition.md](1-domain-definition.md) 6장 (v0.8). 유스케이스 추가·변경 시 이 다이어그램도 함께 갱신한다.

```mermaid
flowchart LR
    Visitor["👤 방문자"]
    User["👤 사용자"]

    subgraph mycalendar["mycalendar 시스템"]
        direction TB
        UC01(["UC-01 회원가입"])
        UC02(["UC-02 로그인"])
        UC03(["UC-03 로그아웃"])
        UC04(["UC-04 내 정보 조회·수정"])
        UC05(["UC-05 카테고리 관리"])
        UC06(["UC-06 일정 등록"])
        UC07(["UC-07 일정 목록 조회"])
        UC08(["UC-08 캘린더 뷰 조회"])
        UC09(["UC-09 일정 수정"])
        UC10(["UC-10 일정 완료 처리"])
        UC11(["UC-11 일정 삭제"])
        UC12(["UC-12 회원 탈퇴"])
    end

    Visitor --- UC01
    Visitor --- UC02

    User --- UC03
    User --- UC04
    User --- UC05
    User --- UC06
    User --- UC07
    User --- UC08
    User --- UC09
    User --- UC10
    User --- UC11
    User --- UC12

    Visitor -. "로그인 후 (BR-01)" .-> User
```

| 액터   | 유스케이스    | 비고                                          |
| ------ | ------------- | --------------------------------------------- |
| 방문자 | UC-01, UC-02  | 로그인하면 사용자가 된다 (BR-01).             |
| 사용자 | UC-03 ~ UC-12 | 자신의 일정·카테고리만 다룬다 (BR-05, BR-18). 반복 일정은 UC-06(등록)·UC-09(수정)·UC-10(완료)·UC-11(삭제)에 포함된다. |
