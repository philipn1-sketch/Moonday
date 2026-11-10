-- Moonday's backup and partner sharing, second version.
--
-- Until now anyone who knew a vault's address could replace or delete it, and a partner is given what makes
-- that address. Now each vault remembers (as a hash) the write key of the phone that first stored it, and only
-- that key can change or delete it. The write key comes from her backup code, which her partner never has.
-- The time a vault was stored is the server's own, so a phone with a wrong clock can no longer shut others out.

alter table public.moonday_vaults add column if not exists write_hash text check (write_hash ~ '^[0-9a-f]{64}$');
-- a backup is a few hundred kilobytes at most; this stops the table being used to store anything else
alter table public.moonday_vaults drop constraint if exists moonday_vaults_box_check;
alter table public.moonday_vaults add constraint moonday_vaults_box_check check (octet_length(box) <= 1500000);

drop function if exists public.moonday_put(text, text, text, bigint);
drop function if exists public.moonday_delete(text);

create or replace function public.moonday_get(vault text) returns jsonb
language sql security definer set search_path = '' stable as $$
  select jsonb_build_object('box', v.box, 'nonce', v.nonce, 'sharedAt', v.shared_at)
  from public.moonday_vaults v where v.id = vault;
$$;

-- stores a vault the first time, and after that only for the same write key
create or replace function public.moonday_put(vault text, box text, nonce text, write_key text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  h text := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(write_key, 'UTF8')), 'hex');
begin
  if write_key is null or pg_catalog.length(write_key) < 32 then
    return false;
  end if;
  insert into public.moonday_vaults as v (id, box, nonce, shared_at, write_hash)
  values (vault, box, nonce, (extract(epoch from pg_catalog.clock_timestamp()) * 1000)::bigint, h)
  on conflict (id) do update
    set box = excluded.box, nonce = excluded.nonce, shared_at = excluded.shared_at, updated_at = pg_catalog.now()
    where v.write_hash = h;
  return found;
end;
$$;

create or replace function public.moonday_delete(vault text, write_key text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.moonday_vaults v
  where v.id = vault
    and v.write_hash = pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(write_key, 'UTF8')), 'hex');
  return found;
end;
$$;

revoke all on function public.moonday_get(text) from public;
revoke all on function public.moonday_put(text, text, text, text) from public;
revoke all on function public.moonday_delete(text, text) from public;
grant execute on function public.moonday_get(text) to anon;
grant execute on function public.moonday_put(text, text, text, text) to anon;
grant execute on function public.moonday_delete(text, text) to anon;
