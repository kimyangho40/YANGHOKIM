-- =====================================================================
-- 기업목록 「상태」 칸에 "신용회복" 추가 (2026-12-12)
-- 실행: node scripts/run-sql.js 신용상태_신용회복_추가.sql
-- 검증: 신용상태_credit_flags_컬럼추가_검증.sql (어휘 5개로 갱신됨)
-- 되돌리기: 신용회복 값이 있는 행을 먼저 지운 뒤 신용상태_credit_flags_컬럼추가.sql 의 옛 제약(4개)로 다시 걸 것.
-- 제약만 넓힌다 — 기존 값은 그대로, 화면 변화는 App.js 배포 후.
-- ⚠️ 멱등 — 여러 번 실행해도 안전하다.
-- =====================================================================
alter table public.companies drop constraint if exists companies_credit_flags_chk;
alter table public.companies add constraint companies_credit_flags_chk
  check (jsonb_typeof(credit_flags) = 'array'
         and credit_flags <@ '["체납","연체","신용회복","회생","파산"]'::jsonb);
comment on column public.companies.credit_flags is '체납·연체·신용회복·회생·파산 표시(문자열 배열) — App.js CREDIT_FLAG_OPTIONS 어휘만 저장';
select 'credit_flags 제약에 신용회복 추가 완료' as status;
