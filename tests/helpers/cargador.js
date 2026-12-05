import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const root = new URL('../../', import.meta.url);
const parametro = 'rv-entorno';
const contextos = new Map();
const clave = Symbol.for('rescatevial.contextos-pruebas');
globalThis[clave] = contextos;

// El importador solo acepta estos módulos del repositorio, nunca rutas libres.
const modulos = new Map([
    'api.js', 'datos.js', 'home.js', 'incidente-detalle.js', 'login.js',
    'incidentes.js', 'incidente-formulario.js', 'incidente-formulario-datos.js', 'edicion-incidente-api.js',
    'main.js', 'navegacion.js', 'permisos.js', 'sesion.js',
    'asignaciones-api.js', 'asignaciones-vista.js', 'asignaciones-incidente.js',
    'asignaciones-estados.js', 'cierre-incidente-api.js', 'cierre-incidente.js',
    'unidad-formulario-datos.js',
].map(nombre => [nombre, new URL(`src/js/${nombre}`, root).href]));
const archivosJavaScript = new Set(modulos.values());
const archivoHtml = new URL('src/partials/navegacion.html', root);

// Este código es fijo: los valores del entorno y el HTML se pasan como datos.
const puente = `
const contextoDePrueba = globalThis[Symbol.for('rescatevial.contextos-pruebas')]
    .get(new URL(import.meta.url).searchParams.get('rv-entorno'));
`;
const variablesDelNavegador = `
const { document, window, location, localStorage, fetch, FormData } = contextoDePrueba.sandbox;
import.meta.env = contextoDePrueba.env;
`;

function validarUrl(url) {
    const id = url.searchParams.get(parametro);
    if (!contextos.has(id)) throw new Error('Entorno de pruebas desconocido');
    if ([...url.searchParams.keys()].some(key => key !== parametro && key !== 'raw')) {
        throw new Error('Parámetros de módulo no permitidos');
    }
    const archivo = new URL(url);
    archivo.search = '';
    if (archivo.hash) throw new Error('Fragmento de módulo no permitido');
    const raw = url.searchParams.has('raw');
    const javascriptPermitido = archivosJavaScript.has(archivo.href) && !raw;
    const htmlPermitido = archivo.href === archivoHtml.href && raw && url.searchParams.get('raw') === '';
    if (!javascriptPermitido && !htmlPermitido) {
        throw new Error('Archivo fuera de la lista de módulos de prueba');
    }
    return { id, raw };
}

registerHooks({
    resolve(specifier, contexto, siguiente) {
        const padre = contexto.parentURL ? new URL(contexto.parentURL) : root;
        const url = new URL(specifier, padre);
        const id = padre.searchParams.get(parametro);
        if (id) url.searchParams.set(parametro, id);
        if (!url.searchParams.has(parametro)) return siguiente(specifier, contexto);
        validarUrl(url);
        return { url: url.href, shortCircuit: true };
    },
    load(urlTexto, contexto, siguiente) {
        const url = new URL(urlTexto);
        if (!url.searchParams.has(parametro)) return siguiente(urlTexto, contexto);
        const { raw } = validarUrl(url);
        if (raw) {
            return {
                format: 'module',
                source: puente + '\nexport default contextoDePrueba.html;',
                shortCircuit: true,
            };
        }
        const original = siguiente(urlTexto, contexto);
        return {
            ...original,
            source: puente + variablesDelNavegador + Buffer.from(original.source).toString('utf8'),
        };
    },
});

export function crearImportador(sandbox, env) {
    const id = randomUUID();
    contextos.set(id, {
        sandbox,
        env: { VITE_API_URL: env },
        html: readFileSync(archivoHtml, 'utf8'),
    });
    return async function importar(nombre) {
        const archivo = modulos.get(nombre);
        if (!archivo) throw new Error('Módulo de prueba no permitido');
        const url = new URL(archivo);
        url.searchParams.set(parametro, id);
        return import(url.href);
    };
}
