import test from 'node:test';
import assert from 'node:assert/strict';
import { entorno, respuesta } from './helpers/entorno.js';

const reporte = {
    id: 25, descripcion: 'Reporte local de estados', latitud: 19.43, longitud: -99.13,
    estado: 'EN_ATENCION', prioridad: 'MEDIA', usuarioId: 7, tipoIncidenteId: 5,
    fechaHoraReporte: '2026-12-03T12:00:00Z', motivoCancelacion: null,
};
const flota = [11, 12, 13, 14, 15].map(id => ({
    id, nombre: `Unidad ${id}`, estado: 'OPERATIVA', servicioApoyoId: 2,
    latitud: null, longitud: null,
}));
const historial = ['ASIGNADA', 'EN_ATENCION', 'FINALIZADA', 'CANCELADA'].map((estado, indice) => ({
    id: 100 + indice, incidenteId: 25, unidadId: 11 + indice, estado, operadorId: 8,
    fechaHoraAsignacion: '2026-12-03T13:00:00Z',
    motivoCancelacion: estado === 'CANCELADA' ? 'Cancelación anterior' : null,
}));
const turno = () => new Promise(resolve => setImmediate(resolve));
const texto = nodo => [nodo.textContent, ...nodo.children.map(texto)].join(' ');
const descendientes = nodo => nodo.children.flatMap(hijo => [hijo, ...descendientes(hijo)]);
function diferida() {
    let resolver;
    const promesa = new Promise(resolve => { resolver = resolve; });
    return { promesa, resolver };
}

async function escenario({ rol = 'operador', incidente = reporte, unidades = flota, interceptar } = {}) {
    const estado = {
        incidente: { ...incidente }, unidades: unidades.map(u => ({ ...u })),
        asignaciones: historial.map(a => ({ ...a })),
    };
    function cambiar(id, datos) {
        const asignacion = estado.asignaciones.find(a => a.id === id);
        Object.assign(asignacion, { estado: datos.estado, motivoCancelacion: datos.motivoCancelacion ?? null });
        return { ...asignacion };
    }
    const e = entorno({
        usuario: { name: 'Cuenta de prueba', role: rol }, ruta: 'incidente-detalle.html?id=25',
        fetch: async (urlTexto, opciones) => {
            const url = new URL(urlTexto);
            const personalizada = await interceptar?.({ url, opciones, estado, cambiar });
            if (personalizada !== undefined) return personalizada;
            const destino = /^\/api\/asignaciones\/(\d+)\/estado$/.exec(url.pathname);
            if (destino && opciones.method === 'PUT') {
                return respuesta(200, cambiar(Number(destino[1]), JSON.parse(opciones.body)));
            }
            if (url.pathname === '/api/asignaciones' && opciones.method === 'POST') {
                const datos = JSON.parse(opciones.body);
                const creada = { ...historial[0], id: 110, unidadId: datos.unidadId };
                estado.asignaciones.push(creada);
                return respuesta(201, { ...creada });
            }
            if (url.pathname === '/api/asignaciones') return respuesta(200, estado.asignaciones.map(a => ({ ...a })));
            if (url.pathname === '/api/unidades/disponibles') {
                const ocupadas = new Set(estado.asignaciones.filter(a => ['ASIGNADA', 'EN_ATENCION'].includes(a.estado)).map(a => a.unidadId));
                return respuesta(200, estado.unidades.filter(u => u.estado === 'OPERATIVA' && !ocupadas.has(u.id)));
            }
            if (url.pathname === '/api/incidentes/25') return respuesta(200, { ...estado.incidente });
            if (url.pathname === '/api/tipos-incidente') return respuesta(200, [{ id: 5, nombre: 'Obstáculo' }]);
            if (url.pathname === '/api/incidentes/25/prioridad') {
                estado.incidente.prioridad = JSON.parse(opciones.body).prioridad;
                return respuesta(200, { ...estado.incidente });
            }
            throw new Error(`Petición no prevista: ${opciones.method} ${url.pathname}`);
        },
    });
    const crear = e.sandbox.document.createElement;
    e.sandbox.document.createElement = etiqueta => {
        const nodo = crear(etiqueta);
        nodo.tagName = etiqueta.toUpperCase();
        return nodo;
    };
    e.elemento('#titulo-detalle').textContent = 'Detalle del incidente';
    await e.importar('incidente-detalle.js');
    await turno();
    function tarjeta(id) {
        return e.elemento('#lista-asignaciones').children.find(n => n.children[0].textContent === `Asignación #${id}`);
    }
    function boton(id, nombre) {
        const control = descendientes(tarjeta(id)).find(n => n.tagName === 'BUTTON' && n.textContent === nombre);
        assert.ok(control, `Debe existir ${nombre} en la asignación ${id}`);
        return control;
    }
    function formulario(id) { return descendientes(tarjeta(id)).find(n => n.tagName === 'FORM'); }
    function motivo(id) { return descendientes(tarjeta(id)).find(n => n.tagName === 'TEXTAREA'); }
    return {
        ...e, estado, tarjeta, boton, formulario, motivo,
        controles(id) { return tarjeta(id) ? descendientes(tarjeta(id)).filter(n => n.tagName === 'BUTTON') : []; },
        abrirCancelacion(id = 100) { return boton(id, 'Cancelar asignación').click(); },
        escribirMotivo(valor, id = 100) { motivo(id).value = valor; motivo(id).input(); },
        confirmar(id = 100) { return formulario(id).submit({ preventDefault() {} }); },
        actualizar() { return e.elemento('#actualizar-asignaciones').click(); },
        puts() { return e.llamadas.filter(([url, opciones]) => opciones.method === 'PUT' && new URL(url).pathname.startsWith('/api/asignaciones/')); },
        texto(selector) { return texto(e.elemento(selector)); },
        elegir(id) {
            const casilla = descendientes(e.elemento('#unidades-disponibles')).find(n => n.type === 'checkbox' && n.value === String(id));
            assert.ok(casilla);
            casilla.checked = true;
            casilla.change();
        },
        disponibles() { return descendientes(e.elemento('#unidades-disponibles')).filter(n => n.type === 'checkbox').map(n => n.value); },
    };
}

test('estados envía PUT con Bearer y solo el cuerpo acordado, recortando el motivo', async () => {
    const e = entorno({ usuario: { name: 'Operador', role: 'operador' }, fetch: async () => respuesta(200, historial[0]) });
    const { actualizarEstadoAsignacion } = await e.importar('asignaciones-api.js');
    await actualizarEstadoAsignacion('100', 'EN_ATENCION');
    await actualizarEstadoAsignacion(101, 'FINALIZADA');
    await actualizarEstadoAsignacion(100, 'CANCELADA', '  Cambio de unidad  ');
    assert.deepEqual(e.llamadas.map(([url]) => url), [
        'https://api.example.test/api/asignaciones/100/estado',
        'https://api.example.test/api/asignaciones/101/estado',
        'https://api.example.test/api/asignaciones/100/estado',
    ]);
    assert.deepEqual(e.llamadas.map(([, o]) => JSON.parse(o.body)), [
        { estado: 'EN_ATENCION' }, { estado: 'FINALIZADA' }, { estado: 'CANCELADA', motivoCancelacion: 'Cambio de unidad' },
    ]);
    for (const [, opciones] of e.llamadas) {
        assert.equal(opciones.method, 'PUT');
        assert.equal(opciones.headers.Authorization, 'Bearer token-prueba');
        assert.equal(opciones.headers['Content-Type'], 'application/json');
    }
});

test('datos inválidos de estado, motivo o ID no producen PUT', async () => {
    const e = entorno();
    const { actualizarEstadoAsignacion: cambiar } = await e.importar('asignaciones-api.js');
    for (const id of [0, -1, '', 'abc', '9007199254740993']) assert.throws(() => cambiar(id, 'EN_ATENCION'), /identificador/);
    for (const estado of ['ASIGNADA', 'finalizada', '', null]) assert.throws(() => cambiar(100, estado), /estado válido/);
    for (const motivo of [null, '', '   ', 22]) assert.throws(() => cambiar(100, 'CANCELADA', motivo), /motivo.*obligatorio/);
    for (const estado of ['EN_ATENCION', 'FINALIZADA']) assert.throws(() => cambiar(100, estado, ''), /solo se permite/);
    assert.equal(e.llamadas.length, 0);
});

test('solo el operador recibe acciones correspondientes al estado y las cerradas son de consulta', async () => {
    const e = await escenario();
    assert.deepEqual(e.controles(100).slice(0, 2).map(n => n.textContent), ['Iniciar atención', 'Cancelar asignación']);
    assert.deepEqual(e.controles(101).slice(0, 2).map(n => n.textContent), ['Finalizar atención', 'Cancelar asignación']);
    assert.equal(e.controles(102).length, 0);
    assert.equal(e.controles(103).length, 0);
    for (const rol of ['ciudadano', 'administrador']) {
        const lectura = await escenario({ rol });
        assert.equal(lectura.controles(100).length, 0);
        assert.match(lectura.texto('#lista-asignaciones'), /Cancelación anterior/);
        assert.equal(lectura.puts().length, 0);
    }
    for (const estado of ['FINALIZADO', 'CANCELADO']) {
        const cerrado = await escenario({ incidente: { ...reporte, estado } });
        assert.ok(cerrado.controles(100).every(n => n.disabled));
        await cerrado.boton(100, 'Iniciar atención').click();
        assert.equal(cerrado.puts().length, 0);
    }
});

test('iniciar atención refresca historial, disponibles y detalle sin cambiar identidad ni cerrar el incidente', async () => {
    const e = await escenario();
    const consultas = e.llamadas.length;
    await e.boton(100, 'Iniciar atención').click();
    assert.equal(e.estado.asignaciones[0].estado, 'EN_ATENCION');
    assert.equal(e.estado.asignaciones[0].operadorId, 8);
    assert.equal(e.estado.asignaciones[0].fechaHoraAsignacion, historial[0].fechaHoraAsignacion);
    assert.equal(e.estado.incidente.estado, 'EN_ATENCION');
    assert.ok(!e.disponibles().includes('11'));
    assert.ok(e.controles(100).some(n => n.textContent === 'Finalizar atención'));
    assert.match(e.texto('#mensaje-estado-asignacion'), /actualizada a EN_ATENCION/);
    const refrescadas = e.llamadas.slice(consultas).filter(([, o]) => o.method === 'GET').map(([url]) => new URL(url).pathname);
    for (const ruta of ['/api/asignaciones', '/api/unidades/disponibles', '/api/incidentes/25']) assert.ok(refrescadas.includes(ruta));
    assert.equal(e.puts().length, 1);
});

test('finalizar exige confirmación, libera la unidad y mantiene el incidente abierto', async () => {
    const e = await escenario();
    await e.boton(101, 'Finalizar atención').click();
    assert.equal(e.formulario(101).hidden, false);
    assert.equal(e.motivo(101).required, false);
    assert.equal(e.puts().length, 0);
    await e.boton(101, 'Volver').click();
    assert.equal(e.formulario(101).hidden, true);
    assert.equal(e.puts().length, 0);
    await e.boton(101, 'Finalizar atención').click();
    await e.confirmar(101);
    assert.equal(e.estado.asignaciones[1].estado, 'FINALIZADA');
    assert.equal(e.controles(101).length, 0);
    assert.ok(e.disponibles().includes('12'));
    assert.equal(e.estado.incidente.estado, 'EN_ATENCION');
    assert.deepEqual(JSON.parse(e.puts()[0][1].body), { estado: 'FINALIZADA' });
});

test('cancelar exige motivo y confirmación y muestra el motivo como texto sin alterar identidad', async () => {
    const e = await escenario();
    await e.abrirCancelacion();
    assert.equal(e.motivo(100).required, true);
    e.escribirMotivo('   ');
    await e.confirmar();
    assert.equal(e.puts().length, 0);
    assert.match(texto(e.formulario(100)), /motivo.*obligatorio/);
    const motivo = '<img src=x onerror=alert(1)> Unidad requerida en otro sitio';
    e.escribirMotivo(`  ${motivo}  `);
    await e.confirmar();
    assert.equal(e.estado.asignaciones[0].motivoCancelacion, motivo);
    assert.equal(e.estado.asignaciones[0].operadorId, historial[0].operadorId);
    assert.equal(e.estado.asignaciones[0].fechaHoraAsignacion, historial[0].fechaHoraAsignacion);
    assert.equal(e.estado.incidente.estado, 'EN_ATENCION');
    assert.ok(e.disponibles().includes('11'));
    assert.match(e.texto('#lista-asignaciones'), /<img src=x onerror=alert\(1\)>/);
    assert.equal(descendientes(e.tarjeta(100)).some(n => n.tagName === 'IMG'), false);
});

test('cancelar una unidad fuera de servicio no la presenta como disponible', async () => {
    const e = await escenario({ unidades: flota.map(u => u.id === 11 ? { ...u, estado: 'FUERA_DE_SERVICIO' } : u) });
    await e.abrirCancelacion();
    e.escribirMotivo('Retiro por avería');
    await e.confirmar();
    assert.equal(e.estado.asignaciones[0].estado, 'CANCELADA');
    assert.equal(e.disponibles().includes('11'), false);
});

test('un cambio de estado en curso bloquea prioridad, asignaciones nuevas y envíos duplicados', async () => {
    const pendiente = diferida();
    const e = await escenario({ interceptar: async ({ opciones, url, cambiar }) => {
        if (opciones.method === 'PUT' && url.pathname === '/api/asignaciones/100/estado') {
            await pendiente.promesa;
            return respuesta(200, cambiar(100, JSON.parse(opciones.body)));
        }
    } });
    const inicio = e.boton(100, 'Iniciar atención');
    const guardando = inicio.click();
    assert.equal(e.elemento('#guardar-prioridad').disabled, true);
    assert.equal(e.elemento('#campos-asignacion').disabled, true);
    assert.equal(e.elemento('#actualizar-asignaciones').disabled, true);
    assert.equal(e.boton(101, 'Finalizar atención').disabled, true);
    await inicio.click();
    await e.elemento('#formulario-asignaciones').submit({ preventDefault() {} });
    e.elemento('#prioridad').value = 'ALTA';
    await e.elemento('#formulario-prioridad').submit({ preventDefault() {} });
    assert.equal(e.puts().length, 1);
    assert.equal(e.llamadas.some(([, o]) => o.method === 'POST'), false);
    pendiente.resolver();
    await guardando;
    assert.equal(e.elemento('#guardar-prioridad').disabled, false);
    assert.equal(e.elemento('#actualizar-asignaciones').disabled, false);
});

test('guardar prioridad o crear asignaciones impide cambiar estados simultáneamente', async () => {
    for (const operacion of ['prioridad', 'crear']) {
        const pendiente = diferida();
        const e = await escenario({ interceptar: async ({ opciones, url }) => {
            if ((operacion === 'prioridad' && url.pathname.endsWith('/prioridad')) ||
                (operacion === 'crear' && opciones.method === 'POST')) await pendiente.promesa;
        } });
        let guardando;
        if (operacion === 'prioridad') {
            e.elemento('#prioridad').value = 'ALTA';
            guardando = e.elemento('#formulario-prioridad').submit({ preventDefault() {} });
        } else {
            e.elegir(15);
            guardando = e.elemento('#formulario-asignaciones').submit({ preventDefault() {} });
        }
        assert.equal(e.boton(100, 'Iniciar atención').disabled, true);
        await e.boton(100, 'Iniciar atención').click();
        assert.equal(e.puts().length, 0);
        pendiente.resolver();
        await guardando;
    }
});

test('un 409 conserva message, refresca el estado que ganó y no repite la petición', async () => {
    const e = await escenario({ interceptar: ({ opciones, cambiar }) => {
        if (opciones.method === 'PUT') {
            cambiar(100, { estado: 'CANCELADA', motivoCancelacion: 'Otro operador canceló' });
            return respuesta(409, { message: 'La asignación ya está cerrada' });
        }
    } });
    await e.boton(100, 'Iniciar atención').click();
    assert.match(e.texto('#mensaje-estado-asignacion'), /La asignación ya está cerrada/);
    assert.match(e.texto('#lista-asignaciones'), /Otro operador canceló/);
    assert.equal(e.controles(100).length, 0);
    assert.equal(e.puts().length, 1);
});

test('401 y 403 bloquean el cambio y no generan consultas protegidas posteriores', async () => {
    for (const status of [401, 403]) {
        const e = await escenario({ interceptar: ({ opciones }) => opciones.method === 'PUT'
            ? respuesta(status, { message: 'La cuenta no está activa o su rol cambió' }) : undefined });
        await e.boton(100, 'Iniciar atención').click();
        const indice = e.llamadas.findIndex(([, o]) => o.method === 'PUT');
        assert.equal(e.llamadas.length, indice + 1);
        assert.equal(e.storage.has('sesion'), false);
        assert.ok(e.reemplazos.includes('login.html'));
        assert.ok(e.controles(101).every(n => n.disabled));
        assert.match(e.texto('#mensaje-estado-asignacion'), status === 401 ? /sesión expiró/ : /cuenta no está activa/);
    }
});

test('un 400 conserva el formulario y su motivo para una corrección explícita', async () => {
    let rechazar = true;
    const e = await escenario({ interceptar: ({ opciones }) => opciones.method === 'PUT' && rechazar
        ? respuesta(400, { message: 'Motivo rechazado por el servidor' }) : undefined });
    await e.abrirCancelacion();
    e.escribirMotivo('Motivo inicial');
    await e.confirmar();
    assert.equal(e.formulario(100).hidden, false);
    assert.equal(e.motivo(100).value, 'Motivo inicial');
    assert.match(e.texto('#mensaje-estado-asignacion'), /Motivo rechazado/);
    rechazar = false;
    e.escribirMotivo('Motivo corregido');
    await e.confirmar();
    assert.equal(e.estado.asignaciones[0].motivoCancelacion, 'Motivo corregido');
    assert.equal(e.puts().length, 2);
});

test('un 404 actualiza el historial y retira una asignación que ya no existe', async () => {
    const e = await escenario({ interceptar: ({ opciones, estado }) => {
        if (opciones.method === 'PUT') {
            estado.asignaciones = estado.asignaciones.filter(a => a.id !== 100);
            return respuesta(404, { message: 'La asignación no existe' });
        }
    } });
    await e.boton(100, 'Iniciar atención').click();
    assert.equal(e.tarjeta(100), undefined);
    assert.match(e.texto('#mensaje-estado-asignacion'), /La asignación no existe/);
});

test('respuesta perdida o no verificable se reconcilia sin reenviar ni anunciar un cambio no confirmado', async () => {
    for (const respuestaIncorrecta of [false, true]) {
        const e = await escenario({ interceptar: ({ opciones, cambiar }) => {
            if (opciones.method === 'PUT') {
                const actualizada = cambiar(100, JSON.parse(opciones.body));
                if (respuestaIncorrecta) return respuesta(200, { ...actualizada, id: 999 });
                throw new Error('Respuesta perdida después del guardado');
            }
        } });
        await e.boton(100, 'Iniciar atención').click();
        assert.equal(e.puts().length, 1);
        assert.match(e.texto('#mensaje-estado-asignacion'), /No se recibió una confirmación/);
        assert.match(e.texto('#mensaje-estado-asignacion'), /está EN_ATENCION/);
        assert.ok(e.controles(100).some(n => n.textContent === 'Finalizar atención' && !n.disabled));
    }
});

test('fallo de red sin guardado permite reintentar solo tras consultar y una nueva confirmación', async () => {
    let perder = true;
    const e = await escenario({ interceptar: ({ opciones }) => {
        if (opciones.method === 'PUT' && perder) throw new Error('Sin conexión');
    } });
    await e.abrirCancelacion();
    e.escribirMotivo('Cambio de cobertura');
    await e.confirmar();
    assert.equal(e.puts().length, 1);
    assert.equal(e.estado.asignaciones[0].estado, 'ASIGNADA');
    assert.match(e.texto('#mensaje-estado-asignacion'), /está ASIGNADA/);
    perder = false;
    await e.abrirCancelacion();
    assert.equal(e.motivo(100).value, 'Cambio de cobertura');
    assert.equal(e.puts().length, 1);
    await e.confirmar();
    assert.equal(e.puts().length, 2);
    assert.equal(e.estado.asignaciones[0].estado, 'CANCELADA');
});

test('si falla la reconsulta se bloquean nuevas mutaciones hasta actualizar correctamente', async () => {
    let sinBase = false;
    const e = await escenario({ interceptar: ({ opciones }) => {
        if (opciones.method === 'PUT') {
            sinBase = true;
            throw new Error('Tiempo de espera agotado');
        }
        if (sinBase) return respuesta(503, { message: 'Base no disponible' });
    } });
    await e.boton(100, 'Iniciar atención').click();
    assert.equal(e.puts().length, 1);
    assert.equal(e.elemento('#campos-asignacion').disabled, true);
    assert.match(e.texto('#mensaje-estado-asignacion'), /Actualiza la información/);
    sinBase = false;
    await e.actualizar();
    assert.match(e.texto('#mensaje-estado-asignacion'), /está ASIGNADA/);
    assert.equal(e.boton(100, 'Iniciar atención').disabled, false);
    assert.equal(e.puts().length, 1);
});

test('un 200 seguido de fallo de actualización conserva el éxito y bloquea datos obsoletos', async () => {
    let guardado = false;
    const e = await escenario({ interceptar: ({ opciones, url, cambiar }) => {
        if (opciones.method === 'PUT') {
            guardado = true;
            return respuesta(200, cambiar(100, JSON.parse(opciones.body)));
        }
        if (guardado && url.pathname === '/api/incidentes/25') return respuesta(503, { message: 'Detalle temporalmente no disponible' });
    } });
    await e.boton(100, 'Iniciar atención').click();
    assert.match(e.texto('#mensaje-estado-asignacion'), /actualizada a EN_ATENCION/);
    assert.match(e.texto('#mensaje-estado-asignacion'), /Actualiza la información/);
    assert.ok(e.controles(100).every(n => n.disabled));
    assert.equal(e.puts().length, 1);
});

test('un 503 del cambio se informa y reconsulta sin reintentar ni anunciar éxito', async () => {
    const e = await escenario({ interceptar: ({ opciones }) => opciones.method === 'PUT'
        ? respuesta(503, { message: 'No se pudo completar la operación en la base de datos. Intenta de nuevo' }) : undefined });
    await e.boton(100, 'Iniciar atención').click();
    assert.equal(e.puts().length, 1);
    assert.equal(e.estado.asignaciones[0].estado, 'ASIGNADA');
    assert.match(e.texto('#mensaje-estado-asignacion'), /No se pudo completar la operación/);
    assert.equal(e.boton(100, 'Iniciar atención').disabled, false);
    assert.equal(e.llamadas.slice(-2).every(([, opciones]) => opciones.method === 'GET'), true);
});
