create table if not exists public.dev_estate_admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.dev_estate_projects (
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

create table if not exists public.dev_estate_properties (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.dev_estate_projects (id) on delete set null,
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

create table if not exists public.dev_estate_inquiries (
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

create index if not exists dev_estate_projects_public_listing_idx
  on public.dev_estate_projects (status, visibility, created_at desc);
create index if not exists dev_estate_properties_public_listing_idx
  on public.dev_estate_properties (status, visibility, created_at desc);
create index if not exists dev_estate_inquiries_created_at_idx
  on public.dev_estate_inquiries (created_at desc);

create or replace function public.dev_estate_validate_and_limit_inquiry()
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
    from public.dev_estate_inquiries
    where pg_catalog.regexp_replace(phone, '[^0-9]', '', 'g') = normalized_phone
      and created_at > pg_catalog.now() - interval '1 hour';

  if recent_submissions >= 5 then
    raise exception 'Too many inquiries from this phone number. Please try again later.';
  end if;

  return new;
end;
$$;

revoke all on function public.dev_estate_validate_and_limit_inquiry() from public, anon, authenticated;

drop trigger if exists dev_estate_inquiries_validate_and_limit on public.dev_estate_inquiries;
create trigger dev_estate_inquiries_validate_and_limit
  before insert on public.dev_estate_inquiries
  for each row execute function public.dev_estate_validate_and_limit_inquiry();

grant usage on schema public to anon, authenticated;

create or replace function public.dev_estate_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.dev_estate_admin_users
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.dev_estate_is_admin() from public, anon;
grant execute on function public.dev_estate_is_admin() to authenticated;

create or replace function public.dev_estate_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.dev_estate_set_updated_at() from public, anon, authenticated;

drop trigger if exists dev_estate_projects_set_updated_at on public.dev_estate_projects;
create trigger dev_estate_projects_set_updated_at
  before update on public.dev_estate_projects
  for each row execute function public.dev_estate_set_updated_at();

drop trigger if exists dev_estate_properties_set_updated_at on public.dev_estate_properties;
create trigger dev_estate_properties_set_updated_at
  before update on public.dev_estate_properties
  for each row execute function public.dev_estate_set_updated_at();

alter table public.dev_estate_admin_users enable row level security;
alter table public.dev_estate_projects enable row level security;
alter table public.dev_estate_properties enable row level security;
alter table public.dev_estate_inquiries enable row level security;

revoke all on table public.dev_estate_admin_users from anon, authenticated;
revoke all on table public.dev_estate_projects from anon, authenticated;
revoke all on table public.dev_estate_properties from anon, authenticated;
revoke all on table public.dev_estate_inquiries from anon, authenticated;

grant select on table public.dev_estate_projects, public.dev_estate_properties to anon, authenticated;
grant insert, update, delete on table public.dev_estate_projects, public.dev_estate_properties to authenticated;
grant insert (full_name, phone, email, interest, message) on table public.dev_estate_inquiries to anon, authenticated;
grant select, update, delete on table public.dev_estate_inquiries to authenticated;

drop policy if exists "Public can read published projects" on public.dev_estate_projects;
create policy "Public can read published projects"
  on public.dev_estate_projects for select to anon, authenticated
  using (visibility = 'public' and status = 'published');

drop policy if exists "Admins can manage projects" on public.dev_estate_projects;
create policy "Admins can manage projects"
  on public.dev_estate_projects for all to authenticated
  using (public.dev_estate_is_admin())
  with check (public.dev_estate_is_admin());

drop policy if exists "Public can read published properties" on public.dev_estate_properties;
create policy "Public can read published properties"
  on public.dev_estate_properties for select to anon, authenticated
  using (visibility = 'public' and status = 'published');

drop policy if exists "Admins can manage properties" on public.dev_estate_properties;
create policy "Admins can manage properties"
  on public.dev_estate_properties for all to authenticated
  using (public.dev_estate_is_admin())
  with check (public.dev_estate_is_admin());

drop policy if exists "Visitors can submit inquiries" on public.dev_estate_inquiries;
create policy "Visitors can submit inquiries"
  on public.dev_estate_inquiries for insert to anon, authenticated
  with check (
    status = 'new'
    and length(trim(full_name)) between 1 and 120
    and length(trim(phone)) between 3 and 40
    and length(trim(message)) between 1 and 5000
  );

drop policy if exists "Admins can read inquiries" on public.dev_estate_inquiries;
create policy "Admins can read inquiries"
  on public.dev_estate_inquiries for select to authenticated
  using (public.dev_estate_is_admin());

drop policy if exists "Admins can update inquiries" on public.dev_estate_inquiries;
create policy "Admins can update inquiries"
  on public.dev_estate_inquiries for update to authenticated
  using (public.dev_estate_is_admin())
  with check (public.dev_estate_is_admin());

drop policy if exists "Admins can delete inquiries" on public.dev_estate_inquiries;
create policy "Admins can delete inquiries"
  on public.dev_estate_inquiries for delete to authenticated
  using (public.dev_estate_is_admin());
