import './main.js';
import {
    obtenerIncidentes,
    obtenerIncidentesPendientes,
    obtenerIncidentesEnAtencion,
    obtenerIncidentesCerrados
} from './datos.js';
import { obtenerUsuario } from './sesion.js';

const rol = obtenerUsuario()?.role;
const esCiudadano = rol === 'ciudadano';
const esOperador = rol === 'operador';
const filtroOperador = document.querySelector('#filtro-operador');
const vistaOperador = document.querySelector('#vista-operador');

filtroOperador.hidden = !esOperador;

if (esCiudadano) {
    document.title = 'RescateVial | Mis reportes';
    document.querySelector('h1').textContent = 'Mis reportes';
    document.querySelector('#descripcion-lista').textContent =
        'Consulta tus reportes y su estado de atención.';
} else if (esOperador) {
    document.title = 'RescateVial | Incidentes pendientes';
    document.querySelector('h1').textContent = 'Incidentes pendientes';
    document.querySelector('#descripcion-lista').textContent =
        'Revisa los reportes pendientes para coordinar su atención.';
}

const lista = document.querySelector("#lista-incidentes");
const mensaje = document.querySelector("#mensaje-vacio");
const mensajeAccion = document.querySelector("#mensaje-accion");
const accion = new URLSearchParams(window.location.search).get("resultado");
if (accion === "guardado") {
    mensajeAccion.textContent = "Reporte registrado correctamente.";
    mensajeAccion.hidden = false;
}
const vistas = {
    pendientes: {
        titulo: 'Incidentes pendientes',
        descripcion: 'Revisa los reportes pendientes de atención.',
        vacio: 'No hay incidentes pendientes.',
        consultar: obtenerIncidentesPendientes
    },
    'en-atencion': {
        titulo: 'Incidentes en atención',
        descripcion: 'Consulta los incidentes cuya atención está en curso.',
        vacio: 'No hay incidentes en atención.',
        consultar: obtenerIncidentesEnAtencion
    },
    historial: {
        titulo: 'Historial de incidentes',
        descripcion: 'Consulta los incidentes finalizados o cancelados.',
        vacio: 'No hay incidentes cerrados.',
        consultar: obtenerIncidentesCerrados
    }
};

if (esOperador) {
    const vistaSolicitada = new URLSearchParams(
        window.location.search
    ).get('vista');

    vistaOperador.value = Object.hasOwn(vistas, vistaSolicitada)
        ? vistaSolicitada
        : 'pendientes';
}

async function mostrarIncidentes() {
    const vista = esOperador
        ? vistas[vistaOperador.value] ?? vistas.pendientes
        : null;

    if (vista) {
        document.title = `RescateVial | ${vista.titulo}`;
        document.querySelector('h1').textContent = vista.titulo;
        document.querySelector('#descripcion-lista').textContent =
            vista.descripcion;
    }

    lista.replaceChildren();
    mensaje.textContent = 'Cargando reportes...';
    mensaje.hidden = false;

    const incidentes = vista
        ? await vista.consultar()
        : await obtenerIncidentes();

    if (vista) {
        mensaje.textContent = vista.vacio;
    } else if (esCiudadano) {
        mensaje.textContent = 'Todavía no has registrado reportes.';
    } else {
        mensaje.textContent = 'No hay incidentes registrados.';
    }
    mensaje.hidden = incidentes.length !== 0;
    for (const incidente of incidentes) {
        const fila = document.createElement("tr");
        for (const valor of [incidente.descripcion, `${incidente.latitud}, ${incidente.longitud}`, incidente.prioridad ?? "Sin prioridad", incidente.estado]) {
            const celda = document.createElement("td");
            celda.textContent = valor;
            fila.appendChild(celda);
        }
        const celda = document.createElement("td");
        const enlace = document.createElement("a");
        const parametrosDetalle = new URLSearchParams({
            id: String(incidente.id)
        });

        if (esOperador) {
            parametrosDetalle.set('vista', vistaOperador.value);
        }

        enlace.href = `incidente-detalle.html?${parametrosDetalle}`;
        enlace.textContent = "Ver detalle";
        celda.appendChild(enlace);
        fila.appendChild(celda);
        lista.appendChild(fila);
    }
}
async function recargarIncidentes() {
    if (esOperador) {
        const url = new URL(window.location.href);
        url.searchParams.set('vista', vistaOperador.value);
        window.history.replaceState(null, '', url);
    }

    vistaOperador.disabled = true;
    lista.setAttribute('aria-busy', 'true');

    try {
        await mostrarIncidentes();
    } catch (error) {
        mensaje.textContent = error.message;
        mensaje.hidden = false;
    } finally {
        vistaOperador.disabled = false;
        lista.setAttribute('aria-busy', 'false');
    }
}

if (esOperador) {
    vistaOperador.addEventListener('change', recargarIncidentes);
}

recargarIncidentes().catch(error => {
    mensaje.textContent = error.message;
    mensaje.hidden = false;
});
