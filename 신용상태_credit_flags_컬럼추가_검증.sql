-- 검증: 신용상태_credit_flags_컬럼추가.sql — 전부 pass 여야 정상. (run-sql.js 는 결과 하나만 찍으므로 SELECT 하나로 묶었다 — CLAUDE.md 2-2)
with col as (
  select data_type, is_nullable, column_default from information_schema.columns
   where table_schema = 'public' and table_name = 'companies' and column_name = 'credit_flags'
)
select json_build_object(
  '1_컬럼_존재_jsonb', (select case when count(*) = 1 and max(data_type) = 'jsonb' then 'pass' else 'FAIL' end from col),
  '2_notnull_기본값_빈배열', (select case when is_nullable = 'NO' and column_default like '''[]''%' then 'pass' else 'FAIL: ' || is_nullable || ' / ' || coalesce(column_default,'null') end from col),
  '3_제약', (select case when count(*) = 1 then 'pass' else 'FAIL: ' || count(*) end from pg_constraint
              where conrelid = 'public.companies'::regclass and conname = 'companies_credit_flags_chk'),
  '4_어휘밖_값_0', (select case when count(*) = 0 then 'pass' else 'FAIL: ' || count(*) end from public.companies
              where not (credit_flags <@ '["체납","연체","신용회복","회생","파산"]'::jsonb)),
  '5_RLS_켜짐', (select case when relrowsecurity then 'pass' else 'FAIL' end from pg_class where oid = 'public.companies'::regclass),
  '6_anon_컬럼권한_0', (select case when count(*) = 0 then 'pass' else 'FAIL: ' || count(*) end from information_schema.column_privileges
              where table_schema = 'public' and table_name = 'companies' and grantee = 'anon' and column_name = 'credit_flags'),
  '7_표시된_기업수', (select count(*) from public.companies where credit_flags <> '[]'::jsonb),
  '8_행수', (select json_build_object('전체', count(*), '살아있음', count(*) filter (where deleted_at is null)) from public.companies)
) as 검증;
