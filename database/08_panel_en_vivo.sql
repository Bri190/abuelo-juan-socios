-- Panel en vivo: el pulso trae los avisos de lo que hicieron otros (registros, reservas y canjes)
do $$
declare def text; a text;
begin
  def := pg_get_functiondef('aj.rutas_personal(text,jsonb,text)'::regprocedure);
  a := $a$    return jsonb_build_object('pulso', (select max(id) from aj.auditoria));$a$;
  if position(a in def) = 0 then raise exception 'pulso'; end if;
  def := replace(def, a, $b$    return jsonb_build_object('pulso', (select max(id) from aj.auditoria),
      'eventos', case when coalesce(d->>'desde', '') ~ '^\d{1,15}$' then coalesce((select jsonb_agg(jsonb_build_object('tipo', z.accion, 'cliente', z.nom, 'detalle', z.detalle) order by z.id) from (
        select x.id, x.accion, cl.nombres || ' ' || split_part(cl.apellidos, ' ', 1) nom,
          case x.accion when 'canje_confirmado' then (select nombre from aj.bebidas where id = x.detalle) when 'membresia_reservada' then split_part(x.detalle, ' ', 1) else '' end detalle
        from aj.auditoria x join aj.clientes cl on cl.id = x.cliente_id
        where x.id > (d->>'desde')::bigint and x.actor <> act
          and (x.accion = 'canje_confirmado' or (p.rol = 'admin' and x.accion in ('registro', 'membresia_reservada'))) order by x.id desc limit 3) z), '[]') else '[]' end);$b$);
  a := $a$'bebida', b.nombre, 'personal', pe.nombre) order by k.fecha desc)$a$;
  if position(a in def) = 0 then raise exception 'hoy'; end if;
  def := replace(def, a, $b$'bebida', b.nombre, 'bebidaId', b.id, 'foto', b.foto, 'personal', pe.nombre) order by k.fecha desc)$b$);
  execute def;
  def := pg_get_functiondef('aj.ficha(aj.solicitudes,text,text)'::regprocedure);
  a := $a$'bebida', jsonb_build_object('nombre', b.nombre$a$;
  if position(a in def) = 0 then raise exception 'ficha'; end if;
  execute replace(def, a, $b$'bebida', jsonb_build_object('id', b.id, 'nombre', b.nombre$b$);
end $$;