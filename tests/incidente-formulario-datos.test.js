import test from 'node:test';
import assert from 'node:assert/strict';
import { leerDatosIncidente, idDeReporte, puedeEditarReporte } from '../src/js/incidente-formulario-datos.js';

const usuario = { id: 7, role: 'ciudadano' };
const reporte = { id: 25, usuarioId: 7, estado: 'PENDIENTE' };
function formulario(cambios = {}) {
    const datos = { descripcion: '  Vehículo detenido  ', latitud: '0', longitud: '-99.123456', tipoIncidenteId: '3', ...cambios };
    return { elements: Object.fromEntries(Object.entries(datos).map(([key,value]) => [key,{value}])) };
}

test('el formulario obtiene solo los cuatro campos permitidos y conserva coordenadas cero', () => {
    assert.deepEqual(leerDatosIncidente(formulario({ usuarioId: '999', prioridad: 'ALTA', estado: 'FINALIZADO' })), {
        descripcion: 'Vehículo detenido', latitud: 0, longitud: -99.123456, tipoIncidenteId: 3,
    });
});

test('valida campos vacíos, límites geográficos e IDs sin precisión suficiente', () => {
    for (const campo of ['descripcion', 'latitud', 'longitud', 'tipoIncidenteId']) {
        assert.throws(() => leerDatosIncidente(formulario({[campo]:'   '})), /Completa/);
    }
    for (const datos of [{latitud:'90.1'}, {latitud:'-90.1'}, {longitud:'180.1'}, {longitud:'-180.1'}, {latitud:'NaN'}, {longitud:'Infinity'}, {tipoIncidenteId:'9007199254740992'}, {tipoIncidenteId:'1e2'}]) {
        assert.throws(() => leerDatosIncidente(formulario(datos)), /Revisa/);
    }
    assert.equal(leerDatosIncidente(formulario({latitud:'-90',longitud:'180'})).longitud,180);
});

test('solo reconoce identificadores de reporte positivos y seguros', () => {
    assert.equal(idDeReporte('25'),25);
    for (const id of [null, undefined, '', '01', '-1', '1.5', '1/estado', '9007199254740993']) assert.throws(() => idDeReporte(id));
});

test('solo el ciudadano propietario puede editar mientras el reporte está PENDIENTE', () => {
    assert.equal(puedeEditarReporte(reporte,usuario),true);
    for (const role of ['operador','administrador']) assert.equal(puedeEditarReporte(reporte,{...usuario,role}),false);
    for (const estado of ['EN_ATENCION','FINALIZADO','CANCELADO']) assert.equal(puedeEditarReporte({...reporte,estado},usuario),false);
    assert.equal(puedeEditarReporte({...reporte,usuarioId:8},usuario),false);
    assert.equal(puedeEditarReporte(reporte,{role:'ciudadano'}),false);
    assert.equal(puedeEditarReporte(null,usuario),false);
});
