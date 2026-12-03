import test from 'node:test';
import assert from 'node:assert/strict';
import { entorno, respuesta } from './helpers/entorno.js';

const incidenteBase = {
    id: 25,
    descripcion: 'Reporte de prueba automatizada',
    latitud: 19.43,
    longitud: -99.13,
    prioridad: null,
    estado: 'PENDIENTE',
    usuarioId: 7,
    tipoIncidenteId: 5,
    fechaHoraReporte: '2026-12-02T12:00:00Z',
    motivoCancelacion: null,
};
const mensajeConflicto =
    'La prioridad solo puede modificarse en incidentes PENDIENTE o EN_ATENCION';
const turno = () => new Promise(resolve => setImmediate(resolve));

function diferida() {
    let resolver;
    const promesa = new Promise(resolve => { resolver = resolve; });
    return { promesa, resolver };
}

// Ejecuta los módulos reales; solo simula DOM, sesión y respuestas HTTP.
function detalleDePrueba({
    rol = 'operador',
    incidente = incidenteBase,
    ruta = 'incidente-detalle.html?id=25',
    consultar = async () => respuesta(200, incidente),
    guardar = async () => { throw new Error('PUT no previsto en esta prueba'); },
} = {}) {
    const e = entorno({
        usuario: { name: 'Usuario de prueba', role: rol },
        ruta,
        fetch: async (url, opciones) => {
            const path = new URL(url).pathname;
            if (opciones.method === 'GET' && path === '/api/incidentes/25') {
                return consultar();
            }
            if (opciones.method === 'GET' && path === '/api/tipos-incidente') {
                return respuesta(200, [{ id: 5, nombre: 'Obstáculo' }]);
            }
            if (opciones.method === 'GET' && ['/api/asignaciones', '/api/unidades/disponibles'].includes(path)) {
                return respuesta(200, []);
            }
            if (opciones.method === 'PUT' && path === '/api/incidentes/25/prioridad') {
                return guardar(opciones);
            }
            throw new Error(`Petición no prevista: ${opciones.method} ${path}`);
        },
    });

    // Estado inicial de los controles presentes en incidente-detalle.html.
    e.elemento('#titulo-detalle').textContent = 'Detalle del incidente';
    e.elemento('#panel-prioridad').hidden = true;
    e.elemento('#prioridad').disabled = true;
    e.elemento('#guardar-prioridad').disabled = true;
    return {
        ...e,
        async abrir() {
            await e.importar('incidente-detalle.js');
            await turno();
        },
        enviar() {
            return e.elemento('#formulario-prioridad').submit({ preventDefault() {} });
        },
        puts() {
            return e.llamadas.filter(([, opciones]) => opciones.method === 'PUT');
        },
        consultas() {
            return e.llamadas.filter(([url, opciones]) =>
                opciones.method === 'GET' && new URL(url).pathname === '/api/incidentes/25');
        },
        textoDetalle() {
            return e.elemento('#detalle-incidente').children
                .flatMap(tarjeta => tarjeta.children.map(campo => campo.textContent)).join('\n');
        },
    };
}

test('el operador puede priorizar reportes pendientes y en atención', async () => {
    for (const estado of ['PENDIENTE', 'EN_ATENCION']) {
        const e = detalleDePrueba({ incidente: { ...incidenteBase, estado } });
        await e.abrir();
        assert.match(e.textoDetalle(), /Folio: 25/);
        assert.equal(e.elemento('#panel-prioridad').hidden, false);
        assert.equal(e.elemento('#prioridad').disabled, false);
        assert.equal(e.elemento('#guardar-prioridad').disabled, false);
        assert.equal(e.elemento('#prioridad').value, '');
        assert.equal(e.elemento('#titulo-detalle').textContent, 'Revisión del incidente');
    }
});

test('ciudadano y administrador consultan la prioridad sin poder enviarla', async () => {
    for (const rol of ['ciudadano', 'administrador']) {
        const e = detalleDePrueba({ rol, incidente: { ...incidenteBase, prioridad: 'ALTA' } });
        await e.abrir();
        assert.match(e.textoDetalle(), /Prioridad: ALTA/);
        assert.equal(e.elemento('#panel-prioridad').hidden, true);
        assert.equal(e.elemento('#prioridad').disabled, true);
        assert.equal(e.elemento('#guardar-prioridad').disabled, true);
        e.elemento('#prioridad').value = 'BAJA';
        await e.enviar();
        assert.equal(e.puts().length, 0);
    }
});

test('un incidente finalizado o cancelado bloquea el cambio de prioridad', async () => {
    for (const estado of ['FINALIZADO', 'CANCELADO']) {
        const e = detalleDePrueba({ incidente: { ...incidenteBase, estado, prioridad: 'MEDIA' } });
        await e.abrir();
        assert.equal(e.elemento('#panel-prioridad').hidden, false);
        assert.equal(e.elemento('#prioridad').value, 'MEDIA');
        assert.equal(e.elemento('#prioridad').disabled, true);
        assert.equal(e.elemento('#guardar-prioridad').disabled, true);
        assert.match(e.elemento('#mensaje-prioridad').textContent, /no puede modificarse/);
        e.elemento('#prioridad').value = 'ALTA';
        await e.enviar();
        assert.equal(e.puts().length, 0);
    }
});

test('el formulario permanece bloqueado hasta terminar de consultar el incidente', async () => {
    const carga = diferida();
    const e = detalleDePrueba({ consultar: () => carga.promesa });
    await e.abrir();
    assert.equal(e.elemento('#panel-prioridad').hidden, true);
    assert.equal(e.elemento('#prioridad').disabled, true);
    assert.equal(e.elemento('#guardar-prioridad').disabled, true);
    await e.enviar();
    assert.equal(e.puts().length, 0);
    carga.resolver(respuesta(200, incidenteBase));
    await turno();
    assert.equal(e.elemento('#panel-prioridad').hidden, false);
    assert.equal(e.elemento('#guardar-prioridad').disabled, false);
});

test('guardar envía PUT con Bearer y solo prioridad, y muestra la respuesta recibida', async () => {
    const actualizado = { ...incidenteBase, prioridad: 'ALTA' };
    const e = detalleDePrueba({ guardar: async () => respuesta(200, actualizado) });
    await e.abrir();
    e.elemento('#prioridad').value = 'ALTA';
    await e.enviar();
    assert.equal(e.puts().length, 1);
    const [url, opciones] = e.puts()[0];
    assert.equal(url, 'https://api.example.test/api/incidentes/25/prioridad');
    assert.equal(opciones.headers.Authorization, 'Bearer token-prueba');
    assert.equal(opciones.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(opciones.body), { prioridad: 'ALTA' });
    assert.match(e.textoDetalle(), /Prioridad: ALTA/);
    assert.equal(e.consultas().length, 1, 'El PUT ya devuelve el incidente actualizado');
    assert.equal(e.elemento('#prioridad').value, 'ALTA');
    assert.equal(e.elemento('#mensaje-prioridad').textContent, 'Prioridad guardada correctamente.');
    assert.equal(e.elemento('#guardar-prioridad').disabled, false);
    assert.equal(e.elemento('#formulario-prioridad').attributes['aria-busy'], 'false');
});

test('un guardado en curso bloquea controles y descarta envíos duplicados', async () => {
    const guardado = diferida();
    const e = detalleDePrueba({ guardar: () => guardado.promesa });
    await e.abrir();
    e.elemento('#prioridad').value = 'MEDIA';
    const envio = e.enviar();
    assert.equal(e.elemento('#prioridad').disabled, true);
    assert.equal(e.elemento('#prioridad').value, 'MEDIA');
    assert.equal(e.elemento('#guardar-prioridad').disabled, true);
    assert.equal(e.elemento('#guardar-prioridad').textContent, 'Guardando...');
    assert.equal(e.elemento('#formulario-prioridad').attributes['aria-busy'], 'true');
    await e.enviar();
    assert.equal(e.puts().length, 1);
    guardado.resolver(respuesta(200, { ...incidenteBase, prioridad: 'MEDIA' }));
    await envio;
    assert.match(e.textoDetalle(), /Prioridad: MEDIA/);
    assert.equal(e.elemento('#guardar-prioridad').disabled, false);
});

test('una prioridad vacía o fuera del contrato no produce una petición', async () => {
    const e = detalleDePrueba();
    await e.abrir();
    for (const valor of ['', 'URGENTE', 'alta']) {
        e.elemento('#prioridad').value = valor;
        await e.enviar();
        assert.match(e.elemento('#mensaje-prioridad').textContent, /prioridad válida/);
    }
    assert.equal(e.puts().length, 0);
});

test('un 409 refresca el detalle cerrado y bloquea nuevos cambios sin repetir el PUT', async () => {
    let consultas = 0;
    const cerrado = { ...incidenteBase, estado: 'CANCELADO', prioridad: 'MEDIA' };
    const e = detalleDePrueba({
        consultar: async () => respuesta(200, ++consultas === 1 ? incidenteBase : cerrado),
        guardar: async () => respuesta(409, { message: mensajeConflicto }),
    });
    await e.abrir();
    e.elemento('#prioridad').value = 'ALTA';
    await e.enviar();
    assert.equal(e.consultas().length, 2);
    assert.equal(e.puts().length, 1);
    assert.match(e.textoDetalle(), /Estado: CANCELADO/);
    assert.match(e.textoDetalle(), /Prioridad: MEDIA/);
    assert.equal(e.elemento('#mensaje-prioridad').textContent, mensajeConflicto);
    assert.equal(e.elemento('#guardar-prioridad').disabled, true);
    assert.equal(e.elemento('#prioridad').disabled, true);
    assert.equal(e.storage.has('sesion'), true);
    await e.enviar();
    assert.equal(e.puts().length, 1);
});

test('si falla el refresco tras un 409 no se permite guardar con el estado anterior', async () => {
    let consultas = 0;
    const e = detalleDePrueba({
        consultar: async () => {
            if (++consultas > 1) throw new Error('Sin conexión');
            return respuesta(200, incidenteBase);
        },
        guardar: async () => respuesta(409, { message: mensajeConflicto }),
    });
    await e.abrir();
    e.elemento('#prioridad').value = 'ALTA';
    await e.enviar();
    assert.match(e.elemento('#detalle-incidente').textContent, /No se pudo actualizar el detalle/);
    assert.match(e.elemento('#detalle-incidente').textContent, /La prioridad solo puede modificarse/);
    assert.equal(e.elemento('#panel-prioridad').hidden, true);
    assert.equal(e.elemento('#guardar-prioridad').disabled, true);
    assert.equal(e.elemento('#formulario-prioridad').attributes['aria-busy'], 'false');
    await e.enviar();
    assert.equal(e.puts().length, 1);
});

test('los errores 403 y 503 muestran message sin anunciar éxito ni perder la sesión', async () => {
    for (const [status, message] of [
        [403, 'Se requiere una cuenta operadora activa para modificar la prioridad'],
        [503, 'No se pudo completar la operación en la base de datos. Intenta de nuevo'],
    ]) {
        const e = detalleDePrueba({ guardar: async () => respuesta(status, { message }) });
        await e.abrir();
        e.elemento('#prioridad').value = 'ALTA';
        await e.enviar();
        assert.equal(e.elemento('#mensaje-prioridad').textContent, message);
        assert.match(e.textoDetalle(), /Prioridad: Sin prioridad/);
        assert.equal(e.consultas().length, 1);
        assert.equal(e.storage.has('sesion'), true);
        assert.deepEqual(e.reemplazos, []);
        assert.equal(e.elemento('#formulario-prioridad').attributes['aria-busy'], 'false');
    }
});

test('un fallo de red desbloquea el formulario y permite un reintento explícito', async () => {
    let intentos = 0;
    const e = detalleDePrueba({
        guardar: async () => {
            if (++intentos === 1) throw new Error('Sin conexión');
            return respuesta(200, { ...incidenteBase, prioridad: 'BAJA' });
        },
    });
    await e.abrir();
    e.elemento('#prioridad').value = 'BAJA';
    await e.enviar();
    assert.match(e.elemento('#mensaje-prioridad').textContent, /No se pudo conectar/);
    assert.equal(e.elemento('#guardar-prioridad').disabled, false);
    assert.equal(e.puts().length, 1);
    e.elemento('#prioridad').value = 'BAJA';
    await e.enviar();
    assert.equal(e.puts().length, 2);
    assert.match(e.textoDetalle(), /Prioridad: BAJA/);
    assert.equal(e.elemento('#mensaje-prioridad').textContent, 'Prioridad guardada correctamente.');
});

test('un 404 al guardar oculta el panel y descarta el incidente anterior', async () => {
    const e = detalleDePrueba({
        guardar: async () => respuesta(404, { message: 'El incidente no existe' }),
    });
    await e.abrir();
    e.elemento('#prioridad').value = 'ALTA';
    await e.enviar();
    assert.equal(e.elemento('#detalle-incidente').textContent, 'El incidente no existe');
    assert.equal(e.elemento('#panel-prioridad').hidden, true);
    await e.enviar();
    assert.equal(e.puts().length, 1);
});

test('un 401 al guardar elimina la sesión y redirige al login', async () => {
    const e = detalleDePrueba({ guardar: async () => respuesta(401, { message: 'Token inválido o vencido' }) });
    await e.abrir();
    e.elemento('#prioridad').value = 'ALTA';
    await e.enviar();
    assert.equal(e.storage.has('sesion'), false);
    assert.deepEqual(e.reemplazos, ['login.html']);
    assert.match(e.elemento('#mensaje-prioridad').textContent, /sesión expiró/);
    assert.doesNotMatch(e.textoDetalle(), /Prioridad: ALTA/);
});

test('un incidente inexistente al cargar no habilita el formulario', async () => {
    const e = detalleDePrueba({ consultar: async () => respuesta(404, { message: 'El incidente no existe' }) });
    await e.abrir();
    assert.equal(e.elemento('#detalle-incidente').textContent, 'El incidente no existe');
    assert.equal(e.elemento('#panel-prioridad').hidden, true);
    assert.equal(e.elemento('#guardar-prioridad').disabled, true);
    await e.enviar();
    assert.equal(e.puts().length, 0);
});

test('un identificador inválido no consulta la API ni permite enviar prioridad', async () => {
    const e = detalleDePrueba({ ruta: 'incidente-detalle.html?id=abc' });
    await e.abrir();
    assert.match(e.elemento('#detalle-incidente').textContent, /identificador.*no es válido/);
    assert.equal(e.llamadas.length, 0);
    assert.equal(e.elemento('#panel-prioridad').hidden, true);
    await e.enviar();
    assert.equal(e.puts().length, 0);
});
