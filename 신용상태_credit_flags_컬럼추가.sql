-- =====================================================================
-- 기업목록 「상태」 칸 — 체납·연체·회생·파산 표시 (2026-12-09)
-- 대상 테이블: public.companies (기존 테이블에 컬럼 1개 추가 · 새 테이블 0개)
-- 실행: node scripts/run-sql.js 신용상태_credit_flags_컬럼추가.sql
-- 되돌리기: 신용상태_credit_flags_컬럼추가_rollback.sql · 검증: 신용상태_credit_flags_컬럼추가_검증.sql
--
-- 왜: 경기가 나빠 체납·연체·회생 기업이 늘었다. 기업목록에서 바로 표시하고 싶다(김양호 대표 요청).
-- 값: App.js CREDIT_FLAG_OPTIONS 의 key(체납·연체·회생·파산)만 담는 문자열 배열. 여러 개 동시 가능.
-- ⚠️ 기존 행은 빈 배열이 된다(표시 없음) — 화면에 보이는 변화 0.
-- ⚠️ 멱등 — 여러 번 실행해도 안전하다.
-- =====================================================================

alter table public.companies add column if not exists credit_flags jsonb not null default '[]'::jsonb;

alter table public.companies drop constraint if exists companies_credit_flags_chk;
alter table public.companies add constraint companies_credit_flags_chk
  check (jsonb_typeof(credit_flags) = 'array'
         and credit_flags <@ '["체납","연체","신용회복","회생","파산"]'::jsonb);

comment on column public.companies.credit_flags is '체납·연체·회생·파산 표시(문자열 배열) — App.js CREDIT_FLAG_OPTIONS 어휘만 저장';

select 'credit_flags 컬럼 준비 완료' as status;
