import './main.js';
import { obtenerUsuarioPorId, desactivarUsuario } from './datos.js';
import { obtenerUsuario } from './sesion.js';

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

    if (obtenerUsuario()?.role !== 'administrador') return;

    const editar = document.createElement('a');
    editar.href = `usuario-formulario.html?id=${encodeURIComponent(usuario.id)}`;
    editar.textContent = 'Editar';
    detalle.appendChild(editar);

    const desactivar = document.createElement('button');
    desactivar.type = 'button';
    desactivar.textContent = 'Desactivar usuario';

    desactivar.addEventListener('click', async () => {
        if (!confirm('¿Deseas desactivar este usuario?')) return;

        desactivar.disabled = true;

        try {
            await desactivarUsuario(usuario.id);
            location.href = 'usuarios.html';
        } catch (error) {
            detalle.append(` No se pudo desactivar: ${error.message}`);
            desactivar.disabled = false;
        }
    });

    detalle.appendChild(desactivar);
}

mostrarDetalle().catch(error => {
    detalle.textContent = `No se pudo cargar el usuario: ${error.message}`;
});