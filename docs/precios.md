# Precios de A.R.E.S. — cálculo y fuentes

> Generado por `npm run precios` desde `src/lib/precios.ts`. Cambia un supuesto allí y se recalculan el portal, el catálogo y este documento.

## La regla
1. **Suelo** — lo que cuesta servir al cliente: IA, vídeo y servidores × 3 (margen bruto ≥ 66 %), mensajes de WhatsApp y minutos de voz al coste (los cobra un tercero), soporte a 100 €/h y la comisión de Stripe.
2. **Valor** — horas que el cliente deja de dedicar × su coste laboral real (INE) + lo que deja de perder.
3. **Objetivo** — el mayor entre el suelo y el 20 % del valor. Cuando el suelo manda, el precio supera ese 20 %: el retorno de cada producto está en la tabla.
4. **Escalera** — 47, 97, 147, 197, 247, 297, 347, 397, 497, 597, 697, 797, 897, 997, 1197, 1497, 1997 €: el escalón más cercano al objetivo que no quede más de un 2 % por debajo del suelo (el suelo lleva margen, así que el precio sigue por encima de lo que cuesta servir).
5. **Alta** — horas de implantación × 100 € − 10 €.

Lo que se publica: «Cada precio cubre lo que cuesta servirte (proveedores y horas de soporte), queda por debajo de lo que te devuelve y se lleva al escalón de tarifa más cercano.»

## Resultado

| Producto | Caso de cálculo | Cuesta servir | Suelo | Valor para el cliente | Precio | Alta | Retorno | Margen tras proveedores |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| FLYDISH Maître | Restaurante de Palma con unas 500 reservas al mes | 85,41 € | 132,35 € | 736,09 € | **147 €**/mes | 190 € | 5× | 76 % |
| HEFESTO Immobilien | Inmobiliaria de Palma con 2–3 agentes y unos 120 contactos al mes | 129,26 € | 171,42 € | 750,58 € | **197 €**/mes | 390 € | 3,8× | 85 % |
| BUROINSTANT | Emprendedor que crea su S.L. o se da de alta como autónomo | 55,95 € | 62,33 € | 366,52 € | **97 €** (pago único) | — | 3,8× | 94 % |
| ÁGORA HISPANA | Asociación o comunidad de unos 500 miembros | 441,67 € | 596,44 € | 2618,00 € | **597 €**/mes | 590 € | 4,4× | 76 % |
| Plataforma R4 | Constructora o empresa de rehabilitación de unas 10 personas, con unos 300 correos de clientes al mes | 231,28 € | 269,72 € | 1186,74 € | **297 €**/mes | 990 € | 4× | 89 % |
| Plan Essential | Pyme de servicios con hasta 200 conversaciones al mes (40 % por teléfono) | 188,10 € | 204,69 € | 348,98 € | **247 €**/mes | 290 € | 1,4× | 64 % |
| Plan Growth | Pyme con hasta 800 conversaciones al mes (30 % por teléfono) y seguimiento comercial | 470,16 € | 523,55 € | 1657,98 € | **597 €**/mes | 490 € | 2,8× | 55 % |
| Plan Enterprise | Empresa con hasta 2.000 conversaciones al mes (30 % por teléfono), varios agentes y back-office | 1072,16 € | 1217,37 € | 4275,98 € | **1197 €**/mes | 990 € | 3,6× | 44 % |

BUROFAST fija sus tarifas en su propia app (IVA incluido, tasas aparte):

- Gestión de cita previa: **39 €**
- Gestión de cita previa: **99 €**
- Llegada a España: **149 €**
- Renovación de residencia: **190 €**
- Paso a vía ordinaria o estudiante: **290 €**
- Nacionalidad española: **350 €** — un 42 % por debajo de la media de los despachos
- Primera residencia o reagrupación familiar: **450 €** — un 36 % por debajo de la media de los despachos
- Autónomo extranjero: **590 €**
- Guardián de plazos y renovaciones: **49 €**
- Servicio integral para empresas: **990 €**

## Desglose por producto

### FLYDISH Maître — 147 €/mes

Caso: Restaurante de Palma con unas 500 reservas al mes.

| Concepto | Importe |
| --- | ---: |
| IA · conversaciones de reserva y dudas (4 turnos) (sonnet, 600 × 12.000/1000 tokens) | incluido abajo |
| IA · enrutado de cada conversación (haiku, 600 × 4000/200 tokens) | incluido abajo |
| IA total | 18,63 € |
| WhatsApp | 8,30 € |
| Servidores | 5 € |
| Soporte (0,5 h × 100 €) | 50 € |
| **Suelo** (con Stripe) | **132,35 €** |
| Ahorro · Atender reservas, cambios y preguntas por WhatsApp y teléfono (600 × 3 min) | 30 h |
| Tiempo × 13,77 €/h | 413,10 € |
| Recordatorio y reconfirmación de cada reserva: suponemos que evita 1 de cada 4 ausencias | 322,99 € |
| **Valor** | **736,09 €** |
| Precio = escalón de max(suelo, valor × 0.2) | **147 €** |

Mercado: Software de reservas: resOS desde 45 €/mes; Zenchef 129 €/mes (tarifa de Francia); CoverManager bajo presupuesto; Agentes de WhatsApp para pymes: Respond.io 79–249 €/mes; agente a medida 5.000–12.000 € de implantación + 50–300 €/mes.

### HEFESTO Immobilien — 197 €/mes

Caso: Inmobiliaria de Palma con 2–3 agentes y unos 120 contactos al mes.

| Concepto | Importe |
| --- | ---: |
| IA · conversaciones con compradores y propietarios (6 turnos) (sonnet, 300 × 18.000/1800 tokens) | incluido abajo |
| IA · enrutado (haiku, 300 × 6000/300 tokens) | incluido abajo |
| IA · borradores de contrato (opus, 4 × 20.000/4000 tokens) | incluido abajo |
| IA total | 15,36 € |
| WhatsApp | 3,32 € |
| Servidores | 6 € |
| Soporte (1 h × 100 €) | 100 € |
| **Suelo** (con Stripe) | **171,42 €** |
| Ahorro · Responder y cualificar cada contacto (120 × 8 min) | 16 h |
| Ahorro · Agendar y confirmar visitas (40 × 10 min) | 6,7 h |
| Ahorro · Redactar borradores de contrato (4 × 90 min) | 6 h |
| Tiempo × 26,18 €/h | 750,58 € |
| **Valor** | **750,58 €** |
| Precio = escalón de max(suelo, valor × 0.2) | **197 €** |

Mercado: CRM inmobiliarios en España: entrada de 29 a 50 €/mes (7 de 8 publican precio); Apimo: 89 €/mes CRM AI, 139 €/mes CRM AI+; Mobilia: 160,60 €/mes para siete usuarios.

### BUROINSTANT — 97 €

Caso: Emprendedor que crea su S.L. o se da de alta como autónomo.

| Concepto | Importe |
| --- | ---: |
| IA · conversaciones del itinerario (sonnet, 40 × 12.000/1000 tokens) | incluido abajo |
| IA · enrutado (haiku, 40 × 4000/200 tokens) | incluido abajo |
| IA · documentos y calendario fiscal (opus, 3 × 15.000/3000 tokens) | incluido abajo |
| IA total | 1,57 € |
| Servidores | 2 € |
| Soporte (0,5 h × 100 €) | 50 € |
| **Suelo** (con Stripe) | **62,33 €** |
| Ahorro · Averiguar forma jurídica, IAE/CNAE, trámites y obligaciones (1 × 600 min) | 10 h |
| Ahorro · Preparar documentos y calendario fiscal del primer año (1 × 240 min) | 4 h |
| Tiempo × 26,18 €/h | 366,52 € |
| **Valor** | **366,52 €** |
| Precio = escalón de max(suelo, valor × 0.2) | **97 €** |

Mercado: Constituir una S.L.: honorarios de gestoría de 150 a 300 €; gestorías online desde 200 €.

### ÁGORA HISPANA — 597 €/mes

Caso: Asociación o comunidad de unos 500 miembros.

| Concepto | Importe |
| --- | ---: |
| IA · conversaciones con PEPE (sonnet, 800 × 12.000/1000 tokens) | incluido abajo |
| IA · enrutado (haiku, 800 × 4000/200 tokens) | incluido abajo |
| IA · guiones y prompts del Estudio Viral (opus, 8 × 15.000/3000 tokens) | incluido abajo |
| IA · radar semanal de tendencias (fable, 4 × 50.000/5000 tokens) | incluido abajo |
| IA total | 27,86 € |
| Vídeo Seedance 2.5 (8 × 56 créditos × 1.5 por repeticiones) | 39,53 € |
| WhatsApp | 50,90 € |
| Servidores | 10 € |
| Soporte (3 h × 100 €) | 300 € |
| **Suelo** (con Stripe) | **596,44 €** |
| Ahorro · Atender a los miembros por WhatsApp y web (800 × 4 min) | 53,3 h |
| Ahorro · Revisar y dar de alta afiliados (40 × 10 min) | 6,7 h |
| Ahorro · Preparar y enviar boletines (4 × 120 min) | 8 h |
| Ahorro · Idear, guionizar y montar vídeos cortos (8 × 240 min) | 32 h |
| Tiempo × 26,18 €/h | 2618,00 € |
| **Valor** | **2618,00 €** |
| Precio = escalón de max(suelo, valor × 0.2) | **597 €** |

Mercado: Circle (plataforma de comunidad, sin IA ni WhatsApp): 89 $/mes Professional, 199 $/mes Business; Agentes de WhatsApp para pymes: Respond.io 79–249 €/mes; agente a medida 5.000–12.000 € de implantación + 50–300 €/mes.

### Plataforma R4 — 297 €/mes

Caso: Constructora o empresa de rehabilitación de unas 10 personas, con unos 300 correos de clientes al mes.

| Concepto | Importe |
| --- | ---: |
| IA · lectura y extracción de cada correo (sonnet, 300 × 6000/600 tokens) | incluido abajo |
| IA · clasificación (haiku, 300 × 2000/100 tokens) | incluido abajo |
| IA · conversaciones con ATLAS por WhatsApp (sonnet, 200 × 9000/750 tokens) | incluido abajo |
| IA total | 9,52 € |
| WhatsApp | 4,98 € |
| Servidores | 10 € |
| Soporte (2 h × 100 €) | 200 € |
| **Suelo** (con Stripe) | **269,72 €** |
| Ahorro · Leer correos de clientes, sacar los datos y pasarlos al responsable (300 × 6 min) | 30 h |
| Ahorro · Agendar visitas técnicas (30 × 10 min) | 5 h |
| Ahorro · Preparar y registrar facturas (40 × 8 min) | 5,3 h |
| Ahorro · Seguir los presupuestos enviados (20 × 15 min) | 5 h |
| Tiempo × 26,18 €/h | 1186,74 € |
| **Valor** | **1186,74 €** |
| Precio = escalón de max(suelo, valor × 0.2) | **297 €** |

Mercado: Software de obra: Contractor Foreman desde 49 $/mes; la mayoría de ERP de construcción en España no publica precio; Agentes de WhatsApp para pymes: Respond.io 79–249 €/mes; agente a medida 5.000–12.000 € de implantación + 50–300 €/mes.

### Plan Essential — 247 €/mes

Caso: Pyme de servicios con hasta 200 conversaciones al mes (40 % por teléfono).

| Concepto | Importe |
| --- | ---: |
| IA · conversaciones por chat y WhatsApp (sonnet, 120 × 12.000/1000 tokens) | incluido abajo |
| IA · enrutado (haiku, 200 × 4000/200 tokens) | incluido abajo |
| IA total | 3,76 € |
| WhatsApp y voz (240 min) | 73,66 € |
| Servidores | 5 € |
| Soporte (1 h × 100 €) | 100 € |
| **Suelo** (con Stripe) | **204,69 €** |
| Ahorro · Atender llamadas y mensajes, agendar y precualificar (200 × 4 min) | 13,3 h |
| Tiempo × 26,18 €/h | 348,98 € |
| **Valor** | **348,98 €** |
| Precio = escalón de max(suelo, valor × 0.2) | **247 €** |

Mercado: Agentes de WhatsApp para pymes: Respond.io 79–249 €/mes; agente a medida 5.000–12.000 € de implantación + 50–300 €/mes.

### Plan Growth — 597 €/mes

Caso: Pyme con hasta 800 conversaciones al mes (30 % por teléfono) y seguimiento comercial.

| Concepto | Importe |
| --- | ---: |
| IA · conversaciones por chat y WhatsApp (sonnet, 560 × 12.000/1000 tokens) | incluido abajo |
| IA · enrutado y puntuación (haiku, 800 × 4000/200 tokens) | incluido abajo |
| IA total | 17,50 € |
| WhatsApp y voz (720 min) | 229,28 € |
| Servidores | 10 € |
| Soporte (2 h × 100 €) | 200 € |
| **Suelo** (con Stripe) | **523,55 €** |
| Ahorro · Atender llamadas y mensajes, agendar y precualificar (800 × 4 min) | 53,3 h |
| Ahorro · Hacer el seguimiento de cada contacto (200 × 3 min) | 10 h |
| Tiempo × 26,18 €/h | 1657,98 € |
| **Valor** | **1657,98 €** |
| Precio = escalón de max(suelo, valor × 0.2) | **597 €** |

Mercado: Agentes de WhatsApp para pymes: Respond.io 79–249 €/mes; agente a medida 5.000–12.000 € de implantación + 50–300 €/mes.

### Plan Enterprise — 1197 €/mes

Caso: Empresa con hasta 2.000 conversaciones al mes (30 % por teléfono), varios agentes y back-office.

| Concepto | Importe |
| --- | ---: |
| IA · conversaciones por chat y WhatsApp (sonnet, 1400 × 12.000/1000 tokens) | incluido abajo |
| IA · enrutado (haiku, 2000 × 4000/200 tokens) | incluido abajo |
| IA · tareas de back-office (opus, 60 × 20.000/4000 tokens) | incluido abajo |
| IA total | 52,38 € |
| WhatsApp y voz (1800 min) | 573,20 € |
| Servidores | 20 € |
| Soporte (4 h × 100 €) | 400 € |
| **Suelo** (con Stripe) | **1217,37 €** |
| Ahorro · Atender llamadas y mensajes, agendar y precualificar (2000 × 4 min) | 133,3 h |
| Ahorro · Tareas de back-office automatizadas (60 × 30 min) | 30 h |
| Tiempo × 26,18 €/h | 4275,98 € |
| **Valor** | **4275,98 €** |
| Precio = escalón de max(suelo, valor × 0.2) | **1197 €** |

Mercado: Agentes de WhatsApp para pymes: Respond.io 79–249 €/mes; agente a medida 5.000–12.000 € de implantación + 50–300 €/mes.

## Supuestos sin fuente pública

- Tipo de cambio: 0.9 € por dólar (redondeo prudente al alza del coste).
- Servidores: 5 € por cliente (un VPS de ~15 €/mes compartido entre cinco clientes, más Vercel y dominio).
- Horas efectivas en hostelería: 1720 al año → 13,77 €/h.
- Vídeo: 1 de cada 2 piezas se rehace (factor 1.5).
- Volúmenes y minutos por tarea de cada caso de cálculo (ver arriba): son estimaciones para un cliente tipo; el diagnóstico de cada cliente los sustituye por los suyos.
- FLYDISH: el recordatorio y la reconfirmación evitan 1 de cada 4 ausencias.

## Fuentes

- INE, Encuesta Trimestral de Coste Laboral, 2.º trimestre 2026: coste por hora efectiva 26,18 € — https://www.ine.es/dyngs/Prensa/ETCL2T26.htm
- INE, Encuesta Anual de Coste Laboral 2025: hostelería, 23.690,02 € por trabajador y año — https://ine.es/dyngs/Prensa/EACL2025.htm
- Precios de la API de Claude (USD por millón de tokens): Haiku 5.5 0,10/0,50; Sonnet 5.5 2/10; Opus 5.5 4/20 — https://platform.claude.com/docs/en/about-claude/pricing
- Fable 5.2 a 8/40 USD por millón de tokens (CloudZero, con la página de precios de Claude, nov-2026) — https://www.cloudzero.com/blog/claude-mythos-pricing/
- Meta, mensajes en España (ago-2026): utilidad 0,0166 €, marketing 0,0509 € — https://meetergo.com/es/blog/whatsapp-business-precio
- Stripe España: 1,5 % + 0,25 € por tarjeta del EEE; Billing 0,7 % del volumen recurrente — https://stripe.com/es/pricing
- Higgsfield: Seedance 2.5, 8 s a 720p = 56 créditos; plan Plus 49 $/mes por 1.000 créditos. Calculamos el crédito a 0,059 € (paquete de 500 por 29,41 €), más caro que en el plan — https://higgsfield.ai/blog/seedance-2-5-pricing-2026
- Agente de voz todo incluido: 0,30–0,33 € por minuto (telefonía, transcripción, modelo y voz) — https://www.cloudtalk.io/es/blog/precios-de-vapi-ai/
- Hostinger KVM 2 (2 vCPU, 8 GB): 7,79 €/mes en promoción — https://www.hostinger.com/at/Preise/vps-hosting
- TheFork 2025: 3,3 % de reservas fantasma; 78,30 € perdidos por mesa (2,9 comensales × 27 €) — https://www.esdiario.com/economia/260708/192740/coste-reservas-fantasma-restaurantes.html
- Software de reservas: resOS desde 45 €/mes; Zenchef 129 €/mes (tarifa de Francia); CoverManager bajo presupuesto — https://hackceleration.com/es/labs/mejor/software-reservas-restaurante
- CRM inmobiliarios en España: entrada de 29 a 50 €/mes (7 de 8 publican precio) — https://clientify.com/en/blog/crm/best-real-estate-crm-spain
- Apimo: 89 €/mes CRM AI, 139 €/mes CRM AI+ — https://www.hackceleration.com/es/labs/mejor/programa-gestion-inmobiliarias
- Mobilia: 160,60 €/mes para siete usuarios — https://hackceleration.com/es/labs/mejor/crm-inmobiliario
- Constituir una S.L.: honorarios de gestoría de 150 a 300 €; gestorías online desde 200 € — https://www.billeo.es/blog/cuanto-cuesta-crear-una-empresa-en-espana
- Despachos de extranjería 2026: arraigo 500–900 €, nacionalidad 400–800 € de honorarios — https://cohenyaguirre.es/honorarios-abogado-extranjeria-precios
- Circle (plataforma de comunidad, sin IA ni WhatsApp): 89 $/mes Professional, 199 $/mes Business — https://www.lilachbullock.com/circle-pricing/
- Software de obra: Contractor Foreman desde 49 $/mes; la mayoría de ERP de construcción en España no publica precio — https://www.getapp.es/software/109491/contractor-foreman
- Agentes de WhatsApp para pymes: Respond.io 79–249 €/mes; agente a medida 5.000–12.000 € de implantación + 50–300 €/mes — https://www.javadex.es/blog/agentes-ia-atencion-cliente-pymes-espana-precios-2026
- Tarifa de A.R.E.S.: 100 € por hora de implantación o soporte (decisión del owner)
