import test from 'node:test';
import assert from 'node:assert/strict';
import { entorno, respuesta } from './helpers/entorno.js';

const reporte = {
    id: 25, descripcion: 'Reporte original', latitud: 0, longitud: -99.13,
    tipoIncidenteId: 3, prioridad: 'MEDIA', estado: 'PENDIENTE', usuarioId: 7,
    fechaHoraReporte: '2026-12-03T12:00:00Z', motivoCancelacion: null,
};
const ciudadano = { id: 7, name: 'Ciudadano de prueba', role: 'ciudadano' };
const catalogo = [{ id: 3, nombre: 'Avería' }, { id: 5, nombre: 'Obstáculo' }];
const turno = () => new Promise(resolve => setImmediate(resolve));
function diferida() { let resolver; const promesa = new Promise(resolve => { resolver = resolve; }); return { promesa, resolver }; }

async function escenario({ usuario = ciudadano, incidente = reporte, tipos = catalogo, ruta = 'incidente-formulario.html?id=25', modulo = 'incidente-formulario.js', interceptar } = {}) {
    const estado = { incidente: { ...incidente }, tipos: tipos && structuredClone(tipos) };
    const guardar = datos => {
        Object.assign(estado.incidente, datos, {
            latitud: Math.round(datos.latitud * 1e6) / 1e6,
            longitud: Math.round(datos.longitud * 1e6) / 1e6,
        });
        return { ...estado.incidente };
    };
    const e = entorno({ usuario, ruta, fetch: async (textoUrl, opciones) => {
        const url = new URL(textoUrl);
        const custom = await interceptar?.({ url, opciones, estado, guardar });
        if (custom !== undefined) return custom;
        if (url.pathname === '/api/incidentes/25' && opciones.method === 'PUT') return respuesta(200,guardar(JSON.parse(opciones.body)));
        if (url.pathname === '/api/incidentes/25') return respuesta(200,{...estado.incidente});
        if (url.pathname === '/api/tipos-incidente') return respuesta(200,estado.tipos);
        if (url.pathname === '/api/incidentes' && opciones.method === 'POST') return respuesta(201,{...estado.incidente,id:26,...JSON.parse(opciones.body)});
        if (['/api/asignaciones','/api/unidades/disponibles'].includes(url.pathname)) return respuesta(200,[]);
        throw new Error(`Petición inesperada: ${opciones.method} ${url.pathname}`);
    } });
    const form = e.elemento('#formulario-incidente');
    form.elements = Object.fromEntries(['descripcion','latitud','longitud','tipoIncidenteId'].map(name => [name,e.elemento(`#${name}`)]));
    form.querySelector = selector => selector === 'button[type="submit"]' ? e.elemento('#guardar-reporte') : null;
    e.elemento('#titulo-formulario').textContent = 'Reportar incidente';
    e.elemento('#aviso-edicion-reporte').textContent = 'Si guardas desde dos pestañas, prevalece el último guardado.';
    await e.importar(modulo);
    await turno();
    return {
        ...e, estado, form,
        valor(campo, valor) { if (valor !== undefined) form.elements[campo].value = String(valor); return form.elements[campo].value; },
        enviar() { return form.submit({preventDefault(){}}); },
        revisar() { return e.elemento('#revisar-datos-reporte').click(); },
        puts() { return e.llamadas.filter(([,o]) => o.method === 'PUT'); },
        posts() { return e.llamadas.filter(([,o]) => o.method === 'POST'); },
        mensaje() { return e.elemento('#mensaje').textContent; },
        boton() { return e.elemento('#guardar-reporte'); },
        datosValidos() {
            Object.entries({descripcion:'Corrección del reporte',latitud:'19.123456789',longitud:'-99.123456789',tipoIncidenteId:'5'}).forEach(([k,v]) => { form.elements[k].value=v; });
        },
    };
}

test('la API de edición envía PUT con Bearer y únicamente los cuatro campos', async () => {
    const e=entorno({usuario:ciudadano,fetch:async()=>respuesta(200,reporte)});
    const {actualizarReporte}=await e.importar('edicion-incidente-api.js');
    const datos={descripcion:'Corrección',latitud:0,longitud:0,tipoIncidenteId:3};
    await actualizarReporte('25',{...datos,prioridad:'ALTA',usuarioId:99,estado:'FINALIZADO'});
    const [url,opciones]=e.llamadas[0];
    assert.equal(url,'https://api.example.test/api/incidentes/25');
    assert.equal(opciones.method,'PUT');
    assert.equal(opciones.headers.Authorization,'Bearer token-prueba');
    assert.equal(opciones.headers['Content-Type'],'application/json');
    assert.deepEqual(JSON.parse(opciones.body),datos);
    assert.throws(()=>actualizarReporte('9007199254740992',datos));
    assert.equal(e.llamadas.length,1);
});

test('precarga el reporte y catálogo real, incluidos ceros y enlaces de regreso al detalle', async () => {
    const e=await escenario();
    assert.equal(e.valor('descripcion'),'Reporte original');
    assert.equal(e.valor('latitud'),'0');
    assert.equal(e.valor('tipoIncidenteId'),'3');
    assert.equal(e.elemento('#titulo-formulario').textContent,'Editar mi reporte');
    assert.equal(e.elemento('#volver-formulario-incidente').href,'incidente-detalle.html?id=25');
    assert.equal(e.elemento('#cancelar-formulario-incidente').href,'incidente-detalle.html?id=25');
    assert.equal(e.elemento('#aviso-edicion-reporte').hidden,false);
    assert.equal(e.boton().disabled,false);
    assert.equal(e.llamadas.length,2);
    assert.equal(e.puts().length,0);
});

test('operador, administrador y sesión ausente no abren la URL directa ni consultan la API', async () => {
    for (const usuario of [{...ciudadano,role:'operador'},{...ciudadano,role:'administrador'},undefined]) {
        const e=entorno({usuario,ruta:'incidente-formulario.html?id=25'});
        await assert.rejects(e.importar('incidente-formulario.js'),/Sin permiso|Sin sesión/);
        assert.equal(e.llamadas.length,0);
    }
});

test('IDs inválidos bloquean antes de cualquier petición', async () => {
    for (const id of ['','0','-1','01','abc','9007199254740992']) {
        const e=await escenario({ruta:`incidente-formulario.html?id=${id}`});
        assert.equal(e.form.hidden,true);
        assert.equal(e.boton().disabled,true);
        assert.equal(e.llamadas.length,0);
        assert.match(e.mensaje(),/identificador/);
    }
});

test('un reporte ajeno o que ya no está pendiente se bloquea antes de cargar el catálogo', async () => {
    for (const cambios of [{usuarioId:8},{estado:'EN_ATENCION'},{estado:'FINALIZADO'},{estado:'CANCELADO'}]) {
        const e=await escenario({incidente:{...reporte,...cambios}});
        assert.equal(e.form.hidden,true);
        assert.equal(e.boton().disabled,true);
        assert.equal(e.llamadas.length,1);
        await e.enviar(); assert.equal(e.puts().length,0);
    }
});

test('el tipo histórico inactivo no se sustituye automáticamente y exige seleccionar uno activo', async () => {
    const e=await escenario({tipos:[catalogo[1]]});
    assert.equal(e.valor('tipoIncidenteId'),'');
    assert.match(e.mensaje(),/tipo anterior ya no/);
    await e.enviar(); assert.equal(e.puts().length,0);
    e.valor('tipoIncidenteId','5'); await e.enviar();
    assert.equal(e.estado.incidente.tipoIncidenteId,5);
});

test('catálogo vacío, inválido o fallido impide guardar y permite una nueva lectura explícita', async () => {
    for (const tipos of [[],null,[{id:3,nombre:''}]]) {
        const e=await escenario({tipos});
        assert.equal(e.boton().disabled,true);
        await e.enviar(); assert.equal(e.puts().length,0);
        e.estado.tipos=structuredClone(catalogo); await e.revisar();
        assert.equal(e.boton().disabled,false);
    }
});

test('guarda los campos aprobados, acepta precisión PostgreSQL y vuelve al detalle actualizado', async () => {
    const e=await escenario();const original={...e.estado.incidente};
    e.datosValidos(); await e.enviar();
    assert.equal(e.puts().length,1);
    assert.deepEqual(JSON.parse(e.puts()[0][1].body),{descripcion:'Corrección del reporte',latitud:19.123456789,longitud:-99.123456789,tipoIncidenteId:5});
    for (const campo of ['id','usuarioId','prioridad','estado','fechaHoraReporte','motivoCancelacion']) assert.equal(e.estado.incidente[campo],original[campo],campo);
    assert.equal(e.estado.incidente.latitud,19.123457);
    assert.equal(e.sandbox.window.location.href,'incidente-detalle.html?id=25&resultado=actualizado');
    assert.equal(e.boton().disabled,true,'No acepta un segundo envío mientras navega tras confirmar el primero');
});

test('una solicitud idéntica sigue usando el servidor y conserva datos operativos concurrentes', async () => {
    const e=await escenario();
    e.estado.incidente.prioridad='ALTA';
    await e.enviar();
    assert.equal(e.puts().length,1);
    assert.equal(e.estado.incidente.prioridad,'ALTA');
    assert.equal(e.estado.incidente.fechaHoraReporte,reporte.fechaHoraReporte);
});

test('datos inválidos o un ID de tipo fuera del catálogo no producen PUT', async () => {
    const e=await escenario();
    for (const [campo,valor] of [['descripcion',' '],['latitud','91'],['longitud','-181'],['tipoIncidenteId','999']]) {
        e.datosValidos(); e.valor(campo,valor); await e.enviar();
        assert.equal(e.puts().length,0);
    }
});

test('el guardado bloquea campos, revisión y envíos duplicados hasta recibir respuesta', async () => {
    const d=diferida();
    const e=await escenario({interceptar:({url,opciones,guardar})=>url.pathname==='/api/incidentes/25'&&opciones.method==='PUT'?d.promesa.then(()=>respuesta(200,guardar(JSON.parse(opciones.body)))):undefined});
    e.datosValidos();const envio=e.enviar();await turno();
    assert.equal(e.boton().disabled,true);
    for (const campo of Object.values(e.form.elements)) assert.equal(campo.disabled,true);
    assert.equal(e.elemento('#revisar-datos-reporte').disabled,true);
    await e.enviar();await e.revisar();assert.equal(e.puts().length,1);
    d.resolver();await envio;
});

test('400 mantiene el borrador editable y el message del servidor sin lecturas adicionales', async () => {
    const e=await escenario({interceptar:({url,opciones})=>url.pathname==='/api/incidentes/25'&&opciones.method==='PUT'?respuesta(400,{message:'El tipo de incidente no existe o está inactivo'}):undefined});
    e.datosValidos();const inicio=e.llamadas.length;await e.enviar();
    assert.equal(e.llamadas.length,inicio+1);
    assert.equal(e.valor('descripcion'),'Corrección del reporte');
    assert.equal(e.boton().disabled,false);
    assert.equal(e.mensaje(),'El tipo de incidente no existe o está inactivo');
});

test('401 y 403 bloquean el formulario sin nuevas consultas protegidas', async () => {
    for (const status of [401,403]) {
        const e=await escenario({interceptar:({url,opciones})=>url.pathname==='/api/incidentes/25'&&opciones.method==='PUT'?respuesta(status,{message:'La cuenta no está activa o su rol cambió'}):undefined});
        e.datosValidos();const inicio=e.llamadas.length;await e.enviar();
        assert.equal(e.boton().disabled,true);await e.revisar();await e.enviar();
        assert.equal(e.llamadas.length,inicio+1);
        if(status===401)assert.ok(e.reemplazos.includes('login.html'));
        else assert.match(e.mensaje(),/rol cambió/);
    }
});

test('un 404 impide editar y no lo presenta como guardado correcto', async () => {
    const e=await escenario({interceptar:({url,opciones})=>url.pathname==='/api/incidentes/25'&&opciones.method==='PUT'?respuesta(404,{message:'El incidente no existe'}):undefined});
    e.datosValidos();await e.enviar();assert.equal(e.form.hidden,true);
    assert.equal(e.boton().disabled,true);assert.equal(e.mensaje(),'El incidente no existe');
});

test('409 por atención o cierre concurrente reconsulta, conserva el borrador y bloquea la edición', async () => {
    for (const estado of ['EN_ATENCION','FINALIZADO','CANCELADO']) {
        const e=await escenario({interceptar:({url,opciones,estado:datos})=>{
            if(url.pathname==='/api/incidentes/25'&&opciones.method==='PUT'){
                datos.incidente.estado=estado;return respuesta(409,{message:'Solo se pueden editar incidentes PENDIENTE'});
            }
        }});
        e.datosValidos();await e.enviar();assert.equal(e.puts().length,1);
        assert.equal(e.boton().disabled,true);assert.equal(e.form.hidden,true);
        assert.equal(e.valor('descripcion'),'Corrección del reporte');
        assert.match(e.mensaje(),/Solo se pueden editar incidentes PENDIENTE/);
    }
});

test('una respuesta perdida antes o después de guardar exige revisar datos antes de un nuevo envío', async () => {
    for (const persistio of [true,false]) {
        let fallar=true;
        const e=await escenario({interceptar:({url,opciones,guardar})=>{
            if(url.pathname==='/api/incidentes/25'&&opciones.method==='PUT'&&fallar){
                fallar=false;if(persistio)guardar(JSON.parse(opciones.body));throw new Error('Respuesta perdida');
            }
        }});
        e.datosValidos();await e.enviar();assert.equal(e.puts().length,1);
        assert.equal(e.boton().disabled,true);assert.match(e.mensaje(),/No se recibió una confirmación/);
        assert.equal(e.valor('descripcion'),'Corrección del reporte','Conserva el borrador hasta revisión explícita');
        await e.enviar();assert.equal(e.puts().length,1);
        await e.revisar();assert.equal(e.boton().disabled,false);
        assert.equal(e.valor('descripcion'),persistio?'Corrección del reporte':'Reporte original');
        e.valor('descripcion','Cambio revisado');await e.enviar();assert.equal(e.puts().length,2);
        assert.equal(e.estado.incidente.descripcion,'Cambio revisado');
    }
});

test('200 incompleto o con coordenadas null no se anuncia como éxito ni navega', async () => {
    for (const datos of [{id:25,estado:'PENDIENTE'},{...reporte,latitud:null}]) {
        const e=await escenario({interceptar:({url,opciones})=>url.pathname==='/api/incidentes/25'&&opciones.method==='PUT'?respuesta(200,datos):undefined});
        await e.enviar();assert.equal(e.puts().length,1);
        assert.equal(e.boton().disabled,true);assert.match(e.mensaje(),/No se recibió una confirmación/);
        assert.equal(e.sandbox.window.location.href,'https://front.example/incidente-formulario.html?id=25');
    }
});

test('503 o una reconsulta fallida no reenvía y permite recuperarse con revisión explícita', async () => {
    let falloLectura=false;
    const e=await escenario({interceptar:({url,opciones})=>{
        if(url.pathname==='/api/incidentes/25'&&opciones.method==='PUT'){falloLectura=true;return respuesta(503,{message:'Base no disponible'});}
        if(falloLectura&&url.pathname==='/api/incidentes/25')return respuesta(503,{message:'Lectura no disponible'});
    }});
    e.datosValidos();await e.enviar();assert.equal(e.boton().disabled,true);
    assert.match(e.mensaje(),/Base no disponible/);assert.match(e.mensaje(),/Lectura no disponible/);
    await e.enviar();assert.equal(e.puts().length,1);
    falloLectura=false;await e.revisar();assert.equal(e.boton().disabled,false);
});

test('un tipo desactivado durante la edición se puede revisar sin fabricar opciones activas', async () => {
    let primero=true;
    const e=await escenario({interceptar:({url,opciones,estado})=>{
        if(url.pathname==='/api/incidentes/25'&&opciones.method==='PUT'&&primero){
            primero=false;estado.tipos=[catalogo[1]];return respuesta(400,{message:'El tipo de incidente no existe o está inactivo'});
        }
    }});
    await e.enviar();assert.equal(e.valor('tipoIncidenteId'),'3');
    await e.revisar();assert.equal(e.valor('tipoIncidenteId'),'');
    assert.match(e.mensaje(),/tipo anterior ya no/);
    e.valor('tipoIncidenteId','5');await e.enviar();assert.equal(e.estado.incidente.tipoIncidenteId,5);
});

test('la creación conserva POST, cuerpo permitido y su navegación original', async () => {
    const e=await escenario({ruta:'incidente-formulario.html'});
    assert.equal(e.elemento('#aviso-edicion-reporte').hidden,true);
    e.datosValidos();await e.enviar();
    assert.equal(e.posts().length,1);assert.equal(e.puts().length,0);
    assert.equal(e.sandbox.window.location.href,'incidentes.html?resultado=guardado');
    assert.equal(e.llamadas.some(([url])=>new URL(url).pathname==='/api/incidentes/25'),false);
});

test('un error de creación conserva los datos y permite corregir sin activar la edición', async () => {
    const e=await escenario({ruta:'incidente-formulario.html',interceptar:({url,opciones})=>url.pathname==='/api/incidentes'&&opciones.method==='POST'?respuesta(400,{message:'Revisa el tipo de incidente'}):undefined});
    e.datosValidos();await e.enviar();
    assert.equal(e.boton().disabled,false);assert.equal(e.boton().textContent,'Registrar reporte');
    assert.equal(e.valor('descripcion'),'Corrección del reporte');assert.equal(e.puts().length,0);
    assert.equal(e.elemento('#revisar-datos-reporte').hidden,true);
});

test('el detalle solo ofrece editar al dueño PENDIENTE y retira el enlace al pasar a atención', async () => {
    const e=await escenario({ruta:'incidente-detalle.html?id=25',modulo:'incidente-detalle.js'});
    assert.equal(e.elemento('#editar-reporte').hidden,false);
    assert.equal(e.elemento('#editar-reporte').href,'incidente-formulario.html?id=25');
    e.estado.incidente.estado='EN_ATENCION';
    await e.elemento('#actualizar-asignaciones').click();
    assert.equal(e.elemento('#editar-reporte').hidden,true);
    for (const role of ['operador','administrador']) {
        const otro=await escenario({usuario:{...ciudadano,role},ruta:'incidente-detalle.html?id=25',modulo:'incidente-detalle.js'});
        assert.equal(otro.elemento('#editar-reporte').hidden,true);
    }
    const ajeno=await escenario({incidente:{...reporte,usuarioId:8},ruta:'incidente-detalle.html?id=25',modulo:'incidente-detalle.js'});
    assert.equal(ajeno.elemento('#editar-reporte').hidden,true);
});

test('el detalle confirma la navegación posterior al guardado con los datos consultados', async () => {
    const e=await escenario({incidente:{...reporte,descripcion:'Datos corregidos'},ruta:'incidente-detalle.html?id=25&resultado=actualizado',modulo:'incidente-detalle.js'});
    assert.equal(e.elemento('#mensaje-edicion-reporte').hidden,false);
    assert.equal(e.elemento('#mensaje-edicion-reporte').textContent,'Reporte actualizado correctamente.');
    assert.ok(e.elemento('#detalle-incidente').children.some(tarjeta=>tarjeta.children.some(c=>c.textContent==='Descripción: Datos corregidos')));
});

test('errores al abrir o un reporte incompleto impiden editar sin consultar catálogos después de una denegación', async () => {
    for (const status of [401,403,404,503]) {
        const e=await escenario({interceptar:({url})=>url.pathname==='/api/incidentes/25'?respuesta(status,{message:'No se puede leer el reporte'}):undefined});
        assert.equal(e.boton().disabled,true);
        assert.equal(e.llamadas.length,1);
        await e.enviar();assert.equal(e.puts().length,0);
    }
    const e=await escenario({incidente:{id:25,usuarioId:7,estado:'PENDIENTE'}});
    assert.equal(e.boton().disabled,true);
    assert.equal(e.llamadas.length,1);
    assert.match(e.mensaje(),/verificar el reporte/);
});
