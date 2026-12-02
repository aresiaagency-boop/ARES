-- Un cobro duplicado (el mismo trabajo pagado dos veces) se marca: no suma en lo cobrado, se ve distinto en Cobros
-- y su reembolso, su suscripción y sus cuotas se tratan como del duplicado (sin rectificativa ni desactivar al cliente).
ALTER TABLE pagos ADD COLUMN IF NOT EXISTS duplicado boolean NOT NULL DEFAULT false;
