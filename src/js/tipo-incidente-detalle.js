import './main.js';
import { api } from './api.js';
import { obtenerUsuario } from './sesion.js';

const detalle = document.querySelector('#detalle-tipo-incidente');
const mensaje = document.querySelector('#mensaje');
const id = new URLSearchParams(window.location.search).get('id');

async function cargarDetalle() {
    if (!id) {
        mensaje.textContent = 'Tipo de incidente no encontrado.';
        return;
    }

    mensaje.textContent = 'Cargando tipo de incidente…';

    const tipo = await api.get(
        `/api/tipos-incidente/${encodeURIComponent(id)}`
    );

    detalle.replaceChildren();

    const nombre = document.createElement('h2');
    nombre.textContent = tipo.nombre;

    const descripcion = document.createElement('p');
    descripcion.textContent = tipo.descripcion || 'Sin descripción';

    detalle.append(nombre, descripcion);
    mensaje.textContent = '';

    if (obtenerUsuario()?.role !== 'administrador') return;

    const enlaceEditar = document.createElement('a');
    enlaceEditar.className = 'btn btn-primary btn-pill';
    enlaceEditar.href =
        `tipo-incidente-formulario.html?id=${encodeURIComponent(tipo.id)}`;
    enlaceEditar.textContent = 'Editar';

    const botonDesactivar = document.createElement('button');
    botonDesactivar.className = 'btn btn-secondary btn-pill';
    botonDesactivar.type = 'button';
    botonDesactivar.textContent = 'Desactivar';

    botonDesactivar.addEventListener('click', async () => {
        if (!window.confirm('¿Desactivar este tipo de incidente?')) return;

        botonDesactivar.disabled = true;
        mensaje.textContent = 'Desactivando…';

        try {
            await api.delete(
                `/api/tipos-incidente/${encodeURIComponent(tipo.id)}`
            );
            window.location.href = 'tipos-incidente.html';
        } catch (error) {
            mensaje.textContent =
                error.message || 'No se pudo desactivar el tipo de incidente.';
            botonDesactivar.disabled = false;
        }
    });

    detalle.append(enlaceEditar, botonDesactivar);
}

cargarDetalle().catch((error) => {
    mensaje.textContent = error.status === 404
        ? 'Tipo de incidente no encontrado.'
        : error.message || 'No se pudo cargar el tipo de incidente.';
});