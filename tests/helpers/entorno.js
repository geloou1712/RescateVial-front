import fs from 'node:fs/promises';
import vm from 'node:vm';

const root = new URL('../../', import.meta.url);
export const ciudadano = { name: 'Ana Torres', role: 'ciudadano' };
export const administrador = { name: 'Luis Pérez', role: 'administrador' };
export const respuesta = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });

export function entorno({ usuario, ruta = 'home.html', fetch = async () => respuesta(200, ciudadano), env = 'https://api.example.test/' } = {}) {
    const storage = new Map();
    if (usuario) storage.set('sesion', JSON.stringify({ token: 'token-prueba', usuario }));
    const eventos = {};
    const reemplazos = [];
    const llamadas = [];
    const elementos = new Map();
    function elemento(id) {
        if (!elementos.has(id)) elementos.set(id, {
            textContent: '', hidden: false, disabled: false, innerHTML: '', attributes: {},
            value: '', children: [],
            appendChild(hijo) {
                this.children.push(hijo);
                return hijo;
            },
            replaceChildren(...hijos) {
                this.children = hijos;
                this.textContent = '';
            },
            classList: { add() {} },
            setAttribute(name, value) { this.attributes[name] = value; },
            addEventListener(name, callback) { this[name] = callback; },
        });
        return elementos.get(id);
    }
    const enlaces = ['home.html', 'incidentes.html', 'unidades.html', 'usuarios.html',
        'usuario-detalle.html?id=1', 'usuario-formulario.html?id=1', 'incidente-formulario.html', 'https://otro.example/usuarios.html']
        .map(href => ({ href, eliminado: false, getAttribute() { return href; }, remove() { this.eliminado = true; } }));
    const formulario = elemento('#form-login');
    formulario.querySelector = () => elemento('boton');
    formulario.datos = { email: ' ana@example.com ', password: 'secreto', role: 'ciudadano' };
    const url = new URL(ruta, 'https://front.example/');
    const location = { href: url.href, origin: url.origin, pathname: url.pathname, search: url.search,
        replace(value) { reemplazos.push(value); }, reload() { reemplazos.push('reload'); } };
    const sandbox = {
        URL,
        URLSearchParams,
        localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
        location,
        document: {
            body: { hidden: false, dataset: { seccion: ruta.startsWith('usuario') ? 'usuarios' : 'home' } },
            createElement: etiqueta => elemento(Symbol(etiqueta)),
            querySelector: selector => elemento(selector), querySelectorAll: () => enlaces,
        },
        window: { location, addEventListener: (name, callback) => { eventos[name] = callback; } },
        FormData: class { constructor(form) { this.form = form; } [Symbol.iterator]() { return Object.entries(this.form.datos)[Symbol.iterator](); } },
        fetch: async (...args) => { llamadas.push(args); return fetch(...args); },
    };
    const context = vm.createContext(sandbox);
    const cache = new Map();
    async function cargar(url) {
        if (cache.has(url.href)) return cache.get(url.href);
        const raw = url.search === '?raw';
        const contenido = await fs.readFile(new URL(url.pathname, url), 'utf8');
        const modulo = new vm.SourceTextModule(raw ? `export default ${JSON.stringify(contenido)};` : contenido, {
            context, identifier: url.href,
            initializeImportMeta(meta) { meta.env = { VITE_API_URL: env }; },
        });
        cache.set(url.href, modulo);
        return modulo;
    }
    async function importar(nombre) {
        const modulo = await cargar(new URL('src/js/' + nombre, root));
        if (modulo.status === 'unlinked') await modulo.link((specifier, parent) => cargar(new URL(specifier, parent.identifier)));
        if (modulo.status === 'linked') await modulo.evaluate();
        return modulo.namespace;
    }
    return { importar, storage, elementos, elemento, formulario, enlaces, eventos, reemplazos, llamadas, sandbox };
}
