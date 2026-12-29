-- Solo la función de correo (service_role) puede pedir códigos; internet no.
create function aj.contar(p_llave text, p_max int, p_ventana interval) returns boolean language sql set search_path = '' as $$
  insert into aj.limites as l (llave) values (p_llave)
  on conflict (llave) do update set
    n = case when l.desde < now() - p_ventana then 1 else l.n + 1 end,
    desde = case when l.desde < now() - p_ventana then now() else l.desde end
  returning l.n <= p_max $$;

create function public.pedir_codigo(correo text, ip text) returns text
language plpgsql security definer set search_path = '' as $$
declare c aj.clientes; t text;
begin
  if not aj.contar('correo_ip:' || coalesce(ip, '?'), 15, interval '1 hour') then return null; end if;
  select * into c from aj.clientes where email = lower(btrim(coalesce(correo, ''))) and estado = 'activo';
  if c.id is null then return null; end if;
  if not aj.contar('correo_minuto:' || c.id, 1, interval '1 minute') then return null; end if;
  if not aj.contar('correo_hora:' || c.id, 4, interval '1 hour') then return null; end if;
  if not aj.contar('correo_total', 300, interval '1 day') then return null; end if;
  t := aj.codigo_corto(8);
  insert into aj.recuperaciones (cliente_id, codigo_hash, expira) values (c.id, aj.sha(t), now() + interval '30 minutes')
    on conflict (cliente_id) do update set codigo_hash = excluded.codigo_hash, expira = excluded.expira, intentos = 0;
  perform aj.auditar('cliente', 'codigo_pedido_por_correo', '', c.id);
  return t;
end $$;
revoke all on function aj.contar(text, int, interval) from public, anon, authenticated;
revoke all on function public.pedir_codigo(text, text) from public, anon, authenticated;
grant execute on function public.pedir_codigo(text, text) to service_role;
