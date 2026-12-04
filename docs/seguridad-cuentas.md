# Registro ciudadano y cuentas vigentes

Frontend en `fix/registro-ciudadano`, desde develop `c9ac51b`. El usuario realiza
commits y autoriza PR y despliegues. Backend coordinado en `fix/seguridad-cuentas`.
Ambas implementaciones son locales hasta su integración y publicación.

## Registro público

registro.html permite crear una cuenta ciudadana. Se retira el selector de rol
y el texto que ofrecía registrar acceso de cabina. El login conserva ciudadano,
operador y administrador para las cuentas existentes; no se cambian credenciales.

```http
POST /api/auth/registro
Content-Type: application/json
```

```json
{"name":"Ana Prueba","email":"ana@example.test","password":"<contraseña>","role":"ciudadano"}
```

El cliente construye solo esos cuatro campos. El rol es constante, independiente
del formulario, campos añadidos o sesión existente. Recorta nombre y correo,
pero conserva la contraseña exactamente como fue escrita. Bloquea campos y
dobles envíos durante el guardado. Esta ruta pública nunca envía Bearer.

Para mostrar éxito se comprueba la respuesta con ID positivo seguro, nombre y
correo correspondientes y role/roles exclusivamente ciudadano. No guarda una
sesión ni inicia sesión automáticamente. Solo entonces limpia el formulario.
Ante errores conserva el borrador y message como texto literal. Una respuesta
perdida/no verificable no se reintenta automáticamente: advierte revisar si la
cuenta ya existe antes de intentar otra vez.

El backend es quien impone la restricción: su nuevo contrato permite role
ciudadano, omitido, null o blanco (normalizados a CIUDADANO) y rechaza cualquier
otro rol con 403: `El registro público solo permite cuentas de ciudadano`.
Ocultar un campo en HTML no sustituye esa comprobación. No se cambian rutas,
formato exitoso ni el mecanismo administrativo de altas operativas.

## Cuenta o rol desactivados/cambiados

El backend consulta en PostgreSQL el estado actual del usuario y su rol en cada
ruta protegida. Un JWT anterior no basta para conservar acceso después de una
desactivación/cambio de rol. Las escrituras conservan sus guardas transaccionales.
Permanecen públicos login, registro y health; OPTIONS/preflight no requiere JWT.
La validación de propiedad de reportes y las reglas operativas se conservan.

Respuesta acordada cuando la cuenta o su rol ya no son válidos:

```json
{"message":"La cuenta no está activa o su rol cambió"}
```

Status 403. api.js cierra sesión solo si esta combinación exacta procede de una
ruta protegida. Conserva el status y message en el error para que los módulos
detengan sus operaciones. No lo convierte en un 401 ni hace una petición de
reintento. El 401 protegido conserva su cierre de sesión existente.

Los 403 ordinarios de permisos, errores de login/registro públicos y los 503
no borran una sesión válida. Un error de base no se interpreta como revocación.
Tras un cambio autorizado de rol debe iniciarse sesión de nuevo: el cliente
no sustituye el rol guardado por otro para intentar conceder permisos.

La detección del 403 de revocación depende del message acordado. Si el contrato
lo cambia, debe actualizarse el cliente y sus pruebas. No hay códigos nuevos,
ETag ni lista de revocación introducidos por el frontend.

## Verificación

```bash
npm test
npm run build
```

153 pruebas aprobadas: 10 nuevas de registro y 2 de distinción entre cuenta
revocada, permiso insuficiente, rutas públicas y base no disponible. Se ajustan
las comprobaciones antiguas que esperaban roles públicos o conservar una sesión
con una cuenta explícitamente revocada. Pasan las pruebas de edición, prioridad,
asignaciones, cierre y navegación existentes. Compilación correcta.

Los módulos reales se prueban con DOM y HTTP controlados. Estas pruebas del
cliente no acreditan por sí solas que Render ya ejecute la nueva validación.
El 4 de diciembre de 2026 se comprobó la integración real contra backend
local actualizado en 127.0.0.1:8082, Vite en 127.0.0.1:5175 y PostgreSQL aislado
127.0.0.1:55439/rescatevial_estados_test, sin importar .env de Neon.

Pasaron 22 aserciones HTTP: health/DB, registro ciudadano, rechazo de cuatro
roles no permitidos sin crear usuarios, login/perfil, JWT ausente/inválido,
cuenta inactiva en lecturas/escritura/login y rechazo del JWT después de cambiar
el rol. Solo se modificó la cuenta ficticia recién creada y quedó CIUDADANO
INACTIVO. No se crearon reportes. Las solicitudes y aserciones se guardaron en
el espacio local de verificación, tmp/seguridad-front/probar-api-local.ps1.

En navegador se creó otra cuenta ficticia ciudadana, se comprobó la confirmación
sin login automático y se inició sesión para consultar su lista vacía de reportes.
Después de desactivar solo esa cuenta en PostgreSQL local, recargar la lista la
devolvió al login; otro intento mostró «La cuenta está inactiva». El operador
local existente inició sesión con sus credenciales anteriores. También se revisó
registro en viewport móvil de 390×844, sin desbordamiento horizontal ni selector
de rol. La cuenta ficticia de navegador quedó inactiva. No se cambiaron contraseñas
ni cuentas reales. Se cerraron las pestañas y procesos temporales al terminar.

La suite de backend coordinada terminó con 160 pruebas aprobadas, 7 remotas
omitidas y cero fallos; test y bootJar correctos. Su informe y contrato están
en el repositorio de backend, docs/seguridad-cuentas.md. Estos resultados son
locales: no demuestran que esta protección esté desplegada en Render.

## Publicación

Integrar primero por PR hacia develop, y publicar main mediante PR autorizado.
Confirmar el commit Live de Render antes de dar por vigente la protección de
roles/cuentas. La URL de API y VITE_API_URL de producción permanecen iguales.
Repetir checks/Sonar y el flujo público con datos autorizados antes de la entrega.
No aplicar scripts SQL a Neon para probar cuentas inactivas ni cambiar roles
o contraseñas de las cuentas reales de demostración.
