# 지점관리 (시범용)

여러 매장의 **발주 요청, 매출 마감 보고, 오픈·마감 체크리스트**를 휴대폰 한 화면에서 모아 보는 모바일 웹앱입니다.

> [!WARNING]
> **이 명세는 가상 데이터로 만든 견본입니다.**
> [`docs/스아게_요구사항_샘플.json`](docs/스아게_요구사항_샘플.json)의 답변(`answers`)과 개발 명세(`build`)는 모두 실제 미팅 결과가 아닌 가상 데이터에 근거합니다.
> 아래 내용은 **확정된 요구사항이 아니며**, 개발을 시작해 보기 위한 초안입니다. 실제 미팅 후 JSON과 이 문서를 함께 고쳐야 합니다.
> 확인이 필요한 가정은 [확인할 가정](#확인할-가정) 절에 모아 두었습니다.

- 1차 목표: 가상 답변을 바탕으로 기본 동작을 하는 모바일 웹앱을 만들어 배포한다. **시연과 검토용이며 실제 매장 데이터는 넣지 않는다.**
- 일정(가상): 12주 안에 A매장 시범 운영
- 다음 미팅: 2027-01-14

## 지금 상태: 클릭해 보는 목업

> [!NOTE]
> 지금 배포된 버전은 **서버 없이 브라우저 안에서만 동작하는 목업**입니다.
> 데이터는 가상이고 그 브라우저의 localStorage에만 저장됩니다. 다른 기기와 공유되지 않습니다.

- 주소: https://suage-prj-demo.slvrcods22.workers.dev
- 로그인: 비밀번호 없이 예시 계정을 골라 들어갑니다. 실제 버전에서는 이메일과 비밀번호로 바뀝니다.
  - 사장님 예시 (모든 매장), 점장 예시 (A매장), 직원 예시 A (A매장), 직원 예시 B (B매장)
  - 신규 직원 예시: 승인 대기 화면을 보여 주는 비활성 계정입니다. 사장님 계정의 관리 → 직원에서 켤 수 있습니다.
- 로그인 화면의 **"예시 데이터 처음으로 되돌리기"** 버튼으로 처음 상태로 돌아갑니다.
- 처음 상태의 지점 현황: 매출 합계 2,133,000원, 3곳 중 2곳 보고, 대기 발주 1건, B매장 "미입력".

목업도 명세의 권한 규칙을 따릅니다(`src/lib/mockDb.ts`). 직원은 지점 현황을 볼 수 없고, 발주 완료는 사장님만 할 수 있습니다. 다른 사람이 한 체크나 다른 직원이 쓴 매출은 고칠 수 없습니다.

### 실제 버전과 다른 점

| 항목 | 목업 | 실제 버전 (아래 명세) |
| --- | --- | --- |
| 데이터 | 브라우저 localStorage | Supabase Postgres |
| 로그인 | 예시 계정 고르기 | 이메일과 비밀번호 (Supabase Auth) |
| 권한 | 프런트 코드에서 흉내 | DB의 RLS와 함수 |
| 여러 기기 | 공유 안 됨 | 공유됨 |

실제 버전용 DB 설계는 이미 `supabase/migrations`에 있습니다. 테이블, RLS, 함수, 트리거가 들어 있습니다. 그 설계를 확인하는 테스트는 `tests/db`에 있고, GitHub Actions의 "DB 설계 테스트 (수동 실행)"으로 돌릴 수 있습니다. 아직 한 번도 돌리지 않았습니다.

### 로컬에서 실행

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # 단위 테스트 (목업 권한 규칙, 금액, 영업일, 지점 현황 계산)
npm run build      # 타입 검사 + 빌드 + 빌드 결과물 키 검사
```

### 배포 (Cloudflare Workers Static Assets)

```sh
npx wrangler login   # 처음 한 번
npm run deploy       # 빌드 후 wrangler deploy
```

`wrangler.jsonc`의 `not_found_handling: single-page-application` 덕분에 `/status` 같은 주소를 직접 열어도 404가 나지 않습니다.

## 목차

1. [배경](#배경)
2. [사용자와 역할](#사용자와-역할)
3. [기능 범위](#기능-범위)
4. [기술 스택](#기술-스택)
5. [환경 변수](#환경-변수)
6. [업무 규칙](#업무-규칙)
7. [데이터베이스](#데이터베이스)
8. [권한 (RLS)](#권한-rls)
9. [인증](#인증)
10. [화면](#화면)
11. [디자인](#디자인)
12. [예시 데이터](#예시-데이터)
13. [개발 단계](#개발-단계)
14. [인수 조건](#인수-조건)
15. [사람이 해야 하는 설정](#사람이-해야-하는-설정)
16. [운영 메모](#운영-메모)
17. [확인할 가정](#확인할-가정)
18. [개발 진행 규칙](#개발-진행-규칙)

---

## 배경

| 항목 | 내용 (가상) |
| --- | --- |
| 지금 겪는 문제 | 발주할 재료를 단톡방에 적다 보니 다른 대화에 묻혀 빠뜨리는 일이 생긴다 |
| 지금 쓰는 도구 | 카톡, 종이, 포스. 발주와 매출은 마감 후 단톡방에 적고, 오픈·마감 확인은 종이에 표시한다 |
| 바라는 것 | 매장에 없어도 오늘 발주, 매출, 마감 여부를 휴대폰 한 화면에서 보고 싶다 |
| 적용 범위 | 일부 매장. 3곳(A·B·C매장), 첫 적용은 A매장 |
| 사용 기기 | 개인 휴대폰, 매장 태블릿 |
| 매장마다 품목 | 같음 |
| 다룰 수 없는 정보 | 레시피, 고객 정보, 주민등록번호, 계좌번호 |

## 사용자와 역할

| 역할 id | 이름 | 인원(가상) | 하는 일 | 볼 수 있는 것 | 매장 지정 |
| --- | --- | --- | --- | --- | --- |
| `owner` | 사장님 | 1 | 지점 현황 확인, 발주 완료 처리, 품목·체크리스트·직원 관리 | 모든 매장의 모든 정보 | 없음 (`store_id = null`) |
| `manager` | 점장·매니저 | 3 | 자기 매장 발주 요청과 매출 보고 확인, 직원 업무 전부 | 자기 매장 정보와 매출 | 필수 |
| `staff` | 직원·알바 | 8 | 오픈·마감 체크, 발주 요청, 매출 마감 보고 | 자기 매장의 체크리스트와 발주. 매출은 본인이 오늘 쓴 보고만 | 필수 |

## 기능 범위

### 1차에 만드는 기능

| 기능 | 중요도 | 지금 방식 → 앱에서 | 입력 | 처리자 |
| --- | --- | --- | --- | --- |
| 발주 요청 | 상 (가장 먼저) | 재료 확인 → 단톡방에 적기 → 사장님이 거래처에 주문 | 품목, 수량, 전달할 말 | 사장님이 완료 처리 |
| 매출 마감 보고 | 상 | 포스 마감 → 금액 확인 → 단톡방에 보고 | 카드·현금·배달앱 금액, 특이사항 (합계 자동) | 사장님 |
| 지점 현황 | 상 | 매장마다 카톡으로 물어본다 | 없음 (다른 화면 입력을 모아 보여 줌) | 사장님 |
| 오픈·마감 체크리스트 | 상 | 벽에 붙은 종이에 표시 | 항목 체크 | 점장·매니저 |
| 로그인 | 상 | 없음 | 이메일, 비밀번호 | 사장님이 매장과 역할을 정해야 사용 가능 |

- 발주는 마감 근무자가 오후 10시까지 요청한다. 품목은 실제로 약 30개지만 1차에는 예시 6개로 시작한다.
- 1차에는 알림이 없다. 모든 확인은 지점 현황 화면에서 한다.

### 시안 검토 의견 (가상)

- 발주 요청: 이대로 좋음. 내가 보낸 지난 요청도 볼 수 있으면 좋겠다.
- 매출 보고: 이대로 좋음.
- 지점 현황: 날짜를 바꿔 지난 기록도 보고 싶다. → `/status`에 날짜 고르기를 넣었다.

### 만들지 않는 기능 (outOfScope)

공지사항, 인수인계 메모, 근무표, 재고·유통기한, 업무 매뉴얼, 거래처 자동 발주, 포스·배달앱 연동, 출퇴근·급여, 푸시 알림, 앱스토어 앱, 앱 안에서 계정 생성, 로고.

> 공지사항·인수인계(중요도 중)는 2차에서 검토한다.

## 기술 스택

| 구분 | 선택 |
| --- | --- |
| 프런트엔드 | React + TypeScript + Vite, 클라이언트 렌더링 SPA |
| 라우팅 | React Router |
| 데이터 | `@supabase/supabase-js`를 브라우저에서 직접 사용. 별도 API 서버 없음 |
| 스타일 | 일반 CSS와 CSS 변수. UI 라이브러리 없음 |
| 백엔드 | Supabase (Postgres, Auth, Row Level Security) |
| 호스팅 | Cloudflare Workers Static Assets |
| 저장소 | GitHub 비공개 저장소 |
| CI | GitHub Actions에서 타입 검사, 테스트, 빌드. 배포는 Cloudflare Workers Builds(GitHub 연동)가 맡는다 |
| Node | 현재 LTS |

- 패키지는 설치 시점의 안정 버전을 쓰고 lockfile을 커밋한다.

### Wrangler 설정

| 키 | 값 |
| --- | --- |
| `assets.directory` | `./dist` |
| `assets.not_found_handling` | `single-page-application` |
| `compatibility_date` | 작업 당일 날짜 |
| `main` | 없음 (정적 파일만 제공) |

## 환경 변수

| 이름 | 설명 |
| --- | --- |
| `VITE_SUPABASE_URL` | 빌드할 때 필요. 로컬은 `.env.local`, 배포는 Cloudflare 빌드 변수 |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_`로 시작하는 공개용 키. 예전 anon 키는 쓰지 않는다 |

- `.env.example`에는 이름만 적는다.
- `.env.local`은 `.gitignore`에 넣는다.

> [!CAUTION]
> 다음 값은 **프런트엔드 코드와 저장소 어디에도** 넣지 않는다:
> `sb_secret_` 키, `service_role` 키, DB 비밀번호, Supabase access token, 시연 계정 비밀번호.

## 업무 규칙

| 규칙 | 내용 |
| --- | --- |
| 시간대 | `Asia/Seoul` |
| 영업일 | 새벽 5시에 바뀐다. 새벽 1시 마감 보고는 전날 영업일로 저장한다. DB 함수 `current_business_date()`가 `(now() at time zone 'Asia/Seoul' - interval '5 hours')::date`로 계산하고, 프런트는 이 함수를 불러 쓴다 |
| 금액 | 원 단위 정수, 음수 금지. 화면에는 천 단위 쉼표 |
| 매출 합계 | 총매출 = 카드 + 현금 + 배달앱. DB generated column으로 계산하고 직접 입력받지 않는다 |
| 발주 | 최소 1개 품목, 수량 > 0. 상태는 `requested → done` 또는 `requested → cancelled`만 허용. 취소는 요청한 본인이나 사장님, 완료는 사장님만 |
| 매출 수정 | 직원은 본인이 쓴 현재 영업일 보고만 고칠 수 있다. 고칠 때마다 이전 값과 새 값을 기록한다 |
| 매출 중복 | 같은 매장·같은 영업일 보고는 하나뿐. 이미 있으면 "이미 보고된 날짜입니다"라고 알린다 |
| 새 계정 | `is_active=false`, `role=staff`로 시작. 사장님이 매장과 역할을 정하고 켜야 데이터를 볼 수 있다 |

## 데이터베이스

- 스키마: `public`
- 마이그레이션: Supabase CLI (`supabase/migrations`)

### Enum

| 이름 | 값 |
| --- | --- |
| `app_role` | `owner`, `manager`, `staff` |
| `checklist_kind` | `open`, `close` |
| `order_status` | `requested`, `done`, `cancelled` |

### 테이블

```mermaid
erDiagram
    stores ||--o{ profiles : "store_id"
    stores ||--o{ checklist_items : ""
    stores ||--o{ checklist_checks : ""
    stores ||--o{ order_requests : ""
    stores ||--o{ sales_reports : ""
    checklist_items ||--o{ checklist_checks : "item_id"
    order_requests ||--|{ order_request_lines : "request_id"
    order_items ||--o{ order_request_lines : "order_item_id"
    sales_reports ||--o{ sales_report_logs : "report_id"
    profiles ||--o{ checklist_checks : "checked_by"
    profiles ||--o{ order_requests : "requested_by / closed_by"
    profiles ||--o{ sales_reports : "reported_by"
    profiles ||--o{ sales_report_logs : "changed_by"
```

<details>
<summary><b>stores</b> — 매장</summary>

| 컬럼 | 타입 | 제약 |
| --- | --- | --- |
| `id` | uuid | PK, `gen_random_uuid()` |
| `name` | text | not null, unique |
| `is_active` | boolean | not null, 기본 `true` |
| `created_at` | timestamptz | not null, 기본 `now()` |
</details>

<details>
<summary><b>profiles</b> — 사용자 프로필</summary>

| 컬럼 | 타입 | 제약 |
| --- | --- | --- |
| `id` | uuid | PK, → `auth.users.id` (on delete cascade) |
| `display_name` | text | not null |
| `role` | app_role | not null, 기본 `staff` |
| `store_id` | uuid | → `stores.id` |
| `is_active` | boolean | not null, 기본 `false` |
| `created_at` | timestamptz | not null, 기본 `now()` |

- check: `is_active = false or role = 'owner' or store_id is not null`
</details>

<details>
<summary><b>checklist_items</b> — 체크리스트 항목</summary>

| 컬럼 | 타입 | 제약 |
| --- | --- | --- |
| `id` | uuid | PK, `gen_random_uuid()` |
| `store_id` | uuid | not null, → `stores.id` |
| `kind` | checklist_kind | not null |
| `title` | text | not null |
| `sort_order` | integer | not null, 기본 `0` |
| `is_active` | boolean | not null, 기본 `true` |
</details>

<details>
<summary><b>checklist_checks</b> — 체크 기록</summary>

| 컬럼 | 타입 | 제약 |
| --- | --- | --- |
| `id` | uuid | PK, `gen_random_uuid()` |
| `item_id` | uuid | not null, → `checklist_items.id` |
| `store_id` | uuid | not null, → `stores.id` |
| `business_date` | date | not null |
| `checked_by` | uuid | not null, → `profiles.id` |
| `checked_at` | timestamptz | not null, 기본 `now()` |

- unique: (`item_id`, `business_date`)
- `store_id`는 item의 `store_id`와 같아야 한다. 복합 외래키나 트리거로 막는다.
</details>

<details>
<summary><b>order_items</b> — 발주 품목 (모든 매장 공통)</summary>

| 컬럼 | 타입 | 제약 |
| --- | --- | --- |
| `id` | uuid | PK, `gen_random_uuid()` |
| `name` | text | not null, unique |
| `unit` | text | not null |
| `sort_order` | integer | not null, 기본 `0` |
| `is_active` | boolean | not null, 기본 `true` |
</details>

<details>
<summary><b>order_requests</b> — 발주 요청</summary>

| 컬럼 | 타입 | 제약 |
| --- | --- | --- |
| `id` | uuid | PK, `gen_random_uuid()` |
| `store_id` | uuid | not null, → `stores.id` |
| `business_date` | date | not null |
| `status` | order_status | not null, 기본 `requested` |
| `note` | text | 최대 500자 |
| `requested_by` | uuid | not null, → `profiles.id` |
| `created_at` | timestamptz | not null, 기본 `now()` |
| `closed_by` | uuid | → `profiles.id` |
| `closed_at` | timestamptz | |

- index: (`store_id`, `business_date`), (`status`)
</details>

<details>
<summary><b>order_request_lines</b> — 발주 요청 품목</summary>

| 컬럼 | 타입 | 제약 |
| --- | --- | --- |
| `id` | uuid | PK, `gen_random_uuid()` |
| `request_id` | uuid | not null, → `order_requests.id` (on delete cascade) |
| `order_item_id` | uuid | not null, → `order_items.id` |
| `item_name` | text | not null, 요청 당시 이름 |
| `unit` | text | not null, 요청 당시 단위 |
| `quantity` | integer | not null, `between 1 and 999` |

- unique: (`request_id`, `order_item_id`)
</details>

<details>
<summary><b>sales_reports</b> — 매출 마감 보고</summary>

| 컬럼 | 타입 | 제약 |
| --- | --- | --- |
| `id` | uuid | PK, `gen_random_uuid()` |
| `store_id` | uuid | not null, → `stores.id` |
| `business_date` | date | not null |
| `card` | bigint | not null, 기본 `0`, `>= 0` |
| `cash` | bigint | not null, 기본 `0`, `>= 0` |
| `delivery` | bigint | not null, 기본 `0`, `>= 0` |
| `total` | bigint | generated: `card + cash + delivery` |
| `note` | text | 최대 500자 |
| `reported_by` | uuid | not null, → `profiles.id` |
| `created_at` | timestamptz | not null, 기본 `now()` |
| `updated_at` | timestamptz | not null, 기본 `now()` |

- unique: (`store_id`, `business_date`)
</details>

<details>
<summary><b>sales_report_logs</b> — 매출 수정 기록</summary>

| 컬럼 | 타입 | 제약 |
| --- | --- | --- |
| `id` | uuid | PK, `gen_random_uuid()` |
| `report_id` | uuid | not null, → `sales_reports.id` |
| `changed_by` | uuid | not null, → `profiles.id` |
| `changed_at` | timestamptz | not null, 기본 `now()` |
| `before` | jsonb | not null |
| `after` | jsonb | not null |

- 트리거로만 쌓인다. 앱에서 직접 쓰거나 지울 수 없다.
</details>

### 함수

| 함수 | 용도 |
| --- | --- |
| `current_business_date()` → date | 현재 영업일 (새벽 5시 기준) |
| `my_role()`, `my_store_id()` | RLS 도우미. `is_active`인 본인 프로필만 본다. profiles 정책의 무한 재귀를 피하려고 `security definer`로 만든다 |
| `handle_new_user()` | `auth.users`에 새 계정이 생기면 profiles 행을 만든다. 역할과 매장은 `user_metadata`에서 읽지 않는다 |
| `create_order_request(p_store_id, p_note, p_lines jsonb)` | 요청과 품목을 한 트랜잭션으로 저장. 권한·활성 품목·수량을 함수 안에서 검사하고, 요청자와 영업일은 서버에서 정한다 |
| `close_order_request(p_id, p_status)` | 상태 변경 규칙과 권한을 검사하고 `closed_by`, `closed_at`을 남긴다 |

함수 안전 규칙:

- `security definer` 함수는 `search_path`를 빈 값으로 고정하고 객체 이름에 스키마를 붙인다.
- `public`과 `anon`의 execute 권한을 회수하고, 필요한 함수만 `authenticated`에 준다.

## 권한 (RLS)

반드시 지킬 것:

- 모든 테이블에 RLS를 켠다.
- 새 테이블은 Data API에 자동으로 열리지 않으므로, 마이그레이션에서 `authenticated`에 필요한 GRANT를 직접 준다.
- `anon`에는 어떤 테이블 권한도 주지 않는다.
- 화면에서 버튼을 숨기는 것만으로 권한을 처리하지 않는다.

공통 조건: `is_active`인 계정만 허용. staff와 manager는 자기 `store_id` 행만, owner는 모든 매장.

| 테이블 | select | insert | update | delete |
| --- | --- | --- | --- | --- |
| `stores` | owner 전체, 나머지는 자기 매장 | owner | owner | 없음 |
| `profiles` | 본인은 비활성이어도 자기 행, owner 전체, manager는 자기 매장 | 트리거만 | owner만 | 없음 |
| `checklist_items` | 자기 매장 | owner | owner | 없음 (`is_active`로 숨김) |
| `checklist_checks` | 자기 매장 | 자기 매장, 현재 영업일, `checked_by`는 본인 | 없음 | 현재 영업일의 본인 체크만 |
| `order_items` | 활성 계정 전체 | owner | owner | 없음 (`is_active`로 숨김) |
| `order_requests`, `order_request_lines` | 자기 매장 | `create_order_request` 함수만 | `close_order_request` 함수만 | 없음 |
| `sales_reports` | owner 전체, manager 자기 매장, staff는 본인이 쓴 현재 영업일 보고만 | 자기 매장, 현재 영업일, `reported_by`는 본인 | owner, 자기 매장 manager, staff는 본인의 현재 영업일 보고만. `store_id`·`business_date`·`reported_by`는 바꿀 수 없음 | 없음 |
| `sales_report_logs` | owner 전체, manager 자기 매장 | 트리거만 | 없음 | 없음 |

- `profiles`: 본인이 자기 역할·매장·활성 상태를 바꿀 수 없어야 한다. 마지막 활성 owner는 끄거나 강등할 수 없다.

## 인증

- 방법: 이메일과 비밀번호
- 공개 회원가입: **끔**
- 계정 생성: 1차에는 관리자가 Supabase 대시보드에서 만든다. 앱 안에서 계정을 만드는 기능은 넣지 않는다.
- 비활성 계정은 "사장님 승인을 기다리고 있습니다" 화면만 본다.

### 첫 사장님 계정 만들기

1. Supabase 대시보드 → **Authentication → Users → Add user**에서 사장님 계정을 만든다. (`handle_new_user()` 트리거가 `role=staff`, `is_active=false`인 profiles 행을 만든다.)
2. **SQL Editor**에서 아래 SQL을 실행해 owner로 바꾸고 켠다. 이메일은 실제로 만든 계정으로 바꾼다.

   ```sql
   update public.profiles
   set role = 'owner',
       store_id = null,
       is_active = true
   where id = (select id from auth.users where email = 'owner@example.com');
   ```

3. 앱에 로그인해 `/admin`에서 다른 계정의 매장·역할·활성 상태를 정한다.

## 화면

| 경로 | 이름 | 역할 | 주요 요소 | 상태·동작 |
| --- | --- | --- | --- | --- |
| `/login` | 로그인 | 모두 | 이메일, 비밀번호, 로그인 버튼 | 틀린 정보, 네트워크 오류 |
| `/` | 첫 화면 | owner, manager, staff | — | owner·manager는 `/status`, staff는 `/checklist`로 보낸다 |
| `/checklist` | 오픈·마감 체크리스트 | owner, manager, staff | 오픈/마감 전환, 항목 체크, 체크한 사람과 시각, 진행 수 | |
| `/orders/new` | 발주 요청 | owner, manager, staff | 품목 찾기, 품목별 − 수량 +, 전달할 말, "n개 품목 요청 보내기" 버튼 | 고른 품목이 없으면 버튼 비활성, 보내는 중에는 두 번 눌리지 않음 |
| `/orders` | 발주 내역 | owner, manager, staff | 상태별 목록, 요청 상세, owner만 보이는 "발주 완료로 바꾸기", 요청 취소 | |
| `/sales` | 매출 마감 보고 | owner, manager, staff | 카드, 현금, 배달앱, 자동 합계, "포스 금액과 같은지 확인했어요" 체크, 특이사항, "마감 보고 보내기" 버튼 | 확인 체크 전에는 버튼 비활성, 이미 보고됨, 고치기 |
| `/status` | 지점 현황 | owner, manager | 날짜 고르기(기본값 현재 영업일), 매출 합계와 "n곳 중 n곳 보고", 매장별 매출·보고 여부·체크리스트 진행·대기 발주 수, 확인할 발주 목록 | manager는 자기 매장만. 보고 없는 매장은 0원이 아니라 "미입력" |
| `/admin` | 관리 | owner | 발주 품목 추가·수정·숨김, 체크리스트 항목 추가·수정·숨김, 직원 이름·매장·역할·활성 상태 | |

모든 화면 공통 상태: 불러오는 중, 비어 있음, 오류와 다시 시도, 권한 없음, 로그인 만료, 저장 실패 시 입력값 유지.

## 디자인

- 휴대폰 우선. **360px 너비에서 가로 스크롤이 없어야 한다.** 태블릿에서도 쓸 수 있어야 한다.
- 참고 시안: [Figma](https://www.figma.com/design/5S4wFk1qo44He8NAVdfvke)

| CSS 변수(예) | 값 | 용도 |
| --- | --- | --- |
| `--color-primary` | `#C31F13` | 상단 바, 주요 버튼 |
| `--color-background` | `#FFFFFF` | 배경 |
| `--color-text` | `#1C1A19` | 본문 |
| `--color-sub-text` | `#66605D` | 보조 글자 |
| `--color-line` | `#DDD7D4` | 구분선 |
| `--color-soft-background` | `#F6F2F0` | 연한 배경 |
| `--color-done` | `#3E6B2B` | 완료 상태 |

규칙:

- 상단은 primary 바탕에 흰 글자
- 모서리 반경 3~4px
- 버튼과 체크 영역은 높이 44px 이상
- 상태를 색만으로 구분하지 않고 글자도 함께 쓴다
- 이모지를 쓰지 않는다
- 색은 CSS 변수로 두어 나중에 바꿀 수 있게 한다
- 로고: 사용 허락 전이므로 스아게 로고를 넣지 않는다. 앱 이름은 **"지점관리 (시범용)"**

## 예시 데이터

> 모두 가상 데이터입니다. 실제 매장 이름, 금액, 직원 이름을 넣지 않습니다.

- 매장: A매장, B매장, C매장
- 매장별 체크리스트
  - 오픈: 가스와 전기 확인, 냉장고 온도 확인, 재료 상태 확인, 테이블과 바닥 정리, 포스 켜기
  - 마감: 가스 잠금, 남은 재료 정리, 설거지와 주방 청소, 포스 마감, 문단속
- 발주 품목: 닭다리(박스), 브로콜리(kg), 쌀 20kg(포), 단호박(통), 가지(kg), 연근(kg)

### 시연 계정

| 이메일 | 이름 | 역할 | 매장 |
| --- | --- | --- | --- |
| `owner@example.com` | 사장님 예시 | owner | — |
| `manager-a@example.com` | 점장 예시 | manager | A매장 |
| `staff-a@example.com` | 직원 예시 A | staff | A매장 |
| `staff-b@example.com` | 직원 예시 B | staff | B매장 |

비밀번호는 만드는 사람이 직접 정하고, 저장소나 요구사항 파일에 적지 않는다.

### 오늘 예시와 기대 결과

| 매장 | 체크 완료 | 카드 | 현금 | 배달앱 | 합계 | 발주 |
| --- | --- | --- | --- | --- | --- | --- |
| A매장 | 10 | 842,000 | 96,000 | 215,000 | 1,153,000 | 대기 1건 (닭다리 2, 브로콜리 3, 쌀 20kg 1) |
| B매장 | 8 | 미입력 | | | | 없음 |
| C매장 | 10 | 700,000 | 80,000 | 200,000 | 980,000 | 없음 |

지점 현황 기대값: 매출 합계 **2,133,000원**, **3곳 중 2곳 보고**, 대기 발주 **1건**.

## 개발 단계

각 단계의 완료 조건을 확인한 뒤 커밋한다.

| 단계 | 이름 | 작업 | 완료 조건 |
| --- | --- | --- | --- |
| 1 | 뼈대 | 프로젝트 생성, 환경 변수, 라우팅과 공통 화면, GitHub Actions | 로컬 빌드와 CI가 통과한다 |
| 2 | DB와 권한 | 마이그레이션, RLS와 GRANT, 함수와 트리거, 예시 데이터, 권한 테스트 | 인수 조건의 권한 항목이 자동 테스트로 통과한다 |
| 3 | 로그인과 관리 | 로그인, 승인 대기, 관리 화면 | 역할별로 들어갈 수 있는 화면이 다르다 |
| 4 | 직원 업무 | 체크리스트, 발주 요청과 내역, 매출 보고 | 직원 계정으로 하루 업무를 끝까지 할 수 있다 |
| 5 | 지점 현황 | 현황 화면, 발주 완료 처리 | 예시 데이터로 기대값과 같은 숫자가 나온다 |
| 6 | 배포 | Supabase 운영 프로젝트에 마이그레이션 적용, Cloudflare와 GitHub 연결, README 정리 | 배포 주소에서 새로고침해도 화면이 열리고 인수 조건을 모두 통과한다 |

## 인수 조건

### 권한

- [ ] 로그인하지 않으면 어떤 테이블도 읽을 수 없다
- [ ] A매장 직원은 B매장의 발주, 체크리스트, 매출을 API로 직접 요청해도 볼 수 없다
- [ ] 직원은 자기 `role`, `store_id`, `is_active`를 바꿀 수 없다
- [ ] 직원은 다른 직원이 쓴 매출 보고를 볼 수 없다
- [ ] 직원은 발주를 완료로 바꿀 수 없다
- [ ] 비활성 계정은 자기 프로필 말고는 아무것도 볼 수 없다
- [ ] `reported_by`, `requested_by`, `checked_by`를 다른 사람으로 넣으면 거부된다

### 기능

- [ ] 수량 0인 품목만 있으면 발주를 보낼 수 없다
- [ ] 842000 + 96000 + 215000은 1,153,000원으로 표시된다
- [ ] 같은 매장과 영업일에 매출을 두 번 보고할 수 없다
- [ ] 매출을 고치면 이전 값과 새 값이 기록된다
- [ ] 한국 시간 새벽 1시 보고는 전날 영업일로, 새벽 5시 보고는 당일 영업일로 저장된다
- [ ] 보고하지 않은 매장은 "미입력"으로 나온다

### 배포

- [ ] `/status` 주소를 직접 열어도 404가 나오지 않는다
- [ ] 빌드 결과물에 `sb_secret_` 또는 `service_role` 키가 없다
- [ ] 360px 너비에서 가로 스크롤이 없다

## 사람이 해야 하는 설정

계정 생성, 키 발급, 결제, 대시보드 설정은 사람이 직접 한다.

1. GitHub 비공개 저장소 만들기
2. Supabase 프로젝트를 만들고 공개 회원가입 끄기
3. Supabase 대시보드에서 시연 계정 만들기 ([첫 사장님 계정 만들기](#첫-사장님-계정-만들기) 참고)
4. Cloudflare에서 GitHub 저장소를 연결하고 다음을 설정하기
   - 빌드 명령: `npm run build`
   - 배포 명령: `npx wrangler deploy`
   - 빌드 변수: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`
5. Supabase Auth의 Site URL을 배포 주소로 바꾸기

## 운영 메모

- Supabase 무료 프로젝트는 일주일 정도 사용이 적으면 멈출 수 있다. 시연 전날 열어 보고, 실제 운영 전에는 유료 전환과 백업을 검토한다.
- 실제 매장에서 쓰기 전에 직원 개인정보 안내와 매출 접근 권한을 사장님과 확정한다.
- 서버 관리: 사장님 (가상) / 점검: 사장님, 2주에 한 번 30분 (가상)
- 운영비: 무료 구간에서 시작 (가상). 비용 부담, 유지보수, 소유권은 협의 필요.

## 확인할 가정

다음 미팅(2027-01-14)에서 확인한다.

- [ ] 매장 수와 이름
- [ ] 사장님 한 분이 모든 매장을 운영하는지
- [ ] 매장마다 품목이 같은지
- [ ] 영업일이 새벽 5시에 바뀌는 기준이 맞는지
- [ ] 직원이 매출을 어디까지 봐도 되는지
- [ ] 발주 완료 처리를 점장도 할 수 있는지
- [ ] 스아게 색과 로고 사용 허락
- [ ] 포스에서 매출을 이미 휴대폰으로 볼 수 있는지

사장님께 받을 것:

- [ ] 실제 발주 품목과 단위 목록
- [ ] 포스에서 매출을 휴대폰으로 볼 수 있는지 확인
- [ ] 로고와 색 사용 허락

## 개발 진행 규칙

- `answers`는 문진표 원본 답변이고 `build`는 그 답변을 개발용으로 풀어 쓴 명세다. 둘이 다르면 `build`를 따르고 차이를 알린다.
- 개발 단계 순서대로 진행하고, 단계마다 완료 조건을 확인한 뒤 커밋한다.
- [만들지 않는 기능](#만들지-않는-기능-outofscope)은 만들지 않는다.
- 화면 문구, 오류 메시지, README는 한국어로 쓴다. 코드 이름은 영어로 쓴다.
- 설정 방법이 기억과 다르면 공식 문서를 따른다.

---

원본 요구사항: [`docs/스아게_요구사항_샘플.json`](docs/스아게_요구사항_샘플.json) (저장 시각 2026-12-31, 견본)
