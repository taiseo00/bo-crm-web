# 이슈 매니지먼트 시스템 (웹)

회사 **내부 홈페이지·포털**에 올라가는 **이슈 관리** 프론트엔드입니다.  
업무 이슈의 등록·배정·상태 관리, 주간 회의 안건, 완료 이슈 내재화, 알림 등을 담당하는 **사내 전용** 애플리케이션입니다.

> 외부 공개 대상이 아니며, 사내망·VPN 등 회사에서 허용한 경로로만 접근하도록 합니다.

---

## 주요 기능

- **대시보드** – 사용자별 이슈 요약, 캘린더 뷰, 최근/진행 중 이슈
- **이슈 목록** – 필터·정렬·상세 보기·생성·수정
- **AS 이슈** – AS 요청 등록·완료 처리(권한에 따름)
- **회의 안건** – 미해결 이슈를 회의 안건으로 관리, 완료 처리
- **완료된 이슈** – 내재화된 이슈 이력 조회·재오픈
- **알림** – 이슈 생성·상태 변경·의견 추가 알림
- **관리자** – 총괄 관리자 전용: 유저 관리, 사이트 관리

---

## 기술 스택

- **React 19** + **TypeScript** + **Vite 7**
- **Tailwind CSS 4**, **Radix UI**, **Framer Motion**, **Lucide React**
- **React Router 7**, **React Context**(AppContext), **Redux Toolkit**, **TanStack React Query**

---

## 개발 환경

### 필요 환경

- **Node.js** 18 이상 (LTS 권장)
- **npm** 9 이상

### 소스 받기

사내 Git 저장소에서 `bo-cms-web` 저장소를 클론한 뒤 프로젝트 루트에서 의존성을 설치합니다.

```bash
cd bo-cms-web
npm install
```

### 개발 서버 실행

```bash
npm run dev
```

브라우저에서 **http://localhost:5173/cms/** 로 접속합니다.

### 빌드

```bash
npm run build
```

`dist/` 폴더에 프로덕션 빌드가 생성됩니다. 배포는 **회사 웹 서버 정책**에 따라 `/cms/` 경로로 정적 파일을 서빙하면 됩니다.

### 기타 명령어

| 명령어 | 설명 |
|--------|------|
| `npm run preview` | 빌드 결과를 로컬에서 미리 보기 |
| `npm run build:check` | TypeScript 검사 후 빌드 |
| `npm run lint` | ESLint 실행 |

---

## API 연동 (백엔드)

개발 서버 실행 시 `/api` 요청은 **http://localhost:8080** 으로 프록시됩니다.  
백엔드(`bo-cms-op` 등)를 8080 포트에서 띄우면 로컬에서 API 연동이 가능합니다.

### 로그인 API

- **엔드포인트**: `POST /auth/login` (프록시 후 `http://localhost:8080/auth/login`)
- **요청**: `{ username: string, password: string }`
- **응답**: `{ user: User, token?: string }` 또는 `{ user: User, accessToken?: string }`
- 토큰이 있으면 `Authorization: Bearer {token}` 헤더로 이후 API 요청에 자동 첨부됩니다.

---

## 프로젝트 구조 요약

```
src/
├── main.tsx, App.tsx     # 진입점, 라우팅
├── components/            # 공통 컴포넌트 (Header, Sidebar, 모달 등)
├── pages/                 # 페이지 (Dashboard, IssueList, MeetingAgendas 등)
├── context/AppContext.tsx # 전역 상태 (인증, 이슈, 알림 등)
├── lib/                   # API 훅, QueryClient, 유틸
├── store/, features/      # Redux (보조)
├── types/, constants/, utils/
```

상세 구조는 **src/** 폴더와 각 파일 주석을 참고하세요.

---

## 문의

계정·배포·백엔드 연동·권한 정책은 **회사 IT/해당 시스템 담당자**에게 문의하시기 바랍니다.
