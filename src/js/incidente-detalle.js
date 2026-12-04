import './main.js';
import { obtenerIncidentePorId } from './datos.js';
import { api } from './api.js';
import { crearPanelAsignaciones } from './asignaciones-incidente.js';
import { crearPanelCierre } from './cierre-incidente.js';
import { obtenerUsuario } from './sesion.js';
import { puedeEditarReporte } from './incidente-formulario-datos.js';
const detalle = document.querySelector('#detalle-incidente');
const id = new URLSearchParams(window.location.search).get('id');
const usuario = obtenerUsuario();
const rol = usuario?.role;
const editar = document.querySelector('#editar-reporte');
const mensajeEdicion = document.querySelector('#mensaje-edicion-reporte');
if (new URLSearchParams(window.location.search).get('resultado') === 'actualizado') {
    mensajeEdicion.textContent = 'Reporte actualizado correctamente.';
    mensajeEdicion.hidden = false;
}
const titulo = document.querySelector('#titulo-detalle');
const descripcion = document.querySelector('#descripcion-detalle');
const volver = document.querySelector('#volver-incidentes');
const panelPrioridad = document.querySelector('#panel-prioridad');
const formularioPrioridad = document.querySelector('#formulario-prioridad');
const selectPrioridad = document.querySelector('#prioridad');
const botonPrioridad = document.querySelector('#guardar-prioridad');
const mensajePrioridad = document.querySelector('#mensaje-prioridad');

let incidenteActual = null;
let guardandoPrioridad = false;
let gestionandoAsignaciones = false;
let cerrandoIncidente = false;
let cierreSinPermiso = false;
let panelCierre = null;
const panelAsignaciones = crearPanelAsignaciones({
    rol,
    formatearFecha,
    actualizarIncidente: async () => {
        try { return await mostrarDetalle(null, false); }
        catch (error) {
            detalle.textContent = error.message;
            throw error;
        }
    },
    alCambiarBloqueo: activo => {
        gestionandoAsignaciones = activo;
        if (incidenteActual) configurarPrioridad(incidenteActual, false);
        panelCierre?.actualizar(!activo);
    },
});
panelCierre = crearPanelCierre({
    rol,
    obtenerContexto: () => ({
        incidente: incidenteActual,
        ocupado: guardandoPrioridad || gestionandoAsignaciones,
        historial: panelAsignaciones.estadoCierre(),
    }),
    aplicarIncidente: cerrado => mostrarDetalle(cerrado, false),
    refrescar: () => panelAsignaciones.refrescar(),
    alCambiarBloqueo: (activo, sinPermiso) => {
        cerrandoIncidente = activo;
        cierreSinPermiso = sinPermiso;
        panelAsignaciones.bloquear(activo || sinPermiso || guardandoPrioridad);
        if (incidenteActual) configurarPrioridad(incidenteActual, false);
    },
});

if (rol === 'ciudadano') {
    titulo.textContent = 'Detalle de mi reporte';
    descripcion.textContent = 'Consulta el estado y los datos de tu reporte.';
    volver.textContent = 'Volver a mis reportes';
} else if (rol === 'operador') {
    titulo.textContent = 'Revisión del incidente';
    descripcion.textContent = 'Consulta el reporte para coordinar su atención.';

    const textosRegreso = {
        pendientes: 'Volver a pendientes',
        'en-atencion': 'Volver a incidentes en atención',
        historial: 'Volver al historial'
    };

    const vistaSolicitada = new URLSearchParams(
        window.location.search
    ).get('vista');

    const vista = Object.hasOwn(textosRegreso, vistaSolicitada)
        ? vistaSolicitada
        : 'pendientes';

    volver.textContent = textosRegreso[vista];
    volver.href = `incidentes.html?${new URLSearchParams({ vista })}`;
}
document.title = `RescateVial | ${titulo.textContent}`;

function puedeCambiarPrioridad(incidente) {
    return rol === 'operador' &&
        ['PENDIENTE', 'EN_ATENCION'].includes(incidente?.estado);
}

function configurarPrioridad(incidente, sincronizarValor = true) {
    incidenteActual = incidente;
    panelPrioridad.hidden = rol !== 'operador';
    if (!guardandoPrioridad && sincronizarValor) {
        selectPrioridad.value = incidente.prioridad ?? '';
    }

    const bloqueado = guardandoPrioridad || gestionandoAsignaciones || cerrandoIncidente || cierreSinPermiso ||
        !puedeCambiarPrioridad(incidente);

    selectPrioridad.disabled = bloqueado;
    botonPrioridad.disabled = bloqueado;
    botonPrioridad.textContent = guardandoPrioridad
        ? 'Guardando...'
        : 'Guardar prioridad';

    formularioPrioridad.setAttribute(
        'aria-busy',
        String(guardandoPrioridad)
    );
    panelCierre?.actualizar();
}
function formatearFecha(valor) {
    if (!valor) return 'No registrada';
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) return 'Fecha no disponible';
    return new Intl.DateTimeFormat('es-MX', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'America/Mexico_City',
    }).format(fecha);
}

async function mostrarDetalle(incidenteActualizado = null, cargarAsignaciones = true) {
    if (!id || !/^[1-9]\d*$/.test(id)) {
        detalle.textContent = 'El identificador del reporte no es válido.';
        return;
    }

    panelPrioridad.hidden = true;
    selectPrioridad.disabled = true;
    botonPrioridad.disabled = true;
    incidenteActual = null;
    editar.hidden = true;
    panelCierre.actualizar();
    if (cargarAsignaciones) panelAsignaciones.ocultar();

    detalle.textContent = 'Cargando reporte...';
    const incidente = incidenteActualizado ??
        await obtenerIncidentePorId(id);
    if (!incidente) {
        detalle.textContent = 'Incidente no encontrado.';
        return;
    }

    let nombreTipo = 'Tipo no disponible';
    let avisoTipo = '';
    try {
        const tipos = await api.get('/api/tipos-incidente');
        const tipo = tipos.find(tipo => String(tipo.id) === String(incidente.tipoIncidenteId));
        nombreTipo = tipo?.nombre ?? 'Tipo no disponible en el catálogo activo';
    } catch {
        avisoTipo = 'No se pudo consultar el nombre del tipo de incidente.';
    }

    const campos = [
        ['Folio', incidente.id],
        ['Descripción', incidente.descripcion],
        ['Tipo de incidente', nombreTipo],
        ['Fecha del reporte (Ciudad de México)', formatearFecha(incidente.fechaHoraReporte)],
        ['Latitud', incidente.latitud],
        ['Longitud', incidente.longitud],
        ['Prioridad', incidente.prioridad ?? 'Sin prioridad'],
        ['Estado', incidente.estado],
    ];
    if (incidente.estado === 'CANCELADO') {
        const motivo = typeof incidente.motivoCancelacion === 'string'
            ? incidente.motivoCancelacion.trim()
            : '';
        campos.push(['Motivo de cancelación', motivo || 'No registrado']);
    }
    const tarjeta = document.createElement('div');
    tarjeta.className = 'detalle';
    for (const [etiqueta, valor] of campos) {
        const linea = document.createElement('p');
        linea.textContent = `${etiqueta}: ${valor ?? 'No registrado'}`;
        tarjeta.appendChild(linea);
    }
    if (avisoTipo) {
        const aviso = document.createElement('p');
        aviso.setAttribute('role', 'status');
        aviso.textContent = avisoTipo;
        tarjeta.appendChild(aviso);
    }
    detalle.replaceChildren(tarjeta);
    editar.hidden = !puedeEditarReporte(incidente, usuario);
    if (!editar.hidden) editar.href = `incidente-formulario.html?${new URLSearchParams({ id: String(incidente.id) })}`;
    configurarPrioridad(incidente);

    if (rol === 'operador' && !puedeCambiarPrioridad(incidente)) {
        mensajePrioridad.textContent =
            'La prioridad no puede modificarse en este estado.';
    }
    if (cargarAsignaciones) await panelAsignaciones.cargar(incidente);
    return incidente;
}
formularioPrioridad.addEventListener('submit', async evento => {
    evento.preventDefault();

    if (guardandoPrioridad || gestionandoAsignaciones || cerrandoIncidente || cierreSinPermiso || !puedeCambiarPrioridad(incidenteActual)) {
        return;
    }

    const prioridad = selectPrioridad.value;
    if (!['BAJA', 'MEDIA', 'ALTA'].includes(prioridad)) {
        mensajePrioridad.textContent = 'Selecciona una prioridad válida.';
        return;
    }

    guardandoPrioridad = true;
    panelAsignaciones.bloquear(true);
    configurarPrioridad(incidenteActual);
    mensajePrioridad.textContent = 'Guardando prioridad...';

    try {
        const actualizado = await api.put(
            `/api/incidentes/${encodeURIComponent(id)}/prioridad`,
            { prioridad }
        );

        await mostrarDetalle(actualizado);
        mensajePrioridad.textContent = 'Prioridad guardada correctamente.';
    } catch (error) {
        if (error.status === 409) {
            try {
                await mostrarDetalle();
            } catch (errorConsulta) {
                detalle.textContent =
                    `${error.message} No se pudo actualizar el detalle: ${errorConsulta.message}`;
            }
        } else if (error.status === 404) {
            incidenteActual = null;
            panelPrioridad.hidden = true;
            panelAsignaciones.ocultar();
            detalle.textContent = error.message;
        }

        mensajePrioridad.textContent = error.message;
    } finally {
        guardandoPrioridad = false;
        panelAsignaciones.bloquear(cerrandoIncidente || cierreSinPermiso);
        formularioPrioridad.setAttribute('aria-busy', 'false');

        if (incidenteActual) {
            configurarPrioridad(incidenteActual);
        }
    }
});

mostrarDetalle().catch(error => {
    detalle.textContent = error.message;
});
