import './main.js';
import { api } from './api.js';

const formulario = document.querySelector('#formulario-servicio-apoyo');
const mensaje = document.querySelector('#mensaje');
const botonGuardar = document.querySelector('#guardar-servicio');
const titulo = document.querySelector('#titulo-formulario');
const id = new URLSearchParams(window.location.search).get('id');

async function cargarServicio() {
    if (!id) return;

    titulo.textContent = 'Editar servicio de apoyo';
    botonGuardar.textContent = 'Guardar cambios';
    mensaje.textContent = 'Cargando servicio…';

    const servicio = await api.get(
        `/api/servicios-apoyo/${encodeURIComponent(id)}`
    );

    formulario.elements.nombre.value = servicio.nombre ?? '';
    formulario.elements.descripcion.value = servicio.descripcion ?? '';
    formulario.elements.telefono.value = servicio.telefono ?? '';
    mensaje.textContent = '';
}

formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();

    const datos = {
        nombre: formulario.elements.nombre.value.trim(),
        descripcion: formulario.elements.descripcion.value.trim(),
        telefono: formulario.elements.telefono.value.trim(),
    };

    if (Object.values(datos).some((valor) => !valor)) {
        mensaje.textContent = 'Completa todos los campos.';
        return;
    }

    botonGuardar.disabled = true;
    mensaje.textContent = 'Guardando…';

    try {
        if (id) {
            await api.put(
                `/api/servicios-apoyo/${encodeURIComponent(id)}`,
                datos
            );
            window.location.href =
                `servicio-apoyo-detalle.html?id=${encodeURIComponent(id)}`;
        } else {
            await api.post('/api/servicios-apoyo', datos);
            window.location.href = 'servicios-apoyo.html';
        }
    } catch (error) {
        mensaje.textContent = error.message || 'No se pudo guardar el servicio.';
        botonGuardar.disabled = false;
    }
});

cargarServicio().catch((error) => {
    mensaje.textContent = error.status === 404
        ? 'Servicio de apoyo no encontrado.'
        : error.message || 'No se pudo cargar el servicio.';
    botonGuardar.disabled = true;
});