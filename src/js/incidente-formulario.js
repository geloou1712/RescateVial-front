import './main.js';
import { agregarIncidente, obtenerIncidentePorId } from './datos.js';
import { api } from './api.js';
import { obtenerUsuario } from './sesion.js';
import { actualizarReporte } from './edicion-incidente-api.js';
import { leerDatosIncidente, idDeReporte, puedeEditarReporte } from './incidente-formulario-datos.js';

const formulario = document.querySelector('#formulario-incidente');
const mensaje = document.querySelector('#mensaje');
const avisoEdicion = document.querySelector('#aviso-edicion-reporte');
const revisar = document.querySelector('#revisar-datos-reporte');
const boton = formulario.querySelector('button[type="submit"]');
const volver = document.querySelector('#volver-formulario-incidente');
const cancelar = document.querySelector('#cancelar-formulario-incidente');
const idSolicitado = new URLSearchParams(window.location.search).get('id');
const esEdicion = idSolicitado !== null;
const campos = ['descripcion', 'latitud', 'longitud', 'tipoIncidenteId'];
const selectTipo = formulario.elements.tipoIncidenteId;
const usuario = obtenerUsuario();
let id = null;
let cargando = false;
let guardando = false;
let listo = false;
let sinPermiso = false;
let requiereRevision = false;
let idsDeTipos = new Set();

function controles() {
    const ocupado = cargando || guardando;
    const bloqueado = ocupado || !listo || sinPermiso || requiereRevision;
    for (const campo of campos) formulario.elements[campo].disabled = bloqueado;
    boton.disabled = bloqueado;
    const textoEnCurso = esEdicion ? 'Guardando cambios...' : 'Registrando...';
    const textoAccion = esEdicion ? 'Guardar cambios' : 'Registrar reporte';
    boton.textContent = guardando ? textoEnCurso : textoAccion;
    revisar.disabled = ocupado || sinPermiso;
    formulario.setAttribute('aria-busy', String(ocupado));
}

function opcion(texto, valor) {
    const elemento = document.createElement('option');
    elemento.textContent = texto;
    elemento.value = String(valor);
    return elemento;
}

async function cargarTipos() {
    const tipos = await api.get('/api/tipos-incidente');
    if (!Array.isArray(tipos)) throw new Error('No se pudo interpretar el catálogo de incidentes.');
    if (!tipos.length) throw new Error('No hay tipos de incidente disponibles.');
    const opciones = tipos.map(tipo => {
        const tipoId = idDeReporte(tipo.id);
        if (typeof tipo.nombre !== 'string' || !tipo.nombre.trim()) {
            throw new Error('No se pudo interpretar el catálogo de incidentes.');
        }
        return opcion(tipo.nombre, tipoId);
    });
    idsDeTipos = new Set(tipos.map(tipo => String(tipo.id)));
    selectTipo.replaceChildren(opcion('Selecciona un tipo de incidente', ''), ...opciones);
}

function comprobarEdicion(incidente) {
    if (!incidente || String(incidente.id) !== String(id) ||
            typeof incidente.descripcion !== 'string' || !Number.isFinite(incidente.latitud) ||
            !Number.isFinite(incidente.longitud) || !Number.isSafeInteger(incidente.tipoIncidenteId)) {
        throw new Error('No se pudo verificar el reporte solicitado.');
    }
    if (!puedeEditarReporte(incidente, usuario)) {
        formulario.hidden = true;
        revisar.hidden = true;
        throw new Error('Solo puedes editar tus reportes mientras estén PENDIENTE.');
    }
}

function llenarFormulario(incidente) {
    for (const campo of campos) formulario.elements[campo].value = String(incidente[campo] ?? '');
    const tipoVigente = idsDeTipos.has(String(incidente.tipoIncidenteId));
    if (!tipoVigente) selectTipo.value = '';
    return tipoVigente;
}

async function cargarParaEditar(recuperacion = false) {
    cargando = true;
    listo = false;
    controles();
    mensaje.textContent = 'Cargando reporte y tipos de incidente...';
    try {
        const incidente = await obtenerIncidentePorId(id);
        comprobarEdicion(incidente);
        await cargarTipos();
        const tipoVigente = llenarFormulario(incidente);
        requiereRevision = false;
        listo = true;
        revisar.hidden = true;
        mensaje.textContent = recuperacion ? 'Se cargaron los datos guardados. Revísalos antes de enviar nuevos cambios.' : '';
        if (!tipoVigente) mensaje.textContent = 'El tipo anterior ya no está disponible. Selecciona un tipo activo antes de guardar.';
    } catch (error) {
        registrarPermiso(error);
        mensaje.textContent = error.message;
        if (!sinPermiso && !formulario.hidden) revisar.hidden = false;
    } finally {
        cargando = false;
        controles();
    }
}

function registrarPermiso(error) {
    if (error.status === 401 || error.status === 403) sinPermiso = true;
}

function respuestaEdicionConfirmada(actualizado, datos) {
    return actualizado && String(actualizado.id) === String(id) &&
        actualizado.estado === 'PENDIENTE' && String(actualizado.usuarioId) === String(usuario.id) &&
        actualizado.descripcion === datos.descripcion &&
        Number.isFinite(actualizado.latitud) && Number.isFinite(actualizado.longitud) &&
        Math.abs(Number(actualizado.latitud) - datos.latitud) <= 0.00000051 &&
        Math.abs(Number(actualizado.longitud) - datos.longitud) <= 0.00000051 &&
        String(actualizado.tipoIncidenteId) === String(datos.tipoIncidenteId) &&
        typeof actualizado.fechaHoraReporte === 'string' && Object.hasOwn(actualizado, 'prioridad') &&
        Object.hasOwn(actualizado, 'motivoCancelacion');
}

async function consultarTrasFallo(ambiguo) {
    try {
        const actual = await obtenerIncidentePorId(id);
        comprobarEdicion(actual);
        const advertencia = ambiguo ? 'No se recibió una confirmación del guardado. ' : '';
        mensaje.textContent += ` ${advertencia}Al consultar, el reporte sigue PENDIENTE. Pulsa Revisar datos guardados antes de volver a enviar.`;
    } catch (error) {
        registrarPermiso(error);
        mensaje.textContent += ` No se pudo habilitar la edición: ${error.message}`;
    }
}

async function errorDeGuardado(error) {
    mensaje.textContent = error.message;
    registrarPermiso(error);
    if (sinPermiso || !esEdicion) return;
    if (error.status === 404) {
        listo = false;
        formulario.hidden = true;
        return;
    }
    revisar.hidden = false;
    if (!error.status || [409, 503].includes(error.status)) {
        requiereRevision = true;
        listo = false;
        await consultarTrasFallo(!error.status);
    }
}

formulario.addEventListener('invalid', evento => {
    const etiqueta = formulario.querySelector(`label[for="${evento.target.id}"]`);
    mensaje.textContent = `Revisa el campo ${etiqueta ? etiqueta.textContent : 'indicado'}: ${evento.target.validationMessage}`;
}, true);

formulario.addEventListener('submit', async evento => {
    evento.preventDefault();
    if (boton.disabled || cargando || guardando || !listo || sinPermiso || requiereRevision) return;
    let datos;
    try {
        datos = leerDatosIncidente(formulario);
        if (!idsDeTipos.has(String(datos.tipoIncidenteId))) throw new Error('Selecciona un tipo de incidente disponible.');
    } catch (error) {
        mensaje.textContent = error.message;
        return;
    }
    guardando = true;
    controles();
    mensaje.textContent = esEdicion ? 'Guardando cambios del reporte...' : 'Registrando tu reporte...';
    try {
        if (esEdicion) {
            const actualizado = await actualizarReporte(id, datos);
            if (!respuestaEdicionConfirmada(actualizado, datos)) throw new Error('No se pudo verificar la respuesta del guardado.');
            listo = false;
            window.location.href = `incidente-detalle.html?${new URLSearchParams({ id: String(id), resultado: 'actualizado' })}`;
        } else {
            await agregarIncidente(datos);
            listo = false;
            window.location.href = 'incidentes.html?resultado=guardado';
        }
    } catch (error) {
        await errorDeGuardado(error);
    } finally {
        guardando = false;
        controles();
    }
});

revisar.addEventListener('click', async () => {
    if (cargando || guardando || sinPermiso || !esEdicion || !id) return;
    await cargarParaEditar(true);
});

async function iniciar() {
    revisar.hidden = true;
    avisoEdicion.hidden = !esEdicion;
    controles();
    if (esEdicion) {
        id = idDeReporte(idSolicitado);
        document.title = 'RescateVial | Editar mi reporte';
        document.querySelector('#titulo-formulario').textContent = 'Editar mi reporte';
        document.querySelector('#descripcion-formulario').textContent = 'Corrige los datos mientras tu reporte siga pendiente de atención.';
        const detalle = `incidente-detalle.html?${new URLSearchParams({ id: String(id) })}`;
        volver.href = detalle;
        volver.textContent = 'Volver al detalle';
        cancelar.href = detalle;
        await cargarParaEditar();
        return;
    }
    cargando = true;
    controles();
    mensaje.textContent = 'Cargando tipos de incidente...';
    try {
        await cargarTipos();
        listo = true;
        mensaje.textContent = '';
    } finally {
        cargando = false;
        controles();
    }
}

iniciar().catch(error => {
    listo = false;
    formulario.hidden = esEdicion;
    mensaje.textContent = error.message;
    controles();
});
