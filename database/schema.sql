-- CampusDrive Cloud complete database setup
-- Run this entire file in Supabase SQL Editor.

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- Tables
-- ------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  email text not null unique,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  slug text not null unique,
  owner_id uuid not null references public.users(id) on delete cascade,
  storage_quota_bytes bigint not null default 15728640 check (storage_quota_bytes > 0),
  storage_used_bytes bigint not null default 0 check (storage_used_bytes >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.tenant_members (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  role text not null check (role in ('owner','member')),
  created_at timestamptz not null default now(),
  unique (tenant_id, user_id)
);

create table if not exists public.invitations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  code text not null unique,
  created_by uuid not null references public.users(id) on delete cascade,
  expires_at timestamptz not null,
  max_uses integer not null default 10 check (max_uses > 0),
  uses integer not null default 0 check (uses >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.storage_objects (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  sha256 text not null,
  size_bytes bigint not null check (size_bytes > 0),
  storage_path text not null,
  ref_count integer not null default 1 check (ref_count >= 0),
  created_at timestamptz not null default now(),
  unique (tenant_id, sha256, size_bytes)
);

create table if not exists public.files (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  owner_id uuid not null references public.users(id) on delete cascade,
  name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  sha256 text not null,
  storage_path text not null,
  current_version integer not null default 1 check (current_version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.file_versions (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references public.files(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  version_number integer not null check (version_number >= 1),
  storage_object_id uuid not null references public.storage_objects(id) on delete restrict,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  sha256 text not null,
  created_by uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (file_id, version_number)
);

create table if not exists public.share_links (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  file_id uuid not null references public.files(id) on delete cascade,
  token text not null unique,
  created_by uuid not null references public.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid references public.users(id) on delete set null,
  file_id uuid references public.files(id) on delete set null,
  action text not null check (action in ('upload','version_upload','download','share','share_download','restore','delete','invite','join')),
  file_name text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_members_user on public.tenant_members(user_id);
create index if not exists idx_files_tenant on public.files(tenant_id, updated_at desc);
create index if not exists idx_versions_file on public.file_versions(file_id, version_number desc);
create index if not exists idx_activity_tenant on public.activity_logs(tenant_id, created_at desc);
create index if not exists idx_share_token on public.share_links(token);
create index if not exists idx_objects_hash on public.storage_objects(tenant_id, sha256, size_bytes);

-- Keep files.updated_at fresh for ordinary updates.
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists files_touch_updated_at on public.files;
create trigger files_touch_updated_at
before update on public.files
for each row execute function public.touch_updated_at();

-- ------------------------------------------------------------
-- Atomic tenant creation
-- ------------------------------------------------------------
create or replace function public.create_tenant_with_owner(
  p_user_id uuid,
  p_name text,
  p_slug text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_tenant public.tenants%rowtype;
begin
  insert into public.tenants (name, slug, owner_id)
  values (p_name, p_slug, p_user_id)
  returning * into v_tenant;

  insert into public.tenant_members (tenant_id, user_id, role)
  values (v_tenant.id, p_user_id, 'owner');

  return to_jsonb(v_tenant);
end;
$$;

-- ------------------------------------------------------------
-- Invitation acceptance (safe usage counting)
-- ------------------------------------------------------------
create or replace function public.accept_invitation(
  p_code text,
  p_user_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_inv public.invitations%rowtype;
declare v_member public.tenant_members%rowtype;
declare v_already boolean := false;
begin
  select * into v_inv
  from public.invitations
  where code = p_code
  for update;

  if not found then raise exception 'INVITATION_NOT_FOUND'; end if;
  if v_inv.expires_at < now() then raise exception 'INVITATION_EXPIRED'; end if;

  select * into v_member
  from public.tenant_members
  where tenant_id = v_inv.tenant_id and user_id = p_user_id;

  if found then
    v_already := true;
  else
    if v_inv.uses >= v_inv.max_uses then raise exception 'INVITATION_USED_UP'; end if;
    insert into public.tenant_members (tenant_id, user_id, role)
    values (v_inv.tenant_id, p_user_id, 'member')
    returning * into v_member;
    update public.invitations set uses = uses + 1 where id = v_inv.id;
  end if;

  return jsonb_build_object(
    'tenant_id', v_inv.tenant_id,
    'role', v_member.role,
    'already_member', v_already
  );
end;
$$;

-- ------------------------------------------------------------
-- Register a brand new logical file (version 1)
-- ------------------------------------------------------------
create or replace function public.register_file(
  p_tenant_id uuid,
  p_user_id uuid,
  p_name text,
  p_mime text,
  p_size bigint,
  p_sha256 text,
  p_storage_path text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_tenant public.tenants%rowtype;
  v_object public.storage_objects%rowtype;
  v_file public.files%rowtype;
  v_version public.file_versions%rowtype;
  v_dedup boolean := false;
  v_canonical text;
begin
  select * into v_tenant from public.tenants where id = p_tenant_id for update;
  if not found then raise exception 'TENANT_NOT_FOUND'; end if;
  if not exists (
    select 1 from public.tenant_members where tenant_id = p_tenant_id and user_id = p_user_id
  ) then raise exception 'FORBIDDEN'; end if;

  perform pg_advisory_xact_lock(hashtext(p_tenant_id::text || ':' || p_sha256));

  select * into v_object
  from public.storage_objects
  where tenant_id = p_tenant_id and sha256 = p_sha256 and size_bytes = p_size
  limit 1;

  if found then
    update public.storage_objects
    set ref_count = ref_count + 1
    where id = v_object.id
    returning * into v_object;
    v_dedup := true;
    v_canonical := v_object.storage_path;
  else
    if v_tenant.storage_used_bytes + p_size > v_tenant.storage_quota_bytes then
      raise exception 'QUOTA_EXCEEDED';
    end if;

    insert into public.storage_objects (tenant_id, sha256, size_bytes, storage_path, ref_count)
    values (p_tenant_id, p_sha256, p_size, p_storage_path, 1)
    returning * into v_object;

    update public.tenants
    set storage_used_bytes = storage_used_bytes + p_size
    where id = p_tenant_id;

    v_canonical := p_storage_path;
  end if;

  insert into public.files
    (tenant_id, owner_id, name, mime_type, size_bytes, sha256, storage_path, current_version)
  values
    (p_tenant_id, p_user_id, p_name, p_mime, p_size, p_sha256, v_canonical, 1)
  returning * into v_file;

  insert into public.file_versions
    (file_id, tenant_id, version_number, storage_object_id, mime_type, size_bytes, sha256, created_by)
  values
    (v_file.id, p_tenant_id, 1, v_object.id, p_mime, p_size, p_sha256, p_user_id)
  returning * into v_version;

  return jsonb_build_object(
    'file', to_jsonb(v_file),
    'version', to_jsonb(v_version),
    'storage_path', v_canonical,
    'deduplicated', v_dedup
  );
end;
$$;

-- ------------------------------------------------------------
-- Add a new version and retain only the newest 3
-- ------------------------------------------------------------
create or replace function public.register_version(
  p_tenant_id uuid,
  p_user_id uuid,
  p_file_id uuid,
  p_mime text,
  p_size bigint,
  p_sha256 text,
  p_storage_path text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_tenant public.tenants%rowtype;
  v_file public.files%rowtype;
  v_object public.storage_objects%rowtype;
  v_old public.file_versions%rowtype;
  v_version public.file_versions%rowtype;
  v_next integer;
  v_dedup boolean := false;
  v_canonical text;
  v_removed text[] := '{}';
begin
  select * into v_file from public.files
  where id = p_file_id and tenant_id = p_tenant_id
  for update;
  if not found then raise exception 'FILE_NOT_FOUND'; end if;
  if not exists (
    select 1 from public.tenant_members where tenant_id = p_tenant_id and user_id = p_user_id
  ) then raise exception 'FORBIDDEN'; end if;

  select storage_quota_bytes, storage_used_bytes into v_tenant
  from public.tenants where id = p_tenant_id for update;

  perform pg_advisory_xact_lock(hashtext(p_tenant_id::text || ':' || p_sha256));

  select * into v_object
  from public.storage_objects
  where tenant_id = p_tenant_id and sha256 = p_sha256 and size_bytes = p_size
  limit 1;

  if found then
    update public.storage_objects set ref_count = ref_count + 1
    where id = v_object.id returning * into v_object;
    v_dedup := true;
    v_canonical := v_object.storage_path;
  else
    if v_tenant.storage_used_bytes + p_size > v_tenant.storage_quota_bytes then
      raise exception 'QUOTA_EXCEEDED';
    end if;
    insert into public.storage_objects (tenant_id, sha256, size_bytes, storage_path, ref_count)
    values (p_tenant_id, p_sha256, p_size, p_storage_path, 1)
    returning * into v_object;
    update public.tenants set storage_used_bytes = storage_used_bytes + p_size
    where id = p_tenant_id;
    v_canonical := p_storage_path;
  end if;

  select coalesce(max(version_number), 0) + 1 into v_next
  from public.file_versions where file_id = p_file_id;

  insert into public.file_versions
    (file_id, tenant_id, version_number, storage_object_id, mime_type, size_bytes, sha256, created_by)
  values
    (p_file_id, p_tenant_id, v_next, v_object.id, p_mime, p_size, p_sha256, p_user_id)
  returning * into v_version;

  update public.files
  set current_version = v_next,
      size_bytes = p_size,
      sha256 = p_sha256,
      mime_type = p_mime,
      storage_path = v_canonical,
      updated_at = now()
  where id = p_file_id;

  for v_old in
    select * from public.file_versions
    where file_id = p_file_id
    order by version_number desc
    offset 3
  loop
    delete from public.file_versions where id = v_old.id;
    update public.storage_objects set ref_count = ref_count - 1
    where id = v_old.storage_object_id returning * into v_object;

    if v_object.ref_count <= 0 then
      delete from public.storage_objects where id = v_object.id;
      update public.tenants
      set storage_used_bytes = greatest(0, storage_used_bytes - v_object.size_bytes)
      where id = p_tenant_id;
      v_removed := array_append(v_removed, v_object.storage_path);
    end if;
  end loop;

  return jsonb_build_object(
    'version', to_jsonb(v_version),
    'storage_path', v_canonical,
    'deduplicated', v_dedup,
    'removed_paths', to_jsonb(v_removed)
  );
end;
$$;

-- ------------------------------------------------------------
-- Restore a previous version by creating a new current version
-- ------------------------------------------------------------
create or replace function public.restore_version(
  p_tenant_id uuid,
  p_user_id uuid,
  p_file_id uuid,
  p_version_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_file public.files%rowtype;
  v_target public.file_versions%rowtype;
  v_object public.storage_objects%rowtype;
  v_new public.file_versions%rowtype;
  v_old public.file_versions%rowtype;
  v_next integer;
  v_removed text[] := '{}';
begin
  select * into v_file from public.files
  where id = p_file_id and tenant_id = p_tenant_id
  for update;
  if not found then raise exception 'FILE_NOT_FOUND'; end if;

  if not exists (
    select 1 from public.tenant_members where tenant_id = p_tenant_id and user_id = p_user_id
  ) then raise exception 'FORBIDDEN'; end if;

  select * into v_target from public.file_versions
  where id = p_version_id and file_id = p_file_id and tenant_id = p_tenant_id;
  if not found then raise exception 'VERSION_NOT_FOUND'; end if;

  select * into v_object from public.storage_objects
  where id = v_target.storage_object_id for update;

  update public.storage_objects set ref_count = ref_count + 1
  where id = v_object.id returning * into v_object;

  select coalesce(max(version_number), 0) + 1 into v_next
  from public.file_versions where file_id = p_file_id;

  insert into public.file_versions
    (file_id, tenant_id, version_number, storage_object_id, mime_type, size_bytes, sha256, created_by)
  values
    (p_file_id, p_tenant_id, v_next, v_object.id, v_target.mime_type, v_target.size_bytes, v_target.sha256, p_user_id)
  returning * into v_new;

  update public.files
  set current_version = v_next,
      mime_type = v_target.mime_type,
      size_bytes = v_target.size_bytes,
      sha256 = v_target.sha256,
      storage_path = v_object.storage_path,
      updated_at = now()
  where id = p_file_id;

  for v_old in
    select * from public.file_versions
    where file_id = p_file_id
    order by version_number desc
    offset 3
  loop
    delete from public.file_versions where id = v_old.id;
    update public.storage_objects set ref_count = ref_count - 1
    where id = v_old.storage_object_id returning * into v_object;
    if v_object.ref_count <= 0 then
      delete from public.storage_objects where id = v_object.id;
      update public.tenants
      set storage_used_bytes = greatest(0, storage_used_bytes - v_object.size_bytes)
      where id = p_tenant_id;
      v_removed := array_append(v_removed, v_object.storage_path);
    end if;
  end loop;

  return jsonb_build_object(
    'version', to_jsonb(v_new),
    'removed_paths', to_jsonb(v_removed)
  );
end;
$$;

-- ------------------------------------------------------------
-- Delete a logical file and free orphaned physical objects
-- ------------------------------------------------------------
create or replace function public.delete_file(
  p_tenant_id uuid,
  p_file_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_file public.files%rowtype;
  v_ver public.file_versions%rowtype;
  v_object public.storage_objects%rowtype;
  v_removed text[] := '{}';
begin
  select * into v_file from public.files
  where id = p_file_id and tenant_id = p_tenant_id
  for update;
  if not found then raise exception 'FILE_NOT_FOUND'; end if;

  for v_ver in
    select * from public.file_versions where file_id = p_file_id order by version_number desc
  loop
    delete from public.file_versions where id = v_ver.id;
    update public.storage_objects set ref_count = ref_count - 1
    where id = v_ver.storage_object_id returning * into v_object;

    if v_object.ref_count <= 0 then
      delete from public.storage_objects where id = v_object.id;
      update public.tenants
      set storage_used_bytes = greatest(0, storage_used_bytes - v_object.size_bytes)
      where id = p_tenant_id;
      v_removed := array_append(v_removed, v_object.storage_path);
    end if;
  end loop;

  delete from public.share_links where file_id = p_file_id;
  delete from public.files where id = p_file_id;

  return jsonb_build_object('removed_paths', to_jsonb(v_removed));
end;
$$;

-- Restrict sensitive functions to the backend service role.
revoke all on function public.create_tenant_with_owner(uuid,text,text) from public;
revoke all on function public.accept_invitation(text,uuid) from public;
revoke all on function public.register_file(uuid,uuid,text,text,bigint,text,text) from public;
revoke all on function public.register_version(uuid,uuid,uuid,text,bigint,text,text) from public;
revoke all on function public.restore_version(uuid,uuid,uuid,uuid) from public;
revoke all on function public.delete_file(uuid,uuid) from public;

grant execute on function public.create_tenant_with_owner(uuid,text,text) to service_role;
grant execute on function public.accept_invitation(text,uuid) to service_role;
grant execute on function public.register_file(uuid,uuid,text,text,bigint,text,text) to service_role;
grant execute on function public.register_version(uuid,uuid,uuid,text,bigint,text,text) to service_role;
grant execute on function public.restore_version(uuid,uuid,uuid,uuid) to service_role;
grant execute on function public.delete_file(uuid,uuid) to service_role;

-- Defense in depth: no anon/authenticated table access. The API uses the service role.
alter table public.users enable row level security;
alter table public.tenants enable row level security;
alter table public.tenant_members enable row level security;
alter table public.invitations enable row level security;
alter table public.storage_objects enable row level security;
alter table public.files enable row level security;
alter table public.file_versions enable row level security;
alter table public.share_links enable row level security;
alter table public.activity_logs enable row level security;
