# Edición ciudadana de reportes

Frontend local en `feature/edicion-incidente`, desde develop `8917b8e`.
Regla aprobada explícitamente por Ángel: solo CIUDADANO propietario, mientras el
reporte siga PENDIENTE. Campos editables: descripcion, latitud, longitud y
tipoIncidenteId. Se conservan ID, usuario, estado, prioridad, fecha y motivo.
OPERADOR y ADMINISTRADOR no editan estos datos.

## Contrato y alcance

Backend local `feature/edicion-incidente`, desde develop `f4d316e`. Su contrato
está documentado en `docs/edicion-incidente.md` de RescateVial. No hay migraciones.

```http
PUT /api/incidentes/{id}
Authorization: Bearer <JWT de CIUDADANO>
Content-Type: application/json
```

```json
{
  "descripcion": "Obstáculo en carril derecho",
  "latitud": 19.4326,
  "longitud": -99.1332,
  "tipoIncidenteId": 5
}
```

Se envían siempre los cuatro campos, sin campos operativos. La respuesta 200 es
el Incidente completo, igual que GET por ID:
`{id,descripcion,latitud,longitud,prioridad,estado,usuarioId,tipoIncidenteId,fechaHoraReporte,motivoCancelacion}`.
Las coordenadas se persisten con hasta seis decimales (NUMERIC(9,6)). El cliente
comprueba la respuesta y admite ese redondeo antes de confirmar y navegar al
detalle, que vuelve a consultar GET. IDs positivos seguros de JavaScript.

El backend revalida JWT, cuenta/rol actuales activos, propiedad, estado y tipo
activo bajo bloqueo transaccional. Una edición idéntica devuelve 200 si todavía
cumple las reglas. Una prioridad ya asignada se conserva; no se exige prioridad
null para editar. No hay reapertura de incidentes ni modificación del historial.

## Formulario e interacción

- Se reutiliza `incidente-formulario.html?id=ID`; sin id conserva la creación
  por POST /api/incidentes y su navegación original al listado.
- Solo el dueño PENDIENTE ve Editar mi reporte en el detalle. permisos.js y
  main.js mantienen bloqueada la URL del formulario para otros roles.
- Primero se consulta el detalle y luego el catálogo. Una denegación inicial
  no provoca lecturas protegidas adicionales de catálogo.
- Se precargan descripción, coordenadas y tipo. Los valores cero son válidos.
- El catálogo se obtiene de GET /api/tipos-incidente: no hay IDs fijos ni datos
  de demostración. Si el tipo histórico está inactivo, se informa y la selección
  queda vacía hasta que el ciudadano elija uno activo. No se sustituye solo.
- Se bloquean campos, guardado y revisión durante la carga/escritura. Tras un
  éxito se bloquea otro envío mientras se navega al detalle actualizado.
- Volver y Cancelar regresan al detalle sin escribir.

## Errores y recuperación

La API devuelve message. Casos principales:

| HTTP | Resultado del frontend |
| --- | --- |
| 400 | Conserva borrador y mensaje; permite corregir. Ofrece revisar datos/catálogo. |
| 401 | api.js elimina sesión y redirige al login; no hace más lecturas protegidas. |
| 403 | Bloquea el formulario sin reconsultar; muestra message. |
| 404 | Bloquea y oculta el formulario; no anuncia éxito. |
| 409 | Muestra message, consulta estado y bloquea si ya no es PENDIENTE. |
| 503 / fallo de red | Reconsulta antes de permitir un intento explícito. |

Un fallo de red puede ocurrir antes o después de guardar. El cliente no reenvía
automáticamente ni interpreta una lectura como confirmación de su escritura.
Conserva el borrador y exige pulsar Revisar datos guardados; esa acción consulta
de nuevo el detalle y el catálogo, reemplaza el borrador por lo persistido y
habilita el formulario solo si aún es editable. La interfaz explica que la
revisión reemplaza el borrador. Si la lectura falla, no permite guardar.

Si aparece EN_ATENCION, FINALIZADO o CANCELADO durante el guardado, se conserva
el message 409: `Solo se pueden editar incidentes PENDIENTE`. No se reabre,
sobrescribe ni cancela una atención para permitir editar.

## Dos pestañas y concurrencia

El backend serializa ediciones con bloqueo de fila. No hay versión, ETag ni
If-Match: dos ediciones válidas pueden devolver 200 y prevalece la última que
se aplica, reemplazando los cuatro campos completos. No se promete detectar un
formulario antiguo. Esta limitación se muestra antes de guardar. Las columnas
operativas no se envían ni se sobrescriben por el cliente.

## Verificación

```bash
npm test
npm run build
```

141 pruebas aprobadas: se añaden 28 (4 de validación/permisos de datos y 24 de
edición, acceso, creación y recuperación). Ejecutan módulos reales con DOM y
HTTP controlados, incluidos errores, datos no verificables, red antes/después
de persistir, tipos inactivos y conservación del borrador. No sustituyen las
pruebas de la API ni acreditan una escritura de producción.

Recorrido real de navegador + API + PostgreSQL local del 3 de diciembre de 2026:
1. Dueño abre un reporte PENDIENTE con coordenadas cero y prioridad MEDIA.
2. Edita los cuatro campos; vuelve al detalle y persiste al recargar, con
   coordenadas redondeadas y prioridad/usuario/fecha conservados.
3. Creación desde el mismo formulario sin id: POST correcto, nuevo reporte en
   Mis reportes con PENDIENTE y sin prioridad.
4. Con un formulario abierto, una asignación local inicia atención. Al guardar,
   el PUT responde 409; el frontend reconsulta y bloquea. El borrador no cambia
   la descripción que permanece guardada en PostgreSQL.
5. Vista 390 x 844: campos y botones legibles, sin desbordamiento horizontal.
6. Operador sin enlace de edición y URL directa redirigida a home.

Entorno de esa prueba: PostgreSQL `127.0.0.1:55439/rescatevial_estados_test`,
backend en 127.0.0.1:8082 con `--spring.config.import=` y variables explícitas de
la base local; Vite en 127.0.0.1:5175 con VITE_API_URL=http://localhost:8082.
No se alteró .env.local, ninguna contraseña existente, Neon ni registros de
producción. Las fixtures y secretos locales están fuera del repositorio front.

## Publicación pendiente

La edición está solo en las ramas locales de trabajo. El usuario realizará
commits y PR hacia develop; las publicaciones a main se autorizan aparte.
Render debe ejecutar el backend con este PUT antes de publicar sus controles.
La URL pública de API no cambia. Confirmar commits activos y verificar el flujo
en Vercel/Render con datos de prueba autorizados antes de la entrega.
