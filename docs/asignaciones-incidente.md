# Asignaciones del incidente en el frontend

Integración local en `feature/asignaciones-incidente`. Contrato revisado en
`RescateVial/docs/asignaciones-incidente.md`. La creación y consulta están
integradas en el código del backend; verificar la versión desplegada de Render
antes de usarlas en producción. El contrato de unidades disponibles sigue
pendiente de revisión con Santiago. La operación nueva de estados sigue local.

## Rutas y permisos

- `GET /api/asignaciones?incidenteId=ID`: historial del incidente. Operador y
  administrador pueden consultarlo; el ciudadano consulta solo sus propios
  reportes. El servidor valida pertenencia y cuenta activa.
- `GET /api/unidades/disponibles`: el selector del operador utiliza los IDs
  reales de PostgreSQL y unidades `OPERATIVA`, sin asignación activa.
- `POST /api/asignaciones`: solo operador activo; cuerpo
  `{ "incidenteId": 25, "unidadId": 11 }`. Los IDs del ejemplo no se codifican
  en el cliente. Servidor/JWT determinan operador, fecha y estado `ASIGNADA`.

Se exige prioridad `BAJA`, `MEDIA` o `ALTA`, e incidente `PENDIENTE` o
`EN_ATENCION`. La primera asignación cambia el incidente a `EN_ATENCION`;
el frontend vuelve a consultar y actualizar su detalle.

La lista administrativa antigua de unidades sigue siendo demostración.
No se usan sus datos ni sus IDs como sustituto de unidades disponibles.
El historial identifica la unidad por `unidadId`: este DTO no incluye nombre
ni código de unidad, y la consulta antigua por ID todavía usa memoria.

## Selección múltiple y fallos

Cada unidad genera su propia petición, en secuencia. No existe transacción
global ni endpoint de lote. El resumen muestra cada éxito, fallo o unidad no
enviada; los éxitos se conservan. Un conflicto de unidad ocupada o fuera de
servicio permite continuar con las demás. Los errores de permisos, conflicto
del incidente y fallos no recuperables detienen el resto.

Después del envío se consultan detalle, historial y disponibles. Ante un fallo
de red, no se reintenta automáticamente: se compara el historial con los IDs
conocidos antes del intento. Una asignación nueva encontrada se informa y se
desmarca. Si no se pudo actualizar la información, el guardado queda bloqueado
hasta una actualización correcta. La API no ofrece clave de idempotencia;
la disponibilidad siempre se vuelve a validar en el servidor.

Las acciones de prioridad y asignación se bloquean entre sí durante sus
peticiones. Los datos y mensajes de la API se muestran mediante `textContent`.
Las respuestas de historial que contienen otro incidente se rechazan.

## Pruebas y límites

`npm test` incluye permisos, estados, petición por unidad, resultados parciales,
envíos duplicados, sesiones vencidas, fallos de lectura, reconciliación y
actualizaciones concurrentes de pantalla. Las pruebas simulan respuestas HTTP
y no modifican Neon.

Para probar manualmente, ejecutar Vite con `VITE_API_URL=http://localhost:8080`
y el backend con la implementación local de asignaciones. La consulta real
puede devolver `[]`: se muestra el estado vacío y se bloquea el envío. Cargar
unidades válidas de producción requiere coordinación con Santiago y
autorización para esos datos. La creación persistente y los cambios de estado
ya se probaron con unidades ficticias exclusivamente en PostgreSQL local
aislado, como documenta estados-asignacion.md. No se cambió producción.

Las transiciones de atención y cancelación de asignaciones ya tienen
integración local; consultar [estados de asignación](estados-asignacion.md).
Su endpoint todavía requiere publicación. El cierre manual de incidentes
sigue pendiente y no tiene controles conectados a rutas inexistentes.
