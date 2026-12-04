import test from 'node:test';
import assert from 'node:assert/strict';
import { entorno, respuesta } from './helpers/entorno.js';

const reporte = {
    id: 25, descripcion: 'Reporte de cierre', latitud: 19.43, longitud: -99.13,
    prioridad: 'MEDIA', estado: 'EN_ATENCION', usuarioId: 7, tipoIncidenteId: 5,
    fechaHoraReporte: '2026-12-03T12:00:00Z', motivoCancelacion: null,
};
const finalizada = {
    id: 100, incidenteId: 25, unidadId: 11, estado: 'FINALIZADA', operadorId: 8,
    fechaHoraAsignacion: '2026-12-03T13:00:00Z', motivoCancelacion: null,
};
const turno = () => new Promise(resolve => setImmediate(resolve));
const texto = nodo => [nodo.textContent, ...nodo.children.map(texto)].join(' ');
const hijos = nodo => nodo.children.flatMap(h => [h, ...hijos(h)]);
function diferida() {
    let resolver;
    const promesa = new Promise(resolve => { resolver = resolve; });
    return { promesa, resolver };
}

async function escenario({ rol = 'operador', incidente = reporte, asignaciones = [finalizada], interceptar } = {}) {
    const estado = { incidente: { ...incidente }, asignaciones: asignaciones.map(a => ({ ...a })) };
    function cerrar(datos) {
        Object.assign(estado.incidente, { estado: datos.estado, motivoCancelacion: datos.motivoCancelacion ?? null });
        return { ...estado.incidente };
    }
    async function fetch(urlTexto, opciones) {
        const url = new URL(urlTexto);
        const controlada = await interceptar?.({ url, opciones, estado, cerrar });
        if (controlada !== undefined) return controlada;
        const datos = opciones.body ? JSON.parse(opciones.body) : null;
        if (url.pathname === '/api/incidentes/25/estado') return respuesta(200, cerrar(datos));
        if (url.pathname === '/api/incidentes/25/prioridad') {
            estado.incidente.prioridad = datos.prioridad;
            return respuesta(200, { ...estado.incidente });
        }
        if (url.pathname === '/api/incidentes/25') return respuesta(200, { ...estado.incidente });
        if (url.pathname === '/api/tipos-incidente') return respuesta(200, [{ id: 5, nombre: 'Avería' }]);
        if (url.pathname === '/api/asignaciones') {
            if (opciones.method === 'POST') {
                const nueva = { ...finalizada, id: 101, unidadId: datos.unidadId, estado: 'ASIGNADA' };
                estado.asignaciones.push(nueva);
                estado.incidente.estado = 'EN_ATENCION';
                return respuesta(201, nueva);
            }
            return respuesta(200, estado.asignaciones.map(a => ({ ...a })));
        }
        if (url.pathname === '/api/unidades/disponibles') return respuesta(200, [
            { id: 12, nombre: 'Unidad libre', estado: 'OPERATIVA', latitud: null, longitud: null, servicioApoyoId: 2 },
        ]);
        if (url.pathname === '/api/incidentes') return respuesta(200, [{ ...estado.incidente }]);
        if (url.pathname === '/api/incidentes/pendientes') return respuesta(200, estado.incidente.estado === 'PENDIENTE' ? [{ ...estado.incidente }] : []);
        throw new Error(`Petición no prevista: ${opciones.method} ${url.pathname}`);
    }
    const e = entorno({ usuario: { name: 'Cuenta de prueba', role: rol }, ruta: 'incidente-detalle.html?id=25&vista=en-atencion', fetch });
    e.elemento('#titulo-detalle').textContent = 'Detalle del incidente';
    e.elemento('#motivo-cancelacion-incidente').value = '';
    await e.importar('incidente-detalle.js');
    await turno();
    return {
        ...e, estado,
        abrir(destino = 'FINALIZADO') { return e.elemento(destino === 'FINALIZADO' ? '#solicitar-finalizacion' : '#solicitar-cancelacion').click(); },
        confirmar() { return e.elemento('#formulario-cierre-incidente').submit({ preventDefault() {} }); },
        escribir(valor) { e.elemento('#motivo-cancelacion-incidente').value = valor; },
        actualizar() { return e.elemento('#actualizar-asignaciones').click(); },
        cierres() { return e.llamadas.filter(([url, opciones]) => opciones.method === 'PUT' && new URL(url).pathname.endsWith('/25/estado')); },
        texto(selector) { return texto(e.elemento(selector)); },
        async lista(vista) {
            const lista = entorno({ usuario: { name: 'Operador', role: 'operador' }, ruta: `incidentes.html?vista=${vista}`, fetch });
            lista.sandbox.window.history = { replaceState() {} };
            await lista.importar('incidentes.js');
            await turno();
            return lista.elemento('#lista-incidentes').children;
        },
    };
}

test('cierre usa PUT, Bearer, destino exacto y motivo solo al cancelar', async () => {
    const e = entorno({ usuario: { name: 'Operador de prueba', role: 'operador' }, fetch: async () => respuesta(200, reporte) });
    const { cerrarIncidente } = await e.importar('cierre-incidente-api.js');
    await cerrarIncidente('25', 'FINALIZADO');
    await cerrarIncidente(25, 'CANCELADO', '  Reporte duplicado  ');
    assert.deepEqual(e.llamadas.map(([url]) => url), [
        'https://api.example.test/api/incidentes/25/estado', 'https://api.example.test/api/incidentes/25/estado',
    ]);
    assert.deepEqual(e.llamadas.map(([, o]) => JSON.parse(o.body)), [
        { estado: 'FINALIZADO' }, { estado: 'CANCELADO', motivoCancelacion: 'Reporte duplicado' },
    ]);
    for (const [, opciones] of e.llamadas) {
        assert.equal(opciones.method, 'PUT');
        assert.equal(opciones.headers.Authorization, 'Bearer token-prueba');
        assert.equal(opciones.headers['Content-Type'], 'application/json');
    }
});

test('IDs, destinos y motivos inválidos no envían cierre', async () => {
    const e = entorno();
    const { cerrarIncidente } = await e.importar('cierre-incidente-api.js');
    for (const id of [0, -1, 'x', '1/estado', '01', '9007199254740992']) assert.throws(() => cerrarIncidente(id, 'FINALIZADO'));
    for (const estado of ['ASIGNADA', 'FINALIZADA', 'finalizado', null, ' FINALIZADO']) assert.throws(() => cerrarIncidente(25, estado));
    for (const motivo of [null, '', '  ', 42]) assert.throws(() => cerrarIncidente(25, 'CANCELADO', motivo));
    assert.throws(() => cerrarIncidente(25, 'FINALIZADO', ''));
    assert.equal(e.llamadas.length, 0);
});

test('ciudadano y administrador no reciben cierre ni pueden enviarlo por submit directo', async () => {
    for (const rol of ['ciudadano', 'administrador']) {
        const e = await escenario({ rol });
        assert.equal(e.elemento('#panel-cierre-incidente').hidden, true);
        await e.abrir('CANCELADO'); e.escribir('Motivo'); await e.confirmar();
        assert.equal(e.cierres().length, 0);
    }
});

test('finalizar y cancelar exigen confirmación explícita y volver no escribe', async () => {
    const e = await escenario();
    for (const destino of ['FINALIZADO', 'CANCELADO']) {
        await e.abrir(destino);
        assert.equal(e.cierres().length, 0);
        assert.equal(e.elemento('#formulario-cierre-incidente').hidden, false);
        await e.elemento('#volver-cierre-incidente').click();
        assert.equal(e.elemento('#formulario-cierre-incidente').hidden, true);
        await e.confirmar();
        assert.equal(e.cierres().length, 0);
    }
});

test('ambos estados de asignación activos impiden finalizar o cancelar el incidente', async () => {
    for (const estado of ['ASIGNADA', 'EN_ATENCION']) {
        const e = await escenario({ asignaciones: [{ ...finalizada, estado }, { ...finalizada, id: 102 }] });
        assert.equal(e.elemento('#solicitar-finalizacion').disabled, true);
        assert.equal(e.elemento('#solicitar-cancelacion').disabled, true);
        await e.abrir('CANCELADO'); e.escribir('Motivo'); await e.confirmar();
        assert.equal(e.cierres().length, 0);
        assert.match(e.texto('#aviso-cierre-incidente'), /asignaciones activas/);
    }
});

test('cancelar un PENDIENTE sin prioridad ni asignaciones es válido, finalizar no', async () => {
    const e = await escenario({ incidente: { ...reporte, estado: 'PENDIENTE', prioridad: null }, asignaciones: [] });
    assert.equal(e.elemento('#solicitar-finalizacion').disabled, true);
    assert.equal(e.elemento('#solicitar-cancelacion').disabled, false);
    await e.abrir('CANCELADO');
    for (const motivo of ['', '   ']) {
        e.escribir(motivo); await e.confirmar();
        assert.equal(e.cierres().length, 0);
        assert.match(e.texto('#mensaje-cierre-incidente'), /motivo.*obligatorio/);
    }
    e.escribir('  Ya no requiere apoyo  '); await e.confirmar();
    assert.equal(e.estado.incidente.estado, 'CANCELADO');
    assert.equal(e.estado.incidente.motivoCancelacion, 'Ya no requiere apoyo');
    assert.match(e.texto('#detalle-incidente'), /Motivo de cancelación: Ya no requiere apoyo/);
    assert.match(e.texto('#mensaje-cierre-incidente'), /cancelado correctamente/);
});

test('finalizar conserva identidad, prioridad e historial y actualiza detalle y listado', async () => {
    const e = await escenario({ asignaciones: [finalizada, { ...finalizada, id: 102, estado: 'CANCELADA', motivoCancelacion: 'Otra unidad' }] });
    const original = { ...e.estado.incidente };
    const historial = structuredClone(e.estado.asignaciones);
    await e.abrir(); await e.confirmar();
    assert.deepEqual(e.estado.incidente, { ...original, estado: 'FINALIZADO' });
    assert.deepEqual(e.estado.asignaciones, historial);
    assert.match(e.texto('#detalle-incidente'), /Estado: FINALIZADO/);
    assert.equal(e.elemento('#guardar-prioridad').disabled, true);
    assert.equal(e.elemento('#solicitar-finalizacion').disabled, true);
    assert.equal(e.elemento('#solicitar-cancelacion').disabled, true);
    assert.equal(e.elemento('#historial-cierre-incidente').hidden, false);
    assert.ok(e.llamadas.filter(([url]) => new URL(url).pathname === '/api/incidentes/25').length >= 2);
    assert.equal((await e.lista('en-atencion')).length, 0);
    assert.equal((await e.lista('historial')).length, 1);
});

test('incidentes terminales son de consulta y un historial solo cancelado no permite finalizar', async () => {
    for (const estado of ['FINALIZADO', 'CANCELADO']) {
        const e = await escenario({ incidente: { ...reporte, estado } });
        assert.equal(e.elemento('#solicitar-finalizacion').disabled, true);
        assert.equal(e.elemento('#solicitar-cancelacion').disabled, true);
        await e.abrir(); await e.confirmar();
        assert.equal(e.cierres().length, 0);
    }
    const e = await escenario({ asignaciones: [{ ...finalizada, estado: 'CANCELADA' }] });
    assert.equal(e.elemento('#solicitar-finalizacion').disabled, true);
    assert.equal(e.elemento('#solicitar-cancelacion').disabled, false);
});

test('historial desconocido o fallido nunca se interpreta como ausencia de asignaciones', async () => {
    for (const asignaciones of [[{ ...finalizada, estado: 'DESCONOCIDO' }], null]) {
        const e = await escenario({
            asignaciones: asignaciones ?? [],
            interceptar: ({url}) => !asignaciones && url.pathname === '/api/asignaciones' ? respuesta(503, { message: 'Historial inaccesible' }) : undefined,
        });
        assert.equal(e.elemento('#solicitar-finalizacion').disabled, true);
        assert.equal(e.elemento('#solicitar-cancelacion').disabled, true);
        await e.abrir('CANCELADO'); e.escribir('Motivo'); await e.confirmar();
        assert.equal(e.cierres().length, 0);
    }
});

test('un cierre en curso bloquea prioridad, asignaciones, actualización y dobles cierres', async () => {
    const d = diferida();
    const e = await escenario({ interceptar: ({ url, cerrar }) => url.pathname.endsWith('/25/estado') ? d.promesa.then(() => respuesta(200, cerrar({ estado: 'FINALIZADO' }))) : undefined });
    await e.abrir(); const envio = e.confirmar(); await turno();
    for (const selector of ['#guardar-prioridad', '#asignar-unidades', '#actualizar-asignaciones', '#solicitar-finalizacion', '#solicitar-cancelacion', '#confirmar-cierre-incidente']) {
        assert.equal(e.elemento(selector).disabled, true, selector);
    }
    await e.confirmar();
    e.elemento('#prioridad').value = 'ALTA';
    await e.elemento('#formulario-prioridad').submit({ preventDefault() {} });
    await e.elemento('#formulario-asignaciones').submit({ preventDefault() {} });
    await e.actualizar();
    assert.equal(e.cierres().length, 1);
    assert.equal(e.llamadas.filter(([,o]) => o.method !== 'GET').length, 1);
    d.resolver(); await envio;
});

test('guardar prioridad o asignar unidades bloquea el cierre hasta terminar', async () => {
    for (const operacion of ['prioridad', 'asignacion']) {
        const d = diferida();
        const e = await escenario({ interceptar: ({url,opciones,estado}) => {
            if (operacion === 'prioridad' && url.pathname.endsWith('/prioridad')) return d.promesa.then(() => respuesta(200, estado.incidente));
            if (operacion === 'asignacion' && url.pathname === '/api/asignaciones' && opciones.method === 'POST') return d.promesa.then(() => respuesta(409, {message:'La unidad ya tiene una asignación activa'}));
        } });
        let envio;
        if (operacion === 'prioridad') {
            e.elemento('#prioridad').value = 'ALTA';
            envio = e.elemento('#formulario-prioridad').submit({ preventDefault() {} });
        } else {
            const casilla = hijos(e.elemento('#unidades-disponibles')).find(n => n.type === 'checkbox');
            casilla.checked = true; casilla.change();
            envio = e.elemento('#formulario-asignaciones').submit({ preventDefault() {} });
        }
        await turno();
        assert.equal(e.elemento('#solicitar-finalizacion').disabled, true);
        await e.abrir(); await e.confirmar(); assert.equal(e.cierres().length, 0);
        d.resolver(); await envio;
    }
});

test('400 conserva motivo y formulario para corregir sin reconsultar ni anunciar éxito', async () => {
    const e = await escenario({ interceptar: ({url}) => url.pathname.endsWith('/25/estado') ? respuesta(400, {message:'El motivo de cancelación es obligatorio'}) : undefined });
    await e.abrir('CANCELADO'); e.escribir('Motivo escrito');
    const lecturas = e.llamadas.length; await e.confirmar();
    assert.equal(e.llamadas.length, lecturas + 1);
    assert.equal(e.elemento('#formulario-cierre-incidente').hidden, false);
    assert.equal(e.elemento('#motivo-cancelacion-incidente').value, 'Motivo escrito');
    assert.equal(e.elemento('#confirmar-cierre-incidente').disabled, false);
    assert.match(e.texto('#mensaje-cierre-incidente'), /obligatorio/);
    assert.doesNotMatch(e.texto('#mensaje-cierre-incidente'), /correctamente/);
});

test('409 muestra message, reconsulta y bloquea por una asignación concurrente o un cierre ajeno', async () => {
    for (const conflicto of ['activa', 'cerrado']) {
        const message = conflicto === 'activa' ? 'Hay asignaciones activas; no se puede cerrar el incidente' : 'El incidente ya está cerrado';
        const e = await escenario({ interceptar: ({url,estado}) => {
            if (!url.pathname.endsWith('/25/estado')) return;
            if (conflicto === 'activa') estado.asignaciones.push({ ...finalizada, id: 101, estado: 'ASIGNADA' });
            else estado.incidente.estado = 'CANCELADO';
            return respuesta(409, {message});
        } });
        await e.abrir(); await e.confirmar();
        assert.equal(e.cierres().length, 1);
        assert.equal(e.elemento('#solicitar-finalizacion').disabled, true);
        assert.equal(e.elemento('#solicitar-cancelacion').disabled, true);
        assert.equal(e.texto('#mensaje-cierre-incidente').trim(), message);
    }
});

test('401 y 403 no disparan más lecturas protegidas y bloquean las mutaciones', async () => {
    for (const status of [401, 403]) {
        const e = await escenario({ interceptar: ({url}) => url.pathname.endsWith('/25/estado') ? respuesta(status, {message:'La cuenta no está activa o su rol cambió'}) : undefined });
        await e.abrir(); const lecturas = e.llamadas.length; await e.confirmar();
        assert.equal(e.llamadas.length, lecturas + 1);
        assert.equal(e.elemento('#guardar-prioridad').disabled, true);
        assert.equal(e.elemento('#asignar-unidades').disabled, true);
        await e.abrir(); await e.confirmar(); assert.equal(e.cierres().length, 1);
        if (status === 401) assert.ok(e.reemplazos.includes('login.html'));
        else assert.match(e.texto('#mensaje-cierre-incidente'), /rol cambió/);
    }
});

test('fallo de red con o sin cierre guardado se reconcilia y exige otra confirmación para reintentar', async () => {
    for (const guardado of [true, false]) {
        let fallar = true;
        const e = await escenario({ interceptar: ({url,cerrar}) => {
            if (!url.pathname.endsWith('/25/estado') || !fallar) return;
            fallar = false;
            if (guardado) cerrar({estado:'FINALIZADO'});
            throw new Error('Respuesta perdida');
        } });
        await e.abrir(); await e.confirmar();
        assert.equal(e.cierres().length, 1);
        assert.match(e.texto('#mensaje-cierre-incidente'), /Al consultar/);
        assert.doesNotMatch(e.texto('#mensaje-cierre-incidente'), /correctamente/);
        await e.confirmar(); assert.equal(e.cierres().length, 1);
        if (!guardado) {
            await e.abrir(); await e.confirmar();
            assert.equal(e.cierres().length, 2);
            assert.equal(e.estado.incidente.estado, 'FINALIZADO');
        }
    }
});

test('una respuesta 200 inválida se verifica mediante lectura sin anunciar un cierre confirmado', async () => {
    const e = await escenario({ interceptar: ({url,cerrar}) => {
        if (!url.pathname.endsWith('/25/estado')) return;
        cerrar({estado:'FINALIZADO'}); return respuesta(200, {id:999,estado:'FINALIZADO'});
    } });
    await e.abrir(); await e.confirmar();
    assert.equal(e.cierres().length, 1);
    assert.match(e.texto('#detalle-incidente'), /FINALIZADO/);
    assert.match(e.texto('#mensaje-cierre-incidente'), /No se recibió una confirmación/);
    assert.doesNotMatch(e.texto('#mensaje-cierre-incidente'), /correctamente/);
});

test('una lectura fallida tras la respuesta perdida bloquea hasta actualizar correctamente', async () => {
    let falloLectura = false;
    const e = await escenario({ interceptar: ({url}) => {
        if (url.pathname.endsWith('/25/estado')) { falloLectura = true; throw new Error('Sin red'); }
        if (falloLectura && url.pathname === '/api/incidentes/25') return respuesta(503, {message:'Base no disponible'});
    } });
    await e.abrir(); await e.confirmar();
    assert.equal(e.elemento('#solicitar-finalizacion').disabled, true);
    await e.abrir(); await e.confirmar(); assert.equal(e.cierres().length, 1);
    falloLectura = false; await e.actualizar();
    assert.equal(e.elemento('#solicitar-finalizacion').disabled, false);
});

test('un cierre confirmado conserva el mensaje de éxito si falla su refresco', async () => {
    let falloLectura = false;
    const e = await escenario({ interceptar: ({url,cerrar}) => {
        if (url.pathname.endsWith('/25/estado')) { falloLectura = true; return respuesta(200,cerrar({estado:'FINALIZADO'})); }
        if (falloLectura && url.pathname === '/api/incidentes/25') return respuesta(503,{message:'Lectura no disponible'});
    } });
    await e.abrir(); await e.confirmar();
    assert.match(e.texto('#mensaje-cierre-incidente'), /finalizado correctamente/);
    assert.match(e.texto('#mensaje-cierre-incidente'), /No se pudo actualizar/);
    assert.equal(e.elemento('#solicitar-finalizacion').disabled, true);
    falloLectura = false; await e.actualizar();
    assert.match(e.texto('#detalle-incidente'), /FINALIZADO/);
    assert.equal(e.cierres().length, 1);
});

test('404 y 503 conservan el error y refrescan sin reintentar el cierre', async () => {
    for (const status of [404, 503]) {
        let solicitado = false;
        const message = status === 404 ? 'El incidente no existe' : 'No se pudo completar la operación en la base de datos. Intenta de nuevo';
        const e = await escenario({ interceptar: ({url}) => {
            if (url.pathname.endsWith('/25/estado')) { solicitado = true; return respuesta(status,{message}); }
            if (solicitado && status === 404 && url.pathname === '/api/incidentes/25') return respuesta(404,{message});
        } });
        await e.abrir(); await e.confirmar();
        assert.equal(e.cierres().length, 1);
        assert.ok(e.texto('#mensaje-cierre-incidente').includes(message));
        assert.doesNotMatch(e.texto('#mensaje-cierre-incidente'), /correctamente/);
        if (status === 404) assert.equal(e.elemento('#solicitar-cancelacion').disabled,true);
    }
});
