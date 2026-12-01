-- A.R.E.S. — esquema base. Idempotente: se puede ejecutar más de una vez.
-- La app (Vercel) y n8n comparten esta base: la app lee y aprueba, n8n escribe lo que hacen los agentes.

CREATE TABLE IF NOT EXISTS conexiones (
  canal        text PRIMARY KEY,               -- whatsapp, gmail, n8n, postgres, higgsfield, anthropic, openai, vidiq, instagram, tiktok, facebook
  estado       text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('conectado','pendiente','error','apagado')),
  detalle      text,
  actualizada  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auditoria (
  id       bigserial PRIMARY KEY,
  actor    text NOT NULL,                       -- owner:<email> | agente:<id> | sistema
  agente   text,
  accion   text NOT NULL,
  objeto   text,
  detalle  jsonb NOT NULL DEFAULT '{}'::jsonb,
  creada   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auditoria_creada_idx ON auditoria (creada DESC);

CREATE TABLE IF NOT EXISTS tareas_agente (
  id         bigserial PRIMARY KEY,
  agente     text NOT NULL,                     -- ares, hermes, crm, presupuestos, facturas, estudio-viral
  orden      text NOT NULL,
  origen     text NOT NULL DEFAULT 'consola' CHECK (origen IN ('consola','whatsapp','gmail','web','cron','agente')),
  estado     text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','en_curso','hecha','espera_aprobacion','error')),
  entrada    jsonb NOT NULL DEFAULT '{}'::jsonb,
  salida     jsonb,
  modelo     text,
  ms         integer,
  creada     timestamptz NOT NULL DEFAULT now(),
  terminada  timestamptz
);
CREATE INDEX IF NOT EXISTS tareas_agente_idx ON tareas_agente (agente, creada DESC);

-- ---------- CRM ----------
CREATE TABLE IF NOT EXISTS contactos (
  id                       bigserial PRIMARY KEY,
  nombre                   text,
  empresa                  text,
  email                    text,
  telefono                 text,
  idioma                   text NOT NULL DEFAULT 'es' CHECK (idioma IN ('es','en','de','ca')),
  sector                   text,                -- restauracion, inmobiliaria, clinica, servicios, comercio, constitucion, otro
  segmento_codigo          text,
  origen                   text NOT NULL DEFAULT 'manual' CHECK (origen IN ('web','whatsapp','gmail','manual','demo','estudio-viral')),
  etapa                    text NOT NULL DEFAULT 'nuevo' CHECK (etapa IN ('nuevo','contactado','diagnostico','propuesta','negociacion','ganado','perdido')),
  temperatura              text NOT NULL DEFAULT 'frio' CHECK (temperatura IN ('frio','templado','caliente')),
  puntuacion               integer NOT NULL DEFAULT 0 CHECK (puntuacion BETWEEN 0 AND 100),
  interes                  text,                -- flydish, hefesto, buroinstant, essential, growth, enterprise, estudio-4k…
  notas                    text,
  consentimiento_comercial boolean NOT NULL DEFAULT false,
  baja                     timestamptz,
  proxima_accion           text,
  proxima_fecha            timestamptz,
  creado                   timestamptz NOT NULL DEFAULT now(),
  actualizado              timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS contactos_email_uq ON contactos (lower(email)) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS contactos_tel_uq ON contactos (telefono) WHERE telefono IS NOT NULL;
CREATE INDEX IF NOT EXISTS contactos_etapa_idx ON contactos (etapa, puntuacion DESC);

CREATE TABLE IF NOT EXISTS interacciones (
  id           bigserial PRIMARY KEY,
  contacto_id  bigint REFERENCES contactos(id) ON DELETE CASCADE,
  canal        text NOT NULL,
  direccion    text NOT NULL CHECK (direccion IN ('entrante','saliente','interna')),
  resumen      text NOT NULL,
  agente       text,
  creada       timestamptz NOT NULL DEFAULT now()
);

-- ---------- ARES: conversaciones multicanal ----------
CREATE TABLE IF NOT EXISTS conversaciones (
  id           bigserial PRIMARY KEY,
  canal        text NOT NULL CHECK (canal IN ('whatsapp','web','gmail')),
  externo_id   text NOT NULL,                   -- número de WhatsApp, sesión web, hilo de Gmail
  contacto_id  bigint REFERENCES contactos(id) ON DELETE SET NULL,
  estado       text NOT NULL DEFAULT 'ia' CHECK (estado IN ('ia','humano','cerrada')),
  ultima       timestamptz NOT NULL DEFAULT now(),
  creada       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (canal, externo_id)
);

CREATE TABLE IF NOT EXISTS mensajes (
  id               bigserial PRIMARY KEY,
  conversacion_id  bigint NOT NULL REFERENCES conversaciones(id) ON DELETE CASCADE,
  rol              text NOT NULL CHECK (rol IN ('cliente','agente','humano','sistema')),
  texto            text NOT NULL,
  intencion        text,                        -- consulta, reserva_demo, presupuesto, factura, soporte, queja, contenido, spam, humano
  agente_destino   text,
  externo_msg_id   text,                        -- id del mensaje en Evolution/Gmail para no procesarlo dos veces
  creado           timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS mensajes_externo_uq ON mensajes (externo_msg_id) WHERE externo_msg_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS mensajes_conv_idx ON mensajes (conversacion_id, creado);

CREATE TABLE IF NOT EXISTS conocimiento (
  id         bigserial PRIMARY KEY,
  tema       text NOT NULL,
  pregunta   text NOT NULL,
  respuesta  text NOT NULL,
  fuente     text NOT NULL DEFAULT 'portal',
  activo     boolean NOT NULL DEFAULT true
);

-- ---------- Catálogo, presupuestos y facturas ----------
CREATE TABLE IF NOT EXISTS catalogo (
  codigo          text PRIMARY KEY,
  nombre          text NOT NULL,
  tipo            text NOT NULL CHECK (tipo IN ('agente','plan','servicio','hora')),
  precio_mensual  numeric(10,2),
  alta_unica      numeric(10,2),
  precio_unidad   numeric(10,2),
  unidad          text,
  descripcion     text NOT NULL,
  activo          boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS presupuestos (
  id                  bigserial PRIMARY KEY,
  numero              text UNIQUE,              -- P-2026-0001
  contacto_id         bigint REFERENCES contactos(id) ON DELETE SET NULL,
  titulo              text NOT NULL,
  brief               text,
  estado              text NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador','pendiente_aprobacion','aprobado','enviado','aceptado','rechazado','caducado')),
  validez_dias        integer NOT NULL DEFAULT 30,
  base_unica          numeric(12,2) NOT NULL DEFAULT 0,
  base_mensual        numeric(12,2) NOT NULL DEFAULT 0,
  iva_pct             numeric(5,2) NOT NULL DEFAULT 21,
  total_unico         numeric(12,2) NOT NULL DEFAULT 0,  -- con IVA
  total_mensual       numeric(12,2) NOT NULL DEFAULT 0,  -- con IVA
  razonamiento        text,                     -- por qué el agente eligió estas líneas
  token_publico       text UNIQUE,
  creado_por          text NOT NULL DEFAULT 'agente',
  creado              timestamptz NOT NULL DEFAULT now(),
  aprobado            timestamptz,
  enviado             timestamptz,
  respondido          timestamptz
);

CREATE TABLE IF NOT EXISTS presupuesto_lineas (
  id              bigserial PRIMARY KEY,
  presupuesto_id  bigint NOT NULL REFERENCES presupuestos(id) ON DELETE CASCADE,
  codigo          text REFERENCES catalogo(codigo),
  concepto        text NOT NULL,
  cantidad        numeric(10,2) NOT NULL DEFAULT 1 CHECK (cantidad > 0),
  unidad          text NOT NULL DEFAULT 'ud',
  precio          numeric(10,2) NOT NULL CHECK (precio >= 0),
  recurrente      boolean NOT NULL DEFAULT false,
  orden           integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS facturas (
  id                bigserial PRIMARY KEY,
  serie             text NOT NULL DEFAULT 'A',
  numero            integer,                    -- se asigna al emitir, nunca antes
  codigo            text UNIQUE,                -- A-2026-0001
  tipo              text NOT NULL DEFAULT 'F1' CHECK (tipo IN ('F1','F2','R1','R4')),
  estado            text NOT NULL DEFAULT 'proforma' CHECK (estado IN ('proforma','pendiente_aprobacion','emitida','enviada','cobrada','anulada')),
  presupuesto_id    bigint REFERENCES presupuestos(id) ON DELETE SET NULL,
  contacto_id       bigint REFERENCES contactos(id) ON DELETE SET NULL,
  receptor          jsonb NOT NULL DEFAULT '{}'::jsonb,   -- nombre, nif, domicilio, email
  concepto          text,
  fecha_expedicion  date,
  vencimiento       date,
  base              numeric(12,2) NOT NULL DEFAULT 0,
  iva_pct           numeric(5,2) NOT NULL DEFAULT 21,
  iva               numeric(12,2) NOT NULL DEFAULT 0,
  total             numeric(12,2) NOT NULL DEFAULT 0,
  huella            text,                       -- SHA-256 encadenada (preparación Veri*Factu)
  huella_anterior   text,
  registro_ts       timestamptz,
  token_publico     text UNIQUE,
  notas             text,
  creada            timestamptz NOT NULL DEFAULT now(),
  emitida           timestamptz,
  cobrada           timestamptz,
  UNIQUE (serie, numero)
);

CREATE TABLE IF NOT EXISTS factura_lineas (
  id          bigserial PRIMARY KEY,
  factura_id  bigint NOT NULL REFERENCES facturas(id) ON DELETE CASCADE,
  concepto    text NOT NULL,
  cantidad    numeric(10,2) NOT NULL DEFAULT 1 CHECK (cantidad > 0),
  precio      numeric(10,2) NOT NULL CHECK (precio >= 0),
  orden       integer NOT NULL DEFAULT 0
);

-- ---------- HERMES: correo ----------
CREATE TABLE IF NOT EXISTS correos (
  id                  bigserial PRIMARY KEY,
  mensaje_id          text UNIQUE,              -- id de Gmail
  hilo_id             text,
  de                  text NOT NULL,
  para                text,
  asunto              text,
  resumen             text,
  categoria           text NOT NULL DEFAULT 'otro' CHECK (categoria IN ('lead','cliente','proveedor','factura','administracion','spam','otro')),
  prioridad           text NOT NULL DEFAULT 'media' CHECK (prioridad IN ('alta','media','baja')),
  contacto_id         bigint REFERENCES contactos(id) ON DELETE SET NULL,
  borrador_respuesta  text,
  estado              text NOT NULL DEFAULT 'nuevo' CHECK (estado IN ('nuevo','borrador_listo','aprobado','enviado','archivado','descartado')),
  recibido            timestamptz NOT NULL DEFAULT now(),
  enviado             timestamptz
);
CREATE INDEX IF NOT EXISTS correos_estado_idx ON correos (estado, recibido DESC);

-- ---------- Estudio Viral ----------
CREATE TABLE IF NOT EXISTS segmentos (
  codigo               text PRIMARY KEY,
  nombre               text NOT NULL,
  descripcion          text NOT NULL,
  sector               text NOT NULL,
  region               text NOT NULL,
  idioma               text NOT NULL DEFAULT 'es',
  dolor                text NOT NULL,
  deseo                text NOT NULL,
  objeciones           text NOT NULL,
  producto_ares        text NOT NULL,          -- qué vendemos a este segmento
  canales              text[] NOT NULL,
  horario_publicacion  text NOT NULL,
  hashtags             text[] NOT NULL,
  ganchos              text[] NOT NULL,
  cta                  text NOT NULL,
  prioridad            integer NOT NULL DEFAULT 50 CHECK (prioridad BETWEEN 0 AND 100),
  evidencia            text NOT NULL            -- de dónde sale (fuentes del estudio de mercado)
);

CREATE TABLE IF NOT EXISTS senales (
  id               bigserial PRIMARY KEY,
  fuente           text NOT NULL CHECK (fuente IN ('vidiq','higgsfield','youtube','web','metricas_propias','manual')),
  plataforma       text NOT NULL,
  termino          text NOT NULL,
  metrica          jsonb NOT NULL DEFAULT '{}'::jsonb,   -- volumen, crecimiento_pct, vistas, outlier_x…
  url              text,
  segmento_codigo  text REFERENCES segmentos(codigo) ON DELETE SET NULL,
  multiplicador    numeric(10,2) NOT NULL DEFAULT 1,
  detectada        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS oportunidades (
  id               bigserial PRIMARY KEY,
  clave            text UNIQUE,
  titulo           text NOT NULL,
  segmento_codigo  text REFERENCES segmentos(codigo) ON DELETE SET NULL,
  angulo           text NOT NULL,
  formato          text NOT NULL,
  puntuacion       numeric(5,1) NOT NULL DEFAULT 0,
  desglose         jsonb NOT NULL DEFAULT '{}'::jsonb,
  estado           text NOT NULL DEFAULT 'propuesta' CHECK (estado IN ('propuesta','producir','descartada','producida')),
  senal_ids        bigint[] NOT NULL DEFAULT '{}',
  creada           timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS piezas (
  id                bigserial PRIMARY KEY,
  clave             text UNIQUE,
  oportunidad_id    bigint REFERENCES oportunidades(id) ON DELETE SET NULL,
  segmento_codigo   text REFERENCES segmentos(codigo) ON DELETE SET NULL,
  titulo            text NOT NULL,
  gancho            text NOT NULL,
  guion             jsonb NOT NULL DEFAULT '[]'::jsonb,  -- [{t:"0-3s", plano, voz, texto}]
  prompt_video      text NOT NULL,
  modelo            text NOT NULL DEFAULT 'bytedance/seedance-2.5/text-to-video',
  parametros        jsonb NOT NULL DEFAULT '{"duration":8,"resolution":"720p","aspect_ratio":"9:16"}'::jsonb,
  descripcion       text NOT NULL,
  hashtags          text[] NOT NULL DEFAULT '{}',
  cta               text NOT NULL,
  plataformas       text[] NOT NULL DEFAULT '{instagram,tiktok}',
  etiqueta_ia       boolean NOT NULL DEFAULT true,
  prueba            jsonb NOT NULL DEFAULT '{}'::jsonb,  -- prueba previa: notas por criterio
  estado            text NOT NULL DEFAULT 'guion' CHECK (estado IN ('guion','pendiente_produccion','en_produccion','pendiente_aprobacion','aprobada','programada','publicada','rechazada','fallida')),
  hf_request_id     text,
  media_url         text,
  motivo_fallo      text,
  programada_para   timestamptz,
  creada            timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS publicaciones (
  id         bigserial PRIMARY KEY,
  pieza_id   bigint NOT NULL REFERENCES piezas(id) ON DELETE CASCADE,
  plataforma text NOT NULL,
  estado     text NOT NULL DEFAULT 'programada' CHECK (estado IN ('simulada','programada','publicada','error')),
  url        text,
  publicada  timestamptz
);

CREATE TABLE IF NOT EXISTS metricas (
  id                bigserial PRIMARY KEY,
  publicacion_id    bigint NOT NULL REFERENCES publicaciones(id) ON DELETE CASCADE,
  fecha             date NOT NULL DEFAULT current_date,
  vistas            integer NOT NULL DEFAULT 0,
  retencion_3s      numeric(5,2),
  retencion_media   numeric(5,2),
  interacciones     integer NOT NULL DEFAULT 0,
  guardados         integer NOT NULL DEFAULT 0,
  compartidos       integer NOT NULL DEFAULT 0,
  clics             integer NOT NULL DEFAULT 0,
  leads             integer NOT NULL DEFAULT 0,
  UNIQUE (publicacion_id, fecha)
);
