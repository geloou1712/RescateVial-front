import './main.js';
import { api } from './api.js';
import { obtenerUsuario } from './sesion.js';

if (obtenerUsuario()?.role === 'ciudadano') {
    document.querySelector('#descripcion-inicio').textContent = 'Reporta un incidente vial y consulta el avance de tus reportes.';
    const acceso = document.querySelector('#acceso-principal');
    acceso.textContent = 'Reportar incidente';
    acceso.href = 'incidente-formulario.html';
    document.querySelector('#titulo-tarjeta-incidentes').textContent = 'Mis reportes';
    document.querySelector('#descripcion-tarjeta-incidentes').textContent = 'Consulta los incidentes que has reportado y su seguimiento.';
} else if (obtenerUsuario()?.role === 'operador') {
    document.querySelector('#descripcion-inicio').textContent =
        'Revisa los incidentes pendientes y coordina su atención.';

    const acceso = document.querySelector('#acceso-principal');
    acceso.textContent = 'Revisar pendientes';
    acceso.href = 'incidentes.html';

    document.querySelector('#titulo-tarjeta-incidentes').textContent =
        'Incidentes pendientes';

    document.querySelector('#descripcion-tarjeta-incidentes').textContent =
        'Consulta los reportes que esperan revisión y abre su detalle.';
}

const mensaje = document.querySelector('#mensaje-home');

async function cargarPerfil() {
    try {
        const yo = await api.get('/api/auth/yo');
        if (typeof yo?.name !== 'string' || !yo.name.trim()) {
            throw new Error('El servidor no devolvió un perfil válido.');
        }
        document.querySelector('#saludo-nombre').textContent = yo.name.trim().split(/\s+/)[0];
    } catch (error) {
        mensaje.textContent = error.message;
        mensaje.hidden = false;
    }
}

cargarPerfil().catch(() => {
    if (mensaje) {
        mensaje.textContent = 'No se pudo cargar el perfil.';
        mensaje.hidden = false;
    }
});
