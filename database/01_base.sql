-- =====================================================================
--  Abuelo Juan · Base de datos compartida (PostgreSQL / Supabase)
--  Las tablas viven en el esquema privado "aj", que internet no puede leer.
--  Desde fuera solo existen dos puertas:
--     public.api_cliente(ruta, datos, token)   → app de clientes
--     public.api_personal(ruta, datos, token)  → panel del personal
--  Todas las reglas (24 h, membresía, permisos) se validan aquí.
-- =====================================================================
create extension if not exists pgcrypto with schema extensions;
create schema if not exists aj;
revoke all on schema aj from public, anon, authenticated;

-- ---------- tablas ----------
create table aj.config (clave text primary key, valor text not null);

create table aj.clientes (
  id uuid primary key default gen_random_uuid(),
  nombres text not null, apellidos text not null,
  identificacion text not null constraint cliente_identificacion unique,
  email text not null constraint cliente_email unique check (email = lower(email)),
  telefono text not null, nacimiento date not null,
  clave_hash text not null, foto text,
  estado text not null default 'activo' check (estado in ('activo','suspendido')),
  fallidos int not null default 0, bloqueado_hasta timestamptz,
  creado timestamptz not null default now()
);
create table aj.personal (
  id uuid primary key default gen_random_uuid(),
  nombre text not null, usuario text not null constraint personal_usuario unique,
  clave_hash text not null, rol text not null check (rol in ('admin','trabajador')),
  activo boolean not null default true,
  fallidos int not null default 0, bloqueado_hasta timestamptz,
  creado timestamptz not null default now()
);
create table aj.sesiones (
  token_hash text primary key,
  cliente_id uuid references aj.clientes on delete cascade,
  personal_id uuid references aj.personal on delete cascade,
  creada timestamptz not null default now(), expira timestamptz not null,
  check (num_nonnulls(cliente_id, personal_id) = 1)
);
create index on aj.sesiones (cliente_id);
create index on aj.sesiones (personal_id);
create table aj.recuperaciones (
  cliente_id uuid primary key references aj.clientes on delete cascade,
  codigo_hash text not null, expira timestamptz not null, intentos int not null default 0
);
create table aj.limites (llave text primary key, desde timestamptz not null default now(), n int not null default 1);

create table aj.planes (id text primary key, nombre text not null, precio numeric(8,2) not null check (precio >= 0), descripcion text not null default '', activo boolean not null default true, orden serial);
create table aj.bebidas (id text primary key, nombre text not null, descripcion text not null, foto text not null default '', activa boolean not null default true, orden serial);
create table aj.plan_bebidas (plan_id text references aj.planes, bebida_id text references aj.bebidas, primary key (plan_id, bebida_id));

create table aj.membresias (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references aj.clientes, plan_id text not null references aj.planes,
  anio int not null check (anio between 2024 and 2100),
  estado text not null default 'pendiente' check (estado in ('pendiente','activa','anulada')),
  creada timestamptz not null default now(), activada timestamptz
);
create unique index una_membresia_por_anio on aj.membresias (cliente_id, anio) where estado <> 'anulada';
create table aj.pagos (
  id uuid primary key default gen_random_uuid(),
  membresia_id uuid not null references aj.membresias, cliente_id uuid not null references aj.clientes,
  monto numeric(8,2) not null check (monto > 0), metodo text not null, referencia text not null default '',
  personal_id uuid not null references aj.personal, fecha timestamptz not null default now()
);
create index on aj.pagos (membresia_id);
create index on aj.pagos (cliente_id);

create table aj.solicitudes (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references aj.clientes, membresia_id uuid not null references aj.membresias,
  bebida_id text not null references aj.bebidas,
  estado text not null default 'pendiente' check (estado in ('pendiente','escaneada','canjeada','rechazada','cancelada')),
  creada timestamptz not null default now(), cerrada timestamptz, motivo text,
  verificado_por uuid references aj.personal, verificacion text unique, verificacion_expira timestamptz
);
create unique index una_solicitud_abierta on aj.solicitudes (cliente_id) where estado in ('pendiente','escaneada');
create index on aj.solicitudes (cliente_id, cerrada desc);
create table aj.codigos_qr (
  jti text primary key, solicitud_id uuid not null references aj.solicitudes on delete cascade,
  codigo text not null, emitido timestamptz not null default now(), expira timestamptz not null
);
create index on aj.codigos_qr (codigo, emitido desc);
create index on aj.codigos_qr (solicitud_id);
create table aj.canjes (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references aj.clientes, membresia_id uuid not null references aj.membresias,
  bebida_id text not null references aj.bebidas,
  solicitud_id uuid not null unique references aj.solicitudes,   -- una solicitud = un canje, como mucho
  personal_id uuid not null references aj.personal, fecha timestamptz not null default now()
);
create index on aj.canjes (cliente_id, fecha desc);
create index on aj.canjes (fecha desc);
create table aj.rechazos (
  id uuid primary key default gen_random_uuid(), fecha timestamptz not null default now(),
  personal_id uuid references aj.personal, cliente_id uuid references aj.clientes, motivo text not null
);
create index on aj.rechazos (fecha desc);

create table aj.frases (id serial primary key, texto text not null, activa boolean not null default true);
create table aj.frases_reveladas (
  id uuid primary key default gen_random_uuid(), cliente_id uuid not null references aj.clientes,
  frase_id int not null references aj.frases, texto text not null, fecha timestamptz not null default now()
);
create index on aj.frases_reveladas (cliente_id, fecha desc);
-- Cada operación queda registrada. Su número sirve también de "pulso":
-- las pantallas preguntan si cambió y solo entonces vuelven a cargar.
create table aj.auditoria (
  id bigserial primary key, fecha timestamptz not null default now(),
  actor text not null, accion text not null, detalle text not null default '', cliente_id uuid
);
create index on aj.auditoria (cliente_id, id desc);

do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'aj' loop
    execute format('alter table aj.%I enable row level security', t.tablename);
  end loop;
end $$;

-- ---------- utilidades ----------
create function aj.falla(p_codigo text, p_mensaje text) returns void language plpgsql as $$
begin raise exception using errcode = 'AJ001', message = p_mensaje, detail = p_codigo; end $$;

create function aj.error(p_codigo text, p_mensaje text, p_extra jsonb default null) returns jsonb language sql immutable as
$$ select jsonb_build_object('error', jsonb_build_object('codigo', p_codigo, 'mensaje', p_mensaje, 'extra', p_extra)) $$;

create function aj.ms(t timestamptz) returns bigint language sql immutable as $$ select (extract(epoch from t) * 1000)::bigint $$;
create function aj.dia(t timestamptz) returns date language sql stable as $$ select (t at time zone 'America/Guayaquil')::date $$;
create function aj.anio(t timestamptz) returns int language sql stable as $$ select extract(year from t at time zone 'America/Guayaquil')::int $$;
create function aj.fecha_txt(t timestamptz) returns text language sql stable as $$ select to_char(t at time zone 'America/Guayaquil', 'DD/MM/YYYY HH24:MI') $$;
create function aj.azar(n int) returns text language sql volatile set search_path = extensions, pg_catalog as
$$ select translate(encode(gen_random_bytes(n), 'base64'), '+/=' || chr(10), '-_') $$;
create function aj.sha(t text) returns text language sql immutable set search_path = extensions, pg_catalog as $$ select encode(digest(t, 'sha256'), 'hex') $$;
create function aj.cifrar(t text) returns text language sql volatile set search_path = extensions, pg_catalog as $$ select crypt(t, gen_salt('bf', 10)) $$;
create function aj.coincide(t text, h text) returns boolean language sql immutable set search_path = extensions, pg_catalog as $$ select crypt(coalesce(t, ''), h) = h $$;

create function aj.codigo_corto(n int) returns text language plpgsql volatile set search_path = extensions, pg_catalog as $$
declare a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea := gen_random_bytes(n); r text := '';
begin
  for i in 0..n-1 loop r := r || substr(a, get_byte(b, i) % 32 + 1, 1); end loop;
  return r;
end $$;

create function aj.auditar(p_actor text, p_accion text, p_detalle text default '', p_cliente uuid default null) returns void language sql as
$$ insert into aj.auditoria (actor, accion, detalle, cliente_id) values (p_actor, p_accion, coalesce(p_detalle, ''), p_cliente) $$;

-- tope de intentos por conexión, para frenar programas que prueban claves
create function aj.limitar(p_que text, p_max int, p_ventana interval) returns void language plpgsql as $$
declare ip text; k int; h jsonb;
begin
  begin h := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then h := null; end;
  ip := coalesce(h->>'cf-connecting-ip', split_part(h->>'x-forwarded-for', ',', 1), 'local');
  insert into aj.limites as l (llave) values (p_que || ':' || ip)
  on conflict (llave) do update set
    n = case when l.desde < now() - p_ventana then 1 else l.n + 1 end,
    desde = case when l.desde < now() - p_ventana then now() else l.desde end
  returning l.n into k;
  if k > p_max then perform aj.falla('limite', 'Demasiados intentos desde esta conexión. Espera unos minutos.'); end if;
end $$;

create function aj.validar_clave(p text) returns void language plpgsql as $$
begin
  if p is null or length(p) < 8 or p !~ '[A-Za-z]' or p !~ '\d' then
    perform aj.falla('password_debil', 'La contraseña debe tener al menos 8 caracteres, con letras y números.'); end if;
  if octet_length(p) > 72 then perform aj.falla('password_debil', 'La contraseña es demasiado larga (máximo 72 caracteres).'); end if;
end $$;

create function aj.validar_identificacion(p text) returns text language plpgsql immutable as $$
declare v text := upper(btrim(coalesce(p, ''))); s int := 0; d int;
begin
  if v ~ '^\d{10}$' then
    if not (substr(v,1,2)::int between 1 and 24 or substr(v,1,2) = '30') or substr(v,3,1)::int > 5 then return null; end if;
    for i in 1..9 loop
      d := substr(v,i,1)::int * (case when i % 2 = 1 then 2 else 1 end);
      if d > 9 then d := d - 9; end if;
      s := s + d;
    end loop;
    return case when (10 - s % 10) % 10 = substr(v,10,1)::int then v end;
  end if;
  return case when v ~ '^[A-Z0-9]{6,15}$' and v ~ '[A-Z]' then v end;
end $$;

create function aj.telefono(p text) returns text language plpgsql as $$
declare v text := regexp_replace(coalesce(p, ''), '[\s-]', '', 'g');
begin
  if v !~ '^\+?\d{9,13}$' then perform aj.falla('datos', 'El teléfono debe tener entre 9 y 13 dígitos.'); end if;
  return v;
end $$;

create function aj.correo(p text) returns text language plpgsql as $$
declare v text := lower(btrim(coalesce(p, '')));
begin
  if v !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' or length(v) > 200 then perform aj.falla('datos', 'El correo electrónico no es válido.'); end if;
  return v;
end $$;

create function aj.nuevo_id(p text) returns text language sql immutable as
$$ select left(regexp_replace(translate(lower(p), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g'), 20) $$;

-- ---------- datos en el formato que espera la app ----------
create function aj.j_cliente(c aj.clientes, con_foto boolean) returns jsonb language sql stable as $$
  select jsonb_build_object('id', c.id, 'nombres', c.nombres, 'apellidos', c.apellidos, 'identificacion', c.identificacion, 'email', c.email,
    'telefono', c.telefono, 'nacimiento', c.nacimiento, 'foto', case when con_foto then c.foto end, 'estado', c.estado, 'creado', aj.ms(c.creado)) $$;
create function aj.j_membresia(m aj.membresias) returns jsonb language sql stable as $$
  select case when m.id is null then null else jsonb_build_object('id', m.id, 'clienteId', m.cliente_id, 'plan', m.plan_id, 'anio', m.anio,
    'estado', m.estado, 'creada', aj.ms(m.creada), 'activada', aj.ms(m.activada)) end $$;
create function aj.j_plan(p aj.planes) returns jsonb language sql stable as $$
  select jsonb_build_object('id', p.id, 'nombre', p.nombre, 'precio', p.precio, 'descripcion', p.descripcion, 'activo', p.activo) $$;
create function aj.j_bebida(b aj.bebidas) returns jsonb language sql stable as $$
  select jsonb_build_object('id', b.id, 'nombre', b.nombre, 'descripcion', b.descripcion, 'foto', b.foto, 'activa', b.activa,
    'planes', coalesce((select jsonb_agg(pb.plan_id) from aj.plan_bebidas pb where pb.bebida_id = b.id), '[]')) $$;
create function aj.j_solicitud(s aj.solicitudes) returns jsonb language sql stable as $$
  select case when s.id is null then null else jsonb_build_object('id', s.id, 'bebidaId', s.bebida_id, 'estado', s.estado, 'creada', aj.ms(s.creada),
    'cerrada', aj.ms(s.cerrada), 'motivo', s.motivo, 'bebida', (select aj.j_bebida(b) from aj.bebidas b where b.id = s.bebida_id)) end $$;

create function aj.beneficio(p_cliente uuid) returns jsonb language sql stable as $$
  select coalesce((select jsonb_build_object('disponible', c.fecha <= now() - interval '24 hours',
      'proximo', case when c.fecha > now() - interval '24 hours' then aj.ms(c.fecha + interval '24 hours') end,
      'ultimo', jsonb_build_object('bebidaId', c.bebida_id, 'fecha', aj.ms(c.fecha)))
    from aj.canjes c where c.cliente_id = p_cliente order by c.fecha desc limit 1),
    '{"disponible":true,"proximo":null,"ultimo":null}'::jsonb) $$;
create function aj.frase_actual(p_cliente uuid) returns jsonb language sql stable as $$
  select jsonb_build_object('texto', f.texto, 'fecha', aj.ms(f.fecha), 'proxima', aj.ms(f.fecha + interval '24 hours'), 'bloqueada', f.fecha > now() - interval '24 hours')
  from aj.frases_reveladas f where f.cliente_id = p_cliente order by f.fecha desc limit 1 $$;
create function aj.vigente(p_cliente uuid) returns aj.membresias language sql stable as $$
  select m from aj.membresias m where m.cliente_id = p_cliente and m.anio = aj.anio(now()) and m.estado = 'activa' limit 1 $$;

create function aj.nueva_sesion(p_cliente uuid, p_personal uuid) returns text language plpgsql as $$
declare t text := aj.azar(32);
begin
  delete from aj.sesiones where expira < now();
  insert into aj.sesiones (token_hash, cliente_id, personal_id, expira)
  values (aj.sha(t), p_cliente, p_personal, now() + case when p_cliente is null then interval '30 days' else interval '180 days' end);
  -- la misma cuenta puede estar abierta en varios aparatos (hasta 5)
  delete from aj.sesiones where token_hash in (
    select token_hash from aj.sesiones where cliente_id = p_cliente or personal_id = p_personal order by creada desc offset 5);
  return t;
end $$;

create function aj.registrar_cliente(d jsonb, p_actor text) returns uuid language plpgsql as $$
declare idn text; em text; tel text; nac date; nuevo uuid; nom text := btrim(coalesce(d->>'nombres','')); ape text := btrim(coalesce(d->>'apellidos',''));
begin
  if length(nom) not between 2 and 80 or length(ape) not between 2 and 80 then perform aj.falla('datos', 'Escribe los nombres y apellidos completos.'); end if;
  idn := aj.validar_identificacion(d->>'identificacion');
  if idn is null then perform aj.falla('datos', 'El número de identificación no es válido. Revisa la cédula (10 dígitos) o el pasaporte.'); end if;
  em := aj.correo(d->>'email'); tel := aj.telefono(d->>'telefono');
  if coalesce(d->>'nacimiento','') !~ '^\d{4}-\d{2}-\d{2}$' then perform aj.falla('datos', 'Revisa la fecha de nacimiento.'); end if;
  nac := (d->>'nacimiento')::date;
  if nac < date '1900-01-01' or nac > aj.dia(now()) - interval '12 years' then perform aj.falla('datos', 'Revisa la fecha de nacimiento.'); end if;
  perform aj.validar_clave(d->>'password');
  if exists (select 1 from aj.clientes where identificacion = idn) then perform aj.falla('duplicado', 'Ya existe una cuenta con esa identificación. Entra con tu contraseña.'); end if;
  if exists (select 1 from aj.clientes where email = em) then perform aj.falla('duplicado', 'Ese correo ya está registrado. Entra con tu contraseña.'); end if;
  insert into aj.clientes (nombres, apellidos, identificacion, email, telefono, nacimiento, clave_hash)
  values (nom, ape, idn, em, tel, nac, aj.cifrar(d->>'password')) returning id into nuevo;
  perform aj.auditar(coalesce(p_actor, 'cliente'), 'registro', nom || ' ' || ape, nuevo);
  return nuevo;
end $$;

-- ---------- canjes ----------
create function aj.revisar_canje(s aj.solicitudes) returns text language plpgsql as $$
declare m aj.membresias; b jsonb;
begin
  if not exists (select 1 from aj.clientes where id = s.cliente_id and estado = 'activo') then return 'La cuenta del cliente está suspendida.'; end if;
  m := aj.vigente(s.cliente_id);
  if m.id is null or m.id <> s.membresia_id then return 'La membresía no está activa o ya caducó.'; end if;
  if not exists (select 1 from aj.plan_bebidas pb join aj.bebidas x on x.id = pb.bebida_id and x.activa where pb.plan_id = m.plan_id and pb.bebida_id = s.bebida_id) then
    return 'Esa bebida ya no está incluida en el plan del cliente.'; end if;
  b := aj.beneficio(s.cliente_id);
  if not (b->>'disponible')::boolean then return 'El cliente ya usó su bebida. Próximo canje: ' || aj.fecha_txt(to_timestamp((b->>'proximo')::bigint / 1000.0)); end if;
  return null;
end $$;

create function aj.ficha(s aj.solicitudes, p_estado text, p_motivo text default null) returns jsonb language sql stable as $$
  select jsonb_build_object('estado', p_estado, 'motivo', p_motivo,
    'cliente', jsonb_build_object('nombre', c.nombres || ' ' || c.apellidos, 'foto', c.foto,
      'identificacion', repeat('•', greatest(length(c.identificacion) - 4, 0)) || right(c.identificacion, 4)),
    'membresia', jsonb_build_object('plan', p.nombre, 'anio', m.anio, 'estado', m.estado),
    'bebida', jsonb_build_object('nombre', b.nombre, 'foto', b.foto),
    'beneficio', case when (x.j->>'disponible')::boolean then 'Disponible' else 'Usado, vuelve ' || aj.fecha_txt(to_timestamp((x.j->>'proximo')::bigint / 1000.0)) end)
  from aj.clientes c join aj.membresias m on m.id = s.membresia_id join aj.planes p on p.id = m.plan_id join aj.bebidas b on b.id = s.bebida_id
  cross join lateral (select aj.beneficio(c.id) j) x where c.id = s.cliente_id $$;

create function aj.rechazo(p aj.personal, p_cliente uuid, p_motivo text, p_ficha jsonb default null) returns jsonb language plpgsql as $$
begin
  insert into aj.rechazos (personal_id, cliente_id, motivo) values (p.id, p_cliente, p_motivo);
  perform aj.auditar('personal:' || p.usuario, 'canje_rechazado', p_motivo, p_cliente);
  return aj.error('rechazado', p_motivo, case when p_ficha is not null then jsonb_build_object('ficha', p_ficha) end);
end $$;

-- =====================================================================
--  RUTAS DEL CLIENTE
-- =====================================================================
create function aj.rutas_cliente(ruta text, d jsonb, tok text) returns jsonb language plpgsql as $$
declare
  c aj.clientes; m aj.membresias; s aj.solicitudes; r aj.recuperaciones; pl aj.planes; f aj.frases;
  y int := aj.anio(now()); an int; b jsonb; t text; cod text; n int; act text;
begin
  if ruta = 'auth/registro' then
    perform aj.limitar('registro', 40, interval '1 hour');
    return jsonb_build_object('token', aj.nueva_sesion(aj.registrar_cliente(d, null), null));

  elsif ruta = 'auth/login' then
    perform aj.limitar('login', 80, interval '10 minutes');
    t := lower(btrim(coalesce(d->>'usuario', '')));
    select * into c from aj.clientes where email = t or lower(identificacion) = t for update;
    if c.id is null then perform aj.cifrar('x'); return aj.error('credenciales', 'Correo o contraseña incorrectos.'); end if;
    if c.bloqueado_hasta > now() then return aj.error('bloqueado', 'Demasiados intentos. Vuelve a intentarlo en 5 minutos.'); end if;
    if not aj.coincide(d->>'password', c.clave_hash) then
      update aj.clientes set fallidos = case when fallidos >= 4 then 0 else fallidos + 1 end,
        bloqueado_hasta = case when fallidos >= 4 then now() + interval '5 minutes' end where id = c.id;
      return aj.error('credenciales', 'Correo o contraseña incorrectos.');
    end if;
    if c.estado <> 'activo' then return aj.error('suspendido', 'Tu cuenta está suspendida. Acércate a caja.'); end if;
    update aj.clientes set fallidos = 0, bloqueado_hasta = null where id = c.id;
    return jsonb_build_object('token', aj.nueva_sesion(c.id, null));

  elsif ruta = 'auth/restablecer' then
    perform aj.limitar('login', 80, interval '10 minutes');
    perform aj.validar_clave(d->>'password');
    select * into c from aj.clientes where email = lower(btrim(coalesce(d->>'email', '')));
    select * into r from aj.recuperaciones where cliente_id = c.id for update;
    if r.cliente_id is null or r.expira < now() or r.intentos >= 5 then return aj.error('codigo', 'El código venció o no es válido. Pide uno nuevo en caja.'); end if;
    if aj.sha(upper(regexp_replace(coalesce(d->>'codigo', ''), '\s', '', 'g'))) <> r.codigo_hash then
      update aj.recuperaciones set intentos = intentos + 1 where cliente_id = c.id;
      return aj.error('codigo', 'Código incorrecto.');
    end if;
    update aj.clientes set clave_hash = aj.cifrar(d->>'password'), fallidos = 0, bloqueado_hasta = null where id = c.id;
    delete from aj.recuperaciones where cliente_id = c.id;
    delete from aj.sesiones where cliente_id = c.id;
    perform aj.auditar('cliente', 'password_restablecida', '', c.id);
    return jsonb_build_object('token', aj.nueva_sesion(c.id, null));

  elsif ruta = 'auth/salir' then
    delete from aj.sesiones where token_hash = aj.sha(coalesce(tok, '')) and cliente_id is not null;
    return '{}';
  end if;

  -- desde aquí hace falta una sesión de cliente
  select k.* into c from aj.sesiones x join aj.clientes k on k.id = x.cliente_id where x.token_hash = aj.sha(coalesce(tok, '')) and x.expira > now();
  if c.id is null then return aj.error('sin_sesion', 'Tu sesión terminó. Vuelve a entrar.'); end if;
  if c.estado <> 'activo' then return aj.error('suspendido', 'Tu cuenta está suspendida. Acércate a caja.'); end if;
  act := 'cliente';

  if ruta = 'cliente/pulso' then
    return jsonb_build_object('pulso', (select max(id) from aj.auditoria where cliente_id = c.id));

  elsif ruta = 'cliente/estado' then
    m := aj.vigente(c.id);
    return jsonb_build_object('ahora', aj.ms(clock_timestamp()), 'cliente', aj.j_cliente(c, true),
      'pulso', (select max(id) from aj.auditoria where cliente_id = c.id),
      'membresia', case when m.id is not null then aj.j_membresia(m) || (select jsonb_build_object('planNombre', p.nombre, 'precio', p.precio) from aj.planes p where p.id = m.plan_id)
        || jsonb_build_object('vence', aj.ms(make_timestamptz(y, 12, 31, 23, 59, 59, 'America/Guayaquil'))) end,
      'pendiente', (select aj.j_membresia(x) from aj.membresias x where x.cliente_id = c.id and x.estado = 'pendiente' and x.anio >= y order by x.anio limit 1),
      'siguiente', (select aj.j_membresia(x) from aj.membresias x where x.cliente_id = c.id and x.anio = y + 1 and x.estado <> 'anulada'),
      'bebidas', coalesce((select jsonb_agg(aj.j_bebida(x) order by x.orden) from aj.bebidas x join aj.plan_bebidas pb on pb.bebida_id = x.id and pb.plan_id = m.plan_id where x.activa), '[]'),
      'catalogo', coalesce((select jsonb_agg(aj.j_bebida(x) order by x.orden) from aj.bebidas x where x.activa), '[]'),
      'beneficio', aj.beneficio(c.id),
      'solicitud', (select aj.j_solicitud(x) from aj.solicitudes x where x.cliente_id = c.id and x.estado in ('pendiente','escaneada')),
      'ultimaCerrada', (select aj.j_solicitud(x) from aj.solicitudes x where x.cliente_id = c.id and x.estado in ('canjeada','rechazada') order by x.cerrada desc limit 1),
      'frase', aj.frase_actual(c.id),
      'planes', coalesce((select jsonb_agg(aj.j_plan(p) order by p.orden) from aj.planes p where p.activo), '[]'));

  elsif ruta = 'cliente/membresia/solicitar' then
    perform 1 from aj.clientes where id = c.id for update;
    select * into pl from aj.planes where id = d->>'plan' and activo;
    if pl.id is null then perform aj.falla('datos', 'Ese plan no está disponible.'); end if;
    an := coalesce(nullif(d->>'anio', '')::int, y);
    if an <> y and not (an = y + 1 and extract(month from now() at time zone 'America/Guayaquil') >= 11) then
      perform aj.falla('datos', 'Solo puedes reservar la membresía del año en curso (o la del próximo año desde noviembre).'); end if;
    select * into m from aj.membresias where cliente_id = c.id and anio = an and estado <> 'anulada';
    if m.estado = 'activa' then perform aj.falla('duplicado', 'Ya tienes una membresía activa para ' || an || '.'); end if;
    if m.id is not null then update aj.membresias set plan_id = pl.id where id = m.id returning * into m;
    else insert into aj.membresias (cliente_id, plan_id, anio) values (c.id, pl.id, an) returning * into m; end if;
    perform aj.auditar(act, 'membresia_reservada', pl.nombre || ' ' || an || ', pago en caja', c.id);
    return jsonb_build_object('membresia', aj.j_membresia(m));

  elsif ruta = 'cliente/canje/solicitar' then
    perform 1 from aj.clientes where id = c.id for update;
    m := aj.vigente(c.id);
    if m.id is null then perform aj.falla('sin_membresia', 'Necesitas una membresía activa para canjear tu bebida.'); end if;
    if not exists (select 1 from aj.plan_bebidas pb join aj.bebidas x on x.id = pb.bebida_id and x.activa where pb.plan_id = m.plan_id and pb.bebida_id = d->>'bebidaId') then
      perform aj.falla('no_incluida', 'Esa bebida no está incluida en tu plan.'); end if;
    b := aj.beneficio(c.id);
    if not (b->>'disponible')::boolean then perform aj.falla('bloqueado', 'Ya disfrutaste tu bebida. La próxima se habilita el ' || aj.fecha_txt(to_timestamp((b->>'proximo')::bigint / 1000.0)) || '.'); end if;
    update aj.solicitudes set estado = 'cancelada', cerrada = now() where cliente_id = c.id and estado in ('pendiente','escaneada');
    insert into aj.solicitudes (cliente_id, membresia_id, bebida_id) values (c.id, m.id, d->>'bebidaId') returning * into s;
    perform aj.auditar(act, 'solicitud_canje', s.bebida_id, c.id);
    return jsonb_build_object('solicitud', aj.j_solicitud(s));

  elsif ruta = 'cliente/canje/cancelar' then
    update aj.solicitudes set estado = 'cancelada', cerrada = now() where cliente_id = c.id and estado = 'pendiente';
    perform aj.auditar(act, 'solicitud_cancelada', '', c.id);
    return '{}';

  elsif ruta = 'cliente/canje/token' then
    select * into s from aj.solicitudes where cliente_id = c.id and estado in ('pendiente','escaneada') for update;
    if s.id is null then return aj.error('sin_solicitud', 'No tienes una solicitud de canje abierta.'); end if;
    if s.estado = 'escaneada' then
      if s.verificacion_expira > now() then return '{"escaneada":true}'; end if;
      update aj.solicitudes set estado = 'pendiente', verificacion = null, verificado_por = null where id = s.id;   -- la caja no la terminó a tiempo
    end if;
    delete from aj.codigos_qr where expira < now() - interval '1 day';
    loop
      cod := aj.codigo_corto(6);
      exit when not exists (select 1 from aj.codigos_qr where codigo = cod and expira > now());
    end loop;
    t := aj.azar(18);
    insert into aj.codigos_qr (jti, solicitud_id, codigo, expira) values (t, s.id, cod, now() + interval '90 seconds');
    return jsonb_build_object('ahora', aj.ms(clock_timestamp()), 'token', 'AJ1.' || t, 'codigo', cod, 'expira', aj.ms(now() + interval '90 seconds'));

  elsif ruta = 'cliente/frase/revelar' then
    perform 1 from aj.clientes where id = c.id for update;
    b := aj.frase_actual(c.id);
    if (b->>'bloqueada')::boolean then return aj.error('bloqueado', 'Ya revelaste tu frase de hoy.', jsonb_build_object('frase', b)); end if;
    select count(*) into n from aj.frases where activa;
    if n = 0 then perform aj.falla('sin_frases', 'Aún no hay frases cargadas.'); end if;
    select * into f from aj.frases where activa and id not in (
      select frase_id from aj.frases_reveladas where cliente_id = c.id order by fecha desc limit least(10, n - 1)) order by random() limit 1;
    insert into aj.frases_reveladas (cliente_id, frase_id, texto) values (c.id, f.id, f.texto);
    perform aj.auditar(act, 'frase_revelada', f.id::text, c.id);
    return jsonb_build_object('frase', aj.frase_actual(c.id));

  elsif ruta = 'cliente/historial' then
    return jsonb_build_object(
      'canjes', coalesce((select jsonb_agg(x.j order by x.f desc) from (
          select k.fecha f, jsonb_build_object('fecha', aj.ms(k.fecha), 'bebida', bb.nombre, 'estado', 'Confirmado') j from aj.canjes k join aj.bebidas bb on bb.id = k.bebida_id where k.cliente_id = c.id
          union all
          select q.cerrada, jsonb_build_object('fecha', aj.ms(q.cerrada), 'bebida', bb.nombre, 'estado', 'Rechazado', 'motivo', q.motivo) from aj.solicitudes q join aj.bebidas bb on bb.id = q.bebida_id where q.cliente_id = c.id and q.estado = 'rechazada'
        ) x), '[]'),
      'frases', coalesce((select jsonb_agg(jsonb_build_object('texto', q.texto, 'fecha', aj.ms(q.fecha)) order by q.fecha desc) from aj.frases_reveladas q where q.cliente_id = c.id), '[]'),
      'resumen', jsonb_build_object('anio', y,
        'diasUsados', (select count(distinct aj.dia(fecha)) from aj.canjes where cliente_id = c.id and aj.anio(fecha) = y),
        'favorita', (select bb.nombre from aj.canjes k join aj.bebidas bb on bb.id = k.bebida_id where k.cliente_id = c.id and aj.anio(k.fecha) = y group by bb.nombre order by count(*) desc limit 1)),
      'pagos', coalesce((select jsonb_agg(jsonb_build_object('fecha', aj.ms(fecha), 'metodo', metodo, 'monto', monto) order by fecha desc) from aj.pagos where cliente_id = c.id), '[]'));

  elsif ruta = 'cliente/perfil' then
    if d ? 'telefono' then update aj.clientes set telefono = aj.telefono(d->>'telefono') where id = c.id; end if;
    if d ? 'foto' then
      if d->>'foto' is not null and (d->>'foto' !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' or length(d->>'foto') > 90000) then perform aj.falla('datos', 'La foto no es válida.'); end if;
      update aj.clientes set foto = d->>'foto' where id = c.id;
    end if;
    if coalesce(d->>'nueva', '') <> '' then
      if not aj.coincide(d->>'actual', c.clave_hash) then perform aj.falla('credenciales', 'Tu contraseña actual no coincide.'); end if;
      perform aj.validar_clave(d->>'nueva');
      update aj.clientes set clave_hash = aj.cifrar(d->>'nueva') where id = c.id;
      delete from aj.sesiones where cliente_id = c.id and token_hash <> aj.sha(tok);
    end if;
    perform aj.auditar(act, 'perfil_actualizado', '', c.id);
    select * into c from aj.clientes where id = c.id;
    return jsonb_build_object('cliente', aj.j_cliente(c, true));
  end if;
  return aj.error('ruta', 'Operación desconocida.');
end $$;

-- =====================================================================
--  RUTAS DEL PERSONAL
-- =====================================================================
create function aj.rutas_personal(ruta text, d jsonb, tok text) returns jsonb language plpgsql as $$
declare
  p aj.personal; o aj.personal; c aj.clientes; m aj.membresias; s aj.solicitudes; q aj.codigos_qr; pl aj.planes; bb aj.bebidas; f aj.frases;
  y int := aj.anio(now()); hoy timestamptz := date_trunc('day', now() at time zone 'America/Guayaquil') at time zone 'America/Guayaquil';
  t text; mot text; mo numeric; pag numeric; i uuid; act text; de timestamptz; ha timestamptz;
begin
  if ruta = 'personal/estado-inicial' then
    return jsonb_build_object('hayAdmin', exists (select 1 from aj.personal where rol = 'admin' and activo));

  elsif ruta = 'personal/configurar' then
    perform aj.limitar('configurar', 20, interval '1 hour');
    perform pg_advisory_xact_lock(7411);
    if exists (select 1 from aj.personal where rol = 'admin') then return aj.error('prohibido', 'El panel ya está configurado. Entra con tu usuario.'); end if;
    -- el código de instalación impide que un extraño se adelante a crear la cuenta de administración
    if not coalesce((select aj.sha(upper(btrim(coalesce(d->>'codigo', '')))) = valor from aj.config where clave = 'codigo_instalacion'), false) then
      return aj.error('codigo', 'El código de instalación no es correcto.'); end if;
    t := lower(btrim(coalesce(d->>'usuario', '')));
    if length(btrim(coalesce(d->>'nombre', ''))) < 2 then perform aj.falla('datos', 'Escribe tu nombre.'); end if;
    if t !~ '^[a-z0-9._-]{3,20}$' then perform aj.falla('datos', 'El usuario debe tener de 3 a 20 letras o números, sin espacios.'); end if;
    perform aj.validar_clave(d->>'password');
    insert into aj.personal (nombre, usuario, rol, clave_hash) values (btrim(d->>'nombre'), t, 'admin', aj.cifrar(d->>'password')) returning * into p;
    delete from aj.config where clave = 'codigo_instalacion';
    perform aj.auditar('personal:' || t, 'panel_configurado', 'Primer administrador creado');
    return jsonb_build_object('token', aj.nueva_sesion(null, p.id), 'rol', 'admin');

  elsif ruta = 'personal/login' then
    perform aj.limitar('login_personal', 40, interval '10 minutes');
    select * into p from aj.personal where usuario = lower(btrim(coalesce(d->>'usuario', ''))) and activo for update;
    if p.id is null then perform aj.cifrar('x'); return aj.error('credenciales', 'Usuario o contraseña incorrectos.'); end if;
    if p.bloqueado_hasta > now() then return aj.error('bloqueado', 'Demasiados intentos. Vuelve a intentarlo en 5 minutos.'); end if;
    if not aj.coincide(d->>'password', p.clave_hash) then
      update aj.personal set fallidos = case when fallidos >= 4 then 0 else fallidos + 1 end,
        bloqueado_hasta = case when fallidos >= 4 then now() + interval '5 minutes' end where id = p.id;
      return aj.error('credenciales', 'Usuario o contraseña incorrectos.');
    end if;
    update aj.personal set fallidos = 0, bloqueado_hasta = null where id = p.id;
    perform aj.auditar('personal:' || p.usuario, 'inicio_sesion');
    return jsonb_build_object('token', aj.nueva_sesion(null, p.id), 'rol', p.rol);

  elsif ruta = 'auth/salir' then
    delete from aj.sesiones where token_hash = aj.sha(coalesce(tok, '')) and personal_id is not null;
    return '{}';
  end if;

  -- desde aquí hace falta una sesión del personal; las rutas admin/ exigen además ese rol
  select k.* into p from aj.sesiones x join aj.personal k on k.id = x.personal_id where x.token_hash = aj.sha(coalesce(tok, '')) and x.expira > now() and k.activo;
  if p.id is null then return aj.error('sin_sesion', 'Tu sesión terminó. Vuelve a entrar.'); end if;
  if ruta like 'admin/%' and p.rol <> 'admin' then return aj.error('prohibido', 'Tu rol no tiene permiso para esta acción.'); end if;
  act := 'personal:' || p.usuario;

  if ruta = 'personal/pulso' then
    return jsonb_build_object('pulso', (select max(id) from aj.auditoria));

  elsif ruta = 'personal/yo' then
    return jsonb_build_object('ahora', aj.ms(clock_timestamp()), 'pulso', (select max(id) from aj.auditoria),
      'personal', jsonb_build_object('id', p.id, 'nombre', p.nombre, 'usuario', p.usuario, 'rol', p.rol));

  elsif ruta = 'personal/verificar' then
    t := btrim(coalesce(d->>'lectura', ''));
    if t like 'AJ1.%' then select * into q from aj.codigos_qr where jti = substr(t, 5);
    else
      t := regexp_replace(upper(t), '[^A-Z0-9]', '', 'g');
      if length(t) <> 6 then return aj.error('rechazado', 'El código tiene 6 caracteres. Revísalo y vuelve a escribirlo.'); end if;
      select * into q from aj.codigos_qr where codigo = t order by emitido desc limit 1;
    end if;
    if q.jti is null then return aj.rechazo(p, null, 'Código no reconocido.'); end if;
    select * into s from aj.solicitudes where id = q.solicitud_id;
    perform 1 from aj.clientes where id = s.cliente_id for update;          -- una caja a la vez por cliente
    select * into s from aj.solicitudes where id = q.solicitud_id for update;
    if s.estado = 'canjeada' then return aj.rechazo(p, s.cliente_id, 'Este código ya fue canjeado. No se puede usar dos veces.', aj.ficha(s, 'rechazado')); end if;
    if s.estado = 'escaneada' and s.verificacion_expira > now() then
      if s.verificado_por <> p.id then return aj.rechazo(p, s.cliente_id, 'Este código ya se está atendiendo en otra caja.', aj.ficha(s, 'rechazado')); end if;
      return jsonb_build_object('verificacion', s.verificacion, 'ficha', aj.ficha(s, 'listo'));
    end if;
    if q.expira < now() then return aj.rechazo(p, s.cliente_id, 'Código vencido. Puede ser una captura de pantalla: pide al cliente que abra su código en la app.', aj.ficha(s, 'rechazado')); end if;
    if s.estado not in ('pendiente','escaneada') then return aj.rechazo(p, s.cliente_id, 'La solicitud ya no está activa (' || s.estado || ').', aj.ficha(s, 'rechazado')); end if;
    mot := aj.revisar_canje(s);
    if mot is not null then return aj.rechazo(p, s.cliente_id, mot, aj.ficha(s, 'rechazado')); end if;
    update aj.solicitudes set estado = 'escaneada', verificado_por = p.id, verificacion = aj.azar(18), verificacion_expira = now() + interval '3 minutes' where id = s.id returning * into s;
    perform aj.auditar(act, 'qr_verificado', s.bebida_id, s.cliente_id);
    return jsonb_build_object('verificacion', s.verificacion, 'ficha', aj.ficha(s, 'listo'));

  elsif ruta = 'personal/confirmar' then
    select * into s from aj.solicitudes where verificacion = d->>'verificacion';
    if s.id is null then return aj.error('rechazado', 'Verificación no encontrada. Escanea de nuevo.'); end if;
    perform 1 from aj.clientes where id = s.cliente_id for update;
    select * into s from aj.solicitudes where id = s.id for update;
    if s.estado = 'canjeada' then return aj.rechazo(p, s.cliente_id, 'Este canje ya fue confirmado. Se evitó un canje duplicado.'); end if;
    if s.estado <> 'escaneada' or s.verificado_por <> p.id then return aj.error('rechazado', 'La solicitud cambió de estado. Escanea de nuevo.'); end if;
    if s.verificacion_expira < now() then
      update aj.solicitudes set estado = 'pendiente', verificacion = null, verificado_por = null where id = s.id;
      perform aj.auditar(act, 'verificacion_vencida', '', s.cliente_id);
      return aj.error('rechazado', 'Pasaron más de 3 minutos desde el escaneo. Escanea de nuevo.');
    end if;
    mot := aj.revisar_canje(s);
    if mot is not null then
      update aj.solicitudes set estado = 'rechazada', cerrada = now(), motivo = mot where id = s.id;
      return aj.rechazo(p, s.cliente_id, mot);
    end if;
    insert into aj.canjes (cliente_id, membresia_id, bebida_id, solicitud_id, personal_id) values (s.cliente_id, s.membresia_id, s.bebida_id, s.id, p.id);
    update aj.solicitudes set estado = 'canjeada', cerrada = now() where id = s.id returning * into s;
    perform aj.auditar(act, 'canje_confirmado', s.bebida_id, s.cliente_id);
    return jsonb_build_object('ficha', aj.ficha(s, 'confirmado'));

  elsif ruta = 'personal/rechazar' then
    select * into s from aj.solicitudes where verificacion = d->>'verificacion' and estado = 'escaneada' and verificado_por = p.id for update;
    if s.id is null then return aj.error('datos', 'No hay una verificación abierta.'); end if;
    mot := coalesce(nullif(left(btrim(d->>'motivo'), 200), ''), 'Rechazado por el personal');
    update aj.solicitudes set estado = 'rechazada', cerrada = now(), motivo = mot where id = s.id;
    perform aj.rechazo(p, s.cliente_id, mot);
    return '{}';

  elsif ruta = 'personal/hoy' then
    return jsonb_build_object('canjes', coalesce((select jsonb_agg(jsonb_build_object('fecha', aj.ms(k.fecha), 'cliente', cl.nombres || ' ' || split_part(cl.apellidos, ' ', 1), 'bebida', b.nombre, 'personal', pe.nombre) order by k.fecha desc)
      from aj.canjes k join aj.clientes cl on cl.id = k.cliente_id join aj.bebidas b on b.id = k.bebida_id join aj.personal pe on pe.id = k.personal_id where k.fecha >= hoy), '[]'));

  -- ===== administración =====
  elsif ruta = 'admin/resumen' then
    return jsonb_build_object(
      'clientes', (select count(*) from aj.clientes),
      'activas', (select count(*) from aj.membresias where anio = y and estado = 'activa'),
      'porPlan', (select jsonb_agg(jsonb_build_object('nombre', x.nombre, 'n', (select count(*) from aj.membresias k where k.plan_id = x.id and k.anio = y and k.estado = 'activa')) order by x.orden) from aj.planes x),
      'pendientes', (select count(*) from aj.membresias where estado = 'pendiente' and anio >= y),
      'canjesHoy', (select count(*) from aj.canjes where fecha >= hoy),
      'rechazosHoy', (select count(*) from aj.rechazos where fecha >= hoy),
      'ingresos', (select coalesce(sum(monto), 0) from aj.pagos where aj.anio(fecha) = y),
      'usoPromedio', (select coalesce((select count(*) from aj.canjes where aj.anio(fecha) = y)::numeric / nullif((select count(*) from aj.membresias where anio = y and estado = 'activa'), 0), 0)),
      'bebidas', (select jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre) order by orden) from aj.bebidas),
      'dias', (select jsonb_agg(jsonb_build_object('dia', aj.ms(g.x), 'total', (select count(*) from aj.canjes where fecha >= g.x and fecha < g.x + interval '1 day'),
          'porBebida', (select jsonb_agg(jsonb_build_object('id', b.id, 'n', (select count(*) from aj.canjes k where k.bebida_id = b.id and k.fecha >= g.x and k.fecha < g.x + interval '1 day'))) from aj.bebidas b)) order by g.x)
        from generate_series(hoy - interval '13 days', hoy, interval '1 day') g(x)));

  elsif ruta = 'admin/clientes' then
    t := '%' || replace(replace(lower(btrim(coalesce(d->>'q', ''))), '%', ''), '_', '\_') || '%';
    return jsonb_build_object('total', (select count(*) from aj.clientes),
      'clientes', coalesce((select jsonb_agg(x.j order by x.creado desc) from (
        select k.creado, aj.j_cliente(k, false) || jsonb_build_object(
          'membresia', (select aj.j_membresia(z) from aj.membresias z where z.cliente_id = k.id and z.anio >= y and z.estado <> 'anulada' order by (z.estado = 'activa') desc, z.anio limit 1),
          'canjes', (select count(*) from aj.canjes z where z.cliente_id = k.id)) j
        from aj.clientes k where lower(k.nombres || ' ' || k.apellidos || ' ' || k.email || ' ' || k.identificacion) like t order by k.creado desc limit 300) x), '[]'));

  elsif ruta = 'admin/cliente/guardar' then
    if coalesce(d->>'id', '') = '' then
      i := aj.registrar_cliente(d, act);
      return '{"ok":true}';
    end if;
    select * into c from aj.clientes where id = (d->>'id')::uuid for update;
    if c.id is null then perform aj.falla('datos', 'Cliente no encontrado.'); end if;
    if length(btrim(coalesce(d->>'nombres', c.nombres))) < 2 or length(btrim(coalesce(d->>'apellidos', c.apellidos))) < 2 then perform aj.falla('datos', 'Nombres y apellidos son obligatorios.'); end if;
    t := aj.correo(coalesce(d->>'email', c.email));
    if exists (select 1 from aj.clientes where email = t and id <> c.id) then perform aj.falla('duplicado', 'Ese correo pertenece a otra cuenta.'); end if;
    update aj.clientes set nombres = btrim(coalesce(d->>'nombres', nombres)), apellidos = btrim(coalesce(d->>'apellidos', apellidos)), email = t,
      telefono = aj.telefono(coalesce(d->>'telefono', telefono)), estado = case when d->>'estado' in ('activo','suspendido') then d->>'estado' else estado end where id = c.id returning * into c;
    if c.estado = 'suspendido' then delete from aj.sesiones where cliente_id = c.id; end if;
    perform aj.auditar(act, 'cliente_editado', c.nombres || ' ' || c.apellidos || ', ' || c.estado, c.id);
    return jsonb_build_object('cliente', aj.j_cliente(c, false));

  elsif ruta = 'admin/cliente/codigo' then
    select * into c from aj.clientes where id = (d->>'id')::uuid;
    if c.id is null then perform aj.falla('datos', 'Cliente no encontrado.'); end if;
    t := aj.codigo_corto(8);
    insert into aj.recuperaciones (cliente_id, codigo_hash, expira) values (c.id, aj.sha(t), now() + interval '30 minutes')
      on conflict (cliente_id) do update set codigo_hash = excluded.codigo_hash, expira = excluded.expira, intentos = 0;
    perform aj.auditar(act, 'codigo_de_acceso_generado', c.nombres || ' ' || c.apellidos, c.id);
    return jsonb_build_object('codigo', t);

  elsif ruta = 'admin/membresias' then
    return jsonb_build_object(
      'membresias', coalesce((select jsonb_agg(aj.j_membresia(k) || jsonb_build_object('cliente', cl.nombres || ' ' || cl.apellidos, 'email', cl.email, 'identificacion', cl.identificacion,
          'pagado', (select coalesce(sum(monto), 0) from aj.pagos where membresia_id = k.id)) order by k.creada desc)
        from aj.membresias k join aj.clientes cl on cl.id = k.cliente_id where k.anio >= y - 1), '[]'),
      'pagos', coalesce((select jsonb_agg(x.j order by x.fecha desc) from (select g.fecha, jsonb_build_object('fecha', aj.ms(g.fecha), 'cliente', cl.nombres || ' ' || cl.apellidos, 'monto', g.monto, 'metodo', g.metodo, 'referencia', g.referencia, 'registradoPor', pe.nombre) j
        from aj.pagos g join aj.clientes cl on cl.id = g.cliente_id join aj.personal pe on pe.id = g.personal_id order by g.fecha desc limit 60) x), '[]'));

  elsif ruta = 'admin/membresia/crear' then
    select * into c from aj.clientes where id = (d->>'clienteId')::uuid for update;
    select * into pl from aj.planes where id = d->>'plan';
    if c.id is null or pl.id is null or coalesce(d->>'anio', '') !~ '^\d{4}$' then perform aj.falla('datos', 'Completa cliente, plan y año.'); end if;
    if exists (select 1 from aj.membresias where cliente_id = c.id and anio = (d->>'anio')::int and estado <> 'anulada') then
      perform aj.falla('duplicado', c.nombres || ' ya tiene una membresía para ' || (d->>'anio') || '. Modifícala en lugar de crear otra.'); end if;
    insert into aj.membresias (cliente_id, plan_id, anio) values (c.id, pl.id, (d->>'anio')::int) returning * into m;
    perform aj.auditar(act, 'membresia_creada', c.nombres || ' ' || c.apellidos || ', ' || pl.nombre || ' ' || m.anio, c.id);
    return jsonb_build_object('membresia', aj.j_membresia(m));

  elsif ruta = 'admin/membresia/actualizar' then
    select * into m from aj.membresias where id = (d->>'id')::uuid for update;
    if m.id is null then perform aj.falla('datos', 'Membresía no encontrada.'); end if;
    update aj.membresias set plan_id = coalesce((select id from aj.planes where id = d->>'plan'), plan_id),
      estado = case when d->>'estado' in ('pendiente','activa','anulada') then d->>'estado' else estado end,
      activada = case when d->>'estado' = 'activa' then coalesce(activada, now()) else activada end where id = m.id returning * into m;
    perform aj.auditar(act, 'membresia_actualizada', m.plan_id || ' ' || m.anio || ', ' || m.estado, m.cliente_id);
    return jsonb_build_object('membresia', aj.j_membresia(m));

  elsif ruta = 'admin/pago/registrar' then
    select * into m from aj.membresias where id = (d->>'membresiaId')::uuid for update;
    if m.id is null or m.estado = 'anulada' then perform aj.falla('datos', 'Membresía no encontrada.'); end if;
    if coalesce(d->>'monto', '') !~ '^\d{1,5}(\.\d+)?$' then perform aj.falla('datos', 'Ingresa un monto válido.'); end if;
    mo := round((d->>'monto')::numeric, 2);
    if mo <= 0 then perform aj.falla('datos', 'Ingresa un monto válido.'); end if;
    insert into aj.pagos (membresia_id, cliente_id, monto, metodo, referencia, personal_id)
      values (m.id, m.cliente_id, mo, coalesce(nullif(btrim(d->>'metodo'), ''), 'Efectivo'), left(btrim(coalesce(d->>'referencia', '')), 100), p.id);
    select sum(monto) into pag from aj.pagos where membresia_id = m.id;
    if m.estado = 'pendiente' and pag >= (select precio from aj.planes where id = m.plan_id) then
      update aj.membresias set estado = 'activa', activada = now() where id = m.id returning * into m; end if;
    perform aj.auditar(act, 'pago_registrado', '$' || mo || ', membresía ' || m.anio, m.cliente_id);
    return jsonb_build_object('membresia', aj.j_membresia(m), 'pagado', pag);

  elsif ruta = 'admin/catalogo' then
    return jsonb_build_object(
      'planes', (select jsonb_agg(aj.j_plan(x) order by x.orden) from aj.planes x),
      'bebidas', (select jsonb_agg(aj.j_bebida(x) order by x.orden) from aj.bebidas x),
      'planBebidas', coalesce((select jsonb_agg(jsonb_build_object('plan', plan_id, 'bebida', bebida_id)) from aj.plan_bebidas), '[]'),
      'frases', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'texto', texto, 'activa', activa) order by id) from aj.frases), '[]'),
      'usoFrases', coalesce((select jsonb_agg(jsonb_build_object('id', x.frase_id, 'n', x.n)) from (select frase_id, count(*) n from aj.frases_reveladas group by 1) x), '[]'));

  elsif ruta = 'admin/plan/guardar' then
    if btrim(coalesce(d->>'nombre', '')) = '' or coalesce(d->>'precio', '') !~ '^\d{1,5}(\.\d+)?$' then perform aj.falla('datos', 'Nombre y precio son obligatorios.'); end if;
    t := coalesce(nullif(d->>'id', ''), aj.nuevo_id(d->>'nombre'));
    if t = '' then perform aj.falla('datos', 'Escribe un nombre con letras.'); end if;
    if coalesce(d->>'id', '') = '' and exists (select 1 from aj.planes where id = t) then perform aj.falla('duplicado', 'Ya existe un plan con ese nombre.'); end if;
    insert into aj.planes (id, nombre, precio, descripcion, activo) values (t, btrim(d->>'nombre'), round((d->>'precio')::numeric, 2), btrim(coalesce(d->>'descripcion', '')), coalesce((d->>'activo')::boolean, true))
      on conflict (id) do update set nombre = excluded.nombre, precio = excluded.precio, descripcion = excluded.descripcion, activo = excluded.activo returning * into pl;
    perform aj.auditar(act, 'plan_guardado', pl.nombre || ' $' || pl.precio);
    return jsonb_build_object('plan', aj.j_plan(pl));

  elsif ruta = 'admin/bebida/guardar' then
    if btrim(coalesce(d->>'nombre', '')) = '' or btrim(coalesce(d->>'descripcion', '')) = '' then perform aj.falla('datos', 'Nombre y descripción son obligatorios.'); end if;
    if btrim(coalesce(d->>'foto', '')) !~ '^(|assets/[A-Za-z0-9/._-]+|https://\S+)$' then perform aj.falla('datos', 'La foto debe ser un enlace que empiece con https://'); end if;
    t := coalesce(nullif(d->>'id', ''), aj.nuevo_id(d->>'nombre'));
    if t = '' then perform aj.falla('datos', 'Escribe un nombre con letras.'); end if;
    if coalesce(d->>'id', '') = '' and exists (select 1 from aj.bebidas where id = t) then perform aj.falla('duplicado', 'Ya existe una bebida con ese nombre.'); end if;
    insert into aj.bebidas (id, nombre, descripcion, foto, activa) values (t, btrim(d->>'nombre'), btrim(d->>'descripcion'), btrim(coalesce(d->>'foto', '')), coalesce((d->>'activa')::boolean, true))
      on conflict (id) do update set nombre = excluded.nombre, descripcion = excluded.descripcion, foto = excluded.foto, activa = excluded.activa returning * into bb;
    if jsonb_typeof(d->'planes') = 'array' then
      delete from aj.plan_bebidas where bebida_id = t;
      insert into aj.plan_bebidas (plan_id, bebida_id) select id, t from aj.planes where id in (select jsonb_array_elements_text(d->'planes'));
    end if;
    perform aj.auditar(act, 'bebida_guardada', bb.nombre);
    return jsonb_build_object('bebida', aj.j_bebida(bb));

  elsif ruta = 'admin/canjes' then
    de := coalesce((nullif(d->>'desde', '')::date)::timestamp at time zone 'America/Guayaquil', '-infinity');
    ha := coalesce((nullif(d->>'hasta', '')::date + 1)::timestamp at time zone 'America/Guayaquil', 'infinity');
    return jsonb_build_object(
      'canjes', coalesce((select jsonb_agg(x.j order by x.fecha desc) from (select k.fecha, jsonb_build_object('fecha', aj.ms(k.fecha), 'cliente', cl.nombres || ' ' || cl.apellidos, 'plan', z.nombre, 'bebida', b.nombre, 'personal', pe.nombre) j
        from aj.canjes k join aj.clientes cl on cl.id = k.cliente_id join aj.membresias me on me.id = k.membresia_id join aj.planes z on z.id = me.plan_id join aj.bebidas b on b.id = k.bebida_id join aj.personal pe on pe.id = k.personal_id
        where k.fecha >= de and k.fecha < ha order by k.fecha desc limit 400) x), '[]'),
      'rechazos', coalesce((select jsonb_agg(x.j order by x.fecha desc) from (select k.fecha, jsonb_build_object('fecha', aj.ms(k.fecha), 'cliente', coalesce(cl.nombres || ' ' || cl.apellidos, 'Sin identificar'), 'motivo', k.motivo, 'personal', pe.nombre) j
        from aj.rechazos k left join aj.clientes cl on cl.id = k.cliente_id left join aj.personal pe on pe.id = k.personal_id where k.fecha >= de and k.fecha < ha order by k.fecha desc limit 400) x), '[]'));

  elsif ruta = 'admin/frase/guardar' then
    t := btrim(coalesce(d->>'texto', ''));
    if length(t) not between 8 and 140 then perform aj.falla('datos', 'La frase debe tener entre 8 y 140 caracteres para que quepa en la taza.'); end if;
    if coalesce(d->>'id', '') = '' then insert into aj.frases (texto, activa) values (t, coalesce((d->>'activa')::boolean, true)) returning * into f;
    else update aj.frases set texto = t, activa = coalesce((d->>'activa')::boolean, true) where id = (d->>'id')::int returning * into f; end if;
    perform aj.auditar(act, 'frase_guardada', f.id::text);
    return jsonb_build_object('frase', jsonb_build_object('id', f.id, 'texto', f.texto, 'activa', f.activa));

  elsif ruta = 'admin/personal' then
    return jsonb_build_object('personal', (select jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'usuario', usuario, 'rol', rol, 'activo', activo) order by creado) from aj.personal));

  elsif ruta = 'admin/personal/guardar' then
    t := lower(btrim(coalesce(d->>'usuario', '')));
    if btrim(coalesce(d->>'nombre', '')) = '' or t !~ '^[a-z0-9._-]{3,20}$' then perform aj.falla('datos', 'Nombre y usuario (3 a 20 letras o números) son obligatorios.'); end if;
    if coalesce(d->>'password', '') <> '' then perform aj.validar_clave(d->>'password'); end if;
    if coalesce(d->>'id', '') = '' then
      if coalesce(d->>'password', '') = '' then perform aj.falla('datos', 'Asigna una contraseña inicial.'); end if;
      if exists (select 1 from aj.personal where usuario = t) then perform aj.falla('duplicado', 'Ese usuario ya existe.'); end if;
      insert into aj.personal (nombre, usuario, rol, activo, clave_hash) values (btrim(d->>'nombre'), t, case when d->>'rol' = 'admin' then 'admin' else 'trabajador' end, coalesce((d->>'activo')::boolean, true), aj.cifrar(d->>'password')) returning * into o;
    else
      select * into o from aj.personal where id = (d->>'id')::uuid for update;
      if o.id is null then perform aj.falla('datos', 'Usuario no encontrado.'); end if;
      if exists (select 1 from aj.personal where usuario = t and id <> o.id) then perform aj.falla('duplicado', 'Ese usuario ya existe.'); end if;
      if o.id = p.id and (d->>'rol' is distinct from 'admin' or not coalesce((d->>'activo')::boolean, true)) then perform aj.falla('datos', 'No puedes quitarte tu propio acceso de administración.'); end if;
      update aj.personal set nombre = btrim(d->>'nombre'), usuario = t, rol = case when d->>'rol' = 'admin' then 'admin' else 'trabajador' end, activo = coalesce((d->>'activo')::boolean, true),
        clave_hash = case when coalesce(d->>'password', '') <> '' then aj.cifrar(d->>'password') else clave_hash end where id = o.id returning * into o;
      -- cambiar la clave o desactivar cierra las sesiones abiertas de esa persona
      if coalesce(d->>'password', '') <> '' or not o.activo then delete from aj.sesiones where personal_id = o.id and token_hash <> aj.sha(tok); end if;
    end if;
    perform aj.auditar(act, 'personal_guardado', t || ', ' || o.rol);
    return '{}';

  elsif ruta = 'admin/auditoria' then
    return jsonb_build_object('registros', coalesce((select jsonb_agg(jsonb_build_object('fecha', aj.ms(x.fecha), 'actor', x.actor, 'accion', x.accion, 'detalle', x.detalle) order by x.id desc)
      from (select * from aj.auditoria order by id desc limit 300) x), '[]'));
  end if;
  return aj.error('ruta', 'Operación desconocida.');
end $$;

-- =====================================================================
--  LAS DOS PUERTAS
-- =====================================================================
create function public.api_cliente(ruta text, datos jsonb default '{}', token text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare cod text; msg text;
begin
  return aj.rutas_cliente(ruta, coalesce(datos, '{}'), token);
exception
  when sqlstate 'AJ001' then get stacked diagnostics cod = pg_exception_detail, msg = message_text; return aj.error(cod, msg);
  when unique_violation then return aj.error('duplicado', 'Ese registro ya existe. Actualiza la pantalla.');
  when data_exception then return aj.error('datos', 'Revisa los datos ingresados.');
end $$;

create function public.api_personal(ruta text, datos jsonb default '{}', token text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare cod text; msg text;
begin
  return aj.rutas_personal(ruta, coalesce(datos, '{}'), token);
exception
  when sqlstate 'AJ001' then get stacked diagnostics cod = pg_exception_detail, msg = message_text; return aj.error(cod, msg);
  when unique_violation then return aj.error('duplicado', 'Ese registro ya existe. Actualiza la pantalla.');
  when data_exception then return aj.error('datos', 'Revisa los datos ingresados.');
end $$;

revoke all on all tables in schema aj from public, anon, authenticated;
revoke all on all functions in schema aj from public, anon, authenticated;
revoke all on function public.api_cliente(text, jsonb, text), public.api_personal(text, jsonb, text) from public;
grant execute on function public.api_cliente(text, jsonb, text), public.api_personal(text, jsonb, text) to anon;

-- ---------- datos iniciales ----------
insert into aj.planes (id, nombre, precio, descripcion) values
  ('basico', 'Básica', 10, 'Tu café pasado de todos los días.'),
  ('premium', 'Premium', 20, 'Toda la barra de café y té, una bebida al día.');
insert into aj.bebidas (id, nombre, descripcion, foto) values
  ('pasado', 'Café pasado', 'Filtrado lento, como en casa del abuelo. Taza grande, aroma de grano tostado medio.', 'assets/fotos/pasado.jpg'),
  ('americano', 'Americano', 'Espresso alargado con agua caliente. Cuerpo suave y final limpio.', 'assets/fotos/americano.jpg'),
  ('espresso', 'Espresso', 'Un trago corto e intenso con su capa de crema dorada.', 'assets/fotos/espresso.jpg'),
  ('te', 'Té', 'Infusión de la casa: negro, verde o aromática de hierbas.', 'assets/fotos/te.jpg');
insert into aj.plan_bebidas values ('basico','pasado'), ('basico','te'), ('premium','pasado'), ('premium','americano'), ('premium','espresso'), ('premium','te');
insert into aj.frases (texto) values
  ('El proceso que hoy te pesa, mañana será tu mayor recompensa.'),
  ('No todos los días son buenos, pero siempre hay algo bueno en cada día.'),
  ('Lo que construyes con paciencia también merece celebrarse.'),
  ('A veces avanzar significa simplemente no rendirse.'),
  ('Confía en el proceso, incluso cuando todavía no ves los resultados.'),
  ('Los pequeños pasos también te llevan a grandes destinos.'),
  ('Lo bueno, como el café pasado, toma su tiempo.'),
  ('Hoy no tienes que poder con todo. Con lo de hoy basta.'),
  ('Las cosas que valen la pena se preparan despacio.'),
  ('Siéntate un rato. Lo que viene puede esperar a que termines tu taza.'),
  ('Cada mañana es una oportunidad para empezar con calma.'),
  ('Quien madruga con ganas ya ganó la mitad del día.');
-- Falta un paso que NO va en este archivo público: guardar en aj.config el código
-- de instalación (clave 'codigo_instalacion', valor = sha256 en hexadecimal).
