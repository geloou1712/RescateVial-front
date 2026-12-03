# Estados de asignación en el frontend

Integración local en `feature/estados-asignacion`, basada en el contrato
`RescateVial/docs/estados-asignacion.md`. El backend de esta operación sigue
local; este documento no implica publicación en Render.

## Contrato utilizado

`PUT /api/asignaciones/{id}/estado`, con Bearer de operador y JSON.

| Acción | Cuerpo |
| --- | --- |
| Iniciar atención | `{"estado":"EN_ATENCION"}` |
| Finalizar | `{"estado":"FINALIZADA"}` |
| Cancelar | `{"estado":"CANCELADA","motivoCancelacion":"Motivo obligatorio"}` |

Solo se permiten ASIGNADA -> EN_ATENCION/CANCELADA y
EN_ATENCION -> FINALIZADA/CANCELADA. No se repite un estado, no se finaliza
directamente una ASIGNADA ni se reabre una cerrada. El backend comprueba
operador activo y su rol actual; puede actuar cualquier operador activo.

La respuesta 200 es la asignación completa. Se conservan ID, incidenteId,
unidadId, operadorId y fechaHoraAsignacion. El frontend envía únicamente estado
y, al cancelar, motivo recortado. Las fechas e identidad pertenecen al servidor.

## Comportamiento de la interfaz

- Tarjetas de historial con acciones según estado, solo para operador.
- Confirmación antes de finalizar; formulario con motivo antes de cancelar.
- Ciudadano y administrador mantienen consulta sin acciones de estado.
- Operaciones bloqueadas entre sí: estado, nueva asignación y prioridad.
- Las cerradas conservan su historial; no se ofrecen botones para reabrirlas.
- Se consulta la disponibilidad real: una unidad fuera de servicio no se
  presenta como disponible por el hecho de cerrar su asignación.
- Ninguna de estas acciones cierra el incidente automáticamente.

Después de 200 y 409 se refrescan detalle, asignaciones y disponibles. También
se refresca un 404 para retirar información obsoleta. Un 400 muestra message y
conserva el motivo para corregirlo. Un 401 cierra sesión; un 403 bloquea nuevas
mutaciones y muestra message, sin reconsultar automáticamente datos protegidos.
Los errores 503 se muestran y se vuelve a consultar, sin reintentar el PUT.

Ante una respuesta perdida o no verificable no se anuncia éxito. Se consulta
el historial y se informa el estado observado, sin atribuir necesariamente el
cambio a ese intento. Si el refresco falla, se bloquean las acciones hasta una
actualización correcta. El botón Actualizar permite esa recuperación explícita.
Los borradores de cancelación se conservan si una reconsulta reemplaza la
tarjeta. No hay reintentos automáticos ni clave de idempotencia.

## Validación realizada el 3 de diciembre de 2026

18 pruebas nuevas con HTTP y navegador simulados cubren el cuerpo exacto,
validación local, roles y estados, confirmaciones, motivo, bloqueo mutuo,
duplicados, 400/401/403/404/409/503, red, respuesta no verificable, recuperación
y conservación del éxito si falla la reconsulta. La suite completa tiene
91 pruebas. Las pruebas automatizadas del frontend no conectan a una base.

Además se recorrió el formulario con API y navegador reales usando solamente:

- Vite de pruebas en `http://localhost:5174`.
- Backend de pruebas en `http://localhost:8081`, enlazado a loopback.
- PostgreSQL en `127.0.0.1:55439/rescatevial_estados_test`.
- Importación de `.env` desactivada y credenciales ficticias exclusivas de prueba.

Se creó un reporte local PENDIENTE sin prioridad, se priorizó desde la interfaz
y se asignaron tres unidades reales de esa base aislada. Se comprobó inicio,
finalización, cancelación desde ASIGNADA y desde EN_ATENCION, rechazo del motivo
vacío, recorte y conservación del motivo. Una unidad liberada pudo asignarse
otra vez, creando una nueva fila sin alterar la anterior. La consulta ciudadana
mostró el historial sin controles operativos. El formulario se revisó en móvil
sin desbordamiento horizontal. Se verificó persistencia mediante recarga y SQL
local, y que el incidente siguiera EN_ATENCION con cero asignaciones activas.

No se cambió `.env.local`, Neon, Render ni Vercel. Los registros ficticios de
esta comprobación permanecen únicamente en la base local de pruebas.

## Repetir sin producción

Seguir primero la preparación aislada documentada en el backend. Antes de
crear datos, verificar `current_database()`, `inet_server_addr()` y el puerto.
Iniciar el backend con `spring.config.import` vacío y DB_URL/usuario/contraseña,
JWT_SECRET ficticio, puerto y origen de Vite configurados explícitamente para
esa base local. Nunca reutilizar `.env` de Neon para estas pruebas.

Vite puede iniciarse con VITE_API_URL apuntando a la instancia aislada mediante
una variable del proceso; no es necesario cambiar ni versionar `.env.local`.
Usar datos de prueba propios para el recorrido. Detener únicamente las
instancias de prueba iniciadas para la comprobación al terminar.

La publicación del endpoint, la verificación en Vercel/Render y el cierre manual
de incidentes siguen siendo tareas independientes pendientes de coordinación.
