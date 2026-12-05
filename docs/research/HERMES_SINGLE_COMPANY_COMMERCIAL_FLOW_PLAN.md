# Hermes: plan de flujo comercial para una empresa

**Decisión del usuario (2026-12-05):** mejorar el CRM Hermes de **una sola empresa**, tomando las tareas comerciales documentadas de Kommo como referencia; no copiar interfaz, código o marca, no construir un SaaS multitenant ni crear `crm-parity-lab`. El objetivo es paridad de **recorrido de trabajo** con mejoras propias, no afirmar equivalencia con funciones inaccesibles del panel de Kommo.

**Estado de referencia:** UnderCodeEC `dev/hermes-crm-demo-theme-20261205` HEAD `223deb6421aebaae1aa1438b002ffe333fb3dab8`; Hermes raíz `feat/hermes-openai-egress-pilot-20261124` HEAD `211d896557e9cf94d533c6a76dd35f109f3f57d2`; ambos con modificaciones ajenas preexistentes. Esta revisión es de **código local estático**, sin ejecutar pruebas, sin observar Kommo autenticado y sin verificar despliegue. La documentación oficial y la captura REA pública se citan en [`KOMMO_HERMES_FUNCTIONAL_MAP.md`](./KOMMO_HERMES_FUNCTIONAL_MAP.md). El mapa anterior contempla una fase SaaS futura; **este plan sustituye sus prioridades multitenant** para la primera entrega.

## 1. Flujo objetivo y estados que no deben confundirse

`mensaje entrante → contacto → conversación → oportunidad (lead) → responsable comercial → calificación → propuesta/negociación → tarea y seguimiento → pago/revisión si aplica → ganado o perdido → medición`. Es un **recorrido de negocio**, no un diagrama de transiciones obligatorias: el backend permite saltos de etapas autorizados y el estado `PAYMENT_REVIEW` no tiene salida manual ordinaria. La llegada a `WON` desde revisión depende del flujo de pago autorizado, no de arrastrar la tarjeta.

El operador debe poder comenzar también con un **contacto/lead manual**, sin WhatsApp. Hermes ya crea o reutiliza contacto, conversación y lead al procesar un webhook Meta verificado y deduplicado (`hermes-backend/src/webhook/webhook.service.ts`, `src/leads/leads.service.ts`); comprobarlo en tests de integración antes de usarlo como garantía funcional. El orden, los campos y la experiencia de operador a continuación son **diseño de Hermes** basado en funciones documentadas de Kommo, no una reproducción demostrada de su implementación interna.

Hay cuatro estados distintos: (1) etapa del lead; (2) atención/handoff humano; (3) estado de conversación; (4) pago/transferencia. **Resolver un handoff o cerrar una conversación no gana el lead**, y ganar el lead no certifica el cobro. No automatizar conversiones publicitarias de pagos no aprobados.

| Punto de decisión | Contrato del primer alcance | Evidencia actual / incertidumbre |
|---|---|---|
| Embudo | Conservar etapas `NEW`, `CONTACTED`, `QUALIFIED`, `PROPOSAL`, `NEGOTIATION`, `PAYMENT_PENDING`, `PAYMENT_REVIEW`, `WON`, `LOST`; **son un conjunto, no una secuencia forzosa**. Respetar la matriz de transiciones backend, sus saltos permitidos y los bloqueos de revisión de pago. **No** habilitar transiciones arbitrarias ni `PAYMENT_REVIEW→WON` manual en UI. | `prisma/schema.prisma:246-256` y `src/leads/leads.service.ts:42-65,516-699` definen estados y transiciones; `PAYMENT_REVIEW` y terminales no tienen salida manual corriente. |
| Responsable comercial | `Lead.commercialOwnerId` será la titularidad canónica. `HumanHandoff.assignedAgentId` indica **quién atiende el chat**, no quién posee el lead. Asignar, reasignar o autoasignar solo con reglas y auditoría definidas; no sincronizar implícitamente ambas identidades. | Columna `commercialOwnerId` existe en `prisma/schema.prisma:272`; crear/editar DTO de lead y UI no exponen asignación general. |
| Calificación | Operador registra interés/servicio, presupuesto y siguiente paso antes de pasar a `QUALIFIED`; definir qué campos serán obligatorios por etapa después de inventario de datos reales. IA puede **sugerir**, no convertir sola sin política verificada. | `leads.service.ts` contempla enriquecimiento `NEW→CONTACTED`; `qualifyFromConversation` no marca `QUALIFIED`. |
| Tareas | Entidad `Task` con vencimiento, responsable y enlace al lead; `Lead.nextAction` es texto descriptivo, nunca sustituye una tarea persistida. | `src/tasks/tasks.controller.ts`, `prisma/schema.prisma:798-836`; UI de lead lista tareas pero no proporciona CRUD completo. |
| Cierre | `WON` con datos comerciales válidos y respetando revisión de pago; `LOST` con motivo; guardar actor, fecha e historial. Cambios terminales solo según reglas del backend. | `leads.service.ts:516-699` ya valida parcialmente importe/moneda y audita etapas; confirmar contrato exacto antes de UI. |
| Métricas | Definir fecha de creación, fecha de hito y denominador por KPI. `qualified` actual cuenta **los leads hoy en esa etapa**, no todos los que alguna vez calificaron. | `src/analytics/analytics.service.ts:15-56`; dashboard `src/app/admin/crm/page.jsx`. |

## 2. Backlog ordenado por dependencias

### E0 — Cerrar contratos y seguridad de operador (antes de construir pantallas)

**Backend + frontend:** inventariar respuesta y errores de `/api/leads`, `/api/conversations`, `/api/handoff`, `/api/tasks`, `/api/analytics` y proxy `/api/hermes/*`; publicar tabla `actor × acción × recurso`. Asegurar que `VIEWER` no pueda crear/modificar/eliminar contactos o tareas por la vía API (hoy sus controladores emplean JWT pero no el mismo guard de roles que leads). Verificar que respuestas de lead y handoff no serialicen `User.password`/hash u otros campos privados: usar selección explícita. Confirmar acceso a SSE por usuario autenticado; no usar el perfil cacheado en navegador como prueba de autorización. Especificar códigos 400/401/403/404/409 y forma de error sin añadir flujos inseguros.

**Salida verificable:** tests HTTP negativos con operador/VIEWER, redacción de usuario en JSON, sesión inválida, lectura SSE no autorizada y replay de webhook con fixtures. Backend decide permisos; el proxy Next no los sustituye. No consumir servicios Meta ni datos de clientes para QA.

### E1 — Recorrido mínimo vendible, sin nuevos pipelines configurables

1. **Entrada y vínculo:** pruebas sobre webhook sintético firmado → un contacto, una conversación y un lead; repetir entrega = ningún duplicado. Registrar fuente de adquisición conocida y evitar sobrescribir la primera fuente con atribuciones tardías sin regla explícita. Añadir en UI creación manual de contacto y oportunidad, y consulta de ficha de contacto; deduplicar por teléfono normalizado con resolución asistida en casos ambiguos. Reutilizar módulos `src/webhook/`, `src/contacts/`, `src/leads/` y panel `admin/crm/inbox/`, `admin/crm/leads/`.
2. **Titularidad:** endpoints para asignar/reasignar `commercialOwnerId` con usuario activo y rol permitido, historial de cambios, filtro «Mis oportunidades» y vista «Sin asignar»; handoff humano sigue separado. Decidir explícitamente si al tomar un chat se **ofrece** asignar el lead; no hacerlo ocultamente.
3. **Etapas y ficha:** preservar matriz de transiciones actual; operador ve validación, origen, responsable, siguiente tarea y motivo de pérdida. Confirmar movimiento Kanban/selector móvil y recuperación de errores. **Actualmente el Kanban no permite `WON` si no recibe datos de transferencia** (`canMoveLeadStage` recibe `transfer` indefinido): diseñar acción explícita de cierre y distinguir «sin transferencia registrada» de «falló consulta de transferencia»; en este último caso no asumir que es seguro cerrar. `src/lib/hermes/lead-stage-transitions.mjs` y `admin/crm/leads/[id]/` requieren comparación de reglas y pruebas de cierre manual permitido vs rechazado.
4. **Tareas:** crear, reasignar, completar y reprogramar desde ficha/inbox con fecha IANA, responsable y filtros «Hoy», «Vencidas» y «Mías»; permisos del backend y paginación antes de desplegar UI. Probar completar tarea sin confundirlo con ganar lead.
5. **Resultado:** ganar/perder conforme a validadores actuales y política de pago, historial con actor y fecha; dashboard recalculado a partir de datos persistidos después de recarga. Separar “ventas ganadas”, “pagos recibidos” y “conversiones publicitarias”.

**Aceptación E1:** con fixtures y PostgreSQL local desechable, repetir el trayecto `mensaje → lead → responsable → etapa → tarea → WON/LOST → KPI` tras reinicio y recarga. Probar además lead manual, webhook duplicado, usuario sin permiso, usuario inactivo, transición inválida, asignación simultánea y cierre durante revisión de pago. No marcar etapa completa con solo pruebas de render o mocks de API.

### E2 — Operación comercial diaria y medición útil

- Filtros por responsable/origen/etapa/fecha; vista de actividades y campo de búsqueda; historial cronológico de mensajes, notas, tareas, cambios de etapa y propuestas, con origen de cada evento.
- KPIs claros: entradas por período, primera respuesta, oportunidades ganadas/perdidas por período y responsable, tareas vencidas, conversión por etapa y tiempo de cierre. Para cada cifra: evento de origen, rango temporal y denominador; índices/consultas para volumen razonable.
- UX accesible en escritorio y móvil: estados vacíos, loading, errores, confirmación para acciones destructivas, teclado, foco y contraste. Pruebas Playwright del recorrido propio con datos ficticios.

### E3 — Mejoras diferenciadoras posteriores

- Automatizar tareas al entrar a etapas con ejecución persistente/idempotente y auditoría; empezar por reglas simples antes del editor visual. Integrar asistente Hermes como sugeridor con revisión humana para acciones sensibles, sin prometer RAG ni autonomía no probados.
- Reservas con calendario y exclusión de horario concurrente; reportes de atribución solo con señales verificadas; canales nuevos exclusivamente mediante API y permisos oficiales.
- Múltiples pipelines editables y etapas personalizadas **después** de estabilizar el embudo y las transiciones de pago existentes; requiere diseño de migración de `LeadStage`, filtros, auditoría, campañas y compatibilidad de UI. No reducirlo a añadir un selector.
- SaaS multitenant, planes, billing y organizaciones: **fuera del alcance actual**. Reabrir solo ante nueva decisión de producto; evitar introducir `organizationId` en todo el sistema como condición del primer flujo.

## 3. Validación, colaboración y límites

- Backend NestJS define entidades, políticas, migraciones y API; UnderCodeEC consume contratos en `src/lib/hermes/api.js` y presenta el panel; Hermes Web es **marketing**, no dependencia del recorrido E1. Revisar contratos en ambos repos y aprobar QA independiente antes de integrar. Mantener cambios no relacionados fuera de commits; ramas de desarrollo y push sin force push, sin producción.
- Para integración usar exclusivamente Docker local `desktop-linux` tras inspeccionar contexto y Compose; nueva base PostgreSQL desechable con datos ficticios; limpieza únicamente de recursos creados. Ejecutar unitarias + integración + lint/build correspondientes en el SHA candidato. Si Docker/DB no están disponibles, registrar pruebas omitidas y no afirmar E1 listo.
- **WhatsApp:** ningún mensaje/campaña real durante pruebas; fixtures y adaptador falso, después sandbox autorizado y documentación primaria vigente de Meta antes de cualquier prueba externa. No pagos reales ni cambios productivos.
- **Evidencia Kommo:** documentación oficial de pipelines, inbox, WhatsApp, automatizaciones, IA y reservas enlazada en el mapa; REA solo observó la home pública. Flujos del panel auténtico = `DOCUMENTED` o `UNKNOWN`, nunca `OBSERVED_AUTHORIZED` en esta sesión.

## 4. Decisiones a cerrar antes de E1 (no bloquean el plan)

1. **Regla de asignación inicial:** propuesta por defecto = cola «Sin asignar» y asignación manual auditada; opción futura round-robin o por canal. Validar con operador antes de autoasignar.
2. **Etapas de pago:** mantener `PAYMENT_PENDING`/`PAYMENT_REVIEW` y su autoridad actual; aclarar cuándo puede llegar a `WON` mediante prueba de backend, sin habilitar atajos en UI.
3. **Motivo de pérdida e importe:** confirmar campos obligatorios y qué parte proviene de ventas vs pagos; exigir motivo en UI y API si se adopta como regla.
4. **Atribución:** decidir fuente inicial inmutable vs historia de múltiples puntos de contacto; no atribuir un lead a campaña a posteriori sin reglas de deduplicación y procedencia.

**Siguiente paso concreto:** elaborar contratos E0 y pruebas de permisos/redacción; después implementar el primer corte vertical E1 (propietario + tarea + cierre + KPI) sobre la base existente. No se realizaron cambios funcionales ni pruebas en esta iteración de planificación.
