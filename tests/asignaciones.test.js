import test from 'node:test';
import assert from 'node:assert/strict';
import { entorno, respuesta } from './helpers/entorno.js';

const reporte = {
    id: 25, descripcion: 'Reporte de asignaciones', latitud: 19.43, longitud: -99.13,
    estado: 'PENDIENTE', prioridad: 'ALTA', tipoIncidenteId: 5,
    fechaHoraReporte: '2026-12-02T12:00:00Z', usuarioId: 7, motivoCancelacion: null,
};
const flota = [11, 12, 13].map(id => ({ id, nombre: `Unidad ${id}`, estado: 'OPERATIVA', latitud: null, longitud: null, servicioApoyoId: 2 }));
const turno = () => new Promise(resolve => setImmediate(resolve));

function diferida() {
    let resolver;
    const promesa = new Promise(resolve => { resolver = resolve; });
    return { promesa, resolver };
}

function texto(nodo) {
    return [nodo.textContent, ...nodo.children.map(texto)].join(' ');
}

function descendientes(nodo) {
    return nodo.children.flatMap(hijo => [hijo, ...descendientes(hijo)]);
}

async function escenario({ rol = 'operador', incidente = reporte, unidades = flota, asignaciones = [], interceptar, cargar = true, integrado = false } = {}) {
    const estado = {
        incidente: { ...incidente }, unidades: unidades.map(u => ({ ...u })),
        asignaciones: asignaciones.map(a => ({ ...a })), actualizaciones: 0,
    };
    function registrar(unidadId) {
        const asignacion = {
            id: 100 + estado.asignaciones.length, incidenteId: estado.incidente.id, unidadId,
            operadorId: 8, estado: 'ASIGNADA', fechaHoraAsignacion: '2026-12-02T18:00:00Z', motivoCancelacion: null,
        };
        estado.asignaciones.push(asignacion);
        estado.unidades = estado.unidades.filter(u => u.id !== unidadId);
        estado.incidente.estado = 'EN_ATENCION';
        return asignacion;
    }
    const e = entorno({
        usuario: { name: 'Cuenta de prueba', role: rol }, ruta: 'incidente-detalle.html?id=25',
        fetch: async (urlTexto, opciones) => {
            const url = new URL(urlTexto);
            const contexto = { url, opciones, estado, registrar };
            const personalizada = await interceptar?.(contexto);
            if (personalizada !== undefined) return personalizada;
            if (url.pathname === '/api/asignaciones' && opciones.method === 'POST') {
                return respuesta(201, registrar(JSON.parse(opciones.body).unidadId));
            }
            if (url.pathname === '/api/asignaciones') return respuesta(200, estado.asignaciones.map(a => ({ ...a })));
            if (url.pathname === '/api/unidades/disponibles') return respuesta(200, estado.unidades.map(u => ({ ...u })));
            if (url.pathname === '/api/incidentes/25') return respuesta(200, { ...estado.incidente });
            if (url.pathname === '/api/tipos-incidente') return respuesta(200, [{ id: 5, nombre: 'Obstáculo' }]);
            if (url.pathname === '/api/incidentes/25/prioridad') {
                estado.incidente.prioridad = JSON.parse(opciones.body).prioridad;
                return respuesta(200, { ...estado.incidente });
            }
            throw new Error(`Petición no prevista: ${opciones.method} ${url.pathname}`);
        },
    });
    const bloqueos = [];
    const { crearPanelAsignaciones } = await e.importar('asignaciones-incidente.js');
    let panel;
    if (integrado) {
        await e.importar('incidente-detalle.js');
        await turno();
    } else {
        panel = crearPanelAsignaciones({
            rol, formatearFecha: fecha => fecha ?? 'No registrada',
            actualizarIncidente: async () => {
                estado.actualizaciones++;
                return (await e.importar('api.js')).api.get('/api/incidentes/25');
            },
            alCambiarBloqueo: valor => bloqueos.push(valor),
        });
        if (cargar) await panel.cargar(estado.incidente);
    }
    return {
        ...e, estado, panel, bloqueos,
        elegir(id, marcado = true) {
            const control = descendientes(e.elemento('#unidades-disponibles')).find(n => n.type === 'checkbox' && n.value === String(id));
            assert.ok(control, `Debe existir la unidad ${id}`);
            control.checked = marcado;
            control.change();
        },
        enviar() { return e.elemento('#formulario-asignaciones').submit({ preventDefault() {} }); },
        actualizar() { return e.elemento('#actualizar-asignaciones').click(); },
        posts() { return e.llamadas.filter(([, opciones]) => opciones.method === 'POST'); },
        getAsignaciones() { return e.llamadas.filter(([url, opciones]) => opciones.method === 'GET' && new URL(url).pathname === '/api/asignaciones'); },
        texto(selector) { return texto(e.elemento(selector)); },
    };
}

test('asignaciones usa las rutas acordadas, Bearer y solo los IDs numéricos al crear', async () => {
    const e = entorno({ usuario: { name: 'Operador', role: 'operador' }, fetch: async (url, opciones) => respuesta(200, opciones.method === 'GET' ? [] : { id: 100 }) });
    const api = await e.importar('asignaciones-api.js');
    await api.obtenerAsignacionesDelIncidente(25);
    await api.obtenerUnidadesDisponibles();
    await api.crearAsignacion('25', '11');
    assert.deepEqual(e.llamadas.map(([url]) => url), [
        'https://api.example.test/api/asignaciones?incidenteId=25',
        'https://api.example.test/api/unidades/disponibles',
        'https://api.example.test/api/asignaciones',
    ]);
    const opciones = e.llamadas[2][1];
    assert.deepEqual(JSON.parse(opciones.body), { incidenteId: 25, unidadId: 11 });
    assert.equal(opciones.headers.Authorization, 'Bearer token-prueba');
    assert.equal(opciones.headers['Content-Type'], 'application/json');
});

test('IDs inválidos o imprecisos no generan POST de asignación', async () => {
    const e = entorno();
    const api = await e.importar('asignaciones-api.js');
    for (const id of [0, -1, '', 'abc', '9007199254740993']) {
        assert.throws(() => api.crearAsignacion(25, id), /identificador.*no es válido/);
    }
    assert.equal(e.llamadas.length, 0);
});

test('rechaza un historial de otro incidente o respuestas que no son listas', async () => {
    for (const datos of [[{ id: 9, incidenteId: 99 }], { message: 'Formato ajeno' }]) {
        const e = entorno({ fetch: async () => respuesta(200, datos) });
        const api = await e.importar('asignaciones-api.js');
        await assert.rejects(api.obtenerAsignacionesDelIncidente(25), /No se pudo/);
    }
});

test('ciudadano y administrador leen el historial sin consultar disponibles ni crear', async () => {
    const historial = [{ id: 4, incidenteId: 25, unidadId: 11, estado: 'CANCELADA', motivoCancelacion: 'Cambio de unidad', fechaHoraAsignacion: null }];
    for (const rol of ['ciudadano', 'administrador']) {
        const e = await escenario({ rol, asignaciones: historial });
        assert.match(e.texto('#lista-asignaciones'), /Asignación #4/);
        assert.match(e.texto('#lista-asignaciones'), /Cambio de unidad/);
        assert.equal(e.elemento('#seleccion-unidades').hidden, true);
        assert.equal(e.llamadas.some(([url]) => url.endsWith('/api/unidades/disponibles')), false);
        await e.enviar();
        assert.equal(e.posts().length, 0);
    }
});

test('listas vacías reales se muestran sin unidades de demostración ni botón habilitado', async () => {
    const e = await escenario({ unidades: [] });
    assert.match(e.texto('#mensaje-asignaciones'), /todavía no tiene asignaciones/);
    assert.match(e.texto('#mensaje-unidades'), /No hay unidades disponibles/);
    assert.equal(e.elemento('#unidades-disponibles').children.length, 0);
    assert.equal(e.elemento('#asignar-unidades').disabled, true);
    await e.enviar();
    assert.equal(e.posts().length, 0);
});

test('falta de prioridad e incidentes cerrados impiden asignar incluso por envío directo', async () => {
    for (const incidente of [{ ...reporte, prioridad: null }, { ...reporte, estado: 'FINALIZADO' }, { ...reporte, estado: 'CANCELADO' }]) {
        const e = await escenario({ incidente });
        e.elegir(11);
        await e.enviar();
        assert.equal(e.elemento('#campos-asignacion').disabled, true);
        assert.equal(e.posts().length, 0);
        assert.match(e.texto('#aviso-asignacion'), /prioridad|cerrado/);
    }
});

test('crea dos asignaciones independientes y refresca detalle, historial y disponibles', async () => {
    const e = await escenario();
    e.elegir(11);
    e.elegir(12);
    await e.enviar();
    assert.deepEqual(e.posts().map(([, opciones]) => JSON.parse(opciones.body).unidadId), [11, 12]);
    assert.equal(e.estado.asignaciones.length, 2);
    assert.equal(e.estado.actualizaciones, 1);
    assert.equal(e.getAsignaciones().length, 2);
    assert.match(e.texto('#lista-asignaciones'), /Asignación #100/);
    assert.match(e.texto('#lista-asignaciones'), /Asignación #101/);
    assert.match(e.texto('#resultados-asignaciones'), /2 confirmadas/);
    assert.equal(e.elemento('#asignar-unidades').disabled, true);
    assert.equal(e.bloqueos.at(-1), false);
    assert.equal(e.estado.incidente.estado, 'EN_ATENCION');
});

test('un conflicto de unidad conserva éxitos, informa por unidad y continúa las restantes', async () => {
    const e = await escenario({ interceptar: ({ opciones, estado }) => {
        if (opciones.method === 'POST' && JSON.parse(opciones.body).unidadId === 12) {
            estado.unidades = estado.unidades.filter(u => u.id !== 12);
            return respuesta(409, { message: 'La unidad ya tiene una asignación activa' });
        }
    } });
    [11, 12, 13].forEach(id => e.elegir(id));
    await e.enviar();
    assert.equal(e.posts().length, 3);
    assert.deepEqual(e.estado.asignaciones.map(a => a.unidadId), [11, 13]);
    assert.match(e.texto('#resultados-asignaciones'), /2 confirmadas, 1 con error/);
    assert.match(e.texto('#resultados-asignaciones'), /Unidad 12.*ya tiene una asignación activa/);
    await e.actualizar();
    await e.enviar();
    assert.equal(e.posts().length, 3, 'Actualizar no reenvía las asignaciones confirmadas');
});

test('selección múltiple secuencial bloquea envíos duplicados y cambios durante el guardado', async () => {
    const espera = diferida();
    let primera = true;
    const e = await escenario({ interceptar: ({ opciones, registrar }) => {
        if (opciones.method === 'POST' && primera) {
            primera = false;
            return espera.promesa.then(() => respuesta(201, registrar(11)));
        }
    } });
    e.elegir(11);
    e.elegir(12);
    const envio = e.enviar();
    await turno();
    assert.equal(e.posts().length, 1, 'La segunda petición espera la primera');
    assert.equal(e.elemento('#campos-asignacion').disabled, true);
    assert.equal(e.elemento('#actualizar-asignaciones').disabled, true);
    assert.equal(e.elemento('#formulario-asignaciones').attributes['aria-busy'], 'true');
    await e.enviar();
    e.elegir(13);
    espera.resolver();
    await envio;
    assert.deepEqual(e.posts().map(([, opciones]) => JSON.parse(opciones.body).unidadId), [11, 12]);
    assert.equal(e.elemento('#formulario-asignaciones').attributes['aria-busy'], 'false');
});

test('401 y 403 detienen las restantes y no hacen consultas protegidas adicionales', async () => {
    for (const status of [401, 403]) {
        const e = await escenario({ interceptar: ({ opciones }) => opciones.method === 'POST' ? respuesta(status, { message: 'Acción no permitida' }) : undefined });
        [11, 12].forEach(id => e.elegir(id));
        const lecturas = e.llamadas.length;
        await e.enviar();
        assert.equal(e.posts().length, 1);
        assert.equal(e.llamadas.length, lecturas + 1);
        assert.equal(e.elemento('#asignar-unidades').disabled, true);
        assert.match(e.texto('#resultados-asignaciones'), /1 sin enviar/);
        assert.equal(e.storage.has('sesion'), status !== 401);
        if (status === 401) assert.deepEqual(e.reemplazos, ['login.html']);
    }
});

test('conflictos de incidente detienen la selección y refrescan estado y prioridad', async () => {
    for (const [cambio, message] of [
        [{ estado: 'CANCELADO' }, 'No se pueden asignar unidades a un incidente cerrado'],
        [{ prioridad: null }, 'El incidente debe tener prioridad antes de asignar unidades'],
    ]) {
        const e = await escenario({ interceptar: ({ opciones, estado }) => {
            if (opciones.method !== 'POST') return;
            Object.assign(estado.incidente, cambio);
            return respuesta(409, { message });
        } });
        [11, 12, 13].forEach(id => e.elegir(id));
        await e.enviar();
        assert.equal(e.posts().length, 1);
        assert.equal(e.estado.actualizaciones, 1);
        assert.equal(e.elemento('#asignar-unidades').disabled, true);
        assert.match(e.texto('#resultados-asignaciones'), /2 sin enviar/);
        assert.ok(e.texto('#resultados-asignaciones').includes(message));
    }
});

test('fallo de red con guardado realizado se reconcilia por historial y no se reenvía', async () => {
    const e = await escenario({ interceptar: ({ opciones, registrar }) => {
        if (opciones.method === 'POST') {
            registrar(JSON.parse(opciones.body).unidadId);
            throw new Error('Respuesta perdida');
        }
    } });
    e.elegir(11);
    e.elegir(12);
    await e.enviar();
    assert.equal(e.posts().length, 1);
    assert.equal(e.estado.asignaciones.length, 1);
    assert.match(e.texto('#resultados-asignaciones'), /Asignación #100 encontrada/);
    assert.match(e.texto('#resultados-asignaciones'), /1 confirmadas/);
    assert.equal(descendientes(e.elemento('#unidades-disponibles')).some(n => n.type === 'checkbox' && n.value === '11'), false);
});

test('fallo de red sin guardado no reintenta hasta una nueva acción del operador', async () => {
    let fallo = true;
    const e = await escenario({ interceptar: ({ opciones }) => {
        if (opciones.method === 'POST' && fallo) { fallo = false; throw new Error('Sin red'); }
    } });
    e.elegir(11);
    await e.enviar();
    assert.equal(e.posts().length, 1);
    assert.equal(e.getAsignaciones().length, 2);
    assert.match(e.texto('#resultados-asignaciones'), /No se encontró una asignación nueva/);
    await e.enviar();
    assert.equal(e.posts().length, 2);
    assert.equal(e.estado.asignaciones.length, 1);
});

test('si falla la reconciliación se bloquea el reintento hasta actualizar correctamente', async () => {
    let falloLectura = false;
    const e = await escenario({ interceptar: ({ url, opciones }) => {
        if (opciones.method === 'POST') { falloLectura = true; throw new Error('Sin respuesta'); }
        if (falloLectura && url.pathname === '/api/asignaciones') return respuesta(503, { message: 'Base temporalmente no disponible' });
    } });
    e.elegir(11);
    await e.enviar();
    assert.equal(e.elemento('#asignar-unidades').disabled, true);
    await e.enviar();
    assert.equal(e.posts().length, 1);
    falloLectura = false;
    await e.actualizar();
    assert.equal(e.elemento('#asignar-unidades').disabled, false);
    assert.equal(e.posts().length, 1);
});

test('un error de detalle tras guardar conserva el éxito y bloquea información obsoleta', async () => {
    let fallarDetalle = true;
    const e = await escenario({ interceptar: ({ url }) => {
        if (fallarDetalle && url.pathname === '/api/incidentes/25') return respuesta(503, { message: 'No se pudo actualizar el incidente' });
    } });
    e.elegir(11);
    await e.enviar();
    assert.equal(e.estado.asignaciones.length, 1);
    assert.match(e.texto('#resultados-asignaciones'), /Asignación #100 registrada/);
    assert.equal(e.elemento('#asignar-unidades').disabled, true);
    fallarDetalle = false;
    await e.actualizar();
    e.elegir(12);
    await e.enviar();
    assert.deepEqual(e.posts().map(([, opciones]) => JSON.parse(opciones.body).unidadId), [11, 12]);
});

test('errores de disponibles no impiden leer historial y un 503 de creación no promete éxito', async () => {
    const historial = [{ id: 10, incidenteId: 25, unidadId: 90, estado: 'FINALIZADA' }];
    const sinDisponibles = await escenario({ asignaciones: historial, interceptar: ({ url }) => url.pathname === '/api/unidades/disponibles' ? respuesta(503, { message: 'No se pudieron cargar unidades' }) : undefined });
    assert.match(sinDisponibles.texto('#lista-asignaciones'), /Asignación #10/);
    assert.match(sinDisponibles.texto('#mensaje-unidades'), /No se pudieron cargar unidades/);
    assert.equal(sinDisponibles.elemento('#asignar-unidades').disabled, true);
    const fallaGuardado = await escenario({ interceptar: ({ opciones }) => opciones.method === 'POST' ? respuesta(503, { message: 'No se pudo completar la operación' }) : undefined });
    fallaGuardado.elegir(11);
    fallaGuardado.elegir(12);
    await fallaGuardado.enviar();
    assert.equal(fallaGuardado.posts().length, 1);
    assert.match(fallaGuardado.texto('#resultados-asignaciones'), /0 confirmadas, 1 con error/);
    assert.match(fallaGuardado.texto('#resultados-asignaciones'), /No se pudo completar la operación/);
});

test('una respuesta antigua no bloquea una carga más reciente del panel', async () => {
    const antigua = diferida();
    let primera = true;
    const e = await escenario({ cargar: false, interceptar: ({ url }) => {
        if (url.pathname === '/api/asignaciones' && primera) { primera = false; return antigua.promesa; }
    } });
    const cargaAnterior = e.panel.cargar(reporte);
    await turno();
    e.panel.ocultar();
    await e.panel.cargar({ ...reporte, prioridad: 'MEDIA' });
    e.elegir(11);
    antigua.resolver(respuesta(200, []));
    await cargaAnterior;
    assert.equal(e.elemento('#panel-asignaciones').hidden, false);
    assert.equal(e.elemento('#asignar-unidades').disabled, false);
});

test('datos de API se muestran como texto y no se ofrecen unidades activas o fuera de servicio', async () => {
    const nombre = '<img src=x onerror=alert(1)>';
    const e = await escenario({
        unidades: [{ ...flota[0], nombre }, { ...flota[1], estado: 'FUERA_DE_SERVICIO' }, flota[2]],
        asignaciones: [{ id: 100, incidenteId: 25, unidadId: 13, estado: 'ASIGNADA' }],
    });
    assert.ok(e.texto('#unidades-disponibles').includes(nombre));
    const casillas = descendientes(e.elemento('#unidades-disponibles')).filter(n => n.type === 'checkbox');
    assert.deepEqual(casillas.map(n => n.value), ['11']);
    assert.equal(e.elemento('#unidades-disponibles').innerHTML, '');
});

test('el detalle bloquea prioridad durante una asignación y muestra el paso a EN_ATENCION', async () => {
    const espera = diferida();
    const e = await escenario({ integrado: true, interceptar: ({ opciones, registrar }) => opciones.method === 'POST' ? espera.promesa.then(() => respuesta(201, registrar(11))) : undefined });
    e.elegir(11);
    const envio = e.enviar();
    await turno();
    assert.equal(e.elemento('#guardar-prioridad').disabled, true);
    assert.equal(e.elemento('#prioridad').disabled, true);
    espera.resolver();
    await envio;
    assert.match(e.texto('#detalle-incidente'), /Estado: EN_ATENCION/);
    assert.equal(e.elemento('#guardar-prioridad').disabled, false);
    assert.match(e.texto('#lista-asignaciones'), /Asignación #100/);
});

test('guardar prioridad bloquea las asignaciones y habilita la selección tras la respuesta', async () => {
    const espera = diferida();
    const e = await escenario({ integrado: true, incidente: { ...reporte, prioridad: null }, interceptar: ({ url, opciones, estado }) => {
        if (url.pathname.endsWith('/prioridad') && opciones.method === 'PUT') {
            return espera.promesa.then(() => { estado.incidente.prioridad = 'MEDIA'; return respuesta(200, { ...estado.incidente }); });
        }
    } });
    e.elemento('#prioridad').value = 'MEDIA';
    const envio = e.elemento('#formulario-prioridad').submit({ preventDefault() {} });
    await turno();
    assert.equal(e.elemento('#campos-asignacion').disabled, true);
    await e.enviar();
    assert.equal(e.posts().length, 0);
    espera.resolver();
    await envio;
    e.elegir(11);
    assert.equal(e.elemento('#asignar-unidades').disabled, false);
});

test('una asignación encontrada aunque ya esté cerrada se desmarca y no se reenvía', async () => {
    const e = await escenario({ interceptar: ({ opciones, registrar, estado }) => {
        if (opciones.method !== 'POST') return;
        const nueva = registrar(11);
        nueva.estado = 'FINALIZADA';
        estado.unidades.push({ ...flota[0] });
        throw new Error('Se perdió la respuesta');
    } });
    e.elegir(11);
    await e.enviar();
    const casilla = descendientes(e.elemento('#unidades-disponibles')).find(n => n.type === 'checkbox' && n.value === '11');
    assert.ok(casilla);
    assert.equal(casilla.checked, false);
    assert.equal(e.elemento('#asignar-unidades').disabled, true);
    assert.match(e.texto('#resultados-asignaciones'), /encontrada al actualizar/);
    await e.enviar();
    assert.equal(e.posts().length, 1);
});
