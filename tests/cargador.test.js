import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { entorno, respuesta } from './helpers/entorno.js';

test('el cargador rechaza rutas libres, URLs externas y parámetros añadidos', async () => {
    const e = entorno();
    for (const nombre of [
        '../README.md', '../../package.json', '/src/js/api.js',
        'file:///tmp/no-ejecutar.js', 'https://externo.example/no-ejecutar.js',
        'api.js?raw', 'api.js#otro', 'api.js?rv-entorno=otro',
    ]) {
        await assert.rejects(e.importar(nombre), /Módulo de prueba no permitido/);
    }
    assert.equal(e.llamadas.length, 0);
});

test('la navegación conserva el HTML original y resuelve el recurso del logo', async () => {
    const e = entorno({ usuario: { name: 'Operador de prueba', role: 'operador' } });
    await e.importar('main.js');
    const html = await fs.readFile(new URL('../src/partials/navegacion.html', import.meta.url), 'utf8');
    const logoUrl = new URL('../src/img/rescatevial-logo.png', import.meta.url).href;
    assert.equal(e.elemento('#site-nav').innerHTML, html.replaceAll('src/img/rescatevial-logo.png', logoUrl));
    assert.match(e.elemento('#site-nav').innerHTML, /<nav/);
});

test('dos entornos mantienen separados módulos, tokens, API y respuestas', async () => {
    const primero = entorno({
        usuario: { name: 'Ciudadana', role: 'ciudadano' },
        env: 'https://primera.example',
        fetch: async () => respuesta(200, { origen: 'primero' }),
    });
    const segundo = entorno({
        usuario: { name: 'Administrador', role: 'administrador' },
        env: 'https://segunda.example',
        fetch: async () => respuesta(200, { origen: 'segundo' }),
    });
    const [sesionUno, sesionDos] = await Promise.all([
        primero.importar('sesion.js'), segundo.importar('sesion.js'),
    ]);
    sesionUno.guardarSesion('token-uno', { name: 'Ciudadana', role: 'ciudadano' });
    sesionDos.guardarSesion('token-dos', { name: 'Administrador', role: 'administrador' });
    const [apiUno, apiDos] = await Promise.all([
        primero.importar('api.js'), segundo.importar('api.js'),
    ]);
    assert.equal((await apiUno.api.get('/consulta')).origen, 'primero');
    assert.equal((await apiDos.api.get('/consulta')).origen, 'segundo');
    assert.equal(primero.llamadas[0][0], 'https://primera.example/consulta');
    assert.equal(segundo.llamadas[0][0], 'https://segunda.example/consulta');
    assert.equal(primero.llamadas[0][1].headers.Authorization, 'Bearer token-uno');
    assert.equal(segundo.llamadas[0][1].headers.Authorization, 'Bearer token-dos');
    assert.strictEqual(await primero.importar('sesion.js'), sesionUno);
    assert.notStrictEqual(sesionUno, sesionDos);
});
