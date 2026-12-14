-- ════════════════════════════════════════════════════════════════════════
-- 법인등록번호 — companies.corp_number 추가 (2026-12-14, 고객 요청)
--   업체 상세 「기본정보」 사업자등록번호 옆 칸. 선택 입력(개인사업자는 없음).
--   형식: 앱이 110111-1234567 로 하이픈을 넣어 저장한다. CHECK 제약은 걸지 않는다
--   (형식이 어긋난 값 하나 때문에 저장 전체가 400으로 실패하는 일을 막기 위해 — 계약상태 컬럼과 같은 판단).
--   기본값 없음 → 기존 업체는 전부 null(빈 칸)로 시작. 백필 불필요.
-- 보안: 기존 companies 에 컬럼만 추가 → RLS·GRANT 그대로 상속. 새 anon 경로 없음.
-- 롤백: alter table public.companies drop column if exists corp_number;  (입력된 값 사라짐)
-- ════════════════════════════════════════════════════════════════════════
begin;
  set local lock_timeout = '3s';
  alter table public.companies add column if not exists corp_number text;
  comment on column public.companies.corp_number is '법인등록번호(13자리, 110111-1234567). 선택 입력 — 개인사업자는 null';
commit;

select '법인등록번호 컬럼 추가 완료' as result,
       (select data_type from information_schema.columns
         where table_schema='public' and table_name='companies' and column_name='corp_number') as type,
       (select count(*) from public.companies where corp_number is not null) as filled;
