import { api } from './api.js';

export function cerrarIncidente(id, estado, motivoCancelacion = null) {
    if (!/^[1-9]\d*$/.test(String(id)) || !Number.isSafeInteger(Number(id))) {
        throw new Error('El identificador del incidente no es válido.');
    }
    if (!['FINALIZADO', 'CANCELADO'].includes(estado)) {
        throw new Error('El estado debe ser FINALIZADO o CANCELADO.');
    }
    const datos = { estado };
    if (estado === 'CANCELADO') {
        const motivo = typeof motivoCancelacion === 'string' ? motivoCancelacion.trim() : '';
        if (!motivo) throw new Error('El motivo de cancelación es obligatorio.');
        datos.motivoCancelacion = motivo;
    } else if (motivoCancelacion !== null) {
        throw new Error('El motivo de cancelación solo se permite al cancelar.');
    }
    return api.put(`/api/incidentes/${id}/estado`, datos);
}
