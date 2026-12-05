import './main.js';
import {
    agregarUnidad,
    actualizarUnidad,
    obtenerUnidadPorId,
    obtenerServiciosApoyo,
    obtenerTiposUnidad,
} from './datos.js';
import { obtenerUsuario } from './sesion.js';
import { prepararDatosUnidad } from './unidad-formulario-datos.js';

const formulario = document.querySelector('#formulario-unidad');
const botonGuardar = formulario.querySelector('[type="submit"]');
const parametros = new URLSearchParams(location.search);
const id = parametros.get('id');
const campos = [
    'nombre', 'codigoUnidad', 'tipoUnidadId', 'servicioApoyoId', 'estado',
    'capacidad', 'placas', 'marca', 'modelo', 'latitud', 'longitud',
];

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

function agregarOpciones(selector, registros, textoVacio) {
    const control = formulario.elements.namedItem(selector);
    control.replaceChildren(new Option(textoVacio, ''));

    for (const registro of registros) {
        const opcion = new Option(registro.nombre, String(registro.id));
        control.appendChild(opcion);
    }
}

async function cargarCatalogos() {
    const [tipos, servicios] = await Promise.all([
        obtenerTiposUnidad(),
        obtenerServiciosApoyo(),
    ]);
    agregarOpciones('tipoUnidadId', tipos, 'Selecciona un tipo');
    agregarOpciones(
        'servicioApoyoId',
        servicios.filter(servicio => servicio.activo !== false),
        'Selecciona un servicio activo'
    );

    if (tipos.length === 0 || servicios.every(servicio => servicio.activo === false)) {
        throw new Error('No hay tipos o servicios activos para registrar la unidad.');
    }
}

async function prepararFormulario() {
    const usuarioEsAdmin = obtenerUsuario()?.role === 'administrador';

    if (!usuarioEsAdmin) {
        mostrarError('Puedes consultar esta página, pero solo un administrador puede guardar cambios.');
        formulario.querySelectorAll('input, select, button[type="submit"]').forEach(control => {
            control.disabled = true;
        });
        return;
    }

    await cargarCatalogos();

    if (!id) return;

    const unidad = await obtenerUnidadPorId(id);

    if (!unidad) {
        mostrarError('Unidad no encontrada.');
        botonGuardar.disabled = true;
        return;
    }

    document.querySelector('#titulo-formulario').textContent = 'Editar unidad';
    for (const campo of campos) {
        const control = formulario.elements.namedItem(campo);
        if (control) control.value = unidad[campo] ?? '';
    }
}

formulario.addEventListener('submit', async evento => {
    evento.preventDefault();
    mostrarError('');

    let datos;
    try {
        datos = prepararDatosUnidad(Object.fromEntries(
            campos.map(campo => [campo, formulario.elements.namedItem(campo).value])
        ));
    } catch (error) {
        mostrarError(error.message);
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
    mostrarError(`No se pudo preparar el formulario: ${error.message}`);
    botonGuardar.disabled = true;
});
