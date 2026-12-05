import './main.js';
import { obtenerUsuarioPorId } from './datos.js';

const detalle = document.querySelector('#detalle-usuario');
const id = new URLSearchParams(location.search).get('id');

async function mostrarDetalle() {
    if (!id) {
        detalle.textContent = 'Falta el identificador del usuario.';
        return;
    }

    const usuario = await obtenerUsuarioPorId(id);

    if (!usuario) {
        detalle.textContent = 'Usuario no encontrado.';
        return;
    }

    const campos = {
        nombre: 'Nombre',
        correo: 'Correo',
        telefono: 'Teléfono',
        rol: 'Rol',
        estado: 'Estado',
    };

    for (const [campo, etiqueta] of Object.entries(campos)) {
        const linea = document.createElement('p');
        linea.textContent = `${etiqueta}: ${usuario[campo] || 'No registrado'}`;
        detalle.appendChild(linea);
    }

    const aviso = document.createElement('p');
    aviso.textContent = 'La edición y desactivación de usuarios aún no están disponibles.';
    detalle.appendChild(aviso);
}

mostrarDetalle().catch(error => {
    detalle.textContent = `No se pudo cargar el usuario: ${error.message}`;
});
