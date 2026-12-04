import { api } from './api.js';

const formulario = document.querySelector('#form-registro');
const mensaje = document.querySelector('#mensaje-registro');
const boton = formulario.querySelector('button[type="submit"]');
let guardando = false;

function bloquear(activo) {
    guardando = activo;
    for (const campo of ['name', 'email', 'password']) formulario.elements[campo].disabled = activo;
    boton.disabled = activo;
    boton.textContent = activo ? 'Creando cuenta...' : 'Crear cuenta';
    formulario.setAttribute('aria-busy', String(activo));
}

function datosDeRegistro() {
    const campos = new FormData(formulario);
    const entrada = Object.fromEntries(campos);
    const name = String(entrada.name ?? '').trim();
    const email = String(entrada.email ?? '').trim();
    const password = String(entrada.password ?? '');
    if (!name) throw new Error('Escribe un nombre válido.');
    if (!email) throw new Error('Escribe tu correo electrónico.');
    if (!password.trim() || password.length < 6) {
        throw new Error('La contraseña debe tener al menos 6 caracteres y no estar vacía.');
    }
    // El rol nunca se obtiene del formulario ni de la sesión existente.
    return { name, email, password, role: 'ciudadano' };
}

function cuentaCiudadanaConfirmada(cuenta, datos) {
    return Number.isSafeInteger(cuenta?.id) && cuenta.id > 0 &&
        typeof cuenta.name === 'string' && cuenta.name.trim() === datos.name &&
        typeof cuenta.email === 'string' && cuenta.email.trim().toLowerCase() === datos.email.toLowerCase() &&
        cuenta.role === 'ciudadano' && Array.isArray(cuenta.roles) &&
        cuenta.roles.length === 1 && cuenta.roles[0] === 'ciudadano';
}

formulario.addEventListener('submit', async evento => {
    evento.preventDefault();
    if (guardando) return;
    let datos;
    try { datos = datosDeRegistro(); }
    catch (error) { mensaje.textContent = error.message; return; }
    bloquear(true);
    mensaje.textContent = '';
    try {
        const cuenta = await api.post('/api/auth/registro', datos);
        if (!cuentaCiudadanaConfirmada(cuenta, datos)) {
            throw new Error('El servidor no confirmó una cuenta ciudadana válida.');
        }
        formulario.reset();
        mensaje.textContent = 'Cuenta ciudadana creada. Ya puedes iniciar sesión.';
    } catch (error) {
        mensaje.textContent = error.message;
        if (!error.status) {
            mensaje.textContent += ' Revisa si tu cuenta ya fue creada antes de intentar de nuevo.';
        }
    } finally {
        bloquear(false);
    }
});
