import { api } from './api.js';

function idNumerico(valor) {
    const numero = Number(valor);
    if (!/^[1-9]\d*$/.test(String(valor)) || !Number.isSafeInteger(numero)) {
        throw new Error('El identificador seleccionado no es válido.');
    }
    return numero;
}

async function consultarLista(ruta) {
    const datos = await api.get(ruta);
    if (!Array.isArray(datos)) throw new Error('No se pudo interpretar la lista recibida.');
    return datos;
}

export async function obtenerAsignacionesDelIncidente(incidenteId) {
    const datos = await consultarLista(`/api/asignaciones?incidenteId=${encodeURIComponent(incidenteId)}`);
    if (datos.some(asignacion => String(asignacion?.incidenteId) !== String(incidenteId))) {
        throw new Error('No se pudo verificar el historial de este incidente.');
    }
    return datos;
}

export function obtenerUnidadesDisponibles() {
    return consultarLista('/api/unidades/disponibles');
}

export function crearAsignacion(incidenteId, unidadId) {
    return api.post('/api/asignaciones', {
        incidenteId: idNumerico(incidenteId),
        unidadId: idNumerico(unidadId),
    });
}

export function actualizarEstadoAsignacion(asignacionId, estado, motivoCancelacion = null) {
    if (!['EN_ATENCION', 'FINALIZADA', 'CANCELADA'].includes(estado)) {
        throw new Error('Selecciona un estado válido.');
    }
    const datos = { estado };
    if (estado === 'CANCELADA') {
        const motivo = typeof motivoCancelacion === 'string' ? motivoCancelacion.trim() : '';
        if (!motivo) throw new Error('El motivo de cancelación es obligatorio.');
        datos.motivoCancelacion = motivo;
    } else if (motivoCancelacion !== null) {
        throw new Error('El motivo solo se permite al cancelar.');
    }
    return api.put(`/api/asignaciones/${idNumerico(asignacionId)}/estado`, datos);
}
