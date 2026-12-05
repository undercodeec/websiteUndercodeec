# Kommo → Hermes: mapa funcional verificable

**Corte:** 2026-12-05. **Producto destino por aclaración expresa del usuario:** CRM Hermes (NestJS en `D:/Documentos/Hermes/hermes-backend`, panel en `src/app/admin/crm/` de UnderCodeEC y web comercial en el repositorio anidado Hermes Web). Este mapa **adapta el catálogo funcional**, no ejecuta literalmente `implementation_plan.md`: la instrucción anterior de crear `crm-parity-lab` aislado y no modificar Hermes queda desplazada para este trabajo por la aclaración posterior del usuario. No atribuye a Kommo una arquitectura interna conocida.

**Trazabilidad de checkouts inspeccionados:** UnderCodeEC `dev/hermes-crm-demo-theme-20261205` @ `0cb5b421` (plan modificado **sin commit** y otros cambios de terceros); raíz Hermes `feat/hermes-openai-egress-pilot-20261124` @ `211d8965` (también con cambios previos); Hermes Web `dev/hermes-web-kommo-inspired-style-20261205` @ `a9c0536b` (limpio al consultar). Estos HEAD identifican una base, **no** la revisión exacta de los archivos de trabajo modificados ni una release integrada.

## Método y niveles de evidencia

- **OBSERVED_AUTHORIZED:** REA `capture_browser_scenario` abrió exclusivamente `https://www.kommo.com/es/` en Chromium 158 con perfil temporal, esperó 700 ms, guardó URL, árbol de accesibilidad y DOM y terminó el navegador propio. Captura: `ev_508901d072645e5327d1271917d1c91dcc138a9db3626290f19551b25d45818d`; vista: `ev_a0a6572aebf32b65dca0eea03bc39ebe15cb3c5bb38b8d3bcc54cb5dca41169a`. Bundle de consulta local **no versionado**: `C:/Users/USUARIO/AppData/Local/Temp/opencode/kommo-hermes-public-20261205.evidence.json` (exportado con REA, 4 registros, 1 056 952 bytes). URL final `/es/`; perfil temporal eliminado; hash de la vista accesible SHA-256 `8bdc98aefae9bdd214bf7aac69e89b0423fc174d1a195f9892a8807074afcea5`. Esta ruta puede no estar disponible en otra máquina; no se adjuntan copias de contenidos ajenos al repositorio. Solo prueba contenido **público** visto durante esa navegación, no uso del CRM autenticado.
- **DOCUMENTED:** artículo oficial citado de Kommo, consultado el 2026-12-05. Las capacidades y límites pueden cambiar según plan/fecha.
- **LOCAL_STATIC:** ruta de código examinada en el checkout actual; no implica prueba ejecutada, integración activa ni release desplegada.
- **INFERRED:** propuesta propia para Hermes o regla de ingeniería; **UNKNOWN:** aún no verificado. No se usa código, recursos visuales, textos comerciales ni endpoints internos de Kommo.

## Estructura del producto como tareas de usuario

La navegación observada **solo en capturas locales de procedencia no confirmada** (`C:/Users/USUARIO/AppData/Local/Temp/opencode/kommo-public-ui-reference/menu-*.png`, fechadas 2026-12-04) agrupa inicio, comunicaciones, pipelines, clientes, calendario, listas, agente IA, automatizaciones, insights, integraciones y ajustes. Son una orientación visual, **no** un recorrido REA autenticado ni evidencia de funcionalidades probadas. El sitio público observado con REA ofrece páginas para pipeline, inbox, canales, precios e integraciones; eso es una promesa comercial, no verificación de operación [R1].

| ID / prioridad | Función a reproducir y criterio observable (fuente) | Hermes hoy: evidencia local estática | Brecha y mejora independiente |
|---|---|---|---|
| M02 P0 | Identidad, espacios de trabajo, equipos y permisos; usuario A no lee recursos de B [R2, PLAN] | `hermes-backend/src/auth/`, `prisma/schema.prisma`; login operador `src/app/admin/crm/login/` | **Bloqueante:** no hay `Organization` ni aislamiento por `organizationId` en el esquema actual. Separar identidad de membresía; autorización por recurso y pruebas negativas HTTP/SSE. |
| M04 P0 | Administrador crea/renombra/ordena/archiva varios pipelines, configura etapas; vendedor mueve lead, ganados/perdidos y conserva historial [R3] | `src/leads/leads.service.ts`, `prisma/schema.prisma` (`LeadStage` fijo, `Lead.lostReason` ya existe); panel `admin/crm/leads/` | Pipeline y Stage persistidos/configurables; verificar captura, consulta y auditoría del motivo de pérdida existente; preservar transiciones históricas, filtros por equipo y estado archivado. |
| M05 P0 | Oportunidad relacionada con persona/empresa, responsable, monto, origen, actividad y campos extensibles [R4, PLAN] | `src/leads/`, `src/contacts/`; ficha `admin/crm/leads/[id]/` | Relación Company/Contact/Lead, deduplicación por organización, campos/etiquetas, auditoría de cambios; definir importación CSV con previsualización. |
| M06 P0 | Bandeja agrupa conversaciones de canales conectados y contexto del lead; responde, asigna, crea notas/tareas [R5] | `src/conversations/`, eventos SSE; panel `admin/crm/inbox/` | Normalizar `Conversation/Message/ChannelAccount`, notas internas, no leídos y búsqueda; filtrar autorización de cada evento SSE. No confundir UI actual con omnicanal probado. |
| M07 P0 | WhatsApp: vincular conversación y lead, mensajes/media/plantillas; fuera de 24 h exigir plantilla aprobada [R6] | `src/webhook/`, `src/meta/`, `src/campaigns/` | Cuenta/número y credenciales por organización; firma del cuerpo original, idempotencia, estados fuera de orden, consentimiento y opt-out son exigencias **propias del plan**. Sandbox y acceso real **no verificados**. |
| M09 P0 | Tarea vinculada al lead, responsable, vencimiento, recordatorio; calendario consultable [R4, PLAN] | `src/tasks/`, `src/integrations/google-calendar/`; `admin/crm/calendario/` | Unificar agenda y permisos; actualizar tareas desde lead/inbox; calendario actual es principalmente consulta. |
| M03 P0 | Indicadores de embudo, tareas y comunicaciones que cambian con eventos persistidos [R2, PLAN] | `src/analytics/`, `admin/crm/page.jsx` | Métricas calculadas por tenant, rango de fechas y equipo; pruebas tras recarga, no tarjetas de demo. |
| M10 P1 | Por etapa: disparador → condición → acción (tarea, responsable, cambio de etapa, bot) [R7] | `src/auto-replies/`, `src/automated-deliveries/`, integración n8n | Motor configurable, versiones publicadas, colas/reintentos, auditoría, límites de ciclos; mantener políticas de envío. |
| M11 P1 | Bot visual con pasos, preguntas, respuestas y reglas de canal [R8] | Automatismos específicos sin editor de grafo identificado | Diseñador original, simulación con datos ficticios, publicación y ejecución idempotente; no copiar Salesbot. |
| M12 P1 | Agente responde a **mensajes entrantes** con fuentes, acciones configuradas y handoff; pruebas separadas de la ejecución real [R9] | `src/conversation-engine/`, `src/knowledge/`, `src/handoff/`, panel `admin/crm/aprendizajes/` | Conocimiento por organización, referencias a fuentes propias, límites de uso y permisos por acción. Búsqueda textual existente ≠ RAG multitenant verificado. |
| M13 P1 | Difusión segmentada: plantillas aprobadas, destinatarios individuales, métricas de entrega/lectura [R6, R2] | `src/campaigns/`, `admin/crm/campanas/` | Segmentos persistentes y consentimiento verificable; programación, límites y pausa sin envíos residuales. No enviar campañas reales para validar. |
| M15 P1 | Disponibilidad, servicios, reserva/reprogramación/cancelación, enlace público según plan y sin solapamientos [R10] | Reuniones Google, vista de calendario | Modelo de reservas/servicios/zonas horarias; exclusión de solapamiento bajo concurrencia; página pública propia. |
| M16 P1 | Reportes de actividad, conversión e ingresos; ROI cuando datos y permisos lo sustenten [R2, PLAN] | `src/analytics/`, panel `admin/crm/origen/` y `publicidad/` | Atribución trazable por tenant, filtros, exportación autorizada y denominadores explícitos. |
| M17 P1 | Webhooks sobre eventos de negocio [R11] | Controladores NestJS, proxy `/api/hermes/*`, despachador n8n | REST público versionado, API keys con scopes y webhooks salientes **firmados e idempotentes** son diseño **propio del plan**, no garantías acreditadas por [R11]. No copiar payloads/contratos de Kommo. |
| M01/M18/M19 P1 | Sitio comercial, niveles de acceso y administración de espacios [R2, PLAN] | Hermes Web `src/app/page.jsx` es landing estática; pagos Hermes son cobros comerciales | Marketing propio, registro/onboarding real; entitlements server-side y facturación sandbox separados de pagos empresariales. |
| M08/M14/M20 P1–P2 | Canales adicionales, captación, scoring/extensiones [R1, R2, PLAN] | Captación UnderCode/atribución parcial, lógica comercial Hermes | Añadir conectores solo con APIs y autorizaciones oficiales; scoring explicable, importaciones y auditoría. |

**Recorrido mínimo antes de ampliar canales:** identidad/tenant → contacto/lead → pipeline → mensaje entrante deduplicado → inbox/respuesta permitida → tarea → cierre → dashboard persistente. Una función se considera terminada solo con UI, API, persistencia, autorización, error y prueba; la presencia de una pantalla o un test no ejecutado no equivale a cobertura.

## Flujos para especificación y QA

1. **Lead desde conversación (P0):** canal autorizado entrega evento con ID externo; validar autenticidad → deduplicar → localizar/crear contacto y conversación en la organización correcta → asociar lead → emitir evento de inbox solo a sus miembros. **Contrato por definir antes de implementar:** resolver organización exclusivamente desde la cuenta/número de canal previamente verificado y persistido; si no hay una asignación única, rechazar o poner en cuarentena el evento sin crear entidades ni emitir SSE. Nunca aceptar `organizationId` del payload como autoridad. Repetir evento: un único mensaje. Si firma falla: no persistir. [R5, R6; idempotencia/aislamiento = PLAN, no afirmación sobre implementación interna de Kommo].
2. **Venta (P0):** usuario con permisos crea pipeline/etapas y lead → asigna responsable → mueve por etapas → tarea de seguimiento → marca ganado/perdido; recarga muestra estado, historial y dashboard consistentes. Etapa inexistente/ajena: rechazo; cambio simultáneo: resolución definida y auditada. [R3, R4; concurrencia = PLAN].
3. **Respuesta WhatsApp (P0):** agente abre conversación → servidor consulta ventana, consentimiento y canal → permite texto libre dentro de 24 h o requiere plantilla aprobada fuera de ventana → crea registro de envío → actualiza estados sin retroceder ante callbacks fuera de orden. Retries no duplican el envío. [R6; orden/idempotencia = PLAN].
4. **Automatización (P1):** administrador configura trigger/condiciones/acciones, prueba con fixture y publica versión; cambio de etapa genera una ejecución persistida; worker crea una sola tarea al reintentarse; políticas de canal y permisos bloquean acciones indebidas. [R7, R8; motor persistente/versionado = PLAN].
5. **Agente IA (P1):** llega mensaje entrante → buscar solo fuentes propias de la organización → sugerir/responder con límites de consumo, registrar evidencia y derivar a humano cuando corresponda; prueba simulada **no** se presenta como automatización real. Sin base suficiente o con pedido no autorizado, abstención. [R9; citas/RAG/aislamiento = PLAN].
6. **Reserva (P1):** cliente escoge servicio, profesional y horario disponible → envía contacto → transacción confirma una sola reserva; segunda solicitud simultánea pierde sin doble reserva; reprogramación/cancelación actualiza agenda y notificaciones. [R10; transacción y prueba concurrente = PLAN].

### Puertas de aceptación antes de asignar implementaciones

Este mapa es un **inventario preliminar**, no especificación P0/P1 terminada. Para cada módulo, abrir ficha separada con precondiciones, actor/permiso, entrada, estados, transiciones, error, caso límite, contratos API, migración y prueba nominal/negativa identificada.

- **Seguridad P0:** `tenantId` derivado de sesión autenticada o cuenta de canal inequívoca; todos los joins, índices únicos, workers, cachés, exports y SSE particionados. Tests A/B: leer, modificar, exportar y suscribirse a eventos con IDs ajenos → rechazo sin fuga; evento de canal sin tenant único → cuarentena. La implementación actual no supera estas puertas por inferencia.
- **WhatsApp P0:** confirmar en documentación **primaria vigente de Meta** políticas de ventana/plantillas, tipos, consentimiento y restricciones por cuenta antes de programar envíos reales; la guía Kommo [R6] es evidencia del comportamiento de referencia, no norma suficiente del proveedor. Fixtures y sandbox antes de indicar estado real.
- **Campañas P1:** definir consentimiento, exclusiones, error temporal, reintentos, pausar/cancelar y métricas; prueba con destinatarios ficticios demuestra cero nuevos envíos tras cancelar y ninguna duplicación.
- **Planes/administración P1:** definir entitlement por recurso y límite server-side, trial, cambio de plan, auditoría superadmin y rechazo de recursos fuera del plan; probar que cliente no escala vía API ni accede a otro tenant. Los pagos en este repositorio **no** equivalen a billing SaaS.
- **API/integraciones P1:** scopes, expiración/revocación de llaves, firma de webhooks **propios de Hermes**, control de replay e idempotencia; pruebas de firma inválida, reintento y cuenta ajena. Integraciones secundarias requieren contrato y autorización por proveedor.

## Decisiones y limitaciones

- La otra sesión de ingeniería inversa **no compartió un bundle REA accesible** aquí. Se encontraron solo cuatro capturas de menús en un directorio temporal; no se conoce su cadena de custodia, su contenido no se copia al repositorio y no prueban estados o acciones. Para unir su investigación a esta matriz hace falta la ruta de su **bundle REA o informe** (sin credenciales ni datos de terceros).
- REA aquí solo recorrió la **home pública**; se observaron navegación de marketing, enlaces a módulos, CTA y secciones de planes. **No** se observó login, pipelines, inbox ni API del producto autenticado; esos flujos están documentados por Kommo, no inspeccionados en vivo.
- El backend Hermes y panel se inspeccionaron estáticamente en checkouts con cambios previos; no se ejecutaron tests ni se verificaron contratos en producción. Las rutas sin prefijo indican `hermes-backend/` o `src/app/` según columna.
- El producto de referencia puede cambiar. Planes: Básico, Avanzado, Pro, Empresarial según [R2]; capacidades/condiciones previas a junio 2026 pueden diferir. Una guía dice «una cuenta por canal», mientras los límites de planes permiten varios números de WhatsApp; no imponer esa regla como verdad universal sin comprobar el caso [R2, R7].
- La política WhatsApp del producto propio **no se ha contrastado todavía contra documentación primaria de Meta**; no usar [R6] como único contrato de envío o base para producción.
- No se deduce tecnología, esquema de base, algoritmos privados ni arquitectura backend de Kommo desde UI/documentación; todos los módulos técnicos propuestos son diseño **propio** de Hermes.

## Fuentes oficiales (consulta 2026-12-05)

- [R1] Sitio público, captura REA arriba: https://www.kommo.com/es/
- [R2] Planes y niveles: https://support.kommo.com/docs/es/kommo-subscription-plans-overview ; límites: https://support.kommo.com/docs/es/plans-limits
- [R3] Gestión de pipelines: https://support.kommo.com/docs/es/create-and-manage-pipelines
- [R4] Conceptos y lead: https://support.kommo.com/docs/es/kommo-basics
- [R5] Inbox: https://support.kommo.com/docs/es/kommo-chat-inbox-overview (artículo servido en inglés pese a `/es/`); guía en español: https://support.kommo.com/docs/es/manage-chats-in-kommo
- [R6] WhatsApp Business: https://support.kommo.com/docs/es/whatsapp-business-overview
- [R7] Automatizaciones: https://support.kommo.com/docs/es/automate-pipeline-actions
- [R8] Salesbot: https://support.kommo.com/docs/salesbot-overview
- [R9] Agente IA: https://support.kommo.com/docs/es/kommo-ai-agent
- [R10] Reservas: https://support.kommo.com/docs/bookings-overview
- [R11] Webhooks **salientes de Kommo** documentados: https://developers.kommo.com/docs/webhooks-general

**Próximo hito:** integrar evidencias de la otra sesión si se facilita su ruta; luego cerrar contratos, migración tenant-safe y pruebas negativas en una rama de desarrollo propia antes de diseñar pantallas adicionales. Sin despliegue ni operaciones reales de mensajería/pagos.
