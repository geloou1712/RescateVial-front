import './main.js';
import { api } from './api.js';

const formulario = document.querySelector('#formulario-tipo-incidente');
const mensaje = document.querySelector('#mensaje');
const botonGuardar = document.querySelector('#guardar-tipo');
const titulo = document.querySelector('#titulo-formulario');
const id = new URLSearchParams(window.location.search).get('id');

async function cargarTipo() {
    if (!id) return;

    titulo.textContent = 'Editar tipo de incidente';
    botonGuardar.textContent = 'Guardar cambios';
    mensaje.textContent = 'Cargando tipo de incidente…';

    const tipo = await api.get(
        `/api/tipos-incidente/${encodeURIComponent(id)}`
    );

    formulario.elements.nombre.value = tipo.nombre ?? '';
    formulario.elements.descripcion.value = tipo.descripcion ?? '';
    mensaje.textContent = '';
}

formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();

    const datos = {
        nombre: formulario.elements.nombre.value.trim(),
        descripcion: formulario.elements.descripcion.value.trim(),
    };

    if (!datos.nombre || !datos.descripcion) {
        mensaje.textContent = 'Completa el nombre y la descripción.';
        return;
    }

    botonGuardar.disabled = true;
    mensaje.textContent = 'Guardando…';

    try {
        if (id) {
            await api.put(
                `/api/tipos-incidente/${encodeURIComponent(id)}`,
                datos
            );
            window.location.href =
                `tipo-incidente-detalle.html?id=${encodeURIComponent(id)}`;
        } else {
            await api.post('/api/tipos-incidente', datos);
            window.location.href = 'tipos-incidente.html';
        }
    } catch (error) {
        mensaje.textContent = error.message || 'No se pudo guardar el tipo.';
        botonGuardar.disabled = false;
    }
});

cargarTipo().catch((error) => {
    mensaje.textContent = error.status === 404
        ? 'Tipo de incidente no encontrado.'
        : error.message || 'No se pudo cargar el tipo de incidente.';
    botonGuardar.disabled = true;
});