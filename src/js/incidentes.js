import './main.js';
import {
    obtenerIncidentes,
    obtenerIncidentesPendientes
} from './datos.js';
import { obtenerUsuario } from './sesion.js';

const rol = obtenerUsuario()?.role;
const esCiudadano = rol === 'ciudadano';
const esOperador = rol === 'operador';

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

async function mostrarIncidentes() {
    mensaje.textContent = 'Cargando reportes...';
    mensaje.hidden = false;
    lista.setAttribute('aria-busy', 'true');
        const incidentes = esOperador
        ? await obtenerIncidentesPendientes()
        : await obtenerIncidentes();
    lista.replaceChildren();
        if (esCiudadano) {
        mensaje.textContent = 'Todavía no has registrado reportes.';
    } else if (esOperador) {
        mensaje.textContent = 'No hay incidentes pendientes de revisión.';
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
        enlace.href = `incidente-detalle.html?id=${encodeURIComponent(incidente.id)}`;
        enlace.textContent = "Ver detalle";
        celda.appendChild(enlace);
        fila.appendChild(celda);
        lista.appendChild(fila);
    }
}

mostrarIncidentes().catch(error => {
    mensaje.textContent = error.message;
    mensaje.hidden = false;
}).finally(() => {
    lista.setAttribute('aria-busy', 'false');
});
