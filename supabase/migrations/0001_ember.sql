begin;
create schema ember_private;
revoke all on schema ember_private from public, anon, authenticated;
create table public.ember_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 preferred_name text check(char_length(preferred_name)<=60), timezone text not null default 'UTC',
 college text check(length(college)<=100), programme text check(length(programme)<=100),
 study_year smallint check(study_year between 1 and 12),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create table public.ember_wellness_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 history_storage_enabled boolean not null default false,
 journal_storage_enabled boolean not null default false,
 ai_processing_enabled boolean not null default false,
 consent_version text not null default '1', consent_updated_at timestamptz not null default now(),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 check(history_storage_enabled or not journal_storage_enabled)
);
create table public.ember_checkins (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 local_date date not null, timezone text not null check(length(timezone) between 1 and 70),
 mood smallint check(mood between 1 and 5), stress_level smallint check(stress_level between 1 and 5),
 energy smallint check(energy between 1 and 5), sleep_hours numeric check(sleep_hours between 0 and 24),
 bedtime_local time check(bedtime_local<'24:00'::time),workload smallint check(workload between 1 and 5),
 confirmed_tags text[] not null default '{}' check(cardinality(confirmed_tags)<=10 and confirmed_tags <@ array['Falling Behind','Missed Labs','Disconnected','Poor Sleep','Exam Stress','Withdrawing','Friends','Family','Feeling Supported','Small Win']),
 journal_text text check(length(journal_text)<=1500),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(user_id,local_date),
 check(num_nonnulls(mood,stress_level,energy,sleep_hours,bedtime_local,workload,nullif(trim(journal_text),''))>0 or cardinality(confirmed_tags)>0)
);
create function ember_private.valid_brief(parts jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare item jsonb;
begin
 if jsonb_typeof(parts)<>'array' or jsonb_array_length(parts) not between 1 and 12 or length(parts::text)>25000 then return false;end if;
 for item in select value from jsonb_array_elements(parts) loop
  if jsonb_typeof(item)<>'object' or not (item ?& array['title','text']) or item-'title'-'text'<>'{}'::jsonb
   or jsonb_typeof(item->'title')<>'string' or jsonb_typeof(item->'text')<>'string'
   or length(item->>'title') not between 1 and 100 or length(item->>'text')>6000 then return false;end if;
 end loop;
 return true;
end $$;
revoke all on function ember_private.valid_brief(jsonb) from public,anon;
grant execute on function ember_private.valid_brief(jsonb) to authenticated;
create table public.ember_counselor_briefs (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,
 period_start date not null,period_end date not null,content jsonb not null check(ember_private.valid_brief(content)),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 check(period_end-period_start between 0 and 13)
);
create index ember_owner_briefs on public.ember_counselor_briefs(user_id,period_end);
create function ember_private.stamp() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' then new.created_at:=old.created_at; end if;
 new.updated_at:=now();
 if tg_table_name='ember_wellness_preferences' then new.consent_updated_at:=now();new.consent_version:='1';end if;
 if tg_table_name in ('ember_profiles','ember_checkins') then
  if not exists (select from pg_catalog.pg_timezone_names where name=new.timezone) then raise exception 'invalid timezone'; end if;
 end if;
 return new;
end $$;
revoke all on function ember_private.stamp() from public,anon,authenticated;
do $$
declare t text; allowed text; own constant text:='((select auth.uid()) = user_id)';
begin
 foreach t in array array['ember_profiles','ember_wellness_preferences','ember_checkins','ember_counselor_briefs'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public, anon, authenticated',t);
  execute format('grant select, insert, update, delete on public.%I to authenticated',t);
  execute format('create trigger stamp before insert or update on public.%I for each row execute function ember_private.stamp()',t);
  allowed:=own;
  if t in ('ember_checkins','ember_counselor_briefs') then
   allowed:=allowed||' and exists(select from public.ember_wellness_preferences p where p.user_id=(select auth.uid()) and p.history_storage_enabled';
   if t='ember_checkins' then allowed:=allowed||' and (journal_text is null or p.journal_storage_enabled)';end if;
   allowed:=allowed||')';
  end if;
  execute format('create policy read_own on public.%I for select to authenticated using (%s)',t,own);
  execute format('create policy insert_own on public.%I for insert to authenticated with check (%s)',t,allowed);
  execute format('create policy update_own on public.%I for update to authenticated using (%s) with check (%s)',t,own,allowed);
  execute format('create policy delete_own on public.%I for delete to authenticated using (%s)',t,own);
 end loop;
end $$;

-- One tightly scoped erasure operation also works after withdrawal of consent.
create function public.ember_erase(journals_only boolean) returns void language plpgsql security definer set search_path='' as $$
declare who uuid:=(select auth.uid());
begin
 if who is null or journals_only is null then raise exception 'denied';end if;
 if journals_only then
  delete from public.ember_checkins where user_id=who and num_nonnulls(mood,stress_level,energy,sleep_hours,bedtime_local,workload)=0 and cardinality(confirmed_tags)=0;
  update public.ember_checkins set journal_text=null where user_id=who and journal_text is not null;
 else
  delete from public.ember_checkins where user_id=who;
  delete from public.ember_counselor_briefs where user_id=who;
 end if;
end $$;
revoke all on function public.ember_erase(boolean) from public,anon,authenticated;
grant execute on function public.ember_erase(boolean) to authenticated;
commit;
