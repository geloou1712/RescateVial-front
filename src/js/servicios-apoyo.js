import './main.js';
import { api } from './api.js';

const lista = document.querySelector('#lista-servicios-apoyo');
const mensaje = document.querySelector('#mensaje');

async function cargarServicios() {
    mensaje.textContent = 'Cargando servicios de apoyo…';

    const servicios = await api.get('/api/servicios-apoyo');
    lista.replaceChildren();

    if (!servicios.length) {
        mensaje.textContent = 'No hay servicios de apoyo registrados.';
        return;
    }

    mensaje.textContent = '';
    const listaElementos = document.createElement('ul');

    for (const servicio of servicios) {
        const elemento = document.createElement('li');
        const nombre = document.createElement('h2');
        const descripcion = document.createElement('p');
        const telefono = document.createElement('p');
        const enlace = document.createElement('a');

        nombre.textContent = servicio.nombre;
        descripcion.textContent = servicio.descripcion || 'Sin descripción';
        telefono.textContent = servicio.telefono
            ? `Teléfono: ${servicio.telefono}`
            : 'Teléfono: No registrado';
        enlace.href =
            `servicio-apoyo-detalle.html?id=${encodeURIComponent(servicio.id)}`;
        enlace.textContent = 'Ver detalle';

        elemento.append(nombre, descripcion, telefono, enlace);
        listaElementos.appendChild(elemento);
    }

    lista.appendChild(listaElementos);
}

cargarServicios().catch((error) => {
    mensaje.textContent = error.message || 'No se pudieron cargar los servicios.';
});