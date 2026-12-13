-- The registration endpoint now supplies a bounded trial only after email verification.
-- An older production trigger activated every pending trial insert without any dates.
-- Leave historical accounts and explicit pending review records untouched.
drop trigger if exists trg_auto_approve_trial on public.organizations;
