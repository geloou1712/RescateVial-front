import { api } from './api.js';

export function configurarFormularioCatalogo({
    endpoint,
    listaUrl,
    campos,
    tituloEdicion,
}) {
    const formulario = document.querySelector('form');
    const mensaje = document.querySelector('#mensaje');
    const boton = formulario.querySelector('[type="submit"]');
    const id = new URLSearchParams(location.search).get('id');

    function mostrarMensaje(texto) {
        if (mensaje) mensaje.textContent = texto;
    }

    async function cargarRegistro() {
        if (!id) return;

        const registro = await api.get(
            `${endpoint}/${encodeURIComponent(id)}`
        );

        for (const campo of campos) {
            const control = formulario.elements.namedItem(campo);
            if (control) control.value = registro[campo] ?? '';
        }

        const titulo = document.querySelector('#titulo-formulario');
        if (titulo) titulo.textContent = tituloEdicion;
    }

    formulario.addEventListener('submit', async evento => {
        evento.preventDefault();
        mostrarMensaje('');

        const datos = Object.fromEntries(
            campos.map(campo => [
                campo,
                formulario.elements.namedItem(campo)?.value.trim() ?? '',
            ])
        );

        if (!datos.nombre) {
            mostrarMensaje('El nombre es obligatorio.');
            return;
        }

        boton.disabled = true;

        try {
            if (id) {
                await api.put(`${endpoint}/${encodeURIComponent(id)}`, datos);
            } else {
                await api.post(endpoint, datos);
            }

            location.href = listaUrl;
        } catch (error) {
            mostrarMensaje(`No se pudo guardar: ${error.message}`);
            boton.disabled = false;
        }
    });

    cargarRegistro().catch(error => {
        mostrarMensaje(`No se pudo cargar la información: ${error.message}`);
        boton.disabled = true;
    });
}