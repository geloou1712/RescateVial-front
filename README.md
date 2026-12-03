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
| Autenticación | Registro, login y consulta del usuario mediante la API real. |
| Reportes ciudadanos | Creación, lista de reportes propios y detalle mediante la API; persistencia en PostgreSQL. |
| Seguimiento del operador | Pendientes, en atención e historial de cerrados; selección y regreso conservados en la URL. Integración local. |
| Prioridad | Cambio de prioridad publicado y probado desde Vercel contra Render. |
| Usuarios | Lista, detalle, alta y edición con datos de demostración en localStorage. |
| Unidades | Lista, detalle, alta y edición con datos de demostración en localStorage. |

La consulta y creación de asignaciones están integradas localmente, con selección múltiple y resultados por unidad. La disponibilidad usa PostgreSQL y puede devolver una lista vacía. El contrato de unidades sigue pendiente de revisión con Santiago. La edición de incidentes, las transiciones de atención y el cierre o cancelación todavía están pendientes.

## Roles y permisos

- Ciudadano: registra incidentes y consulta sus propios reportes.
- Operador: consulta pendientes, incidentes en atención e historial, y puede modificar la prioridad en los estados permitidos.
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

Verificación local del 3 de diciembre de 2026: 73 pruebas aprobadas y compilación correcta.

- `tests/auth.test.js`: sesión, cliente API, navegación y permisos.
- `tests/prioridad.test.js`: roles, estados, guardado, envíos duplicados y errores.
- `tests/asignaciones.test.js`: contrato, selección múltiple, resultados parciales, permisos y reconciliación.
- `tests/seguimiento.test.js`: filtros por estado, roles, errores, carga y navegación de lista a detalle y regreso.
- `tests/helpers/entorno.js`: entorno compartido que simula navegador, sesión y respuestas HTTP.
- `tests/helpers/cargador.js`: importación nativa con lista explícita de módulos permitidos; el HTML se trata como datos.
- `tests/cargador.test.js`: rechazo de rutas no permitidas, lectura del HTML y aislamiento de los entornos.

Las pruebas ejecutan los módulos reales con API y navegador simulados. No modifican Neon ni sustituyen las pruebas del backend.

También se verificó manualmente el guardado de prioridad contra el backend local, su conservación al recargar y la ausencia de controles para ciudadano y administrador.

## Despliegue

- Frontend: https://rescatevialfr.vercel.app
- Backend: https://rescatevial-api.onrender.com

En Vercel, configurar `VITE_API_URL` con la URL base pública del backend y volver a desplegar cuando cambie la variable. El backend debe autorizar el origen del frontend mediante CORS.

Prioridad ya está publicada y fue verificada desde Vercel. Las nuevas operaciones de asignaciones y disponibles todavía requieren integrar y desplegar su backend antes de publicar esta rama del frontend. Las pruebas de creación con unidades reales siguen pendientes de esa coordinación.

## Flujo de trabajo

Las ramas de trabajo parten de develop y sus pull requests se dirigen a develop. La publicación en main se realiza mediante un PR desde develop.

Los commits y PR se revisan y autorizan antes de su publicación o merge.

No incluir contraseñas, JWT ni archivos de entorno privados en el repositorio.