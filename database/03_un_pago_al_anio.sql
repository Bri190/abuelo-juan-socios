-- Un solo pago al año: la membresía sirve desde el momento en que se paga hasta
-- el 31 de diciembre de su año. Lo que se paga en diciembre cubre todo el año siguiente.
create or replace function aj.vigente(p_cliente uuid) returns aj.membresias language sql stable as $$
  select m from aj.membresias m where m.cliente_id = p_cliente and m.anio >= aj.anio(now()) and m.estado = 'activa' order by m.anio limit 1 $$;

-- año que cubre un pago hecho hoy
create function aj.anio_de_pago() returns int language sql stable as $$
  select aj.anio(now()) + case when extract(month from now() at time zone 'America/Guayaquil') = 12 then 1 else 0 end $$;
revoke all on function aj.anio_de_pago() from public, anon, authenticated;

create function pg_temp.cambiar(p_funcion text, p_antes text, p_despues text) returns void language plpgsql as $f$
declare def text := pg_get_functiondef(p_funcion::regprocedure);
begin
  if (length(def) - length(replace(def, p_antes, ''))) <> length(p_antes) then raise exception 'No coincide una vez en %: %', p_funcion, left(p_antes, 80); end if;
  execute replace(def, p_antes, p_despues);
end $f$;

-- ===== cliente =====
select pg_temp.cambiar('aj.rutas_cliente(text,jsonb,text)', 'make_timestamptz(y, 12, 31', 'make_timestamptz(m.anio, 12, 31');
select pg_temp.cambiar('aj.rutas_cliente(text,jsonb,text)', $a$x.anio = y + 1 and x.estado <> 'anulada'),$a$,
  $b$x.anio = y + 1 and x.anio > coalesce(m.anio, y) and x.estado <> 'anulada'),
      'anterior', (select max(x.anio) from aj.membresias x where x.cliente_id = c.id and x.estado = 'activa' and x.anio < y),
      'anioDePago', case when m.id is not null then y + 1 else aj.anio_de_pago() end,
      'puedeRenovar', m.id is not null and m.anio = y and extract(month from now() at time zone 'America/Guayaquil') >= 11
        and not exists (select 1 from aj.membresias x where x.cliente_id = c.id and x.anio = y + 1 and x.estado = 'activa'),$b$);
-- el año lo decide el servidor, no el cliente
select pg_temp.cambiar('aj.rutas_cliente(text,jsonb,text)', $a$    an := coalesce(nullif(d->>'anio', '')::int, y);
    if an <> y and not (an = y + 1 and extract(month from now() at time zone 'America/Guayaquil') >= 11) then
      perform aj.falla('datos', 'Solo puedes reservar la membresía del año en curso (o la del próximo año desde noviembre).'); end if;
    select * into m from aj.membresias where cliente_id = c.id and anio = an and estado <> 'anulada';
    if m.estado = 'activa' then perform aj.falla('duplicado', 'Ya tienes una membresía activa para ' || an || '.'); end if;
    if m.id is not null then update aj.membresias set plan_id = pl.id where id = m.id returning * into m;$a$,
  $b$    m := aj.vigente(c.id);
    if m.id is null then an := aj.anio_de_pago();
    elsif m.anio = y and extract(month from now() at time zone 'America/Guayaquil') >= 11 then an := y + 1;
    else perform aj.falla('duplicado', 'Tu membresía ya está activa. No tienes que pagar nada más este año.'); end if;
    if exists (select 1 from aj.membresias where cliente_id = c.id and anio = an and estado = 'activa') then
      perform aj.falla('duplicado', 'Ya renovaste tu membresía para ' || an || '.'); end if;
    select * into m from aj.membresias where cliente_id = c.id and anio >= y and estado = 'pendiente' order by anio desc limit 1;
    if m.id is not null then update aj.membresias set plan_id = pl.id, anio = an where id = m.id returning * into m;$b$);
select pg_temp.cambiar('aj.rutas_cliente(text,jsonb,text)', $a$    b := aj.frase_actual(c.id);
    if (b->>'bloqueada')$a$, $b$    if (aj.vigente(c.id)).id is null then perform aj.falla('sin_membresia', 'Activa tu membresía para revelar tu frase.'); end if;
    b := aj.frase_actual(c.id);
    if (b->>'bloqueada')$b$);

-- ===== personal =====
select pg_temp.cambiar('aj.rutas_personal(text,jsonb,text)', $a$    if m.estado = 'pendiente' and pag >=$a$,
  $b$    -- una reserva vieja o pagada en diciembre se activa para el año que corresponde
    if m.estado = 'pendiente' and m.anio < aj.anio_de_pago()
       and not exists (select 1 from aj.membresias where cliente_id = m.cliente_id and anio = aj.anio_de_pago() and estado <> 'anulada') then
      update aj.membresias set anio = aj.anio_de_pago() where id = m.id returning * into m; end if;
    if m.estado = 'pendiente' and pag >=$b$);
select pg_temp.cambiar('aj.rutas_personal(text,jsonb,text)', $a$(select coalesce(sum(monto), 0) from aj.pagos where membresia_id = k.id)) order by$a$,
  $b$(select coalesce(sum(monto), 0) from aj.pagos where membresia_id = k.id), 'pagadoEn', (select aj.ms(max(fecha)) from aj.pagos where membresia_id = k.id)) order by$b$);
select pg_temp.cambiar('aj.rutas_personal(text,jsonb,text)', $a$(select aj.j_membresia(z) from aj.membresias z$a$,
  $b$(select aj.j_membresia(z) || jsonb_build_object('pagadoEn', (select aj.ms(max(fecha)) from aj.pagos where membresia_id = z.id)) from aj.membresias z$b$);
select pg_temp.cambiar('aj.rutas_personal(text,jsonb,text)', $a$'activas', (select count(*) from aj.membresias where anio = y and estado = 'activa')$a$,
  $b$'activas', (select count(distinct cliente_id) from aj.membresias where anio >= y and estado = 'activa')$b$);
select pg_temp.cambiar('aj.rutas_personal(text,jsonb,text)', $a$(select count(*) from aj.membresias k where k.plan_id = x.id and k.anio = y and k.estado = 'activa')$a$,
  $b$(select count(*) from aj.clientes k where (aj.vigente(k.id)).plan_id = x.id)$b$);
select pg_temp.cambiar('aj.rutas_personal(text,jsonb,text)', $a$nullif((select count(*) from aj.membresias where anio = y and estado = 'activa'), 0)$a$,
  $b$nullif((select count(distinct cliente_id) from aj.membresias where anio >= y and estado = 'activa'), 0)$b$);
drop function pg_temp.cambiar(text, text, text);
