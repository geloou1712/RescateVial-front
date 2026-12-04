import { api } from './api.js';
import { idDeReporte } from './incidente-formulario-datos.js';

export function actualizarReporte(id, datos) {
    return api.put(`/api/incidentes/${idDeReporte(id)}`, {
        descripcion: datos.descripcion,
        latitud: datos.latitud,
        longitud: datos.longitud,
        tipoIncidenteId: datos.tipoIncidenteId,
    });
}
