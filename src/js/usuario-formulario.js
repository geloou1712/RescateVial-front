import './main.js';
import {
    agregarUsuario,
} from './datos.js';

const formulario = document.querySelector('form');
const mensaje = document.querySelector('#mensaje');
const botonGuardar = document.querySelector('#guardar-usuario');
const id = new URLSearchParams(location.search).get('id');
const campos = ['nombre', 'correo', 'telefono', 'rol', 'estado'];

async function cargarUsuario() {
    if (!id) return;
    mensaje.textContent = 'La edición de usuarios aún no está disponible en la API.';
    botonGuardar.disabled = true;
    formulario.querySelectorAll('input, select').forEach(control => {
        control.disabled = true;
    });
}

formulario.addEventListener('submit', async evento => {
    evento.preventDefault();
    mensaje.textContent = '';

    const datos = Object.fromEntries(
        campos.map(campo => [
            campo,
            formulario.elements[campo].value.trim(),
        ])
    );

    const password = formulario.elements.password.value;

    if (campos.some(campo => !datos[campo])) {
        mensaje.textContent = 'Completa todos los campos.';
        return;
    }

    if (!id && !password) {
        mensaje.textContent = 'La contraseña es obligatoria para crear un usuario.';
        return;
    }

    if (password) datos.password = password;

    botonGuardar.disabled = true;

    try {
        await agregarUsuario(datos);

        location.href = 'usuarios.html';
    } catch (error) {
        mensaje.textContent = `No se pudo guardar el usuario: ${error.message}`;
        botonGuardar.disabled = false;
    }
});

cargarUsuario().catch(error => {
    mensaje.textContent = `No se pudo cargar el usuario: ${error.message}`;
    botonGuardar.disabled = true;
});
