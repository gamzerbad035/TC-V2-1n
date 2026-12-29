-- Server-only configuration, with independent tenant checks for branch membership.
create table public.cooperative_branches (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 2 and 80),
 active boolean not null default true,
 unique (organization_id,id)
);
create unique index cooperative_branch_names on public.cooperative_branches(organization_id,lower(btrim(name)));
create table public.cooperative_branch_members (
 member_id uuid primary key references public.members(id) on delete cascade,
 organization_id uuid not null,
 branch_id uuid not null,
 foreign key(organization_id,branch_id) references public.cooperative_branches(organization_id,id)
);
create index cooperative_branch_roster on public.cooperative_branch_members(organization_id,branch_id);
create function public.check_branch_membership() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.members m where m.id=new.member_id and m.organization_id=new.organization_id for share)
   then raise exception 'invalid_branch_member'; end if;
 if not exists(select 1 from public.cooperative_branches b where b.id=new.branch_id and b.organization_id=new.organization_id and b.active for share)
   then raise exception 'invalid_branch'; end if;
 return new;
end $$;
revoke all on function public.check_branch_membership() from public,anon,authenticated;
create trigger check_branch_membership before insert or update on public.cooperative_branch_members for each row execute function public.check_branch_membership();
create function public.check_branch_archive() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if not new.active and exists(select 1 from public.cooperative_branch_members where organization_id=new.organization_id and branch_id=new.id)
   then raise exception 'branch_not_empty'; end if;
 return new;
end $$;
revoke all on function public.check_branch_archive() from public,anon,authenticated;
create trigger check_branch_archive before update of active on public.cooperative_branches for each row execute function public.check_branch_archive();
create table public.cooperative_branding (
 organization_id uuid primary key references public.organizations(id) on delete cascade,
 accent text not null check(accent ~ '^#[a-fA-F0-9]{6}$'),
 logo text check(logo is null or (length(logo)<150000 and logo like 'data:image/png;base64,%'))
);
create table public.cooperative_summary_keys (
 organization_id uuid primary key references public.organizations(id) on delete cascade,
 digest text not null unique check(digest ~ '^[0-9a-f]{64}$'),
 suffix text not null check(length(suffix)=6),
 expires_at timestamptz not null,
 issued_at timestamptz not null default now()
);
alter table public.cooperative_branches enable row level security;
alter table public.cooperative_branch_members enable row level security;
alter table public.cooperative_branding enable row level security;
alter table public.cooperative_summary_keys enable row level security;
revoke all on public.cooperative_branches,public.cooperative_branch_members,public.cooperative_branding,public.cooperative_summary_keys from public,anon,authenticated,service_role;
grant select,insert,update on public.cooperative_branches to service_role;
grant select,insert,update,delete on public.cooperative_branch_members,public.cooperative_branding,public.cooperative_summary_keys to service_role;
