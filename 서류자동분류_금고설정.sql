-- =====================================================================
-- 📥 받은 서류 자동분류 — Edge Function `doc-intake` 가 공유키·스위치를 Vault 에서 꺼내는 함수 (2026-11-30)
-- 실행: node scripts/run-sql.js 서류자동분류_금고설정.sql   /   되돌리기: 서류자동분류_금고설정_rollback.sql
--
-- 🔐 값은 이 파일에 없다(저장소가 public). 저장소 밖 임시 SQL 로 한 번만 넣고 바로 지울 것:
--      select vault.create_secret('<긴 무작위 문자열>', 'doc_intake_secret', '서류 자동분류 Apps Script 공유키');
--      select vault.create_secret('off', 'doc_intake_apply', '서류 자동분류 — on 이면 서류현황 수령완료 자동 반영');
--    시험이 끝나 자동 반영을 켤 때: vault.update_secret(<doc_intake_apply id>, 'on')
-- 🔐 함수는 service_role 만 실행할 수 있다(anon·authenticated·public 0). 공유키를 직원 브라우저가 볼 수 없다.
-- 새 테이블 0개 · 기존 테이블 변경 0건.
-- =====================================================================
create or replace function public.doc_intake_config()
returns json
language sql
security definer
set search_path = ''
as $$
  select json_build_object(
    'secret', (select decrypted_secret from vault.decrypted_secrets where name = 'doc_intake_secret' limit 1),
    'apply',  coalesce((select decrypted_secret from vault.decrypted_secrets where name = 'doc_intake_apply' limit 1), 'off')
  );
$$;

revoke all on function public.doc_intake_config() from public, anon, authenticated;
grant execute on function public.doc_intake_config() to service_role;

comment on function public.doc_intake_config() is '서류 자동분류 Edge Function(doc-intake) 전용 — 공유키·자동반영 스위치. service_role 만 실행';
