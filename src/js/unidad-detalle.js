import './main.js';
import { obtenerUnidadPorId, desactivarUnidad, obtenerServiciosApoyo, obtenerTiposUnidad } from './datos.js';
import { obtenerUsuario } from './sesion.js';

async function mostrarUnidad() {
    const id = new URLSearchParams(location.search).get('id');
    const mensaje = document.querySelector('#mensaje-error');

    if (!id) {
        mensaje.textContent = 'Falta el identificador de la unidad.';
        mensaje.hidden = false;
        return;
    }

    const [unidad, tipos, servicios] = await Promise.all([
        obtenerUnidadPorId(id), obtenerTiposUnidad(), obtenerServiciosApoyo(),
    ]);

    if (!unidad) {
        mensaje.textContent = 'No se encontró la unidad solicitada.';
        mensaje.hidden = false;
        return;
    }

    const tipo = tipos.find(registro => String(registro.id) === String(unidad.tipoUnidadId));
    const servicio = servicios.find(registro => String(registro.id) === String(unidad.servicioApoyoId));
    const coordenadas = unidad.latitud == null || unidad.longitud == null
        ? 'Sin coordenadas registradas'
        : `${unidad.latitud}, ${unidad.longitud}`;

    document.querySelector('#datos-unidad').hidden = false;
    document.querySelector('#codigo-unidad').textContent = unidad.codigoUnidad ?? '—';
    document.querySelector('#nombre-unidad').textContent = unidad.nombre ?? '—';
    document.querySelector('#tipo-unidad').textContent = tipo?.nombre ?? `Tipo ${unidad.tipoUnidadId}`;
    document.querySelector('#servicio-unidad').textContent = servicio?.nombre ?? `Servicio ${unidad.servicioApoyoId}`;
    document.querySelector('#placas-unidad').textContent = unidad.placas ?? '—';
    document.querySelector('#marca-modelo').textContent =
        `${unidad.marca ?? ''} ${unidad.modelo ?? ''}`.trim() || '—';
    document.querySelector('#capacidad-unidad').textContent = unidad.capacidad ?? '—';
    document.querySelector('#ubicacion-unidad').textContent = coordenadas;
    document.querySelector('#estado-unidad').textContent = unidad.estado ?? '—';

    if (obtenerUsuario()?.role !== 'administrador') return;

    const enlaceEditar = document.querySelector('#enlace-editar');
    enlaceEditar.href = `unidad-formulario.html?id=${encodeURIComponent(unidad.id)}`;
    enlaceEditar.hidden = false;

    const acciones = enlaceEditar.parentElement;
    const botonDesactivar = document.createElement('button');
    botonDesactivar.type = 'button';
    botonDesactivar.className = 'btn btn-secondary btn-pill';
    botonDesactivar.textContent = 'Desactivar unidad';
    botonDesactivar.addEventListener('click', async () => {
        if (!confirm('¿Deseas marcar esta unidad fuera de servicio?')) return;
        botonDesactivar.disabled = true;
        try {
            await desactivarUnidad(unidad.id);
            location.href = 'unidades.html';
        } catch (error) {
            mensaje.textContent = `No se pudo cambiar el estado de la unidad: ${error.message}`;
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
