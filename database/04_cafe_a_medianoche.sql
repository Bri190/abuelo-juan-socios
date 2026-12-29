-- Una bebida por día: el beneficio se reinicia a las 00:00 (hora de Ecuador),
-- sin importar a qué hora se canjeó la anterior.
create or replace function aj.beneficio(p_cliente uuid) returns jsonb language sql stable as $$
  select coalesce((select jsonb_build_object('disponible', aj.dia(c.fecha) < aj.dia(now()),
      'proximo', case when aj.dia(c.fecha) >= aj.dia(now()) then aj.ms((aj.dia(now()) + 1)::timestamp at time zone 'America/Guayaquil') end,
      'ultimo', jsonb_build_object('bebidaId', c.bebida_id, 'fecha', aj.ms(c.fecha)))
    from aj.canjes c where c.cliente_id = p_cliente order by c.fecha desc limit 1),
    '{"disponible":true,"proximo":null,"ultimo":null}'::jsonb) $$;
