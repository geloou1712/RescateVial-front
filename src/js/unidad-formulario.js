import './main.js';
import {
    agregarUnidad,
    actualizarUnidad,
    obtenerUnidadPorId,
} from './datos.js';

const formulario = document.querySelector('#formulario-unidad');
const botonGuardar = formulario.querySelector('[type="submit"]');
const parametros = new URLSearchParams(location.search);
const id = parametros.get('id');

function mostrarError(texto) {
    let mensaje = document.querySelector('#mensaje-unidad');

    if (!mensaje) {
        mensaje = document.createElement('p');
        mensaje.id = 'mensaje-unidad';
        mensaje.setAttribute('role', 'alert');
        formulario.prepend(mensaje);
    }

    mensaje.textContent = texto;
}

async function prepararFormulario() {
    if (!id) return;

    const unidad = await obtenerUnidadPorId(id);

    if (!unidad) {
        mostrarError('Unidad no encontrada.');
        botonGuardar.disabled = true;
        return;
    }

    document.querySelector('#titulo-formulario').textContent = 'Editar unidad';

    for (const campo of [
        'codigo_unidad',
        'tipo_unidad',
        'placas',
        'marca',
        'modelo',
        'capacidad',
        'ubicacion_actual',
        'disponibilidad',
        'estado',
    ]) {
        if (formulario.elements[campo]) {
            formulario.elements[campo].value = unidad[campo] ?? '';
        }
    }
}

formulario.addEventListener('submit', async evento => {
    evento.preventDefault();

    const datos = Object.fromEntries(
        new FormData(formulario).entries()
    );

    for (const campo of Object.keys(datos)) {
        datos[campo] = datos[campo].trim();
    }

    datos.capacidad = Number(datos.capacidad);

    if (!Number.isFinite(datos.capacidad) || datos.capacidad < 1) {
        mostrarError('La capacidad debe ser un número mayor que cero.');
        return;
    }

    botonGuardar.disabled = true;

    try {
        if (id) {
            await actualizarUnidad(id, datos);
            location.href = `unidad-detalle.html?id=${encodeURIComponent(id)}`;
        } else {
            await agregarUnidad(datos);
            location.href = 'unidades.html';
        }
    } catch (error) {
        mostrarError(`No se pudo guardar la unidad: ${error.message}`);
        botonGuardar.disabled = false;
    }
});

prepararFormulario().catch(error => {
    mostrarError(`No se pudo cargar la unidad: ${error.message}`);
    botonGuardar.disabled = true;
});