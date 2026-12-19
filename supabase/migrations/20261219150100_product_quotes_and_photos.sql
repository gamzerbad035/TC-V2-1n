alter table public.cooperative_services add column images jsonb not null default '[]'::jsonb
  check(jsonb_typeof(images)='array' and jsonb_array_length(images)<=4);
alter table public.loans add column pricing_snapshot jsonb;
alter table public.loan_repayment_schedules add column fee_amount numeric(18,2) not null default 0 check(fee_amount>=0);

-- Small, optimised catalogue photos only. The product APIs store opaque links, never the bytes.
create table public.product_photos(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 webp text not null check(length(webp) between 16 and 524288),
 created_at timestamptz not null default now()
);
create index product_photos_org on public.product_photos(organization_id,created_at);
alter table public.product_photos enable row level security;
revoke all on public.product_photos from public,anon,authenticated;
grant select,insert,delete on public.product_photos to service_role;
-- Clean abandoned drafts for this cooperative only, leaving time for an open editor.
create function public.expire_product_drafts() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 delete from public.product_photos p where p.organization_id=new.organization_id and p.created_at < now()-interval '2 days'
 and not exists(select 1 from public.loan_types l where l.organization_id=p.organization_id and l.images ? ('/api/upload?photo='||p.id))
 and not exists(select 1 from public.cooperative_services s where s.organization_id=p.organization_id and
   (s.images ? ('/api/upload?photo='||p.id) or s.image_url='/api/upload?photo='||p.id));
 return new;
end $$;
revoke all on function public.expire_product_drafts() from public,anon,authenticated;
create trigger clean_product_drafts after insert on public.product_photos for each row execute function public.expire_product_drafts();
