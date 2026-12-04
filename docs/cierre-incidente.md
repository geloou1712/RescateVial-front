# Cierre manual de incidentes

Implementación de frontend en `feature/cierre-incidente`, desde develop.
El contrato de backend fue recibido y comprobado el 3 de diciembre de 2026 en
su rama local `feature/cierre-incidente`. No se modifica la URL de producción,
el archivo `.env.local` ni las credenciales existentes.

## Contrato consumido

`PUT /api/incidentes/{id}/estado`, Bearer de OPERADOR y JSON.

```json
{"estado":"FINALIZADO"}
```

```json
{"estado":"CANCELADO","motivoCancelacion":"El ciudadano ya no requiere apoyo"}
```

El cliente solo envía estado y, al cancelar, el motivo recortado. No envía
identidad, usuario, fecha, prioridad ni operador. Usa enteros positivos seguros
de JavaScript; rechaza IDs imprecisos. No hay clave de idempotencia.

La respuesta 200 es el Incidente completo:
`{id,descripcion,latitud,longitud,prioridad,estado,usuarioId,tipoIncidenteId,fechaHoraReporte,motivoCancelacion}`.
Antes de anunciar éxito se comprueban los campos, ID, destino y motivo.
No se inventan operador ni fecha de cierre. Un fallo al refrescar después de
un 200 confirmado no se presenta como fallo de la escritura.

## Reglas y presentación

- Solo el operador dispone de controles de cierre. Ciudadano y administrador
  pueden consultar el resultado según los permisos del detalle existente.
- Requiere incidente PENDIENTE o EN_ATENCION y un historial consultado
  correctamente, con estados de asignación reconocidos.
- Ninguno de los destinos se permite mientras haya ASIGNADA o EN_ATENCION.
- FINALIZADO exige al menos una FINALIZADA. No se impone un requisito extra
  de prioridad u origen EN_ATENCION que el contrato no establece.
- CANCELADO exige motivo no vacío. Puede cancelarse un PENDIENTE sin prioridad
  ni asignaciones o un incidente con atenciones finalizadas y sin activas.
- Ambos cierres necesitan confirmación explícita. Volver sin cerrar no escribe.
- FINALIZADO y CANCELADO son terminales; no hay reapertura ni segundo cierre.
- El motivo del incidente cancelado se muestra como texto literal para todos
  los roles autorizados al detalle. Si no está registrado, se informa.
- Se conservan las asignaciones y su historial. No hay cancelación en cascada.

Mientras se guarda se bloquean prioridad, creación de asignaciones, acciones
de sus estados, actualización y nuevos cierres. Las operaciones previas del
panel de asignaciones o de prioridad también bloquean el cierre.

Después de 200/409 se consultan detalle, historial y disponibles. El enlace a
historial vuelve al listado, que consulta nuevamente la API; al volver por el
historial del navegador, main.js recarga la página para evitar filas antiguas.

## Errores y recuperación

- 400: conservar message, formulario y motivo para corregir explícitamente.
- 401: el cliente elimina la sesión y redirige al login; no hace más lecturas
  protegidas. 403: muestra message y bloquea las mutaciones hasta revisar sesión.
- 404/409/503: mostrar message, reconsultar y recalcular los permisos visibles.
- Fallo de red o respuesta 200 no verificable: consultar antes de habilitar
  otro intento. Se describe el estado observado, sin atribuirlo a esta petición.
- No se reenvía automáticamente. Si falla la reconsulta, se bloquea hasta
  pulsar Actualizar en asignaciones y completar una lectura correcta.

La API revalida siempre cuenta, rol, estado y asignaciones en PostgreSQL.
Los botones no sustituyen esas comprobaciones ni eliminan las carreras.

## Verificación

```bash
npm test
npm run build
```

113 pruebas aprobadas. Se añadieron 22: tres de consulta del motivo y 19 del
cliente/flujo de cierre. Ejecutan los módulos reales con DOM y respuestas HTTP
controladas, incluyendo errores 400/401/403/404/409/503, respuestas perdidas antes
y después de guardar, respuestas incompletas, bloqueos mutuos y recuperación.
Los casos controlados son pruebas del cliente, no evidencia de producción.

Se verificó además con navegador, API y PostgreSQL local reales:
1. Incidente con una atención EN_ATENCION: ambos cierres bloqueados.
2. Finalización de esa atención y cierre FINALIZADO del incidente por la UI.
3. Presencia en historial y conservación de la asignación original.
4. Cancelación de un PENDIENTE sin prioridad ni asignaciones; motivo vacío
   bloqueado por el formulario y motivo válido guardado sin espacios exteriores.
5. Persistencia tras recargar y consulta ciudadana del motivo sin controles.
6. Formulario en 390 x 844 sin desbordamiento horizontal del documento.

La prueba usó solo `127.0.0.1:55439/rescatevial_estados_test`, backend en
127.0.0.1:8082 con `--spring.config.import=` y Vite en 127.0.0.1:5175.
Los registros y cuentas de prueba permanecen fuera del repositorio frontend.
No se crearon ni cambiaron reportes de Neon o producción.

## Publicación pendiente

La operación de cierre está implementada localmente en backend y frontend.
Requiere los commits del usuario, PR feature -> develop y publicación autorizada
mediante develop -> main en cada repositorio. Comprobar el commit Live de Render
y el despliegue de Vercel antes de probar en público. La URL base no cambia.
No asumir que un merge del frontend publica también el backend.
