-- Cumpleaños y cortesía: una por cliente y por año.
create table aj.cortesias (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references aj.clientes on delete cascade, anio int not null,
  personal_id uuid not null references aj.personal, fecha timestamptz not null default now(),
  unique (cliente_id, anio)
);
create index on aj.cortesias (personal_id);
alter table aj.cortesias enable row level security;
revoke all on aj.cortesias from public, anon, authenticated;

-- fecha del cumpleaños en un año dado (quien nació el 29 de febrero celebra el 28 si no es bisiesto)
create function aj.cumple_en(nac date, y int) returns date language sql immutable as $$
  select (make_date(y, extract(month from nac)::int, 1) + (least(extract(day from nac)::int,
    extract(day from (make_date(y, extract(month from nac)::int, 1) + interval '1 month - 1 day'))::int) - 1))::date $$;
create function aj.es_cumple(nac date) returns boolean language sql stable as $$ select aj.cumple_en(nac, aj.anio(now())) = aj.dia(now()) $$;
-- último cumpleaños que ya llegó (hoy incluido)
create function aj.ultimo_cumple(nac date) returns date language sql stable as $$
  select case when aj.cumple_en(nac, aj.anio(now())) <= aj.dia(now()) then aj.cumple_en(nac, aj.anio(now())) else aj.cumple_en(nac, aj.anio(now()) - 1) end $$;
revoke all on function aj.cumple_en(date, int), aj.es_cumple(date), aj.ultimo_cumple(date) from public, anon, authenticated;

create function pg_temp.cambiar(p_funcion text, p_antes text, p_despues text) returns void language plpgsql as $f$
declare def text := pg_get_functiondef(p_funcion::regprocedure);
begin
  if (length(def) - length(replace(def, p_antes, ''))) <> length(p_antes) then raise exception 'No coincide una vez en %: %', p_funcion, left(p_antes, 80); end if;
  execute replace(def, p_antes, p_despues);
end $f$;

select pg_temp.cambiar('aj.rutas_cliente(text,jsonb,text)', $a$      'frase', aj.frase_actual(c.id),
      'planes'$a$, $b$      'frase', aj.frase_actual(c.id),
      'cumple', case when aj.es_cumple(c.nacimiento) then jsonb_build_object('anio', y, 'cortesia', m.id is not null,
        'entregada', exists (select 1 from aj.cortesias co where co.cliente_id = c.id and co.anio = y)) end,
      'planes'$b$);
select pg_temp.cambiar('aj.ficha(aj.solicitudes,text,text)', $a$    'beneficio', case when$a$, $b$    'cumple', case when aj.es_cumple(c.nacimiento) then jsonb_build_object('clienteId', c.id,
      'entregada', exists (select 1 from aj.cortesias co where co.cliente_id = c.id and co.anio = aj.anio(now()))) end,
    'beneficio', case when$b$);
select pg_temp.cambiar('aj.rutas_personal(text,jsonb,text)', $a$  elsif ruta = 'admin/resumen' then
    return jsonb_build_object($a$, $b$  elsif ruta = 'personal/cortesia' then
    -- la caja la entrega el mismo día; administración, hasta 7 días después
    select * into c from aj.clientes where id = (d->>'clienteId')::uuid;
    if c.id is null then perform aj.falla('datos', 'Cliente no encontrado.'); end if;
    if aj.dia(now()) - aj.ultimo_cumple(c.nacimiento) > (case when p.rol = 'admin' then 7 else 0 end) then
      return aj.error('datos', 'Hoy no es el cumpleaños de ' || c.nombres || '.'); end if;
    insert into aj.cortesias (cliente_id, anio, personal_id) values (c.id, extract(year from aj.ultimo_cumple(c.nacimiento))::int, p.id) on conflict do nothing;
    if not found then return aj.error('duplicado', c.nombres || ' ya recibió su cortesía de este cumpleaños.'); end if;
    perform aj.auditar(act, 'cortesia_entregada', c.nombres || ' ' || c.apellidos, c.id);
    return '{"ok":true}';

  elsif ruta = 'admin/cumples' then
    return jsonb_build_object('hoy', aj.dia(now()), 'clientes', coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'nombre', z.nombres || ' ' || z.apellidos, 'telefono', z.telefono, 'foto', z.foto,
        'fecha', z.prox, 'faltan', z.prox - aj.dia(now()), 'edad', extract(year from z.prox)::int - extract(year from z.nacimiento)::int,
        'socio', (aj.vigente(z.id)).id is not null, 'hace', aj.dia(now()) - z.ult,
        'entregada', exists (select 1 from aj.cortesias co where co.cliente_id = z.id and co.anio = extract(year from z.ult)::int)) order by z.prox, z.nombres)
      from (select k.*, aj.ultimo_cumple(k.nacimiento) ult, case when aj.es_cumple(k.nacimiento) then aj.dia(now()) else aj.cumple_en(k.nacimiento, extract(year from aj.ultimo_cumple(k.nacimiento))::int + 1) end prox
        from aj.clientes k where k.estado = 'activo') z), '[]'));

  elsif ruta = 'admin/resumen' then
    return jsonb_build_object(
      'cumples', coalesce((select jsonb_agg(jsonb_build_object('nombre', k.nombres || ' ' || split_part(k.apellidos, ' ', 1),
        'entregada', exists (select 1 from aj.cortesias co where co.cliente_id = k.id and co.anio = y)) order by k.nombres) from aj.clientes k where k.estado = 'activo' and aj.es_cumple(k.nacimiento)), '[]'),$b$);
drop function pg_temp.cambiar(text, text, text);
