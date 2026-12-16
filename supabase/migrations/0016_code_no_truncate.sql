-- Product codes past 999 were truncated: lpad('1000', 3, '0') = '100',
-- so the 1000th clothing item became DR100 (already taken) and every save
-- failed on snapsell_products_code_uniq. Pad to at least 3 digits, never cut.
create or replace function public.snapsell_assign_code()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare pfx text; seq integer;
begin
  if new.code is not null and new.code <> '' then return new; end if;
  pfx := public.snapsell_code_prefix(new.category);
  insert into public.snapsell_code_seq(prefix, n) values (pfx, 1)
    on conflict (prefix) do update set n = public.snapsell_code_seq.n + 1
    returning n into seq;
  new.code := pfx || lpad(seq::text, greatest(3, length(seq::text)), '0');
  return new;
end;
$function$;
