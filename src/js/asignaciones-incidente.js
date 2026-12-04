import {
    obtenerAsignacionesDelIncidente, obtenerUnidadesDisponibles, crearAsignacion, actualizarEstadoAsignacion,
} from './asignaciones-api.js';
import { mostrarHistorial, mostrarUnidades, mostrarResultados } from './asignaciones-vista.js';
import { crearAccionesEstado, permiteEstado } from './asignaciones-estados.js';

const activos = new Set(['ASIGNADA', 'EN_ATENCION']);
const conflictosDeUnidad = new Set([
    'La unidad está fuera de servicio', 'La unidad ya tiene una asignación activa',
]);

export function crearPanelAsignaciones({ rol, formatearFecha, actualizarIncidente, alCambiarBloqueo }) {
    const panel = document.querySelector('#panel-asignaciones');
    const lista = document.querySelector('#lista-asignaciones');
    const mensaje = document.querySelector('#mensaje-asignaciones');
    const mensajeEstado = document.querySelector('#mensaje-estado-asignacion');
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
    let accionesEstado = [];
    const borradores = new Map();
    let cambioPendiente = null;
    let cambiandoEstado = false;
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

    function puedeCambiarEstados() {
        return rol === 'operador' && !permisoBloqueado && !requiereActualizar &&
            historialCorrecto && ['PENDIENTE', 'EN_ATENCION'].includes(incidente?.estado);
    }

    function renderizarHistorial() {
        accionesEstado = mostrarHistorial(lista, asignaciones, formatearFecha, asignacion => {
            if (rol !== 'operador' || !activos.has(asignacion.estado)) return null;
            return crearAccionesEstado(asignacion, {
                alSolicitar: cambiarEstado,
                borrador: borradores.get(String(asignacion.id)) ?? '',
                alCambiarMotivo: valor => borradores.set(String(asignacion.id), valor),
            });
        });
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
        const ocupado = cargando || enviando || cambiandoEstado;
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
        panel.setAttribute('aria-busy', String(ocupado));
        for (const accion of accionesEstado) accion.bloquear(ocupado || bloqueoExterno || !puedeCambiarEstados());
        aviso.textContent = rol === 'operador' ? motivoBloqueo() : '';
    }

    function notificarBloqueo() {
        actualizarControles();
        alCambiarBloqueo?.(cargando || enviando || cambiandoEstado);
    }

    function registrarPermiso(error) {
        if (error.status === 401 || error.status === 403) permisoBloqueado = true;
    }

    function cambiarSeleccion(id, casilla) {
        if (cargando || enviando || cambiandoEstado || bloqueoExterno || !puedeAsignar()) {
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
        renderizarHistorial();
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

    function reconciliarCambioEstado() {
        if (!cambioPendiente || !historialCorrecto) return;
        const actual = asignaciones.find(a => String(a.id) === cambioPendiente.id);
        if (actual) {
            mensajeEstado.textContent = `No se recibió una confirmación del cambio. Al consultar, la asignación #${actual.id} está ${actual.estado}. Revisa el historial antes de continuar.`;
            if (actual.estado === 'CANCELADA') {
                mensajeEstado.textContent += ` Motivo registrado: ${actual.motivoCancelacion ?? 'No registrado'}.`;
            }
        } else {
            mensajeEstado.textContent = 'No se pudo encontrar la asignación al consultar. Revisa el historial antes de continuar.';
        }
        cambioPendiente = null;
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
            borradores.clear();
            cambioPendiente = null;
            mensajeEstado.textContent = '';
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
                reconciliarCambioEstado();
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
            reconciliarCambioEstado();
            return !requiereActualizar;
        } finally {
            if (ticket === version) {
                cargando = false;
                notificarBloqueo();
            }
        }
    }

    function operacionEnCurso() {
        return cargando || enviando || cambiandoEstado || bloqueoExterno;
    }

    function solicitudEstadoValida(actual, asignacion, destino, motivo) {
        if (!actual || actual.estado !== asignacion.estado || !permiteEstado(actual.estado, destino)) {
            mensajeEstado.textContent = 'La asignación cambió. Actualiza el historial antes de continuar.';
            return false;
        }
        if (destino === 'CANCELADA' && (typeof motivo !== 'string' || !motivo.trim())) {
            mensajeEstado.textContent = 'El motivo de cancelación es obligatorio.';
            return false;
        }
        return true;
    }

    function cambioConfirmado(actualizada, actual, destino) {
        return String(actualizada?.id) === String(actual.id) &&
            String(actualizada.incidenteId) === idIncidente &&
            String(actualizada.unidadId) === String(actual.unidadId) && actualizada.estado === destino;
    }

    function registrarFalloDeEstado(error, actual) {
        registrarPermiso(error);
        mensajeEstado.textContent = error.message;
        if (!error.status) {
            requiereActualizar = true;
            cambioPendiente = { id: String(actual.id) };
            mensajeEstado.textContent = 'No se pudo confirmar el cambio. Consultando el estado actual antes de permitir otro intento...';
        }
        return !permisoBloqueado && (!error.status || [404, 409, 503].includes(error.status));
    }

    async function refrescarDespuesDelCambio() {
        try {
            const correcto = await refrescarTodo();
            if (!correcto) mensajeEstado.textContent += ' Actualiza la información antes de continuar.';
        } catch (error) {
            requiereActualizar = true;
            mensajeEstado.textContent += ` No se pudo actualizar la información: ${error.message}`;
        }
    }

    async function cambiarEstado(asignacion, destino, motivo = null) {
        if (operacionEnCurso() || !puedeCambiarEstados()) return;
        const actual = asignaciones.find(a => String(a.id) === String(asignacion.id));
        if (!solicitudEstadoValida(actual, asignacion, destino, motivo)) return;
        cambiandoEstado = true;
        mensajeEstado.textContent = `Actualizando la asignación #${actual.id}...`;
        notificarBloqueo();
        let refrescar = false;
        try {
            const actualizada = await actualizarEstadoAsignacion(actual.id, destino, motivo);
            if (!cambioConfirmado(actualizada, actual, destino)) {
                throw new Error('No se pudo confirmar la respuesta del cambio de estado.');
            }
            asignaciones = asignaciones.map(a => String(a.id) === String(actual.id) ? actualizada : a);
            borradores.delete(String(actual.id));
            mensajeEstado.textContent = `Asignación #${actual.id} actualizada a ${destino}.`;
            renderizarHistorial();
            notificarBloqueo();
            refrescar = true;
        } catch (error) {
            refrescar = registrarFalloDeEstado(error, actual);
        }
        try {
            if (refrescar) await refrescarDespuesDelCambio();
        } finally {
            cambiandoEstado = false;
            notificarBloqueo();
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
        if (cargando || enviando || cambiandoEstado || bloqueoExterno || !puedeAsignar()) return;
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
        if (cargando || enviando || cambiandoEstado || bloqueoExterno) return;
        try { await refrescarTodo(); }
        catch (error) { mensaje.textContent = error.message; }
    });
    seleccion.hidden = rol !== 'operador';
    actualizarControles();

    return {
        cargar,
        refrescar: refrescarTodo,
        estadoCierre() {
            return {
                correcto: historialCorrecto && !permisoBloqueado && !requiereActualizar &&
                    asignaciones.every(a => ['ASIGNADA', 'EN_ATENCION', 'FINALIZADA', 'CANCELADA'].includes(a.estado)),
                asignaciones: asignaciones.map(a => ({ id: a.id, estado: a.estado })),
            };
        },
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
