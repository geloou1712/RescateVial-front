import test from 'node:test';
import assert from 'node:assert/strict';
import { entorno, respuesta } from './helpers/entorno.js';

const registros = [
    { id: 11, estado: 'PENDIENTE' },
    { id: 12, estado: 'EN_ATENCION' },
    { id: 13, estado: 'FINALIZADO' },
    { id: 14, estado: 'CANCELADO' },
].map(incidente => ({
    descripcion: `Reporte ${incidente.id}`,
    latitud: 19.43, longitud: -99.13, prioridad: 'ALTA',
    usuarioId: 7, tipoIncidenteId: 5,
    fechaHoraReporte: '2026-12-03T12:00:00Z',
    motivoCancelacion: null, ...incidente,
}));
const turno = () => new Promise(resolve => setImmediate(resolve));

function diferida() {
    let resolver;
    const promesa = new Promise(resolve => { resolver = resolve; });
    return { promesa, resolver };
}

// Se ejecutan los módulos reales; solo se simulan navegador y respuestas HTTP.
function listaDePrueba({
    rol = 'operador', ruta = 'incidentes.html', datos = registros,
    consultar = async (path) => respuesta(200,
        path.endsWith('/pendientes') ? datos.filter(i => i.estado === 'PENDIENTE') : datos),
} = {}) {
    const e = entorno({
        usuario: rol ? { name: 'Usuario de prueba', role: rol } : undefined,
        ruta,
        fetch: (url, opciones) => {
            assert.equal(opciones.method, 'GET', 'el seguimiento solo debe consultar');
            const path = new URL(url).pathname;
            assert.ok(['/api/incidentes', '/api/incidentes/pendientes'].includes(path));
            return consultar(path);
        },
    });
    const cambiosUrl = [];
    e.sandbox.window.history = {
        replaceState(_estado, _titulo, destino) {
            const url = new URL(destino, e.sandbox.location.href);
            assert.equal(url.origin, e.sandbox.location.origin);
            cambiosUrl.push(url.href);
            Object.assign(e.sandbox.location, {
                href: url.href, pathname: url.pathname, search: url.search,
            });
        },
    };
    e.sandbox.document.title = 'RescateVial | Incidentes';
    e.elemento('h1').textContent = 'Incidentes';
    e.elemento('#vista-operador').value = 'pendientes';
    e.elemento('#filtro-operador').hidden = true;
    return {
        ...e, cambiosUrl,
        async abrir() {
            await e.importar('incidentes.js');
            await turno();
        },
        cambiar(vista) {
            e.elemento('#vista-operador').value = vista;
            return e.elemento('#vista-operador').change();
        },
        filas() { return e.elemento('#lista-incidentes').children; },
        enlacesDetalle() {
            return e.elemento('#lista-incidentes').children.map(fila => fila.children[4].children[0].href);
        },
    };
}

function detalleDePrueba({ rol = 'operador', ruta = 'incidente-detalle.html?id=12', incidente = registros[1] } = {}) {
    const e = entorno({
        usuario: { name: 'Usuario de prueba', role: rol }, ruta,
        fetch: async (url, opciones) => {
            assert.equal(opciones.method, 'GET', 'abrir el detalle no debe modificar datos');
            const path = new URL(url).pathname;
            if (path === `/api/incidentes/${incidente.id}`) return respuesta(200, incidente);
            if (path === '/api/tipos-incidente') return respuesta(200, [{ id: 5, nombre: 'Obstáculo' }]);
            if (['/api/asignaciones', '/api/unidades/disponibles'].includes(path)) return respuesta(200, []);
            throw new Error(`Consulta no prevista: ${path}`);
        },
    });
    e.elemento('#titulo-detalle').textContent = 'Detalle del incidente';
    e.elemento('#volver-incidentes').textContent = 'Volver a incidentes';
    e.elemento('#volver-incidentes').href = 'incidentes.html';
    return {
        ...e,
        async abrir() {
            await e.importar('incidente-detalle.js');
            await turno();
        },
    };
}

test('en atención consulta la API con Bearer y excluye los otros estados', async () => {
    const e = listaDePrueba();
    const { obtenerIncidentesEnAtencion } = await e.importar('datos.js');
    assert.deepEqual((await obtenerIncidentesEnAtencion()).map(i => i.id), [12]);
    assert.equal(e.llamadas.length, 1);
    const [url, opciones] = e.llamadas[0];
    assert.equal(url, 'https://api.example.test/api/incidentes');
    assert.equal(opciones.headers.Authorization, 'Bearer token-prueba');
});

test('el historial incluye finalizados y cancelados y excluye incidentes abiertos', async () => {
    const e = listaDePrueba();
    const { obtenerIncidentesCerrados } = await e.importar('datos.js');
    assert.deepEqual((await obtenerIncidentesCerrados()).map(i => i.id), [13, 14]);
    assert.equal(new URL(e.llamadas[0][0]).pathname, '/api/incidentes');
});

test('las consultas de seguimiento conservan las listas vacías y los errores del servidor', async () => {
    const vacio = listaDePrueba({ datos: [] });
    const datosVacios = await vacio.importar('datos.js');
    const fallo = listaDePrueba({ consultar: async () => respuesta(503, { message: 'Base no disponible' }) });
    const datosFallo = await fallo.importar('datos.js');
    for (const nombre of ['obtenerIncidentesEnAtencion', 'obtenerIncidentesCerrados']) {
        assert.deepEqual(await datosVacios[nombre](), []);
        await assert.rejects(datosFallo[nombre](), error =>
            error.status === 503 && error.message === 'Base no disponible');
    }
});

test('el selector cambia filas, títulos y URL sin mezclar estados ni perder el token', async () => {
    const e = listaDePrueba({ ruta: 'incidentes.html?origen=menu#tabla' });
    await e.abrir();
    assert.equal(e.elemento('#filtro-operador').hidden, false);
    for (const [vista, titulo, ids] of [
        ['pendientes', 'Incidentes pendientes', [11]],
        ['en-atencion', 'Incidentes en atención', [12]],
        ['historial', 'Historial de incidentes', [13, 14]],
    ]) {
        await e.cambiar(vista);
        assert.equal(e.elemento('h1').textContent, titulo);
        assert.equal(e.sandbox.document.title, `RescateVial | ${titulo}`);
        assert.equal(e.filas().length, ids.length);
        assert.equal(e.elemento('#mensaje-vacio').hidden, true);
        const url = new URL(e.sandbox.location.href);
        assert.equal(url.searchParams.get('vista'), vista);
        assert.equal(url.searchParams.get('origen'), 'menu');
        assert.equal(url.hash, '#tabla');
        for (const [indice, enlace] of e.enlacesDetalle().entries()) {
            const detalle = new URL(enlace, url);
            assert.equal(detalle.searchParams.get('id'), String(ids[indice]));
            assert.equal(detalle.searchParams.get('vista'), vista);
        }
    }
    assert.ok(e.llamadas.every(([, opciones]) => opciones.headers.Authorization === 'Bearer token-prueba'));
    assert.equal(e.elemento('#lista-incidentes').attributes['aria-busy'], 'false');
});

test('cada vista vacía muestra su mensaje y descarta las filas anteriores', async () => {
    let vaciar = false;
    const e = listaDePrueba({ consultar: async () => respuesta(200, vaciar ? [] : [registros[0]]) });
    await e.abrir();
    assert.equal(e.filas().length, 1);
    vaciar = true;
    for (const [vista, mensaje] of [
        ['pendientes', 'No hay incidentes pendientes.'],
        ['en-atencion', 'No hay incidentes en atención.'],
        ['historial', 'No hay incidentes cerrados.'],
    ]) {
        await e.cambiar(vista);
        assert.equal(e.filas().length, 0);
        assert.equal(e.elemento('#mensaje-vacio').textContent, mensaje);
        assert.equal(e.elemento('#mensaje-vacio').hidden, false);
    }
});

test('la URL restaura cada vista al recargar y normaliza opciones desconocidas', async () => {
    for (const vista of ['pendientes', 'en-atencion', 'historial', 'desconocida', '__proto__', 'constructor', 'toString', '']) {
        const esperada = ['pendientes', 'en-atencion', 'historial'].includes(vista) ? vista : 'pendientes';
        const e = listaDePrueba({ ruta: `incidentes.html?vista=${encodeURIComponent(vista)}` });
        await e.abrir();
        assert.equal(e.elemento('#vista-operador').value, esperada);
        assert.equal(new URL(e.sandbox.location.href).searchParams.get('vista'), esperada);
        const recarga = listaDePrueba({ ruta: e.sandbox.location.href });
        await recarga.abrir();
        assert.equal(recarga.elemento('#vista-operador').value, esperada);
        assert.equal(recarga.elemento('h1').textContent, e.elemento('h1').textContent);
        const ruta = esperada === 'pendientes' ? '/api/incidentes/pendientes' : '/api/incidentes';
        assert.equal(new URL(e.llamadas[0][0]).pathname, ruta);
    }
});

test('ciudadano y administrador ignoran el filtro operativo y conservan su consulta autorizada', async () => {
    for (const rol of ['ciudadano', 'administrador']) {
        const propios = [registros[0]];
        const e = listaDePrueba({ rol, ruta: 'incidentes.html?vista=historial', datos: propios });
        await e.abrir();
        assert.equal(e.elemento('#filtro-operador').hidden, true);
        assert.equal(e.elemento('#vista-operador').change, undefined);
        assert.equal(e.cambiosUrl.length, 0);
        assert.equal(new URL(e.llamadas[0][0]).pathname, '/api/incidentes');
        assert.equal(e.filas().length, 1);
        assert.equal(new URL(e.enlacesDetalle()[0], 'https://front.example').searchParams.has('vista'), false);
        assert.equal(e.elemento('h1').textContent, rol === 'ciudadano' ? 'Mis reportes' : 'Incidentes');
    }
});

test('una consulta en curso bloquea el selector, retira filas antiguas y permite recuperarse de un fallo', async () => {
    const pendiente = diferida();
    let diferir = false;
    const e = listaDePrueba({ consultar: async () => diferir ? pendiente.promesa : respuesta(200, [registros[0]]) });
    await e.abrir();
    diferir = true;
    const cambiando = e.cambiar('historial');
    assert.equal(e.elemento('#vista-operador').disabled, true);
    assert.equal(e.elemento('#lista-incidentes').attributes['aria-busy'], 'true');
    assert.equal(e.filas().length, 0);
    assert.equal(e.elemento('#mensaje-vacio').textContent, 'Cargando reportes...');
    pendiente.resolver(respuesta(503, { message: 'Servicio temporalmente no disponible' }));
    await cambiando;
    assert.equal(e.elemento('#mensaje-vacio').textContent, 'Servicio temporalmente no disponible');
    assert.equal(e.elemento('#vista-operador').disabled, false);
    assert.equal(e.elemento('#lista-incidentes').attributes['aria-busy'], 'false');
    diferir = false;
    await e.cambiar('pendientes');
    assert.equal(e.filas().length, 1);
    assert.equal(e.elemento('#mensaje-vacio').hidden, true);
});

test('errores HTTP y de red se muestran sin anunciar un historial vacío ni dejar controles bloqueados', async () => {
    for (const status of [401, 403, 503, null]) {
        const mensaje = `Consulta rechazada ${status}`;
        const e = listaDePrueba({ consultar: async () => {
            if (status === null) throw new Error('Red interrumpida');
            return respuesta(status, { message: mensaje });
        } });
        await e.abrir();
        const esperado = status === 401 ? 'Tu sesión expiró. Inicia sesión de nuevo.'
            : status === null ? 'No se pudo conectar con el servidor. Intenta de nuevo.' : mensaje;
        assert.equal(e.elemento('#mensaje-vacio').textContent, esperado);
        assert.equal(e.elemento('#mensaje-vacio').hidden, false);
        assert.equal(e.filas().length, 0);
        assert.equal(e.elemento('#vista-operador').disabled, false);
        assert.equal(e.elemento('#lista-incidentes').attributes['aria-busy'], 'false');
        assert.equal(e.storage.has('sesion'), status !== 401);
        assert.deepEqual(e.reemplazos, status === 401 ? ['login.html'] : []);
    }
});

test('la descripción del incidente se presenta como texto literal', async () => {
    const descripcion = '<img src=x onerror=alert(1)>';
    const e = listaDePrueba({ datos: [{ ...registros[0], descripcion }] });
    await e.abrir();
    const celda = e.filas()[0].children[0];
    assert.equal(celda.textContent, descripcion);
    assert.equal(celda.innerHTML, '');
    assert.equal(celda.children.length, 0);
});

test('sin sesión no se inicializa el seguimiento ni se consulta la API', async () => {
    const e = listaDePrueba({ rol: null });
    await assert.rejects(e.abrir(), /Sin sesión/);
    assert.deepEqual(e.reemplazos, ['login.html']);
    assert.equal(e.llamadas.length, 0);
    assert.equal(e.cambiosUrl.length, 0);
});

test('el detalle devuelve al operador a su vista y descarta destinos desconocidos', async () => {
    for (const vista of ['pendientes', 'en-atencion', 'historial', 'https://externo.example', '__proto__', 'constructor', '']) {
        const e = detalleDePrueba({ ruta: `incidente-detalle.html?id=12&vista=${encodeURIComponent(vista)}` });
        await e.abrir();
        const esperada = ['pendientes', 'en-atencion', 'historial'].includes(vista) ? vista : 'pendientes';
        const enlace = e.elemento('#volver-incidentes');
        const destino = new URL(enlace.href, 'https://front.example');
        assert.equal(destino.origin, 'https://front.example');
        assert.equal(destino.pathname, '/incidentes.html');
        assert.equal(destino.searchParams.get('vista'), esperada);
        const textos = {
            pendientes: 'Volver a pendientes',
            'en-atencion': 'Volver a incidentes en atención',
            historial: 'Volver al historial',
        };
        assert.equal(enlace.textContent, textos[esperada]);
    }
});

test('ciudadano y administrador no adoptan la navegación del operador desde el detalle', async () => {
    for (const rol of ['ciudadano', 'administrador']) {
        const e = detalleDePrueba({ rol, ruta: 'incidente-detalle.html?id=12&vista=historial' });
        await e.abrir();
        const enlace = e.elemento('#volver-incidentes');
        assert.equal(enlace.href, 'incidentes.html');
        assert.equal(enlace.textContent, rol === 'ciudadano' ? 'Volver a mis reportes' : 'Volver a incidentes');
    }
});

test('el recorrido lista, detalle y regreso conserva cada categoría con registros', async () => {
    for (const vista of ['pendientes', 'en-atencion', 'historial']) {
        const lista = listaDePrueba({ ruta: `incidentes.html?vista=${vista}` });
        await lista.abrir();
        const enlace = lista.enlacesDetalle()[0];
        const id = new URL(enlace, 'https://front.example').searchParams.get('id');
        const detalle = detalleDePrueba({ ruta: enlace, incidente: registros.find(i => String(i.id) === id) });
        await detalle.abrir();
        const regreso = listaDePrueba({ ruta: detalle.elemento('#volver-incidentes').href });
        await regreso.abrir();
        assert.equal(regreso.elemento('#vista-operador').value, vista);
        assert.deepEqual(regreso.enlacesDetalle(), lista.enlacesDetalle());
    }
});
