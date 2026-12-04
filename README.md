# RescateVial - Frontend

Frontend para registrar incidentes viales, consultar su seguimiento y apoyar la coordinación de unidades de asistencia.

Desarrollado con HTML, CSS, JavaScript y Vite.

## Integrantes

| Integrante | GitHub |
| --- | --- |
| Angel Omar Luna Castillo | [geloou1712](https://github.com/geloou1712) |
| Santiago Ley Rodriguez | [santiagoleymy-lang](https://github.com/santiagoleymy-lang) |

## Estado de los módulos

| Módulo | Funcionamiento actual |
| --- | --- |
| Autenticación | Login y perfil por API; registro exclusivamente ciudadano y cierre por cuenta/rol revocados integrados localmente. |
| Reportes ciudadanos | Creación, lista de propios y detalle por API; edición del dueño PENDIENTE integrada localmente y persistente en PostgreSQL. |
| Seguimiento del operador | Pendientes, en atención e historial de cerrados; selección y regreso conservados en la URL. Integración local. |
| Prioridad | Cambio de prioridad publicado y probado desde Vercel contra Render. |
| Estados de asignación | Iniciar atención, finalizar y cancelar con motivo; confirmaciones y recuperación ante errores. Código integrado en main. |
| Cierre de incidentes | Finalizar o cancelar sin asignaciones activas; código integrado en main y recorrido verificado localmente. |
| Usuarios | Lista, detalle, alta y edición con datos de demostración en localStorage. |
| Unidades | Lista, detalle, alta y edición con datos de demostración en localStorage. |

La consulta y creación de asignaciones están integradas localmente, con selección múltiple y resultados por unidad. La disponibilidad usa PostgreSQL y puede devolver una lista vacía. El contrato de unidades sigue pendiente de revisión con Santiago. El inicio, finalización y cancelación de asignaciones están integrados localmente y probados contra PostgreSQL local aislado. El cierre manual ya está integrado en main. La edición ciudadana de reportes PENDIENTE está integrada en main de ambos repositorios; comprobar el despliegue activo. El endurecimiento de registro/cuentas es local y requiere publicación autorizada.

## Roles y permisos

- Ciudadano: registra incidentes, consulta sus propios reportes y puede editar los propios mientras estén PENDIENTE (código integrado en main; verificar versión publicada).
- Operador: consulta pendientes, incidentes en atención e historial; modifica prioridad, gestiona asignaciones y cierra incidentes conforme a sus reglas. No edita los datos ciudadanos del reporte.
- Administrador: accede a las pantallas de usuarios y consulta incidentes; no modifica su prioridad.

El formulario de reporte está restringido al ciudadano. Los formularios de prioridad y asignación se muestran únicamente al operador. El historial de asignaciones se consulta según los permisos del incidente.

Las restricciones visuales complementan las validaciones del backend. La API debe comprobar autenticación, rol, pertenencia y reglas de negocio.

## Pantallas

| Pantalla | Archivo |
| --- | --- |
| Portada | index.html |
| Login | login.html |
| Registro | registro.html |
| Inicio por rol | home.html |
| Mis reportes / Seguimiento del operador / Incidentes | incidentes.html |
| Detalle y prioridad | incidente-detalle.html?id=ID |
| Reportar incidente | incidente-formulario.html |
| Editar mi reporte pendiente | incidente-formulario.html?id=ID |
| Usuarios | usuarios.html |
| Detalle de usuario | usuario-detalle.html?id=ID |
| Formulario de usuario | usuario-formulario.html |
| Unidades | unidades.html |
| Detalle de unidad | unidad-detalle.html?id=ID |
| Formulario de unidad | unidad-formulario.html |

## Conexión con la API

La sesión se administra en `src/js/sesion.js`. El cliente `src/js/api.js` envía el JWT mediante Authorization: Bearer.

Un 401 en una petición protegida elimina la sesión y redirige al login. Los demás errores conservan el mensaje del backend y su código HTTP.

Rutas utilizadas:

| Método | Ruta | Uso |
| --- | --- | --- |
| POST | /api/auth/registro | Registrar cuenta |
| POST | /api/auth/login | Iniciar sesión |
| GET | /api/auth/yo | Consultar usuario autenticado |
| GET | /api/tipos-incidente | Cargar tipos de incidente |
| POST | /api/incidentes | Crear reporte ciudadano |
| GET | /api/incidentes | Consultar incidentes según el rol |
| GET | /api/incidentes/pendientes | Consultar pendientes |
| GET | /api/incidentes/{id} | Consultar detalle |
| PUT | /api/incidentes/{id}/prioridad | Actualizar prioridad |
| GET | /api/asignaciones?incidenteId=ID | Historial; nueva integración local |
| GET | /api/unidades/disponibles | Selector con unidades reales; integración local |
| POST | /api/asignaciones | Una asignación por unidad; integración local |
| PUT | /api/asignaciones/{id}/estado | Iniciar, finalizar o cancelar una asignación; solo backend local |

## Seguimiento del operador: integración local

El selector de `incidentes.html` ofrece pendientes, en atención e historial de
incidentes cerrados. Pendientes consulta `GET /api/incidentes/pendientes`.
Las otras dos vistas consultan `GET /api/incidentes`: el frontend muestra
`EN_ATENCION`, o `FINALIZADO` y `CANCELADO`, respectivamente. No se añaden
rutas ni parámetros de filtrado a la API.

El parámetro `vista` de la página conserva la selección al recargar y al volver
del detalle. Solo se admiten `pendientes`, `en-atencion` e `historial`; una opción
desconocida regresa a pendientes. El ciudadano conserva Mis reportes y no ve el
selector operativo. La API sigue siendo responsable de permisos y pertenencia.

Durante la consulta se desactiva el selector y se retiran las filas anteriores.
Los errores se muestran como errores de consulta, sin anunciarlos como listas
vacías. El selector vuelve a habilitarse al terminar.

Se verificaron localmente las tres opciones, la conservación al recargar y el
enlace de regreso. Con los datos reales disponibles, en atención e historial
devolvieron listas vacías. Las pruebas automatizadas verifican también registros
de cada estado mediante respuestas HTTP simuladas. Estos cambios todavía
requieren publicación; no implementan transiciones ni cierre de incidentes.

## Cambio de prioridad

Requiere una cuenta operadora activa y un incidente en estado PENDIENTE o EN_ATENCION.

Valores admitidos: BAJA, MEDIA y ALTA.

Ejemplo de petición:

```json
{
  "prioridad": "ALTA"
}
```

La respuesta contiene el incidente actualizado. El frontend utiliza esa respuesta para actualizar el detalle.

Durante el envío se bloquean los controles para evitar peticiones duplicadas. Ante un 409 se muestra el mensaje del backend y se vuelve a consultar el incidente. Los incidentes FINALIZADO y CANCELADO muestran los controles deshabilitados.

## Asignaciones: integración local

El operador selecciona una o varias unidades disponibles, después de asignar prioridad. Se envía un POST por unidad, en secuencia. Los éxitos se conservan cuando otra unidad falla; el resumen muestra el resultado individual.

Ante un fallo de red se consulta el historial antes de permitir un reintento. Al terminar se actualizan las asignaciones, la disponibilidad y el estado del incidente. La creación de la primera asignación pasa el incidente a EN_ATENCION.

El historial muestra unidad, estado, fecha y motivo de cancelación cuando existe. El contrato actual identifica cada unidad por ID; no se utiliza la lista antigua en memoria para obtener sus nombres.

Consulta [el contrato y los límites de prueba](docs/asignaciones-incidente.md). Esta implementación requiere el backend local de asignaciones y unidades válidas de PostgreSQL para verificar un guardado real.

## Estados de asignación: integración local

Solo el operador puede cambiar estados. Desde `ASIGNADA` se puede iniciar
atención (`EN_ATENCION`) o cancelar; desde `EN_ATENCION` se puede finalizar
(`FINALIZADA`) o cancelar. Las asignaciones cerradas permanecen como historial.
El backend valida también la cuenta, su rol actual y el estado del incidente.

Finalizar y cancelar requieren confirmación en la tarjeta. La cancelación exige
un motivo no vacío, enviado sin espacios exteriores. El cliente no envía datos
de identidad, operador ni fecha. Durante una operación se bloquean las acciones
de estado, prioridad, selección de unidades y actualización.

Después de guardar o recibir un conflicto se consultan historial, disponibles y
detalle. Si se pierde la respuesta, se vuelve a consultar antes de habilitar un
intento explícito; no se reenvía automáticamente. Una lectura fallida bloquea
nuevos cambios hasta actualizar correctamente. El mensaje distingue un cambio
confirmado de un estado observado tras perder la respuesta.

Se probó el recorrido con navegador y API reales sobre PostgreSQL local aislado:
prioridad, tres unidades, inicio, finalización, cancelación desde ambos estados
activos, motivo obligatorio y recortado, liberación y reasignación de una unidad,
persistencia al recargar y consulta ciudadana sin acciones operativas. También
se comprobó el formulario en móvil. El incidente permaneció `EN_ATENCION` aun
cuando todas sus asignaciones quedaron cerradas: su cierre es independiente.

El backend de estados de asignación fue publicado en Render desde main
6042b8a. Su recorrido de escritura se verificó localmente; no se usaron Neon
ni datos de producción en estas pruebas. Consulta [el contrato y la reproducción
local](docs/estados-asignacion.md) antes de probar manualmente.

## Cierre manual de incidentes: integración local

El operador puede finalizar o cancelar un incidente abierto sin asignaciones
activas. Finalizar exige al menos una atención finalizada; cancelar exige motivo.
Ambos requieren confirmación y conservan el historial. El ciudadano consulta
el resultado y el motivo de cancelación sin recibir controles operativos.

Los controles de cierre, prioridad y asignaciones se bloquean entre sí durante
el guardado. Ante un conflicto o una respuesta perdida se vuelve a consultar;
no hay reintentos automáticos. El listado se consulta al volver y el historial
incluye los incidentes finalizados y cancelados.

Se verificaron ambos cierres desde el navegador contra PostgreSQL local aislado,
su persistencia y la consulta ciudadana. El código del cierre está integrado
en main de ambos repositorios; comprobar las versiones activas de los servicios. Consulta [el contrato, las pruebas y los límites de
despliegue](docs/cierre-incidente.md).

## Edición ciudadana de reportes: integración local

El ciudadano dueño puede corregir descripción, coordenadas y tipo de sus
reportes PENDIENTE, incluso si ya tienen prioridad. Se conservan identidad,
estado, prioridad, fecha y motivos. Otros roles y estados no pueden editar.
El formulario con `?id=ID` precarga datos y catálogo; sin id mantiene creación.

El guardado usa PUT /api/incidentes/{id}. Ante un conflicto reconsulta el estado;
ante respuesta perdida conserva el borrador y exige revisar los datos guardados
antes de otro envío. No hay reintentos automáticos. Dos pestañas pueden guardar:
prevalece la última edición válida; el backend no ofrece control de versiones.

Se verificaron edición persistente, creación, bloqueo por atención concurrente,
acceso del operador y móvil contra PostgreSQL local aislado. No se cambió Neon,
Render, .env.local ni credenciales existentes. La edición requiere publicar el
backend antes de habilitarla en producción. Consulta [contrato, recuperación y
pruebas de edición](docs/edicion-incidente.md).

## Registro público y seguridad de cuentas: integración local

El registro crea únicamente cuentas ciudadanas: no ofrece elegir rol y envía
solo name, email, password y role ciudadano constante. El servidor debe rechazar
roles operativos en esta ruta. Las cuentas de operador y administrador existentes
conservan sus opciones de login y credenciales; sus altas son administrativas.

Ante 403 protegido con message `La cuenta no está activa o su rol cambió`, el
cliente cierra sesión y conserva status/message. Un 403 de permisos ordinario,
un error público o un 503 conservan la sesión. La validación uniforme en backend
requiere su propia integración y publicación: ocultar el selector no la sustituye.

Consulta [contrato, pruebas y límites de publicación](docs/seguridad-cuentas.md).

## Configuración local

Requisitos: Node.js 22.15 o posterior, npm y el backend local ejecutándose. Verificado con Node.js 24.22.1.

Crear `.env.local` en la raíz del frontend:

```env
VITE_API_URL=http://localhost:8080
```

La variable contiene la URL base sin `/api`. El cliente agrega la ruta de cada petición.

Reiniciar Vite después de cambiar la variable. `.env.local` está ignorado por Git.

```bash
npm install
npm run dev
```

Abrir la dirección que indique Vite.

## Pruebas y compilación

```bash
npm test
npm run build
```

Verificación local del 4 de diciembre de 2026: 153 pruebas aprobadas y compilación correcta.

- `tests/incidente-formulario-datos.test.js`: campos permitidos, coordenadas e identidad para editar.
- `tests/edicion-incidente.test.js`: precarga, PUT, permisos, conflictos, respuestas perdidas y regresión de creación.
- `tests/auth.test.js`: sesión, revocación explícita de cuenta/rol, cliente API, navegación y permisos.
- `tests/registro.test.js`: registro ciudadano constante, campos extra, respuesta, doble envío, errores y sesiones existentes.
- `tests/prioridad.test.js`: roles, estados, guardado, envíos duplicados y errores.
- `tests/asignaciones.test.js`: contrato, selección múltiple, resultados parciales, permisos y reconciliación.
- `tests/seguimiento.test.js`: filtros por estado, roles, errores, carga y navegación de lista a detalle y regreso.
- `tests/cierre-incidente.test.js` y `tests/cierre-incidente-operaciones.test.js`: motivos, cierre, confirmaciones, permisos, bloqueos y recuperación.
- `tests/estados-asignacion.test.js`: transiciones, confirmaciones, permisos, bloqueos, errores y reconciliación del estado.
- `tests/helpers/entorno.js`: entorno compartido que simula navegador, sesión y respuestas HTTP.
- `tests/helpers/cargador.js`: importación nativa con lista explícita de módulos permitidos; el HTML se trata como datos.
- `tests/cargador.test.js`: rechazo de rutas no permitidas, lectura del HTML y aislamiento de los entornos.

Las pruebas ejecutan los módulos reales con API y navegador simulados. No modifican Neon ni sustituyen las pruebas del backend.

También se verificó manualmente el guardado de prioridad contra el backend local, su conservación al recargar y la ausencia de controles para ciudadano y administrador.

## Despliegue

- Frontend: https://rescatevialfr.vercel.app
- Backend: https://rescatevial-api.onrender.com

En Vercel, configurar `VITE_API_URL` con la URL base pública del backend y volver a desplegar cuando cambie la variable. El backend debe autorizar el origen del frontend mediante CORS.

Prioridad ya está publicada y fue verificada desde Vercel. La creación y consulta de asignaciones y disponibles están integradas en el código; comprobar la versión realmente desplegada antes de usarlas en producción. El PUT de estados de asignación ya está en main del backend y Render (6042b8a). El cierre de incidentes ya está integrado en main de ambos repositorios; comprobar el despliegue activo. La edición ciudadana está en main de ambos repositorios; verificar la versión realmente desplegada. El registro exclusivamente ciudadano y la validación uniforme de cuentas/roles siguen siendo locales y requieren integrar y publicar el backend. La creación y los cambios de estado ya se probaron con PostgreSQL local aislado; la comprobación en producción requiere coordinación y autorización para los datos de prueba.

## Flujo de trabajo

Las ramas de trabajo parten de develop y sus pull requests se dirigen a develop. La publicación en main se realiza mediante un PR desde develop.

Los commits y PR se revisan y autorizan antes de su publicación o merge.

No incluir contraseñas, JWT ni archivos de entorno privados en el repositorio.