import {
    obtenerAsignacionesDelIncidente, obtenerUnidadesDisponibles, crearAsignacion,
} from './asignaciones-api.js';
import { mostrarHistorial, mostrarUnidades, mostrarResultados } from './asignaciones-vista.js';

const activos = new Set(['ASIGNADA', 'EN_ATENCION']);
const conflictosDeUnidad = new Set([
    'La unidad está fuera de servicio', 'La unidad ya tiene una asignación activa',
]);

export function crearPanelAsignaciones({ rol, formatearFecha, actualizarIncidente, alCambiarBloqueo }) {
    const panel = document.querySelector('#panel-asignaciones');
    const lista = document.querySelector('#lista-asignaciones');
    const mensaje = document.querySelector('#mensaje-asignaciones');
    const seleccion = document.querySelector('#seleccion-unidades');
    const aviso = document.querySelector('#aviso-asignacion');
    const formulario = document.querySelector('#formulario-asignaciones');
    const campos = document.querySelector('#campos-asignacion');
    const opciones = document.querySelector('#unidades-disponibles');
    const mensajeUnidades = document.querySelector('#mensaje-unidades');
    const botonEnviar = document.querySelector('#asignar-unidades');
    const botonActualizar = document.querySelector('#actualizar-asignaciones');
    const resumen = document.querySelector('#resultados-asignaciones');
    let incidente = null;
    let idIncidente = '';
    let asignaciones = [];
    let unidades = [];
    let controles = new Map();
    const seleccionadas = new Set();
    const resultados = new Map();
    let cargando = false;
    let enviando = false;
    let bloqueoExterno = false;
    let permisoBloqueado = false;
    let requiereActualizar = false;
    let historialCorrecto = false;
    let unidadesCorrectas = false;
    let version = 0;

    function puedeAsignar() {
        return rol === 'operador' && !permisoBloqueado && !requiereActualizar &&
            ['PENDIENTE', 'EN_ATENCION'].includes(incidente?.estado) &&
            ['BAJA', 'MEDIA', 'ALTA'].includes(incidente?.prioridad) &&
            historialCorrecto && unidadesCorrectas;
    }

    function motivoBloqueo() {
        if (permisoBloqueado) return 'Tu cuenta no tiene permiso para asignar unidades. Revisa tu sesión.';
        if (!incidente) return 'Actualiza el incidente antes de asignar unidades.';
        if (!['PENDIENTE', 'EN_ATENCION'].includes(incidente.estado)) return 'Este incidente está cerrado.';
        if (!['BAJA', 'MEDIA', 'ALTA'].includes(incidente.prioridad)) return 'Asigna una prioridad antes de seleccionar unidades.';
        if (requiereActualizar) return 'Actualiza la información antes de volver a asignar unidades.';
        return '';
    }

    function actualizarControles() {
        const ocupado = cargando || enviando;
        const bloqueado = ocupado || bloqueoExterno || !puedeAsignar();
        seleccion.hidden = rol !== 'operador';
        campos.disabled = bloqueado;
        for (const [id, control] of controles) {
            control.disabled = bloqueado;
            control.checked = seleccionadas.has(id);
        }
        botonEnviar.disabled = bloqueado || seleccionadas.size === 0;
        botonEnviar.textContent = enviando ? 'Asignando unidades...' : 'Asignar unidades seleccionadas';
        botonActualizar.disabled = ocupado || bloqueoExterno;
        formulario.setAttribute('aria-busy', String(ocupado));
        aviso.textContent = rol === 'operador' ? motivoBloqueo() : '';
    }

    function notificarBloqueo() {
        actualizarControles();
        alCambiarBloqueo?.(cargando || enviando);
    }

    function registrarPermiso(error) {
        if (error.status === 401 || error.status === 403) permisoBloqueado = true;
    }

    function cambiarSeleccion(id, casilla) {
        if (cargando || enviando || bloqueoExterno || !puedeAsignar()) {
            casilla.checked = seleccionadas.has(id);
            return;
        }
        if (casilla.checked) seleccionadas.add(id);
        else seleccionadas.delete(id);
        actualizarControles();
    }

    function renderizarUnidades() {
        const ocupadas = new Set(asignaciones.filter(a => activos.has(a.estado)).map(a => String(a.unidadId)));
        unidades = unidades.filter(u => u.estado === 'OPERATIVA' && !ocupadas.has(String(u.id)));
        const idsDisponibles = new Set(unidades.map(u => String(u.id)));
        for (const id of seleccionadas) {
            if (!idsDisponibles.has(id)) seleccionadas.delete(id);
        }
        controles = mostrarUnidades(opciones, unidades, seleccionadas, cambiarSeleccion);
    }

    function recibirHistorial(resultado) {
        historialCorrecto = resultado.status === 'fulfilled';
        asignaciones = historialCorrecto ? resultado.value : [];
        mostrarHistorial(lista, asignaciones, formatearFecha);
        if (historialCorrecto) {
            mensaje.textContent = asignaciones.length ? `Asignaciones registradas: ${asignaciones.length}.` : 'Este incidente todavía no tiene asignaciones.';
        } else {
            registrarPermiso(resultado.reason);
            mensaje.textContent = resultado.reason.message;
        }
    }

    function recibirUnidades(resultado) {
        unidadesCorrectas = resultado.status === 'fulfilled';
        unidades = unidadesCorrectas ? resultado.value : [];
        if (unidadesCorrectas) {
            mensajeUnidades.textContent = unidades.length ? 'Selecciona una o varias unidades.' : 'No hay unidades disponibles.';
        } else {
            registrarPermiso(resultado.reason);
            mensajeUnidades.textContent = resultado.reason.message;
        }
        renderizarUnidades();
        if (unidadesCorrectas && unidades.length === 0) mensajeUnidades.textContent = 'No hay unidades disponibles.';
    }

    async function leerListas(ticket) {
        mensaje.textContent = 'Cargando asignaciones...';
        historialCorrecto = false;
        unidadesCorrectas = false;
        const consultas = [obtenerAsignacionesDelIncidente(idIncidente)];
        if (rol === 'operador') {
            mensajeUnidades.textContent = 'Cargando unidades disponibles...';
            consultas.push(obtenerUnidadesDisponibles());
        }
        const respuestas = await Promise.allSettled(consultas);
        if (ticket !== version) return false;
        recibirHistorial(respuestas[0]);
        if (rol === 'operador') recibirUnidades(respuestas[1]);
        else unidadesCorrectas = true;
        return historialCorrecto && unidadesCorrectas;
    }

    function reconciliarResultados() {
        if (!historialCorrecto) return;
        for (const resultado of resultados.values()) {
            if (resultado.estado !== 'pendiente') continue;
            const encontrada = asignaciones.find(a => String(a.unidadId) === resultado.unidadId && !resultado.previas.has(String(a.id)));
            if (encontrada) {
                resultado.estado = 'encontrada';
                resultado.message = `Asignación #${encontrada.id} encontrada al actualizar el historial.`;
                seleccionadas.delete(resultado.unidadId);
            } else {
                resultado.message = 'No se encontró una asignación nueva al consultar. Revisa el historial antes de reintentar.';
            }
        }
        mostrarResultados(resumen, resultados);
    }

    async function cargar(nuevoIncidente) {
        const nuevoId = String(nuevoIncidente.id);
        if (nuevoId !== idIncidente) {
            seleccionadas.clear();
            resultados.clear();
            permisoBloqueado = false;
        }
        incidente = nuevoIncidente;
        idIncidente = nuevoId;
        panel.hidden = false;
        cargando = true;
        notificarBloqueo();
        const ticket = ++version;
        try {
            const listasCorrectas = await leerListas(ticket);
            if (ticket === version) {
                requiereActualizar = !listasCorrectas;
                reconciliarResultados();
            }
        } finally {
            if (ticket === version) {
                cargando = false;
                notificarBloqueo();
            }
        }
    }

    async function refrescarTodo() {
        const ticket = ++version;
        cargando = true;
        historialCorrecto = false;
        unidadesCorrectas = false;
        notificarBloqueo();
        let detalleCorrecto = false;
        try {
            try {
                const actualizado = await actualizarIncidente();
                if (ticket !== version) return;
                incidente = actualizado;
                detalleCorrecto = String(incidente?.id) === idIncidente;
            } catch (error) {
                incidente = null;
                registrarPermiso(error);
                mensaje.textContent = error.message;
            }
            const listasCorrectas = !permisoBloqueado && await leerListas(ticket);
            if (ticket !== version) return;
            requiereActualizar = !detalleCorrecto || !listasCorrectas;
            reconciliarResultados();
        } finally {
            if (ticket === version) {
                cargando = false;
                notificarBloqueo();
            }
        }
    }

    async function enviarUnidad(unidad) {
        const id = String(unidad.id);
        const resultado = {
            unidadId: id, nombre: unidad.nombre, estado: 'pendiente', message: 'Verificando guardado...',
            previas: new Set(asignaciones.map(a => String(a.id))),
        };
        resultados.set(id, resultado);
        try {
            const creada = await crearAsignacion(idIncidente, id);
            if (!creada?.id || String(creada.unidadId) !== id || String(creada.incidenteId) !== idIncidente) {
                throw new Error('No se pudo confirmar la respuesta del guardado.');
            }
            resultado.estado = 'creada';
            resultado.message = `Asignación #${creada.id} registrada.`;
            seleccionadas.delete(id);
            return true;
        } catch (error) {
            registrarPermiso(error);
            resultado.estado = error.status ? 'error' : 'pendiente';
            resultado.message = error.message;
            if (!error.status) requiereActualizar = true;
            return error.status === 409 && conflictosDeUnidad.has(error.message);
        }
    }

    function marcarNoEnviadas(pendientes) {
        for (const unidad of pendientes) {
            resultados.set(String(unidad.id), {
                unidadId: String(unidad.id), nombre: unidad.nombre, estado: 'no-enviada',
                message: 'No enviada: se detuvo el proceso. Puedes seleccionarla en un nuevo intento.',
            });
        }
    }

    async function enviarSeleccion(evento) {
        evento.preventDefault();
        if (cargando || enviando || bloqueoExterno || !puedeAsignar()) return;
        const elegidas = unidades.filter(u => seleccionadas.has(String(u.id)));
        if (elegidas.length === 0) {
            aviso.textContent = 'Selecciona al menos una unidad disponible.';
            return;
        }
        enviando = true;
        notificarBloqueo();
        try {
            for (const [indice, unidad] of elegidas.entries()) {
                const continuar = await enviarUnidad(unidad);
                mostrarResultados(resumen, resultados);
                if (!continuar) {
                    marcarNoEnviadas(elegidas.slice(indice + 1));
                    break;
                }
            }
            if (!permisoBloqueado) await refrescarTodo();
            mostrarResultados(resumen, resultados);
        } catch (error) {
            requiereActualizar = true;
            aviso.textContent = error.message;
        } finally {
            enviando = false;
            notificarBloqueo();
        }
    }

    formulario.addEventListener('submit', enviarSeleccion);
    botonActualizar.addEventListener('click', async () => {
        if (cargando || enviando || bloqueoExterno) return;
        try { await refrescarTodo(); }
        catch (error) { mensaje.textContent = error.message; }
    });
    seleccion.hidden = rol !== 'operador';
    actualizarControles();

    return {
        cargar,
        bloquear(activo) {
            bloqueoExterno = activo;
            actualizarControles();
        },
        ocultar() {
            version++;
            incidente = null;
            cargando = false;
            panel.hidden = true;
            notificarBloqueo();
        },
    };
}
