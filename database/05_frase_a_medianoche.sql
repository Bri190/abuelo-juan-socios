-- Una frase por día: se reinicia a las 00:00 (hora de Ecuador), igual que el café.
create or replace function aj.frase_actual(p_cliente uuid) returns jsonb language sql stable as $$
  select jsonb_build_object('texto', f.texto, 'fecha', aj.ms(f.fecha),
    'proxima', aj.ms((aj.dia(f.fecha) + 1)::timestamp at time zone 'America/Guayaquil'), 'bloqueada', aj.dia(f.fecha) >= aj.dia(now()))
  from aj.frases_reveladas f where f.cliente_id = p_cliente order by f.fecha desc limit 1 $$;
