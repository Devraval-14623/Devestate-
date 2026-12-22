create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 160),
  description text not null default '',
  location text not null default '',
  image_url text,
  visibility text not null default 'admin_only'
    check (visibility in ('public', 'admin_only')),
  status text not null default 'draft'
    check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.properties (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects (id) on delete set null,
  title text not null check (length(trim(title)) between 1 and 160),
  property_type text not null default 'Commercial',
  transaction_type text not null default 'Sale',
  price numeric check (price is null or price >= 0),
  area_sqft numeric check (area_sqft is null or area_sqft > 0),
  bedrooms integer check (bedrooms is null or bedrooms >= 0),
  bathrooms integer check (bathrooms is null or bathrooms >= 0),
  parking text not null default '',
  location text not null default '',
  address text not null default '',
  description text not null default '',
  image_url text,
  visibility text not null default 'admin_only'
    check (visibility in ('public', 'admin_only')),
  status text not null default 'draft'
    check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.inquiries (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) between 1 and 120),
  phone text not null check (length(trim(phone)) between 3 and 40),
  email text not null default '',
  interest text not null default '',
  message text not null check (length(trim(message)) between 1 and 5000),
  status text not null default 'new'
    check (status in ('new', 'contacted', 'closed')),
  created_at timestamptz not null default now()
);

create index if not exists projects_public_listing_idx
  on public.projects (status, visibility, created_at desc);
create index if not exists properties_public_listing_idx
  on public.properties (status, visibility, created_at desc);
create index if not exists inquiries_created_at_idx
  on public.inquiries (created_at desc);

create or replace function public.validate_and_limit_inquiry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized_phone text;
  recent_submissions integer;
begin
  new.full_name := pg_catalog.btrim(new.full_name);
  new.phone := pg_catalog.btrim(new.phone);
  new.email := pg_catalog.btrim(coalesce(new.email, ''));
  new.interest := pg_catalog.btrim(coalesce(new.interest, ''));
  new.message := pg_catalog.btrim(new.message);

  if pg_catalog.length(new.full_name) not between 1 and 120
    or pg_catalog.length(new.phone) not between 3 and 40
    or pg_catalog.length(new.email) > 254
    or pg_catalog.length(new.interest) > 80
    or pg_catalog.length(new.message) not between 1 and 5000
    or (new.email <> '' and new.email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
  then
    raise exception 'Inquiry fields are invalid or exceed their allowed lengths.';
  end if;

  normalized_phone := pg_catalog.regexp_replace(new.phone, '[^0-9]', '', 'g');
  if pg_catalog.length(normalized_phone) not between 3 and 20 then
    raise exception 'Phone number must contain between 3 and 20 digits.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(normalized_phone, 0));
  select pg_catalog.count(*)::integer
    into recent_submissions
    from public.inquiries
    where pg_catalog.regexp_replace(phone, '[^0-9]', '', 'g') = normalized_phone
      and created_at > pg_catalog.now() - interval '1 hour';

  if recent_submissions >= 5 then
    raise exception 'Too many inquiries from this phone number. Please try again later.';
  end if;

  return new;
end;
$$;

revoke all on function public.validate_and_limit_inquiry() from public, anon, authenticated;

drop trigger if exists inquiries_validate_and_limit on public.inquiries;
create trigger inquiries_validate_and_limit
  before insert on public.inquiries
  for each row execute function public.validate_and_limit_inquiry();

grant usage on schema public to anon, authenticated;

create or replace function public.is_dev_estate_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_dev_estate_admin() from public, anon;
grant execute on function public.is_dev_estate_admin() to authenticated;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public, anon, authenticated;

drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

drop trigger if exists properties_set_updated_at on public.properties;
create trigger properties_set_updated_at
  before update on public.properties
  for each row execute function public.set_updated_at();

alter table public.admin_users enable row level security;
alter table public.projects enable row level security;
alter table public.properties enable row level security;
alter table public.inquiries enable row level security;

revoke all on table public.admin_users from anon, authenticated;
revoke all on table public.projects from anon, authenticated;
revoke all on table public.properties from anon, authenticated;
revoke all on table public.inquiries from anon, authenticated;

grant select on table public.projects, public.properties to anon, authenticated;
grant insert, update, delete on table public.projects, public.properties to authenticated;
grant insert (full_name, phone, email, interest, message) on table public.inquiries to anon, authenticated;
grant select, update, delete on table public.inquiries to authenticated;

drop policy if exists "Public can read published projects" on public.projects;
create policy "Public can read published projects"
  on public.projects for select to anon, authenticated
  using (visibility = 'public' and status = 'published');

drop policy if exists "Admins can manage projects" on public.projects;
create policy "Admins can manage projects"
  on public.projects for all to authenticated
  using (public.is_dev_estate_admin())
  with check (public.is_dev_estate_admin());

drop policy if exists "Public can read published properties" on public.properties;
create policy "Public can read published properties"
  on public.properties for select to anon, authenticated
  using (visibility = 'public' and status = 'published');

drop policy if exists "Admins can manage properties" on public.properties;
create policy "Admins can manage properties"
  on public.properties for all to authenticated
  using (public.is_dev_estate_admin())
  with check (public.is_dev_estate_admin());

drop policy if exists "Visitors can submit inquiries" on public.inquiries;
create policy "Visitors can submit inquiries"
  on public.inquiries for insert to anon, authenticated
  with check (
    status = 'new'
    and length(trim(full_name)) between 1 and 120
    and length(trim(phone)) between 3 and 40
    and length(trim(message)) between 1 and 5000
  );

drop policy if exists "Admins can read inquiries" on public.inquiries;
create policy "Admins can read inquiries"
  on public.inquiries for select to authenticated
  using (public.is_dev_estate_admin());

drop policy if exists "Admins can update inquiries" on public.inquiries;
create policy "Admins can update inquiries"
  on public.inquiries for update to authenticated
  using (public.is_dev_estate_admin())
  with check (public.is_dev_estate_admin());

drop policy if exists "Admins can delete inquiries" on public.inquiries;
create policy "Admins can delete inquiries"
  on public.inquiries for delete to authenticated
  using (public.is_dev_estate_admin());
