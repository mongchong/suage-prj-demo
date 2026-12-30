-- 지점관리 (시범용) 1차 스키마
-- 모든 테이블은 RLS를 켜고, anon에는 어떤 권한도 주지 않는다.

-- ---------------------------------------------------------------------------
-- Enum
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('owner', 'manager', 'staff');
create type public.checklist_kind as enum ('open', 'close');
create type public.order_status as enum ('requested', 'done', 'cancelled');

-- ---------------------------------------------------------------------------
-- 영업일 (새벽 5시에 바뀜, Asia/Seoul)
-- ---------------------------------------------------------------------------
create function public.business_date_at(p_ts timestamptz)
returns date
language sql
immutable
set search_path = ''
as $$
  select ((p_ts at time zone 'Asia/Seoul') - interval '5 hours')::date
$$;

create function public.current_business_date()
returns date
language sql
stable
set search_path = ''
as $$
  select public.business_date_at(now())
$$;

-- ---------------------------------------------------------------------------
-- 테이블
-- ---------------------------------------------------------------------------
create table public.stores (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  role public.app_role not null default 'staff',
  store_id uuid references public.stores (id),
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  constraint profiles_store_required
    check (is_active = false or role = 'owner' or store_id is not null)
);
create index profiles_store_id_idx on public.profiles (store_id);

create table public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id),
  kind public.checklist_kind not null,
  title text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  -- checklist_checks의 복합 외래키 대상
  unique (id, store_id)
);
create index checklist_items_store_id_idx on public.checklist_items (store_id);

create table public.checklist_checks (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.checklist_items (id),
  store_id uuid not null references public.stores (id),
  business_date date not null default public.current_business_date(),
  checked_by uuid not null default auth.uid() references public.profiles (id),
  checked_at timestamptz not null default now(),
  unique (item_id, business_date),
  -- store_id는 item의 store_id와 같아야 한다
  foreign key (item_id, store_id) references public.checklist_items (id, store_id)
);
create index checklist_checks_store_date_idx on public.checklist_checks (store_id, business_date);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  unit text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true
);

create table public.order_requests (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id),
  business_date date not null,
  status public.order_status not null default 'requested',
  note text check (char_length(note) <= 500),
  requested_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  closed_by uuid references public.profiles (id),
  closed_at timestamptz
);
create index order_requests_store_date_idx on public.order_requests (store_id, business_date);
create index order_requests_status_idx on public.order_requests (status);

create table public.order_request_lines (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.order_requests (id) on delete cascade,
  order_item_id uuid not null references public.order_items (id),
  item_name text not null, -- 요청 당시 이름
  unit text not null,      -- 요청 당시 단위
  quantity integer not null check (quantity between 1 and 999),
  unique (request_id, order_item_id)
);

create table public.sales_reports (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id),
  business_date date not null default public.current_business_date(),
  card bigint not null default 0 check (card >= 0),
  cash bigint not null default 0 check (cash >= 0),
  delivery bigint not null default 0 check (delivery >= 0),
  total bigint generated always as (card + cash + delivery) stored,
  note text check (char_length(note) <= 500),
  reported_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, business_date)
);

create table public.sales_report_logs (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.sales_reports (id),
  changed_by uuid not null references public.profiles (id),
  changed_at timestamptz not null default now(),
  before jsonb not null,
  after jsonb not null
);
create index sales_report_logs_report_id_idx on public.sales_report_logs (report_id);

-- ---------------------------------------------------------------------------
-- RLS 도우미 (security definer: profiles 정책의 무한 재귀를 피한다)
-- ---------------------------------------------------------------------------
create function public.my_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role from public.profiles p
  where p.id = (select auth.uid()) and p.is_active
$$;

create function public.my_store_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.store_id from public.profiles p
  where p.id = (select auth.uid()) and p.is_active
$$;

create function public.is_owner()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(public.my_role() = 'owner', false)
$$;

-- owner는 모든 매장, 나머지 활성 계정은 자기 매장만
create function public.can_see_store(p_store_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case public.my_role()
    when 'owner' then true
    when 'manager' then p_store_id = public.my_store_id()
    when 'staff' then p_store_id = public.my_store_id()
    else false
  end
$$;

-- 체크한 사람, 요청한 사람, 보고한 사람의 이름을 보여 주기 위한 함수.
-- staff는 profiles에서 자기 행만 볼 수 있으므로 이름만 따로 돌려준다.
create function public.store_people(p_store_id uuid)
returns table (id uuid, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.display_name
  from public.profiles p
  where public.can_see_store(p_store_id)
    and (p.store_id = p_store_id or p.role = 'owner')
$$;

-- ---------------------------------------------------------------------------
-- 새 계정 → profiles (역할과 매장은 user_metadata에서 읽지 않는다)
-- ---------------------------------------------------------------------------
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1), '이름 없음')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- profiles 보호: 본인 역할·매장·활성 상태 변경 금지, 마지막 활성 owner 보호
-- ---------------------------------------------------------------------------
create function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) = old.id
     and (new.role is distinct from old.role
          or new.store_id is distinct from old.store_id
          or new.is_active is distinct from old.is_active) then
    raise exception '자기 역할, 매장, 활성 상태는 바꿀 수 없습니다';
  end if;

  if old.role = 'owner' and old.is_active
     and (new.role <> 'owner' or not new.is_active)
     and not exists (
       select 1 from public.profiles p
       where p.id <> old.id and p.role = 'owner' and p.is_active
     ) then
    raise exception '마지막 사장님 계정은 끄거나 역할을 바꿀 수 없습니다';
  end if;

  if new.role = 'owner' then
    new.store_id := null;
  end if;

  return new;
end;
$$;

create trigger profiles_guard_update
  before update on public.profiles
  for each row execute function public.guard_profile_update();

-- ---------------------------------------------------------------------------
-- 매출 보고: updated_at, 고친 기록
-- ---------------------------------------------------------------------------
create function public.touch_sales_report()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger sales_reports_touch
  before update on public.sales_reports
  for each row execute function public.touch_sales_report();

create function public.log_sales_report_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (old.card, old.cash, old.delivery, old.note)
     is distinct from (new.card, new.cash, new.delivery, new.note) then
    insert into public.sales_report_logs (report_id, changed_by, before, after)
    values (
      new.id,
      coalesce((select auth.uid()), new.reported_by),
      jsonb_build_object('card', old.card, 'cash', old.cash, 'delivery', old.delivery, 'total', old.total, 'note', old.note),
      jsonb_build_object('card', new.card, 'cash', new.cash, 'delivery', new.delivery, 'total', new.total, 'note', new.note)
    );
  end if;
  return new;
end;
$$;

create trigger sales_reports_log
  after update on public.sales_reports
  for each row execute function public.log_sales_report_change();

-- ---------------------------------------------------------------------------
-- 발주 함수
-- ---------------------------------------------------------------------------
-- p_lines: [{"order_item_id": "...", "quantity": 2}, ...]
-- 수량 0인 줄은 빼고, 남은 품목이 없으면 거부한다. 하나라도 틀리면 모두 취소된다.
create function public.create_order_request(p_store_id uuid, p_note text, p_lines jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_request_id uuid;
  v_line jsonb;
  v_item public.order_items%rowtype;
  v_item_id uuid;
  v_qty integer;
  v_count integer := 0;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if public.my_role() is null then
    raise exception '권한이 없습니다' using errcode = '42501';
  end if;
  if p_store_id is null or not public.can_see_store(p_store_id) then
    raise exception '이 매장에 발주를 요청할 권한이 없습니다' using errcode = '42501';
  end if;
  if not exists (select 1 from public.stores s where s.id = p_store_id and s.is_active) then
    raise exception '사용하지 않는 매장입니다';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception '전달할 말은 500자까지 쓸 수 있습니다';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception '품목 형식이 올바르지 않습니다';
  end if;

  insert into public.order_requests (store_id, business_date, note, requested_by)
  values (p_store_id, public.current_business_date(), v_note, v_uid)
  returning id into v_request_id;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    begin
      v_item_id := (v_line ->> 'order_item_id')::uuid;
      v_qty := (v_line ->> 'quantity')::integer;
    exception when others then
      raise exception '품목 형식이 올바르지 않습니다';
    end;

    if v_qty is null or v_qty < 0 or v_qty > 999 then
      raise exception '수량은 1부터 999까지입니다';
    end if;
    continue when v_qty = 0;

    select * into v_item from public.order_items i where i.id = v_item_id and i.is_active;
    if not found then
      raise exception '사용할 수 없는 품목이 있습니다';
    end if;

    begin
      insert into public.order_request_lines (request_id, order_item_id, item_name, unit, quantity)
      values (v_request_id, v_item.id, v_item.name, v_item.unit, v_qty);
    exception when unique_violation then
      raise exception '같은 품목이 두 번 들어 있습니다';
    end;
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception '수량을 1개 이상 고른 품목이 없습니다';
  end if;

  return v_request_id;
end;
$$;

create function public.close_order_request(p_id uuid, p_status public.order_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_role public.app_role := public.my_role();
  v_req public.order_requests%rowtype;
begin
  if v_role is null then
    raise exception '권한이 없습니다' using errcode = '42501';
  end if;

  select * into v_req from public.order_requests r where r.id = p_id for update;
  if not found or not public.can_see_store(v_req.store_id) then
    raise exception '발주 요청을 찾을 수 없습니다';
  end if;
  if v_req.status <> 'requested' then
    raise exception '이미 처리된 요청입니다';
  end if;

  if p_status = 'done' then
    if v_role <> 'owner' then
      raise exception '발주 완료는 사장님만 할 수 있습니다' using errcode = '42501';
    end if;
  elsif p_status = 'cancelled' then
    if v_role <> 'owner' and v_req.requested_by <> v_uid then
      raise exception '요청한 본인이나 사장님만 취소할 수 있습니다' using errcode = '42501';
    end if;
  else
    raise exception '바꿀 수 없는 상태입니다';
  end if;

  update public.order_requests
  set status = p_status, closed_by = v_uid, closed_at = now()
  where id = p_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.stores enable row level security;
alter table public.profiles enable row level security;
alter table public.checklist_items enable row level security;
alter table public.checklist_checks enable row level security;
alter table public.order_items enable row level security;
alter table public.order_requests enable row level security;
alter table public.order_request_lines enable row level security;
alter table public.sales_reports enable row level security;
alter table public.sales_report_logs enable row level security;

-- stores
create policy stores_select on public.stores for select to authenticated
  using (public.can_see_store(id));
create policy stores_insert on public.stores for insert to authenticated
  with check (public.is_owner());
create policy stores_update on public.stores for update to authenticated
  using (public.is_owner()) with check (public.is_owner());

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or public.is_owner()
    or (public.my_role() = 'manager' and store_id = public.my_store_id())
  );
create policy profiles_update on public.profiles for update to authenticated
  using (public.is_owner()) with check (public.is_owner());

-- checklist_items
create policy checklist_items_select on public.checklist_items for select to authenticated
  using (public.can_see_store(store_id));
create policy checklist_items_insert on public.checklist_items for insert to authenticated
  with check (public.is_owner());
create policy checklist_items_update on public.checklist_items for update to authenticated
  using (public.is_owner()) with check (public.is_owner());

-- checklist_checks
create policy checklist_checks_select on public.checklist_checks for select to authenticated
  using (public.can_see_store(store_id));
create policy checklist_checks_insert on public.checklist_checks for insert to authenticated
  with check (
    public.can_see_store(store_id)
    and business_date = public.current_business_date()
    and checked_by = (select auth.uid())
  );
create policy checklist_checks_delete on public.checklist_checks for delete to authenticated
  using (
    public.can_see_store(store_id)
    and business_date = public.current_business_date()
    and checked_by = (select auth.uid())
  );

-- order_items
create policy order_items_select on public.order_items for select to authenticated
  using (public.my_role() is not null);
create policy order_items_insert on public.order_items for insert to authenticated
  with check (public.is_owner());
create policy order_items_update on public.order_items for update to authenticated
  using (public.is_owner()) with check (public.is_owner());

-- order_requests, order_request_lines: 쓰기는 함수로만
create policy order_requests_select on public.order_requests for select to authenticated
  using (public.can_see_store(store_id));
create policy order_request_lines_select on public.order_request_lines for select to authenticated
  using (exists (
    select 1 from public.order_requests r
    where r.id = request_id and public.can_see_store(r.store_id)
  ));

-- sales_reports
create policy sales_reports_select on public.sales_reports for select to authenticated
  using (
    public.is_owner()
    or (public.my_role() = 'manager' and store_id = public.my_store_id())
    or (public.my_role() = 'staff' and store_id = public.my_store_id()
        and reported_by = (select auth.uid())
        and business_date = public.current_business_date())
  );
create policy sales_reports_insert on public.sales_reports for insert to authenticated
  with check (
    public.can_see_store(store_id)
    and business_date = public.current_business_date()
    and reported_by = (select auth.uid())
  );
create policy sales_reports_update on public.sales_reports for update to authenticated
  using (
    public.is_owner()
    or (public.my_role() = 'manager' and store_id = public.my_store_id())
    or (public.my_role() = 'staff' and store_id = public.my_store_id()
        and reported_by = (select auth.uid())
        and business_date = public.current_business_date())
  )
  with check (
    public.is_owner()
    or (public.my_role() = 'manager' and store_id = public.my_store_id())
    or (public.my_role() = 'staff' and store_id = public.my_store_id()
        and reported_by = (select auth.uid())
        and business_date = public.current_business_date())
  );

-- sales_report_logs: 트리거로만 쌓인다
create policy sales_report_logs_select on public.sales_report_logs for select to authenticated
  using (
    public.is_owner()
    or (public.my_role() = 'manager' and exists (
      select 1 from public.sales_reports r
      where r.id = report_id and r.store_id = public.my_store_id()
    ))
  );

-- ---------------------------------------------------------------------------
-- GRANT: 자동으로 열리는 권한을 모두 거두고 필요한 것만 직접 준다
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

grant usage on schema public to authenticated;

grant select, insert on public.stores to authenticated;
grant update (name, is_active) on public.stores to authenticated;

grant select on public.profiles to authenticated;
grant update (display_name, role, store_id, is_active) on public.profiles to authenticated;

grant select on public.checklist_items to authenticated;
grant insert (store_id, kind, title, sort_order, is_active) on public.checklist_items to authenticated;
grant update (kind, title, sort_order, is_active) on public.checklist_items to authenticated;

grant select, delete on public.checklist_checks to authenticated;
grant insert (item_id, store_id, business_date, checked_by) on public.checklist_checks to authenticated;

grant select on public.order_items to authenticated;
grant insert (name, unit, sort_order, is_active) on public.order_items to authenticated;
grant update (name, unit, sort_order, is_active) on public.order_items to authenticated;

grant select on public.order_requests to authenticated;
grant select on public.order_request_lines to authenticated;

grant select on public.sales_reports to authenticated;
grant insert (store_id, business_date, card, cash, delivery, note, reported_by) on public.sales_reports to authenticated;
grant update (card, cash, delivery, note) on public.sales_reports to authenticated;

grant select on public.sales_report_logs to authenticated;

grant execute on function public.business_date_at(timestamptz) to authenticated;
grant execute on function public.current_business_date() to authenticated;
grant execute on function public.my_role() to authenticated;
grant execute on function public.my_store_id() to authenticated;
grant execute on function public.is_owner() to authenticated;
grant execute on function public.can_see_store(uuid) to authenticated;
grant execute on function public.store_people(uuid) to authenticated;
grant execute on function public.create_order_request(uuid, text, jsonb) to authenticated;
grant execute on function public.close_order_request(uuid, public.order_status) to authenticated;

-- service_role: 예시 데이터 스크립트와 테스트용 (서버 쪽에서만 쓰는 키)
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant execute on function public.current_business_date() to service_role;
grant execute on function public.business_date_at(timestamptz) to service_role;

-- 이후 만들어지는 객체가 anon에 자동으로 열리지 않도록
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
