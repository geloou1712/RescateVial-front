import './main.js';
import { api } from './api.js';
import { obtenerUsuario } from './sesion.js';

const detalle = document.querySelector('#detalle-servicio-apoyo');
const mensaje = document.querySelector('#mensaje');
const id = new URLSearchParams(window.location.search).get('id');

async function cargarDetalle() {
    if (!id) {
        mensaje.textContent = 'Servicio de apoyo no encontrado.';
        return;
    }

    mensaje.textContent = 'Cargando servicio de apoyo…';

    const servicio = await api.get(
        `/api/servicios-apoyo/${encodeURIComponent(id)}`
    );

    detalle.replaceChildren();

    for (const [etiqueta, valor] of [
        ['Nombre', servicio.nombre],
        ['Descripción', servicio.descripcion],
        ['Teléfono', servicio.telefono],
    ]) {
        const linea = document.createElement('p');
        linea.textContent = `${etiqueta}: ${valor || 'No registrado'}`;
        detalle.appendChild(linea);
    }

    mensaje.textContent = '';

    if (obtenerUsuario()?.role !== 'administrador') return;

    const enlaceEditar = document.createElement('a');
    enlaceEditar.className = 'btn btn-primary btn-pill';
    enlaceEditar.href =
        `servicio-apoyo-formulario.html?id=${encodeURIComponent(servicio.id)}`;
    enlaceEditar.textContent = 'Editar';

    const botonDesactivar = document.createElement('button');
    botonDesactivar.className = 'btn btn-secondary btn-pill';
    botonDesactivar.type = 'button';
    botonDesactivar.textContent = 'Desactivar';

    botonDesactivar.addEventListener('click', async () => {
        if (!window.confirm('¿Desactivar este servicio de apoyo?')) return;

        botonDesactivar.disabled = true;
        mensaje.textContent = 'Desactivando…';

        try {
            await api.delete(
                `/api/servicios-apoyo/${encodeURIComponent(servicio.id)}`
            );
            window.location.href = 'servicios-apoyo.html';
        } catch (error) {
            mensaje.textContent =
                error.message || 'No se pudo desactivar el servicio.';
            botonDesactivar.disabled = false;
        }
    });

    detalle.append(enlaceEditar, botonDesactivar);
}

cargarDetalle().catch((error) => {
    mensaje.textContent = error.status === 404
        ? 'Servicio de apoyo no encontrado.'
        : error.message || 'No se pudo cargar el servicio.';
});