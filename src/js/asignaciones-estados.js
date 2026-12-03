const transiciones = new Map([
    ['ASIGNADA', new Set(['EN_ATENCION', 'CANCELADA'])],
    ['EN_ATENCION', new Set(['FINALIZADA', 'CANCELADA'])],
]);

export function permiteEstado(actual, destino) {
    return transiciones.get(actual)?.has(destino) ?? false;
}

export function crearAccionesEstado(asignacion, { alSolicitar, borrador = '', alCambiarMotivo }) {
    const nodo = document.createElement('div');
    nodo.className = 'asignacion-operaciones';
    const acciones = document.createElement('div');
    acciones.className = 'asignacion-acciones';
    const formulario = document.createElement('form');
    formulario.className = 'asignacion-confirmacion';
    formulario.setAttribute('aria-label', `Actualizar estado de la asignación #${asignacion.id}`);
    formulario.hidden = true;
    const pregunta = document.createElement('p');
    const grupoMotivo = document.createElement('div');
    grupoMotivo.className = 'asignacion-motivo';
    const etiqueta = document.createElement('label');
    etiqueta.className = 'form-label';
    etiqueta.textContent = `Motivo de cancelación de la asignación #${asignacion.id}`;
    const motivo = document.createElement('textarea');
    motivo.id = `motivo-asignacion-${asignacion.id}`;
    motivo.className = 'textbox';
    motivo.rows = 3;
    motivo.value = borrador;
    etiqueta.setAttribute('for', motivo.id);
    motivo.addEventListener('input', () => alCambiarMotivo?.(motivo.value));
    grupoMotivo.appendChild(etiqueta);
    grupoMotivo.appendChild(motivo);
    const aviso = document.createElement('p');
    aviso.className = 'status-alert';
    aviso.setAttribute('role', 'status');
    let bloqueado = true;
    let destino = null;
    const controles = [motivo];

    function boton(texto, accion, contenedor = acciones) {
        const control = document.createElement('button');
        control.type = 'button';
        control.className = 'btn btn-secondary btn-pill';
        control.textContent = texto;
        const etiqueta = texto === 'Cancelar asignación'
            ? `${texto} #${asignacion.id}` : `${texto} de la asignación #${asignacion.id}`;
        control.setAttribute('aria-label', etiqueta);
        control.addEventListener('click', accion);
        contenedor.appendChild(control);
        controles.push(control);
        return control;
    }

    async function solicitar(estado, textoMotivo = null) {
        if (bloqueado) return;
        aviso.textContent = '';
        if (estado === 'CANCELADA' && !textoMotivo?.trim()) {
            aviso.textContent = 'El motivo de cancelación es obligatorio.';
            return;
        }
        try {
            await alSolicitar(asignacion, estado, textoMotivo);
        } catch (error) {
            aviso.textContent = error.message;
        }
    }

    function confirmar(estado) {
        if (bloqueado) return;
        destino = estado;
        formulario.hidden = false;
        acciones.hidden = true;
        grupoMotivo.hidden = estado !== 'CANCELADA';
        motivo.required = estado === 'CANCELADA';
        pregunta.textContent = estado === 'CANCELADA'
            ? `¿Confirmas cancelar la asignación #${asignacion.id}? Escribe el motivo.`
            : `¿Confirmas finalizar la atención de la asignación #${asignacion.id}?`;
        enviar.textContent = estado === 'CANCELADA' ? 'Confirmar cancelación' : 'Confirmar finalización';
        aviso.textContent = '';
    }

    if (permiteEstado(asignacion.estado, 'EN_ATENCION')) {
        boton('Iniciar atención', () => solicitar('EN_ATENCION'));
    }
    if (permiteEstado(asignacion.estado, 'FINALIZADA')) {
        boton('Finalizar atención', () => confirmar('FINALIZADA'));
    }
    if (permiteEstado(asignacion.estado, 'CANCELADA')) {
        boton('Cancelar asignación', () => confirmar('CANCELADA'));
    }

    formulario.appendChild(pregunta);
    formulario.appendChild(grupoMotivo);
    const confirmacion = document.createElement('div');
    confirmacion.className = 'asignacion-acciones';
    const enviar = document.createElement('button');
    enviar.type = 'submit';
    enviar.className = 'btn btn-accent btn-pill';
    enviar.textContent = 'Confirmar';
    controles.push(enviar);
    confirmacion.appendChild(enviar);
    boton('Volver', () => {
        if (bloqueado) return;
        destino = null;
        formulario.hidden = true;
        acciones.hidden = false;
        aviso.textContent = '';
    }, confirmacion);
    formulario.appendChild(confirmacion);
    formulario.appendChild(aviso);
    formulario.addEventListener('submit', async evento => {
        evento.preventDefault();
        if (!destino || bloqueado) return;
        alCambiarMotivo?.(motivo.value);
        await solicitar(destino, destino === 'CANCELADA' ? motivo.value : null);
    });
    nodo.appendChild(acciones);
    nodo.appendChild(formulario);

    return {
        nodo,
        bloquear(valor) {
            bloqueado = valor;
            for (const control of controles) control.disabled = valor;
            formulario.setAttribute('aria-busy', String(valor));
        },
    };
}
