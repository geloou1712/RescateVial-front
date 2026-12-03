function texto(etiqueta, contenido, clase = '') {
    const nodo = document.createElement(etiqueta);
    nodo.textContent = contenido;
    nodo.className = clase;
    return nodo;
}

export function mostrarHistorial(contenedor, asignaciones, formatearFecha, crearAcciones) {
    contenedor.replaceChildren();
    const controles = [];
    for (const asignacion of asignaciones) {
        const tarjeta = document.createElement('article');
        tarjeta.className = 'asignacion-card';
        tarjeta.appendChild(texto('h3', `Asignación #${asignacion.id}`));
        const datos = document.createElement('dl');
        const campos = [
            ['Unidad', `#${asignacion.unidadId}`],
            ['Estado', asignacion.estado],
            ['Fecha de asignación', formatearFecha(asignacion.fechaHoraAsignacion)],
        ];
        if (asignacion.motivoCancelacion) {
            campos.push(['Motivo de cancelación', asignacion.motivoCancelacion]);
        }
        for (const [etiqueta, valor] of campos) {
            datos.appendChild(texto('dt', etiqueta));
            datos.appendChild(texto('dd', valor ?? 'No registrado'));
        }
        tarjeta.appendChild(datos);
        const acciones = crearAcciones?.(asignacion);
        if (acciones) {
            tarjeta.appendChild(acciones.nodo);
            controles.push(acciones);
        }
        contenedor.appendChild(tarjeta);
    }
    return controles;
}

export function mostrarUnidades(contenedor, unidades, seleccionadas, alCambiar) {
    contenedor.replaceChildren();
    const controles = new Map();
    for (const unidad of unidades) {
        const id = String(unidad.id);
        const etiqueta = document.createElement('label');
        etiqueta.className = 'unidad-opcion';
        const casilla = document.createElement('input');
        casilla.type = 'checkbox';
        casilla.name = 'unidadId';
        casilla.value = id;
        casilla.checked = seleccionadas.has(id);
        casilla.addEventListener('change', () => alCambiar(id, casilla));
        etiqueta.appendChild(casilla);
        etiqueta.appendChild(texto('span', `${unidad.nombre} (#${id})`));
        contenedor.appendChild(etiqueta);
        controles.set(id, casilla);
    }
    return controles;
}

export function mostrarResultados(contenedor, resultados) {
    contenedor.replaceChildren();
    if (resultados.size === 0) return;
    const registros = [...resultados.values()];
    const contar = estado => registros.filter(resultado => resultado.estado === estado).length;
    const confirmadas = contar('creada') + contar('encontrada');
    contenedor.appendChild(texto('h3', 'Resultado por unidad'));
    contenedor.appendChild(texto('p',
        `${confirmadas} confirmadas, ${contar('error')} con error, ` +
        `${contar('pendiente')} sin confirmar y ${contar('no-enviada')} sin enviar.`));
    const lista = document.createElement('ul');
    for (const resultado of registros) {
        lista.appendChild(texto('li',
            `${resultado.nombre} (#${resultado.unidadId}): ${resultado.message}`));
    }
    contenedor.appendChild(lista);
    contenedor.appendChild(texto('p', 'Las asignaciones confirmadas se conservan.'));
}
