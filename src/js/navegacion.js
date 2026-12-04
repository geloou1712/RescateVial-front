import navegacionHtml from '../partials/navegacion.html?raw';
import { cerrarSesion } from './sesion.js';

const logoUrl = new URL('../img/rescatevial-logo.png', import.meta.url).href;

export function mostrarNavegacion(usuario) {
    const contenedorNav = document.querySelector('#site-nav');
    if (!contenedorNav) return;
    contenedorNav.innerHTML = navegacionHtml.replaceAll('src/img/rescatevial-logo.png', logoUrl);
    const enlaceIncidentes = document.querySelector(
        '.main-nav a[data-seccion="incidentes"]'
    );

    if (usuario.role === 'ciudadano') {
        enlaceIncidentes.textContent = 'Mis reportes';
    } else if (usuario.role === 'operador') {
        enlaceIncidentes.textContent = 'Pendientes';
    }
    document.querySelector('#nombre-usuario').textContent = usuario.name;
    document.querySelector('#avatar-usuario').textContent = usuario.name.trim().split(/\s+/)
        .slice(0, 2).map(palabra => palabra[0]).join('').toUpperCase();
    document.querySelector('#cerrar-sesion').addEventListener('click', evento => {
        evento.preventDefault();
        cerrarSesion();
    });
}
