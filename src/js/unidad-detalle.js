import './main.js';
import { obtenerUnidadPorId, desactivarUnidad } from './datos.js';
import { obtenerUsuario } from './sesion.js';

async function mostrarUnidad() {
    const id = new URLSearchParams(location.search).get('id');
    const mensaje = document.querySelector('#mensaje-error');

    if (!id) {
        mensaje.textContent = 'Falta el identificador de la unidad.';
        mensaje.hidden = false;
        return;
    }

    const unidad = await obtenerUnidadPorId(id);

    if (!unidad) {
        mensaje.textContent = 'No se encontró la unidad solicitada.';
        mensaje.hidden = false;
        return;
    }

    document.querySelector('#datos-unidad').hidden = false;
    document.querySelector('#codigo-unidad').textContent = unidad.codigo_unidad ?? '—';
    document.querySelector('#tipo-unidad').textContent = unidad.tipo_unidad ?? '—';
    document.querySelector('#placas-unidad').textContent = unidad.placas ?? '—';
    document.querySelector('#marca-modelo').textContent =
        `${unidad.marca ?? ''} ${unidad.modelo ?? ''}`.trim() || '—';
    document.querySelector('#capacidad-unidad').textContent = unidad.capacidad ?? '—';
    document.querySelector('#ubicacion-unidad').textContent = unidad.ubicacion_actual ?? '—';
    document.querySelector('#disponibilidad-unidad').textContent = unidad.disponibilidad ?? '—';
    document.querySelector('#estado-unidad').textContent = unidad.estado ?? '—';

    document.querySelector('#enlace-editar').href =
        `unidad-formulario.html?id=${encodeURIComponent(unidad.id)}`;

    if (obtenerUsuario()?.role !== 'administrador') return;

    const acciones = document.querySelector('#enlace-editar').parentElement;
    const botonDesactivar = document.createElement('button');
    botonDesactivar.type = 'button';
    botonDesactivar.className = 'btn btn-secondary btn-pill';
    botonDesactivar.textContent = 'Desactivar unidad';

    botonDesactivar.addEventListener('click', async () => {
        if (!confirm('¿Deseas desactivar esta unidad?')) return;

        botonDesactivar.disabled = true;

        try {
            await desactivarUnidad(unidad.id);
            location.href = 'unidades.html';
        } catch (error) {
            mensaje.textContent = `No se pudo desactivar la unidad: ${error.message}`;
            mensaje.hidden = false;
            botonDesactivar.disabled = false;
        }
    });

    acciones.appendChild(botonDesactivar);
}

mostrarUnidad().catch(error => {
    const mensaje = document.querySelector('#mensaje-error');
    mensaje.textContent = `No se pudo cargar la unidad: ${error.message}`;
    mensaje.hidden = false;
});