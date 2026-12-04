import { api } from './api.js';
export async function obtenerUsuarios() {
    return api.get('/api/usuarios');
}

export async function obtenerUsuarioPorId(id) {
    return api.get(`/api/usuarios/${encodeURIComponent(id)}`);
}

export async function agregarUsuario(datos) {
    return api.post('/api/usuarios', datos);
}

export async function actualizarUsuario(id, datos) {
    return api.put(`/api/usuarios/${encodeURIComponent(id)}`, datos);
}

export async function desactivarUsuario(id) {
    return api.delete(`/api/usuarios/${encodeURIComponent(id)}`);
}

export async function obtenerUnidades() {
    return api.get('/api/unidades');
}

export async function obtenerUnidadPorId(id) {
    return api.get(`/api/unidades/${encodeURIComponent(id)}`);
}

export async function agregarUnidad(datos) {
    return api.post('/api/unidades', datos);
}

export async function actualizarUnidad(id, datos) {
    return api.put(`/api/unidades/${encodeURIComponent(id)}`, datos);
}

export async function desactivarUnidad(id) {
    return api.delete(`/api/unidades/${encodeURIComponent(id)}`);
}

export async function obtenerIncidentes() {
    return api.get('/api/incidentes');
}
export async function obtenerIncidentesPendientes() {
    return api.get('/api/incidentes/pendientes');
}
export async function obtenerIncidentesEnAtencion() {
    const incidentes = await obtenerIncidentes();

    return incidentes.filter(
        incidente => incidente.estado === 'EN_ATENCION'
    );
}

export async function obtenerIncidentesCerrados() {
    const incidentes = await obtenerIncidentes();

    return incidentes.filter(
        incidente =>
            incidente.estado === 'FINALIZADO' ||
            incidente.estado === 'CANCELADO'
    );
}

export async function obtenerIncidentePorId(id) {
    return api.get(`/api/incidentes/${encodeURIComponent(id)}`);
}
export async function agregarIncidente(datos) {
    return api.post('/api/incidentes', datos);
}
