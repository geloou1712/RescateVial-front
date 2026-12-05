import './main.js';
import { obtenerUnidades, obtenerServiciosApoyo, obtenerTiposUnidad } from './datos.js';
import { obtenerUsuario } from './sesion.js';

const cuerpoTabla = document.querySelector('#lista-unidades');
const mensajeVacio = document.querySelector('#mensaje-vacio');
const enlaceAgregar = document.querySelector('a[href="unidad-formulario.html"]');

async function mostrarUnidades() {
    if (obtenerUsuario()?.role !== 'administrador' && enlaceAgregar) {
        enlaceAgregar.remove();
    }

    const [unidades, tipos, servicios] = await Promise.all([
        obtenerUnidades(), obtenerTiposUnidad(), obtenerServiciosApoyo(),
    ]);
    const nombresTipos = new Map(tipos.map(tipo => [String(tipo.id), tipo.nombre]));
    const nombresServicios = new Map(servicios.map(servicio => [String(servicio.id), servicio.nombre]));

    if (!Array.isArray(unidades) || unidades.length === 0) {
        mensajeVacio.textContent = 'No hay unidades registradas.';
        mensajeVacio.hidden = false;
        return;
    }

    mensajeVacio.hidden = true;
    cuerpoTabla.replaceChildren();

    for (const unidad of unidades) {
        const fila = document.createElement('tr');
        const ubicacion = unidad.latitud == null || unidad.longitud == null
            ? 'Sin coordenadas'
            : `${unidad.latitud}, ${unidad.longitud}`;

        for (const valor of [
            unidad.codigoUnidad,
            unidad.nombre,
            nombresTipos.get(String(unidad.tipoUnidadId)) ?? `Tipo ${unidad.tipoUnidadId}`,
            nombresServicios.get(String(unidad.servicioApoyoId)) ?? `Servicio ${unidad.servicioApoyoId}`,
            ubicacion,
            unidad.estado,
        ]) {
            const celda = document.createElement('td');
            celda.textContent = valor ?? '—';
            fila.appendChild(celda);
        }

        const celdaDetalle = document.createElement('td');
        const enlaceDetalle = document.createElement('a');
        enlaceDetalle.href = `unidad-detalle.html?id=${encodeURIComponent(unidad.id)}`;
        enlaceDetalle.textContent = 'Ver detalle';
        celdaDetalle.appendChild(enlaceDetalle);
        fila.appendChild(celdaDetalle);
        cuerpoTabla.appendChild(fila);
    }
}

mostrarUnidades().catch(error => {
    mensajeVacio.textContent = `No se pudieron cargar las unidades: ${error.message}`;
    mensajeVacio.hidden = false;
});
