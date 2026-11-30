-- 되돌리기: 서류 자동분류 금고 함수 제거 (Vault 값은 따로: delete from vault.secrets where name in ('doc_intake_secret','doc_intake_apply'))
drop function if exists public.doc_intake_config();
