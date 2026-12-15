# Chat para crear plantillas WhatsApp en Hermes CRM

Fecha: 2026-12-14. Estado: implementacion local con pruebas aisladas; no implica despliegue ni aprobacion de Meta.

Checkouts iniciales: UnderCodeEC `dev/hermes-crm-demo-theme-20261205` (`107a395c9f8080e9d4b3c48119b0527543fc9126`); Hermes `dev/facebook-whatsapp-isolation-20261207` (`06d7a09a4606afbf83e7c90c03bc41ef6b18f3e8`). Ambos tenian cambios preexistentes, que se preservan; no confundir este documento con una release.

## Objetivo y situacion inicial

Desde `/admin/crm/campanas`, una persona autorizada describe en un chat la plantilla que necesita, revisa una propuesta editable y confirma expresamente su envio a revision de Meta. No es el inbox de clientes ni una campaña. Hasta ahora el CRM solo seleccionaba plantillas aprobadas para campañas y configuraba multimedia VIDEO; Hermes solo consultaba plantillas aprobadas (`GET /api/campaigns/templates`).

## Alcance inicial

- Plantillas de texto: nombre, idioma, categoria, BODY con variables numeradas y ejemplos. Sin envio automatico de mensajes a contactos.
- Conversacion para preparar/revisar el borrador, previsualizacion editable y advertencias de campos faltantes. La generacion del borrador **no** crea nada en Meta.
- Envio a Meta mediante accion explicita separada, con resultado `PENDING`/estado devuelto por Meta, nunca una afirmacion de aprobacion inmediata.
- Consulta de estados de revision de plantillas; conservar el listado existente de aprobadas para las campanas.
- Autenticacion, autorizacion, validacion de esquema y limites, control de duplicados/errores; secretos de Meta permanecen en Hermes.

## Contrato previsto (backend Hermes, proxy `/api/hermes` en frontend)

| Operacion | Peticion | Respuesta |
| --- | --- | --- |
| `POST /api/campaigns/templates/draft` | `{message, draft?}` | `{draft: {name,language,category,body,examples}, reply, warnings}` |
| `POST /api/campaigns/templates` | `{name,language,category,body,examples}` | Identificador y estado de creacion devueltos por Meta |
| `GET /api/campaigns/templates/status` | sin cuerpo | Plantillas con estado, idioma y categoria (incluidas pendientes/rechazadas) |

Los campos se validan del lado del servidor incluso si los produjo un modelo. Las variables del cuerpo deben ser consecutivas (`{{1}}`, `{{2}}`...), con un ejemplo por variable. No se transfiere token Meta al navegador ni al proveedor de IA. Si la generacion IA no esta disponible, la interfaz debe explicitar la limitacion; no simular una respuesta generada por IA. El backend no debe inferir que la aprobacion de la propuesta equivale a consentimiento para enviar sin una accion independiente del usuario.

Meta espera un componente `BODY` con `text` y, si hay variables posicionales, `example: {body_text: [[...ejemplos]]}`. No se envia la lista local `examples` directamente como componente Graph. Referencia: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/components.

## Arquitectura y decision MCP

```
CRM: chat + borrador/confirmacion
  -> proxy autenticado /api/hermes/*
  -> Hermes: propuesta estructurada, validacion, permisos, estado
  -> Meta Graph API: alta y revision de plantillas
```

MCP remoto en Cloudflare Workers es una **fase opcional posterior** para reutilizar las mismas operaciones como herramientas de asistentes externos. No es necesario para un chat embebido: introducir ahora OAuth MCP, un Worker y otra superficie publica duplicaria infraestructura sin simplificar la primera entrega. Si se desarrolla: Worker stateless `createMcpHandler`, OAuth con consentimiento por cliente y scopes diferenciados, backend Hermes como unica autoridad de Meta, herramientas separadas de borrador/consulta/alta; nunca exponer tokens ni permitir que el modelo invoque el alta sin confirmacion humana. Referencia: https://developers.cloudflare.com/agents/model-context-protocol/apis/handler-api/ y https://developers.cloudflare.com/agents/model-context-protocol/guides/securing-mcp-server/.

## Entregas y verificaciones

1. Backend: contratos y DTO, integracion segura con Meta, generacion de borrador con capacidad IA real o limitacion explicita, pruebas unitarias de validacion/errores.
2. Frontend: chat accesible, borrador editable, confirmacion de envio, estados y errores independientes del listado de campañas, pruebas de helpers/componentes cuando sea viable.
3. Contrato cruzado: comprobar las rutas a traves del cliente Hermes y el proxy, respuestas de Meta y regresion del listado de aprobadas; no ejecutar llamadas reales de alta en pruebas.
4. Verificar por separado compilacion/pruebas de ambos repositorios; el estado productivo requeriria una validacion y autorizacion de despliegue posteriores.

### Implementacion local de este incremento

- Frontend: `src/app/admin/crm/campanas/TemplateAuthoring.jsx` y `template-authoring.module.css` montados en `page.jsx`; llamadas nuevas desde `src/lib/hermes/api.js`, validaciones en `src/lib/hermes/campaign-template-draft.mjs`. Chat temporal en memoria de la pagina, borrador editable, confirmacion separada y lista de estados; no guarda historial entre sesiones.
- Backend: `src/campaigns/campaigns.controller.ts` y `campaigns.service.ts`; DTO en `dto/template-draft.dto.ts`; validador en `text-template.ts`; integracion Meta en `src/meta/meta.service.ts`. El borrador IA se genera mediante `template-draft-ai.ts` y la configuracion existente `HERMES_API_URL`, `HERMES_API_KEY`, `HERMES_MODEL`: llamada compatible con Chat Completions, timeout 9 s; no crea nada en Meta. Sin proveedor configurado o ante respuesta invalida, responde 503; no fabrica un borrador fingiendo IA.
- El alta de texto solo permite rol `ADMIN`; consulta y redaccion permiten `ADMIN` o `SALES_AGENT`. La UI verifica el permiso con `/auth/profile` y conserva el control de rol en el backend. El envio consulta previamente la identidad nombre/idioma en Meta. La consulta de estados pagina con cursor y no sigue URL de paginacion externa.
- Los borradores incompletos pueden seguir editandose por chat; `SALES_AGENT` no puede confirmar el alta reservada a `ADMIN`; la consulta de estados expone solo metadatos, no el cuerpo ni ejemplos; un intento de alta queda auditado antes de la llamada externa. El acceso a un chat no equivale a autorizacion para publicar.
- Verificacion en worktrees sobre las bases productivas verificadas (2026-12-15): UnderCodeEC `pnpm test` (310 aprobadas, 3 omitidas), `pnpm build` correcto, ESLint de archivos de la tarea correcto; Hermes Jest de plantillas/campanas (45 aprobadas en 5 suites), `npm run build` y ESLint de archivos de la tarea correctos. Las pruebas de Meta/IA usan respuestas simuladas. **No se ha verificado** conectividad real del proveedor IA configurado, alta real en Meta, version desplegada ni permisos operativos del token Meta.

### Criterios de aceptacion

- Una instruccion en lenguaje natural produce una propuesta o informa claramente que el asistente no esta disponible; no llama a Graph al redactar.
- El operador puede corregir nombre, idioma, categoria, texto y ejemplos sin perder el control de los campos; una nueva instruccion puede revisar el borrador.
- No se habilita el envio con campos invalidos; la confirmacion separada identifica la plantilla y el hecho de que se enviara a Meta para revision.
- La respuesta de creacion muestra el estado **devuelto** por Meta. Un error o timeout ambiguo no se convierte en exito; el operador puede consultar estado antes de reintentar.
- El listado de plantillas aprobadas para campanas sigue funcionando independientemente de fallos del chat o de la consulta de estados.
- La interfaz no afirma que el MCP este instalado ni que el flujo este operativo en produccion por el mero hecho de compilar localmente.

## Riesgos y pendientes

- Meta puede rechazar o reclasificar plantillas; administrar estado de revision y duplicados. Un timeout de creacion es ambiguo: consultar el nombre/idioma antes de reintentar, no duplicar ciegamente.
- Meta requiere muestras para variables y advierte sobre marcadores no consecutivos o al comienzo/final del cuerpo: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-review. El texto y la categoria sugeridos por IA no garantizan aprobacion.
- El listado actual de aprobadas consulta hasta 250 sin paginacion observada; ampliar paginacion para estados y evitar resultados incompletos.
- Confirmar permisos efectivos del usuario administrativo en el CRM y backend; JWT sin roles explicitos no basta para un endpoint de escritura sensible.
- La generacion por IA requiere un proveedor habilitado, seguridad frente a instrucciones maliciosas y politicas de tratamiento de datos: no enviar datos de clientes como ejemplos reales. El filtro de correos, enlaces y telefonos en la integracion actual NO anonimiza nombres, direcciones ni cualquier otro texto libre; el operador no debe incluir informacion personal en el chat y no se extraen registros CRM automaticamente.
- Antes de exponer el chat mas ampliamente, evaluar cuota/rate limiting del endpoint de IA para controlar costes y abuso; la entrega actual depende del JWT/roles pero no agrega un limite especifico de solicitudes de borrador.
- Multimedia, botones, multiples idiomas, webhooks de cambios de estado, historial durable de chat y MCP Cloudflare quedan fuera del primer incremento salvo que se indiquen explicitamente como entregados.

## Puesta en marcha futura (no ejecutada)

1. Verificar en un entorno de prueba que el proveedor configurado para `HERMES_API_URL` admita el contrato Chat Completions usado por el generador, sin publicar valores de configuracion. Probar un pedido ficticio y revision de un borrador incompleto.
2. Comprobar permisos reales de la WABA para gestionar plantillas, y ensayar el alta de una plantilla sintética de prueba con autorizacion expresa; nunca usar muestras de clientes.
3. Liberar Hermes y CRM como versiones compatibles; comprobar JWT, roles y proxy, generacion, confirmacion, estado `PENDING` y aprobacion diferida sin enviar campañas por accidente.
4. Reversion tecnica: retirar la UI de autoria y deshabilitar las rutas nuevas de Hermes sin tocar `GET /api/campaigns/templates` ni el flujo de campañas. Una plantilla enviada a Meta no se revierte automaticamente con una reversion de codigo; gestionarla mediante WhatsApp Manager si fuera necesario.
