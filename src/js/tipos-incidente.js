import './main.js';
import { api } from './api.js';

const lista = document.querySelector('#lista-tipos-incidente');
const mensaje = document.querySelector('#mensaje');

async function cargarTiposIncidente() {
    mensaje.textContent = 'Cargando tipos de incidente…';

    const tipos = await api.get('/api/tipos-incidente');
    lista.replaceChildren();

    if (!tipos.length) {
        mensaje.textContent = 'No hay tipos de incidente registrados.';
        return;
    }

    mensaje.textContent = '';

    const listaElementos = document.createElement('ul');

    for (const tipo of tipos) {
        const elemento = document.createElement('li');
        const nombre = document.createElement('h2');
        const descripcion = document.createElement('p');
        const enlace = document.createElement('a');

        nombre.textContent = tipo.nombre;
        descripcion.textContent = tipo.descripcion || 'Sin descripción';
        enlace.href = `tipo-incidente-detalle.html?id=${encodeURIComponent(tipo.id)}`;
        enlace.textContent = 'Ver detalle';

        elemento.append(nombre, descripcion, enlace);
        listaElementos.appendChild(elemento);
    }

    lista.appendChild(listaElementos);
}

cargarTiposIncidente().catch((error) => {
    mensaje.textContent = error.message || 'No se pudieron cargar los tipos de incidente.';
});