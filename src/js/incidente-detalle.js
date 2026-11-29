import './main.js';
import { obtenerIncidentePorId } from './datos.js';
import { api } from './api.js';

const detalle = document.querySelector('#detalle-incidente');
const id = new URLSearchParams(window.location.search).get('id');

function formatearFecha(valor) {
    if (!valor) return 'No registrada';
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) return 'Fecha no disponible';
    return new Intl.DateTimeFormat('es-MX', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'America/Mexico_City',
    }).format(fecha);
}

async function mostrarDetalle() {
    if (!id || !/^[1-9]\d*$/.test(id)) {
        detalle.textContent = 'El identificador del reporte no es válido.';
        return;
    }

    detalle.textContent = 'Cargando reporte...';
    const incidente = await obtenerIncidentePorId(id);
    if (!incidente) {
        detalle.textContent = 'Incidente no encontrado.';
        return;
    }

    let nombreTipo = 'Tipo no disponible';
    let avisoTipo = '';
    try {
        const tipos = await api.get('/api/tipos-incidente');
        const tipo = tipos.find(tipo => String(tipo.id) === String(incidente.tipoIncidenteId));
        nombreTipo = tipo?.nombre ?? 'Tipo no disponible en el catálogo activo';
    } catch {
        avisoTipo = 'No se pudo consultar el nombre del tipo de incidente.';
    }

    const campos = [
        ['Folio', incidente.id],
        ['Descripción', incidente.descripcion],
        ['Tipo de incidente', nombreTipo],
        ['Fecha del reporte (Ciudad de México)', formatearFecha(incidente.fechaHoraReporte)],
        ['Latitud', incidente.latitud],
        ['Longitud', incidente.longitud],
        ['Prioridad', incidente.prioridad ?? 'Sin prioridad'],
        ['Estado', incidente.estado],
    ];
    const tarjeta = document.createElement('div');
    tarjeta.className = 'detalle';
    for (const [etiqueta, valor] of campos) {
        const linea = document.createElement('p');
        linea.textContent = `${etiqueta}: ${valor ?? 'No registrado'}`;
        tarjeta.appendChild(linea);
    }
    if (avisoTipo) {
        const aviso = document.createElement('p');
        aviso.setAttribute('role', 'status');
        aviso.textContent = avisoTipo;
        tarjeta.appendChild(aviso);
    }
    detalle.replaceChildren(tarjeta);
}

mostrarDetalle().catch(error => {
    detalle.textContent = error.message;
});
