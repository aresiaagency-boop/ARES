-- Pasarela de pago con Stripe. Las liquidaciones van a la cuenta bancaria que el owner configura en Stripe (CaixaBank).
-- Stripe cobra; la factura fiscal (Veri*Factu) la emite A.R.E.S. desde la consola, con aprobación del owner.

CREATE TABLE IF NOT EXISTS pagos (
  id                 bigserial PRIMARY KEY,
  origen             text NOT NULL CHECK (origen IN ('producto','presupuesto','factura','cuota')),
  referencia         text NOT NULL,                 -- código del producto, número del presupuesto o código de la factura
  presupuesto_id     bigint REFERENCES presupuestos(id) ON DELETE SET NULL,
  factura_id         bigint REFERENCES facturas(id) ON DELETE SET NULL,
  contacto_id        bigint REFERENCES contactos(id) ON DELETE SET NULL,
  email              text,
  nombre             text,
  nif                text,
  modo               text NOT NULL CHECK (modo IN ('payment','subscription')),
  importe            numeric(12,2) NOT NULL,        -- con IVA: lo que se cobra ahora
  importe_mensual    numeric(12,2),                 -- con IVA: la cuota, si la hay
  iva_pct            numeric(5,2) NOT NULL DEFAULT 21,
  lineas             jsonb NOT NULL DEFAULT '[]'::jsonb, -- [{concepto, cantidad, precio (base), recurrente}]
  estado             text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','procesando','pagado','fallido','reembolsado','caducado')),
  stripe_sesion      text UNIQUE,
  stripe_pago        text,
  stripe_suscripcion text,
  stripe_factura     text UNIQUE,
  livemode           boolean,
  creado             timestamptz NOT NULL DEFAULT now(),
  pagado             timestamptz
);
CREATE INDEX IF NOT EXISTS pagos_estado_idx ON pagos (estado, creado DESC);

CREATE TABLE IF NOT EXISTS suscripciones (
  stripe_suscripcion text PRIMARY KEY,
  pago_id            bigint REFERENCES pagos(id) ON DELETE SET NULL,
  referencia         text NOT NULL,
  contacto_id        bigint REFERENCES contactos(id) ON DELETE SET NULL,
  email              text,
  importe_mensual    numeric(12,2) NOT NULL,
  lineas             jsonb NOT NULL DEFAULT '[]'::jsonb, -- líneas recurrentes (base), para la proforma de cada cuota
  estado             text NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa','impagada','cancelada','incompleta')),
  creada             timestamptz NOT NULL DEFAULT now(),
  cancelada          timestamptz
);

-- Idempotencia del webhook: cada evento de Stripe se procesa una sola vez.
CREATE TABLE IF NOT EXISTS stripe_eventos (
  id        text PRIMARY KEY,
  tipo      text NOT NULL,
  recibido  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE presupuestos ADD COLUMN IF NOT EXISTS pagado timestamptz;

INSERT INTO conexiones (canal, estado, detalle) VALUES
  ('stripe', 'pendiente', 'Pasarela de pago: falta STRIPE_SECRET_KEY y el webhook firmado.')
ON CONFLICT (canal) DO NOTHING;
