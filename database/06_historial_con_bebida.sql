-- El historial devuelve también el identificador de la bebida, para dibujar su taza en el calendario.
do $$ declare def text := pg_get_functiondef('aj.rutas_cliente(text,jsonb,text)'::regprocedure); a text := $a$'bebida', bb.nombre, 'estado',$a$; begin
  if (length(def) - length(replace(def, a, ''))) / length(a) <> 2 then raise exception 'no coincide'; end if;
  execute replace(def, a, $b$'bebida', bb.nombre, 'bebidaId', bb.id, 'estado',$b$);
end $$;
