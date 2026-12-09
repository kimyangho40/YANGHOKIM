-- =====================================================================
-- 되돌리기: 신용상태_credit_flags_컬럼추가.sql
-- 실행: node scripts/run-sql.js 신용상태_credit_flags_컬럼추가_rollback.sql
-- ⚠️ 표시해 둔 체납·연체·회생·파산 값이 사라진다.
-- ⚠️ 코드(App.js)를 먼저 되돌린 뒤 실행할 것 — 코드가 남은 채 컬럼만 지우면 「상태」 칸 저장이 400 으로 실패한다.
-- =====================================================================
alter table public.companies drop constraint if exists companies_credit_flags_chk;
alter table public.companies drop column if exists credit_flags;
select 'credit_flags 제거 완료' as status;
