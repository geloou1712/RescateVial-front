import './main.js';
import { agregarIncidente } from "./datos.js";
import { api } from './api.js';
const formulario = document.querySelector("#formulario-incidente");
const mensaje = document.querySelector("#mensaje");
const boton = formulario.querySelector('button[type="submit"]');
const id = new URLSearchParams(window.location.search).get("id");
const campos = [
    "descripcion",
    "latitud",
    "longitud",
    "tipoIncidenteId"
];

const selectTipo = formulario.elements.tipoIncidenteId;
async function cargarTiposIncidente() {
    const tipos = await api.get('/api/tipos-incidente');

    selectTipo.replaceChildren(
        new Option('Selecciona un tipo de incidente', '')
    );

    if (tipos.length === 0) {
        throw new Error('No hay tipos de incidente disponibles.');
    }

    for (const tipo of tipos) {
        selectTipo.add(new Option(tipo.nombre, tipo.id));
    }


    selectTipo.disabled = false;
}
formulario.addEventListener("invalid", evento => {
    const etiqueta = formulario.querySelector(`label[for="${evento.target.id}"]`);
    mensaje.textContent = `Revisa el campo ${etiqueta ? etiqueta.textContent : "indicado"}: ${evento.target.validationMessage}`;
}, true);



formulario.addEventListener("submit", async evento => {
    evento.preventDefault();
    if (boton.disabled) return;
    const datos = Object.fromEntries(
        campos.map(campo => [
            campo,
            formulario.elements[campo].value.trim()
        ])
    );

    if (campos.some(campo => !datos[campo])) {
        mensaje.textContent = "Completa todos los campos.";
        return;
    }

    for (const campo of ["latitud", "longitud", "tipoIncidenteId"]) {
        datos[campo] = Number(datos[campo]);
    }

    if (
        !Number.isFinite(datos.latitud) ||
        !Number.isFinite(datos.longitud) ||
        Math.abs(datos.latitud) > 90 ||
        Math.abs(datos.longitud) > 180 ||
        !Number.isSafeInteger(datos.tipoIncidenteId) ||
        datos.tipoIncidenteId < 1
    ) {
        mensaje.textContent = "Revisa las coordenadas y el tipo de incidente.";
        return;
    }
    boton.disabled = true;
    boton.textContent = 'Registrando...';
    mensaje.textContent = 'Registrando tu reporte...';
    formulario.setAttribute('aria-busy', 'true');
    try {
        await agregarIncidente(datos);
        window.location.href = "incidentes.html?resultado=guardado";
    } catch (error) {
        mensaje.textContent = error.message;
        boton.disabled = false;
        boton.textContent = 'Registrar reporte';
    } finally {
        formulario.setAttribute('aria-busy', 'false');
    }
});

async function iniciarFormulario() {
    boton.disabled = true;

    if (id !== null) {
        formulario.hidden = true;
        mensaje.textContent = "La edición de reportes no está disponible.";
        return;
    }

    mensaje.textContent = 'Cargando tipos de incidente...';
    formulario.setAttribute('aria-busy', 'true');
    try {
        await cargarTiposIncidente();
        mensaje.textContent = '';
        boton.disabled = false;
    } catch (error) {
        mensaje.textContent = error.message;
    } finally {
        formulario.setAttribute('aria-busy', 'false');
    }
}

iniciarFormulario().catch(error => {
    mensaje.textContent = error.message;
    boton.disabled = true;
});
