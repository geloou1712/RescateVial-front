const camposTexto = ['nombre', 'codigoUnidad', 'estado', 'placas', 'marca', 'modelo'];
const camposNumericos = ['tipoUnidadId', 'servicioApoyoId', 'capacidad', 'latitud', 'longitud'];

export function prepararDatosUnidad(entradas) {
    const datos = { ...entradas };

    for (const campo of camposTexto) {
        datos[campo] = String(datos[campo] ?? '').trim();
    }

    for (const campo of camposNumericos) {
        const valor = String(datos[campo] ?? '').trim();
        datos[campo] = valor === '' ? null : Number(valor);
        if (datos[campo] !== null && !Number.isFinite(datos[campo])) {
            throw new Error(`El campo ${campo} debe ser numérico.`);
        }
    }

    if ((datos.latitud === null) !== (datos.longitud === null)) {
        throw new Error('Captura latitud y longitud juntas, o deja ambas vacías.');
    }

    return datos;
}
