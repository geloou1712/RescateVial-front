import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { entorno, respuesta } from './helpers/entorno.js';

const entrada = {name:'  Ana Prueba  ',email:' ana@example.test ',password:'  clave-con-espacios  '};
const cuenta = {id:12,name:'Ana Prueba',email:'ana@example.test',role:'ciudadano',roles:['ciudadano']};
const turno=()=>new Promise(resolve=>setImmediate(resolve));
function diferida(){let resolver;const promesa=new Promise(resolve=>{resolver=resolve;});return {promesa,resolver};}

async function escenario({datos=entrada,usuario,fetch=async()=>respuesta(201,cuenta)}={}){
    const e=entorno({usuario,ruta:'registro.html',fetch});
    const form=e.elemento('#form-registro');
    form.datos={...datos};
    form.elements=Object.fromEntries(['name','email','password'].map(name=>[name,{value:form.datos[name],disabled:false}]));
    form.querySelector=()=>e.elemento('#crear-cuenta');
    let resets=0;
    form.reset=()=>{resets++;form.datos={name:'',email:'',password:''};};
    await e.importar('registro.js');
    return {...e,form,enviar:()=>form.submit({preventDefault(){}}),resets:()=>resets,boton:()=>e.elemento('#crear-cuenta'),mensaje:()=>e.elemento('#mensaje-registro').textContent};
}

test('el registro no ofrece elegir rol y el login conserva los roles de cuentas existentes',async()=>{
    const registro=await readFile(new URL('../registro.html',import.meta.url),'utf8');
    assert.doesNotMatch(registro,/<(?:input|select)[^>]*name=["']role["']/i);
    assert.match(registro,/cuenta ciudadana/);
    assert.doesNotMatch(registro,/o para coordinar unidades/);
    const login=await readFile(new URL('../login.html',import.meta.url),'utf8');
    for(const role of ['ciudadano','operador','administrador'])assert.ok(login.includes(`value="${role}"`));
});

test('envía solo nombre correo contraseña y ciudadano constante aunque se inyecte otro rol',async()=>{
    for(const role of ['operador','administrador','OTRO']){
        const e=await escenario({datos:{...entrada,role,estado:'ACTIVO',usuarioId:99,id_rol:1}});
        await e.enviar();
        const [url,opciones]=e.llamadas[0];
        assert.equal(url,'https://api.example.test/api/auth/registro');
        assert.equal(opciones.method,'POST');
        assert.equal(opciones.headers['Content-Type'],'application/json');
        assert.equal(opciones.headers.Authorization,undefined);
        assert.deepEqual(JSON.parse(opciones.body),{name:'Ana Prueba',email:'ana@example.test',password:entrada.password,role:'ciudadano'});
        assert.equal(e.llamadas.length,1);
    }
});

test('no toma el rol ni el token de una sesión operadora y no sustituye esa sesión',async()=>{
    const usuario={id:8,name:'Operador existente',role:'operador'};
    const e=await escenario({usuario});const antes=e.storage.get('sesion');
    await e.enviar();
    assert.equal(JSON.parse(e.llamadas[0][1].body).role,'ciudadano');
    assert.equal(e.llamadas[0][1].headers.Authorization,undefined);
    assert.equal(e.storage.get('sesion'),antes);
});

test('validaciones locales impiden solicitudes incompletas sin recortar la contraseña',async()=>{
    for(const datos of [{...entrada,name:' '},{...entrada,email:''},{...entrada,password:'     '},{...entrada,password:'12345'}]){
        const e=await escenario({datos});await e.enviar();
        assert.equal(e.llamadas.length,0);assert.equal(e.resets(),0);
        assert.ok(e.mensaje().length>0);
    }
    const e=await escenario();await e.enviar();assert.equal(JSON.parse(e.llamadas[0][1].body).password,entrada.password);
});

test('bloquea campos y doble envío mientras el registro está pendiente',async()=>{
    const d=diferida();const e=await escenario({fetch:()=>d.promesa});
    const envio=e.enviar();await turno();
    assert.equal(e.boton().disabled,true);
    for(const campo of Object.values(e.form.elements))assert.equal(campo.disabled,true);
    assert.equal(e.form.attributes['aria-busy'],'true');
    await e.enviar();assert.equal(e.llamadas.length,1);
    d.resolver(respuesta(201,cuenta));await envio;
    assert.equal(e.boton().disabled,false);
    assert.equal(e.form.attributes['aria-busy'],'false');
});

test('solo confirma y limpia el formulario cuando la respuesta identifica una cuenta ciudadana',async()=>{
    const e=await escenario();await e.enviar();
    assert.equal(e.resets(),1);
    assert.equal(e.mensaje(),'Cuenta ciudadana creada. Ya puedes iniciar sesión.');
    assert.equal(e.storage.has('sesion'),false,'No inicia sesión automáticamente');
    assert.equal(e.reemplazos.length,0);
});

test('400 403 409 y 503 muestran message y conservan el borrador sin reintentos automáticos',async()=>{
    for(const status of [400,403,409,503]){
        const message=`Error de registro ${status} <script>texto</script>`;
        const e=await escenario({fetch:async()=>respuesta(status,{message})});await e.enviar();
        assert.equal(e.llamadas.length,1);assert.equal(e.resets(),0);
        assert.deepEqual(e.form.datos,entrada);
        assert.equal(e.mensaje(),message);
        assert.equal(e.boton().disabled,false);
        assert.equal(e.elemento('#mensaje-registro').innerHTML,'');
    }
});

test('una respuesta perdida conserva los datos y advierte consultar antes de registrarse de nuevo',async()=>{
    const e=await escenario({fetch:async()=>{throw new Error('Sin red');}});await e.enviar();
    assert.equal(e.llamadas.length,1);assert.equal(e.resets(),0);
    assert.match(e.mensaje(),/Revisa si tu cuenta ya fue creada/);
    assert.doesNotMatch(e.mensaje(),/Cuenta ciudadana creada/);
});

test('una respuesta incompleta o con rol privilegiado no se presenta como éxito',async()=>{
    for(const datos of [null,{},{...cuenta,id:0},{...cuenta,email:'otra@example.test'},{...cuenta,name:'Otro nombre'},{...cuenta,role:'operador',roles:['operador']},{...cuenta,roles:['ciudadano','administrador']}]){
        const e=await escenario({fetch:async()=>respuesta(201,datos)});await e.enviar();
        assert.equal(e.resets(),0);assert.equal(e.llamadas.length,1);
        assert.match(e.mensaje(),/no confirmó una cuenta ciudadana válida/);
        assert.doesNotMatch(e.mensaje(),/Cuenta ciudadana creada/);
    }
});

test('un fallo de registro público no borra una sesión existente',async()=>{
    const e=await escenario({usuario:{name:'Usuario existente',role:'ciudadano'},fetch:async()=>respuesta(401,{message:'Registro rechazado'})});
    const antes=e.storage.get('sesion');await e.enviar();
    assert.equal(e.storage.get('sesion'),antes);
    assert.equal(e.reemplazos.length,0);assert.equal(e.mensaje(),'Registro rechazado');
});
