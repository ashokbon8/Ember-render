begin;
-- Provision only by authorized maintenance. No client role can change the binding.
create table ember_private.owner_binding (
 singleton boolean primary key default true check(singleton),
 user_id uuid unique not null references auth.users(id) on delete cascade,
 verified_email text not null check(verified_email=lower(verified_email)),
 gateway_sha256 bytea not null check(octet_length(gateway_sha256)=32)
);
create table ember_private.public_settings(singleton boolean primary key default true check(singleton),options jsonb not null default '{}');
insert into ember_private.public_settings default values;
create table ember_private.owner_log(created_at timestamptz not null default now(),event text not null);
alter table ember_private.owner_binding enable row level security;
alter table ember_private.public_settings enable row level security;
alter table ember_private.owner_log enable row level security;
revoke all on all tables in schema ember_private from public,anon,authenticated;

create function public.ember_resources() returns jsonb language sql stable security definer set search_path=''
 as 'select options from ember_private.public_settings where singleton';
revoke all on function public.ember_resources() from public;
grant execute on function public.ember_resources() to anon,authenticated;

create function public.ember_manage(proof text, operation text, settings jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare claims jsonb:=(select auth.jwt());who uuid:=(select auth.uid());
begin
 if length(proof)<40 or claims->>'aal' is distinct from 'aal2' or not exists(
  select from ember_private.owner_binding b join auth.users u on u.id=b.user_id
  join auth.sessions s on s.user_id=u.id and s.id::text=claims->>'session_id'
  where b.singleton and b.user_id=who and b.verified_email=lower(u.email) and b.verified_email=lower(claims->>'email')
  and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<now())
  and b.gateway_sha256=sha256(convert_to(proof,'UTF8'))
  and s.aal::text='aal2' and (s.not_after is null or s.not_after>now())
  and s.created_at>now()-interval '8 hours'
  and exists(select from auth.mfa_factors f where f.user_id=u.id and f.factor_type::text='totp' and f.status::text='verified')
  and exists(select from jsonb_array_elements(claims->'amr') a where a->>'method'='totp' and to_timestamp((a->>'timestamp')::bigint)>now()-case when operation='update' then interval '5 minutes' else interval '8 hours' end)
 ) then raise exception 'denied' using errcode='42501';end if;
 if operation='update' then
  if settings is null or jsonb_typeof(settings)<>'object' or settings-array['phone','description','announcement','professionalApproved','media']<>'{}'::jsonb
   or not (settings ?& array['phone','description','announcement','professionalApproved','media'])
   or jsonb_typeof(settings->'phone')<>'string' or jsonb_typeof(settings->'description')<>'string'
   or jsonb_typeof(settings->'announcement')<>'string' or jsonb_typeof(settings->'media')<>'string'
   or jsonb_typeof(settings->'professionalApproved')<>'boolean'
   or (settings->>'phone'<>'' and settings->>'phone'!~ '^\+[1-9][0-9]{7,14}$')
   or length(settings->>'description')>120 or length(settings->>'announcement')>200
   or settings->>'media' not in ('dew','dusk','both') then raise exception 'invalid';end if;
  update ember_private.public_settings set options=settings where singleton;
 elsif operation not in ('overview','logout','mfa') or operation is null then raise exception 'invalid';end if;
 insert into ember_private.owner_log(event) values(operation);
 delete from ember_private.owner_log where created_at<now()-interval '30 days';
 return jsonb_build_object('users',(select count(*) from auth.users where deleted_at is null),
 'resources',(select options from ember_private.public_settings where singleton),
 'logs',(select jsonb_agg(x) from (select event,created_at from ember_private.owner_log order by created_at desc limit 40) x));
end $$;
revoke all on function public.ember_manage(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.ember_manage(text,text,jsonb) to authenticated;
commit;
