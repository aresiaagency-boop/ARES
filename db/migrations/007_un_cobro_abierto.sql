-- Un solo cobro abierto por presupuesto y por factura: dos clics (o /p y /f) a la vez no pueden abrir dos sesiones
-- de Stripe por el mismo trabajo. abrirCobro inserta con ON CONFLICT DO NOTHING y reutiliza la sesión que ya existe.
-- Antes de crear los índices se dan por caducados los pendientes duplicados que pudiera haber: se conserva un
-- pago en «procesando» si lo hay (dinero en camino, nunca se toca) y, si no, el pendiente más reciente.
UPDATE pagos p SET estado = 'caducado'
WHERE p.estado = 'pendiente' AND p.presupuesto_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM pagos q WHERE q.presupuesto_id = p.presupuesto_id AND q.id <> p.id
              AND (q.estado = 'procesando' OR (q.estado = 'pendiente' AND q.id > p.id)));
UPDATE pagos p SET estado = 'caducado'
WHERE p.estado = 'pendiente' AND p.origen = 'factura' AND p.factura_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM pagos q WHERE q.origen = 'factura' AND q.factura_id = p.factura_id AND q.id <> p.id
              AND (q.estado = 'procesando' OR (q.estado = 'pendiente' AND q.id > p.id)));

CREATE UNIQUE INDEX IF NOT EXISTS pagos_presupuesto_abierto ON pagos (presupuesto_id)
  WHERE estado IN ('pendiente','procesando') AND presupuesto_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS pagos_factura_abierta ON pagos (factura_id)
  WHERE estado IN ('pendiente','procesando') AND origen = 'factura' AND factura_id IS NOT NULL;
