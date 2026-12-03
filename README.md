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
| Pendientes del operador | Consulta de incidentes pendientes y acceso a su detalle. |
| Prioridad | Cambio de prioridad implementado y probado contra el backend local; pendiente de publicación. |
| Usuarios | Lista, detalle, alta y edición con datos de demostración en localStorage. |
| Unidades | Lista, detalle, alta y edición con datos de demostración en localStorage. |

La edición de incidentes, las asignaciones y el cierre o cancelación de incidentes todavía están pendientes.

## Roles y permisos

- Ciudadano: registra incidentes y consulta sus propios reportes.
- Operador: consulta los pendientes y puede modificar la prioridad en los estados permitidos.
- Administrador: accede a las pantallas de usuarios y consulta incidentes; no modifica su prioridad.

El formulario de reporte está restringido al ciudadano. El formulario de prioridad se muestra únicamente al operador.

Las restricciones visuales complementan las validaciones del backend. La API debe comprobar autenticación, rol, pertenencia y reglas de negocio.

## Pantallas

| Pantalla | Archivo |
| --- | --- |
| Portada | index.html |
| Login | login.html |
| Registro | registro.html |
| Inicio por rol | home.html |
| Mis reportes / Pendientes / Incidentes | incidentes.html |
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
| PUT | /api/incidentes/{id}/prioridad | Actualizar prioridad; disponible localmente |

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

Verificación local del 2 de diciembre de 2026: 38 pruebas aprobadas y compilación correcta.

- `tests/auth.test.js`: sesión, cliente API, navegación y permisos.
- `tests/prioridad.test.js`: roles, estados, guardado, envíos duplicados y errores.
- `tests/helpers/entorno.js`: entorno compartido que simula navegador, sesión y respuestas HTTP.
- `tests/helpers/cargador.js`: importación nativa con lista explícita de módulos permitidos; el HTML se trata como datos.
- `tests/cargador.test.js`: rechazo de rutas no permitidas, lectura del HTML y aislamiento de los entornos.

Las pruebas ejecutan los módulos reales con API y navegador simulados. No modifican Neon ni sustituyen las pruebas del backend.

También se verificó manualmente el guardado de prioridad contra el backend local, su conservación al recargar y la ausencia de controles para ciudadano y administrador.

## Despliegue

- Frontend: https://rescatevialfr.vercel.app
- Backend: https://rescatevial-api.onrender.com

En Vercel, configurar `VITE_API_URL` con la URL base pública del backend y volver a desplegar cuando cambie la variable. El backend debe autorizar el origen del frontend mediante CORS.

La actualización de prioridad todavía requiere integrar y desplegar el cambio del backend antes de probarse públicamente.

## Flujo de trabajo

Las ramas de trabajo parten de develop y sus pull requests se dirigen a develop. La publicación en main se realiza mediante un PR desde develop.

Los commits y PR se revisan y autorizan antes de su publicación o merge.

No incluir contraseñas, JWT ni archivos de entorno privados en el repositorio.