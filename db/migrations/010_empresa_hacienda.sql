-- 010 · Archivo de la empresa, facturas recibidas y calendario fiscal (sección Hacienda).
-- Los datos reales de la sociedad y sus documentos viven solo en la base (el repositorio es público).

-- Datos públicos de la sociedad (una sola fila): razón social, NIF, EUID, domicilio, registro, CNAE, IAE...
CREATE TABLE IF NOT EXISTS empresa (
  id           smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  datos        jsonb NOT NULL DEFAULT '{}'::jsonb,
  actualizado  timestamptz NOT NULL DEFAULT now()
);

-- Archivo de documentos: escrituras, modelos censales, facturas recibidas, justificantes.
-- privado = no se muestra fuera de la consola (todos lo son salvo que el owner diga lo contrario).
CREATE TABLE IF NOT EXISTS documentos (
  id         bigserial PRIMARY KEY,
  categoria  text NOT NULL CHECK (categoria IN ('empresa','factura_recibida','justificante','otro')),
  tipo       text,
  nombre     text NOT NULL,
  mime       text NOT NULL,
  bytes      integer NOT NULL CHECK (bytes > 0),
  sha256     text NOT NULL UNIQUE,
  contenido  bytea NOT NULL,
  privado    boolean NOT NULL DEFAULT true,
  origen     text NOT NULL DEFAULT 'consola' CHECK (origen IN ('consola','camara','correo','n8n')),
  resumen    text,
  estado     text NOT NULL DEFAULT 'subido' CHECK (estado IN ('subido','leyendo','leido','revisar','error')),
  error      text,
  subido     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS documentos_categoria_idx ON documentos (categoria, subido DESC);

-- Facturas recibidas (gastos). La IA propone; el owner confirma. Solo las confirmadas cuentan en Hacienda.
CREATE TABLE IF NOT EXISTS facturas_recibidas (
  id             bigserial PRIMARY KEY,
  documento_id   bigint REFERENCES documentos(id) ON DELETE SET NULL,
  proveedor      text,
  proveedor_nif  text,
  numero         text,
  fecha          date,
  concepto       text,
  categoria      text,
  base           numeric(12,2) NOT NULL DEFAULT 0,
  iva_pct        numeric(5,2),
  iva            numeric(12,2) NOT NULL DEFAULT 0,
  retencion      numeric(12,2) NOT NULL DEFAULT 0,
  total          numeric(12,2) NOT NULL DEFAULT 0,
  deducible      boolean NOT NULL DEFAULT true,
  estado         text NOT NULL DEFAULT 'revisar' CHECK (estado IN ('leyendo','revisar','confirmada','descartada')),
  origen         text NOT NULL DEFAULT 'manual' CHECK (origen IN ('manual','ia','xml')),
  avisos         jsonb NOT NULL DEFAULT '[]'::jsonb,
  extraido       jsonb,
  creada         timestamptz NOT NULL DEFAULT now(),
  confirmada     timestamptz
);
CREATE INDEX IF NOT EXISTS facturas_recibidas_fecha_idx ON facturas_recibidas (fecha) WHERE estado = 'confirmada';
CREATE INDEX IF NOT EXISTS facturas_recibidas_estado_idx ON facturas_recibidas (estado, creada DESC);
-- Un documento da como mucho una factura recibida (dos subidas simultáneas del mismo archivo no la duplican).
CREATE UNIQUE INDEX IF NOT EXISTS facturas_recibidas_documento_uq ON facturas_recibidas (documento_id) WHERE documento_id IS NOT NULL;

-- Calendario fiscal: la app lo calcula (src/lib/hacienda.ts) y lo guarda aquí; el owner marca lo presentado.
CREATE TABLE IF NOT EXISTS obligaciones (
  modelo          text NOT NULL,
  periodo         text NOT NULL,
  nombre          text NOT NULL,
  organismo       text NOT NULL DEFAULT 'AEAT',
  vence           date NOT NULL,
  condicion       text,
  fuente          text,
  estado          text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','presentada','no_aplica')),
  importe         numeric(12,2),
  justificante_id bigint REFERENCES documentos(id) ON DELETE SET NULL,
  notas           text,
  actualizada     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (modelo, periodo)
);
CREATE INDEX IF NOT EXISTS obligaciones_vence_idx ON obligaciones (vence) WHERE estado = 'pendiente';

INSERT INTO empresa (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
