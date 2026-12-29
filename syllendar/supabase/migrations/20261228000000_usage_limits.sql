-- Counts scans per person per day so nobody can run up your Gemini bill.
create table public.scan_usage (
  user_id text not null,
  day date not null default current_date,
  count int not null default 0,
  primary key (user_id, day)
);
alter table public.scan_usage enable row level security;  -- no policies: clients can't touch it

create function public.claim_scan(p_user text, p_user_limit int, p_total_limit int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare used int;
begin
  -- one claim at a time, so the limits hold under simultaneous requests
  perform pg_advisory_xact_lock(hashtext('claim_scan'));
  if (select coalesce(sum(count), 0) from public.scan_usage where day = current_date) >= p_total_limit then
    return false;
  end if;
  select count into used from public.scan_usage where user_id = p_user and day = current_date;
  if coalesce(used, 0) >= p_user_limit then return false; end if;
  insert into public.scan_usage (user_id, day, count) values (p_user, current_date, 1)
  on conflict (user_id, day) do update set count = public.scan_usage.count + 1;
  return true;
end $$;

revoke execute on function public.claim_scan(text, int, int) from public, anon, authenticated;
grant execute on function public.claim_scan(text, int, int) to service_role;
