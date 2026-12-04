import { cerrarIncidente } from './cierre-incidente-api.js';

const abiertos = new Set(['PENDIENTE', 'EN_ATENCION']);
const activos = new Set(['ASIGNADA', 'EN_ATENCION']);

export function crearPanelCierre({ rol, obtenerContexto, aplicarIncidente, refrescar, alCambiarBloqueo }) {
    const panel = document.querySelector('#panel-cierre-incidente');
    const aviso = document.querySelector('#aviso-cierre-incidente');
    const mensaje = document.querySelector('#mensaje-cierre-incidente');
    const finalizar = document.querySelector('#solicitar-finalizacion');
    const cancelar = document.querySelector('#solicitar-cancelacion');
    const formulario = document.querySelector('#formulario-cierre-incidente');
    const pregunta = document.querySelector('#pregunta-cierre-incidente');
    const grupoMotivo = document.querySelector('#grupo-motivo-incidente');
    const motivo = document.querySelector('#motivo-cancelacion-incidente');
    const confirmar = document.querySelector('#confirmar-cierre-incidente');
    const volver = document.querySelector('#volver-cierre-incidente');
    const historial = document.querySelector('#historial-cierre-incidente');
    let destino = null;
    let guardando = false;
    let sinPermiso = false;
    let bloqueoLectura = false;

    function condicion(estado) {
        const { incidente, ocupado, historial: datos } = obtenerContexto();
        if (rol !== 'operador' || sinPermiso || guardando || ocupado || bloqueoLectura) return false;
        if (!abiertos.has(incidente?.estado) || !datos.correcto) return false;
        if (datos.asignaciones.some(a => activos.has(a.estado))) return false;
        return estado === 'CANCELADO' ||
            (estado === 'FINALIZADO' && datos.asignaciones.some(a => a.estado === 'FINALIZADA'));
    }

    function explicarBloqueo() {
        const { incidente, historial: datos } = obtenerContexto();
        if (sinPermiso) return 'Tu cuenta no tiene permiso para cerrar incidentes. Revisa tu sesión.';
        if (!incidente || !datos.correcto || bloqueoLectura) return 'Actualiza la información de las asignaciones antes de cerrar el incidente.';
        if (!abiertos.has(incidente.estado)) return 'Este incidente está cerrado. Se conserva su historial y no puede reabrirse.';
        if (datos.asignaciones.some(a => activos.has(a.estado))) return 'Termina o cancela las asignaciones activas antes de cerrar el incidente.';
        if (!datos.asignaciones.some(a => a.estado === 'FINALIZADA')) return 'Para finalizar debe existir al menos una atención finalizada. También puedes cancelar el incidente indicando el motivo.';
        return 'El cierre es definitivo. Revisa el reporte y confirma la acción.';
    }

    function ocultarConfirmacion() {
        destino = null;
        formulario.hidden = true;
        motivo.required = false;
    }

    function actualizar(lecturaCompleta = false) {
        const contexto = obtenerContexto();
        if (lecturaCompleta && !guardando && contexto.incidente && contexto.historial.correcto) bloqueoLectura = false;
        panel.hidden = rol !== 'operador';
        historial.hidden = !['FINALIZADO', 'CANCELADO'].includes(contexto.incidente?.estado);
        finalizar.disabled = !condicion('FINALIZADO');
        cancelar.disabled = !condicion('CANCELADO');
        aviso.textContent = explicarBloqueo();
        const bloqueado = guardando || contexto.ocupado || sinPermiso || bloqueoLectura;
        motivo.disabled = bloqueado;
        volver.disabled = bloqueado;
        confirmar.disabled = bloqueado || !condicion(destino);
        confirmar.textContent = guardando ? 'Guardando cierre...' :
            destino === 'CANCELADO' ? 'Confirmar cancelación del incidente' : 'Confirmar finalización del incidente';
        panel.setAttribute('aria-busy', String(guardando));
        formulario.setAttribute('aria-busy', String(guardando));
        if (!guardando && !contexto.ocupado && destino && !condicion(destino)) ocultarConfirmacion();
    }

    function solicitar(estado) {
        if (!condicion(estado)) return;
        destino = estado;
        pregunta.textContent = estado === 'FINALIZADO'
            ? '¿Confirmas finalizar este incidente? Su historial se conservará y no podrás reabrirlo.'
            : '¿Confirmas cancelar este incidente? Escribe el motivo. Su historial se conservará y no podrás reabrirlo.';
        grupoMotivo.hidden = estado !== 'CANCELADO';
        motivo.required = estado === 'CANCELADO';
        formulario.hidden = false;
        mensaje.textContent = '';
        actualizar();
    }

    function respuestaConfirmada(datos, id, estado, textoMotivo) {
        const campos = ['id', 'descripcion', 'latitud', 'longitud', 'prioridad', 'estado',
            'usuarioId', 'tipoIncidenteId', 'fechaHoraReporte', 'motivoCancelacion'];
        return datos && campos.every(campo => Object.hasOwn(datos, campo)) &&
            String(datos.id) === String(id) && datos.estado === estado &&
            datos.motivoCancelacion === (estado === 'CANCELADO' ? textoMotivo.trim() : null);
    }

    async function consultarDeNuevo(ambiguo) {
        try {
            const correcto = await refrescar();
            bloqueoLectura = !correcto;
            if (!correcto) {
                mensaje.textContent += ' No se pudo actualizar toda la información. Pulsa Actualizar en las asignaciones antes de continuar.';
                return;
            }
            if (ambiguo) {
                const actual = obtenerContexto().incidente;
                mensaje.textContent = `No se recibió una confirmación del cierre. Al consultar, el incidente está ${actual.estado}. Revisa el detalle antes de continuar.`;
            }
        } catch (error) {
            bloqueoLectura = true;
            mensaje.textContent += ` No se pudo actualizar la información: ${error.message}`;
        }
    }

    async function guardarCierre(id, estado, textoMotivo) {
        const cerrado = await cerrarIncidente(id, estado, textoMotivo);
        if (!respuestaConfirmada(cerrado, id, estado, textoMotivo)) {
            throw new Error('No se pudo verificar la respuesta del cierre.');
        }
        mensaje.textContent = estado === 'FINALIZADO'
            ? 'Incidente finalizado correctamente.' : 'Incidente cancelado correctamente.';
        ocultarConfirmacion();
        motivo.value = '';
        // Una lectura posterior fallida no convierte un cierre confirmado en fallido.
        try { await aplicarIncidente(cerrado); }
        catch (error) { mensaje.textContent += ` No se pudo mostrar el detalle: ${error.message}`; }
    }

    function registrarError(error) {
        sinPermiso = error.status === 401 || error.status === 403;
        mensaje.textContent = error.message;
        const ambiguo = !error.status;
        const consultar = !sinPermiso && (ambiguo || [404, 409, 503].includes(error.status));
        if (consultar) ocultarConfirmacion();
        if (ambiguo) mensaje.textContent = 'No se pudo confirmar el cierre. Consultando el estado antes de permitir otro intento...';
        return { consultar, ambiguo };
    }

    async function enviar(evento) {
        evento.preventDefault();
        if (!destino || !condicion(destino)) return;
        const textoMotivo = destino === 'CANCELADO' ? motivo.value : null;
        if (destino === 'CANCELADO' && !textoMotivo.trim()) {
            mensaje.textContent = 'El motivo de cancelación es obligatorio.';
            return;
        }
        const id = obtenerContexto().incidente.id;
        const estado = destino;
        guardando = true;
        alCambiarBloqueo(true, sinPermiso);
        actualizar();
        mensaje.textContent = 'Guardando cierre del incidente...';
        let resultado = { consultar: true, ambiguo: false };
        try {
            await guardarCierre(id, estado, textoMotivo);
        } catch (error) {
            resultado = registrarError(error);
        }
        try {
            if (resultado.consultar) await consultarDeNuevo(resultado.ambiguo);
        } finally {
            guardando = false;
            alCambiarBloqueo(false, sinPermiso);
            actualizar();
        }
    }

    finalizar.addEventListener('click', () => solicitar('FINALIZADO'));
    cancelar.addEventListener('click', () => solicitar('CANCELADO'));
    volver.addEventListener('click', () => {
        if (guardando || obtenerContexto().ocupado) return;
        ocultarConfirmacion();
        mensaje.textContent = '';
        actualizar();
    });
    formulario.addEventListener('submit', enviar);
    ocultarConfirmacion();
    actualizar();
    return { actualizar };
}
