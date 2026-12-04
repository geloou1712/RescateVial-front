const camposReporte = ['descripcion', 'latitud', 'longitud', 'tipoIncidenteId'];

export function idDeReporte(valor) {
    if (!/^[1-9]\d*$/.test(String(valor)) || !Number.isSafeInteger(Number(valor))) {
        throw new Error('El identificador del reporte no es válido.');
    }
    return Number(valor);
}

export function puedeEditarReporte(incidente, usuario) {
    return usuario?.role === 'ciudadano' && incidente?.estado === 'PENDIENTE' &&
        Number.isSafeInteger(usuario.id) && usuario.id > 0 &&
        String(incidente.usuarioId) === String(usuario.id);
}

export function leerDatosIncidente(formulario) {
    const datos = Object.fromEntries(camposReporte.map(campo => [
        campo, String(formulario.elements[campo].value ?? '').trim(),
    ]));
    if (camposReporte.some(campo => !datos[campo])) {
        throw new Error('Completa todos los campos.');
    }
    datos.latitud = Number(datos.latitud);
    datos.longitud = Number(datos.longitud);
    if (!Number.isFinite(datos.latitud) || !Number.isFinite(datos.longitud) ||
        Math.abs(datos.latitud) > 90 || Math.abs(datos.longitud) > 180) {
        throw new Error('Revisa las coordenadas y el tipo de incidente.');
    }
    try { datos.tipoIncidenteId = idDeReporte(datos.tipoIncidenteId); }
    catch { throw new Error('Revisa las coordenadas y el tipo de incidente.'); }
    return datos;
}
