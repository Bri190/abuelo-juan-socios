-- =====================================================================
--  Abuelo Juan · Programa de fidelización
--  Esquema para el backend de producción (PostgreSQL 15+)
--  El prototipo del navegador usa exactamente estas mismas entidades
--  (ver js/server.js); este archivo es el que se lleva al servidor real.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

-- ---------- Personas ----------
CREATE TABLE clientes (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombres          TEXT        NOT NULL,
  apellidos        TEXT        NOT NULL,
  identificacion   TEXT        NOT NULL UNIQUE,          -- cédula o pasaporte: una persona, una cuenta
  email            CITEXT      NOT NULL UNIQUE,
  telefono         TEXT        NOT NULL,
  fecha_nacimiento DATE        NOT NULL,
  password_hash    TEXT        NOT NULL,                 -- argon2id en producción
  foto_url         TEXT,
  estado           TEXT        NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo','suspendido')),
  intentos_fallidos INT        NOT NULL DEFAULT 0,
  bloqueado_hasta  TIMESTAMPTZ,
  creado_en        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE personal (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre        TEXT   NOT NULL,
  usuario       CITEXT NOT NULL UNIQUE,
  password_hash TEXT   NOT NULL,
  rol           TEXT   NOT NULL CHECK (rol IN ('admin','trabajador')),
  activo        BOOLEAN NOT NULL DEFAULT true,
  creado_en     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Una sola sesión activa por cliente: al iniciar sesión se revocan las anteriores.
CREATE TABLE sesiones (
  token_hash  TEXT PRIMARY KEY,
  tipo        TEXT NOT NULL CHECK (tipo IN ('cliente','personal')),
  sujeto_id   UUID NOT NULL,
  creada_en   TIMESTAMPTZ NOT NULL DEFAULT now(),
  expira_en   TIMESTAMPTZ NOT NULL,
  revocada    BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE codigos_recuperacion (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id  UUID NOT NULL REFERENCES clientes(id),
  codigo_hash TEXT NOT NULL,
  expira_en   TIMESTAMPTZ NOT NULL,
  usado       BOOLEAN NOT NULL DEFAULT false
);

-- ---------- Catálogo ----------
CREATE TABLE planes (
  id          TEXT PRIMARY KEY,                          -- 'basico', 'premium' (permite nuevas modalidades)
  nombre      TEXT NOT NULL,
  precio      NUMERIC(8,2) NOT NULL CHECK (precio >= 0),
  descripcion TEXT,
  activo      BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE bebidas (
  id          TEXT PRIMARY KEY,
  nombre      TEXT NOT NULL,
  descripcion TEXT NOT NULL,
  foto_url    TEXT,
  activa      BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE plan_bebidas (
  plan_id   TEXT NOT NULL REFERENCES planes(id),
  bebida_id TEXT NOT NULL REFERENCES bebidas(id),
  PRIMARY KEY (plan_id, bebida_id)
);

-- ---------- Membresías y pagos ----------
-- Vigencia por año calendario: del 1 de enero al 31 de diciembre de "anio",
-- sin importar la fecha de compra.
CREATE TABLE membresias (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id  UUID NOT NULL REFERENCES clientes(id),
  plan_id     TEXT NOT NULL REFERENCES planes(id),
  anio        INT  NOT NULL CHECK (anio BETWEEN 2024 AND 2100),
  estado      TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','activa','anulada')),
  creada_en   TIMESTAMPTZ NOT NULL DEFAULT now(),
  activada_en TIMESTAMPTZ,
  vigente_desde DATE GENERATED ALWAYS AS (make_date(anio,1,1)) STORED,
  vigente_hasta DATE GENERATED ALWAYS AS (make_date(anio,12,31)) STORED
);
-- Una sola membresía (no anulada) por persona y por año.
CREATE UNIQUE INDEX una_membresia_por_anio ON membresias (cliente_id, anio) WHERE estado <> 'anulada';

CREATE TABLE pagos (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  membresia_id   UUID NOT NULL REFERENCES membresias(id),
  monto          NUMERIC(8,2) NOT NULL CHECK (monto > 0),
  metodo         TEXT NOT NULL,                          -- efectivo, transferencia, tarjeta, billetera móvil
  referencia     TEXT,
  registrado_por UUID NOT NULL REFERENCES personal(id),  -- el pago siempre se registra en caja, en persona
  fecha          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Canjes ----------
CREATE TABLE solicitudes_canje (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id   UUID NOT NULL REFERENCES clientes(id),
  membresia_id UUID NOT NULL REFERENCES membresias(id),
  bebida_id    TEXT NOT NULL REFERENCES bebidas(id),
  estado       TEXT NOT NULL DEFAULT 'pendiente'
               CHECK (estado IN ('pendiente','escaneada','canjeada','rechazada','cancelada')),
  creada_en    TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Solo una solicitud abierta por cliente.
CREATE UNIQUE INDEX una_solicitud_abierta ON solicitudes_canje (cliente_id)
  WHERE estado IN ('pendiente','escaneada');

-- Cada QR mostrado es un token de un solo uso que vence en segundos.
CREATE TABLE codigos_qr (
  jti          TEXT PRIMARY KEY,                         -- identificador firmado con HMAC
  solicitud_id UUID NOT NULL REFERENCES solicitudes_canje(id),
  codigo_corto TEXT NOT NULL,                            -- respaldo para digitar a mano
  emitido_en   TIMESTAMPTZ NOT NULL DEFAULT now(),
  expira_en    TIMESTAMPTZ NOT NULL,
  reemplazado  BOOLEAN NOT NULL DEFAULT false,           -- al emitir uno nuevo, el anterior muere
  escaneado    BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE canjes (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id   UUID NOT NULL REFERENCES clientes(id),
  membresia_id UUID NOT NULL REFERENCES membresias(id),
  bebida_id    TEXT NOT NULL REFERENCES bebidas(id),
  solicitud_id UUID NOT NULL UNIQUE REFERENCES solicitudes_canje(id),  -- una solicitud = un canje
  personal_id  UUID NOT NULL REFERENCES personal(id),
  confirmado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  disponible_desde TIMESTAMPTZ GENERATED ALWAYS AS (confirmado_en + interval '24 hours') STORED
);
CREATE INDEX canjes_cliente_fecha ON canjes (cliente_id, confirmado_en DESC);

CREATE TABLE canjes_rechazados (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fecha       TIMESTAMPTZ NOT NULL DEFAULT now(),
  personal_id UUID REFERENCES personal(id),
  cliente_id  UUID REFERENCES clientes(id),
  motivo      TEXT NOT NULL,
  detalle     TEXT
);

-- ---------- Frases ----------
CREATE TABLE frases (
  id      SERIAL PRIMARY KEY,
  texto   TEXT NOT NULL,
  activa  BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE frases_reveladas (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id  UUID NOT NULL REFERENCES clientes(id),
  frase_id    INT  NOT NULL REFERENCES frases(id),
  texto       TEXT NOT NULL,                             -- copia por si la frase se edita luego
  revelada_en TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX frases_cliente_fecha ON frases_reveladas (cliente_id, revelada_en DESC);

-- ---------- Auditoría ----------
-- (Las promociones no van en la app: el inicio enlaza al menú del local.)
CREATE TABLE auditoria (
  id      BIGSERIAL PRIMARY KEY,
  fecha   TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor   TEXT NOT NULL,                                 -- 'cliente:<id>', 'personal:<id>', 'sistema'
  accion  TEXT NOT NULL,
  detalle JSONB
);

-- =====================================================================
--  Confirmación de canje: transacción que impide dos canjes simultáneos
--  (dos cajas escaneando el mismo QR al mismo tiempo).
-- =====================================================================
--  BEGIN ISOLATION LEVEL SERIALIZABLE;
--    SELECT * FROM solicitudes_canje WHERE id = $1 FOR UPDATE;          -- bloquea la fila
--    SELECT * FROM clientes WHERE id = $cliente FOR UPDATE;             -- serializa por cliente
--    -- validar: solicitud 'escaneada', membresía activa del año en curso,
--    -- bebida permitida por el plan y ningún canje en las últimas 24 h:
--    SELECT 1 FROM canjes WHERE cliente_id = $cliente
--      AND confirmado_en > now() - interval '24 hours';
--    INSERT INTO canjes (...) VALUES (...);                              -- UNIQUE(solicitud_id) es la última red
--    UPDATE solicitudes_canje SET estado = 'canjeada' WHERE id = $1;
--  COMMIT;
