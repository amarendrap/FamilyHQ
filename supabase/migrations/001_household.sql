-- Fresh installation only. Provision members separately through a trusted administrator.
begin;
create table public.hq_state(id int primary key check(id=1),rev int not null default 0, payload text);
insert into public.hq_state(id) values(1);
create table public.hq_access(email text primary key, display text not null, level text not null, activation text, expires timestamptz default now()+interval '7 days', uid uuid unique);
alter table public.hq_state enable row level security;
alter table public.hq_access enable row level security;
revoke all on public.hq_access,public.hq_state from public, anon, authenticated;
grant select,update on public.hq_state,public.hq_access to service_role;
insert into storage.buckets(id,name,public) values('familyhq','familyhq',false);
commit;
