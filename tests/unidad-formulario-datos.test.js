import test from 'node:test';
import assert from 'node:assert/strict';
import { entorno } from './helpers/entorno.js';

test('el formulario prepara el contrato camelCase que recibe la API de unidades', async () => {
    const { prepararDatosUnidad } = await entorno().importar('unidad-formulario-datos.js');

    assert.deepEqual(prepararDatosUnidad({
        nombre: ' Ambulancia Centro ',
        codigoUnidad: ' AMB-01 ',
        tipoUnidadId: '2',
        servicioApoyoId: '5',
        estado: 'OPERATIVA',
        capacidad: '4',
        placas: 'ABC-123',
        marca: 'Ford',
        modelo: 'Transit',
        latitud: '19.4326',
        longitud: '-99.1332',
    }), {
        nombre: 'Ambulancia Centro',
        codigoUnidad: 'AMB-01',
        tipoUnidadId: 2,
        servicioApoyoId: 5,
        estado: 'OPERATIVA',
        capacidad: 4,
        placas: 'ABC-123',
        marca: 'Ford',
        modelo: 'Transit',
        latitud: 19.4326,
        longitud: -99.1332,
    });
});

test('la ubicación opcional se envía como null si ambas coordenadas quedan vacías', async () => {
    const { prepararDatosUnidad } = await entorno().importar('unidad-formulario-datos.js');
    const datos = prepararDatosUnidad({
        nombre: 'Unidad', codigoUnidad: 'U-1', tipoUnidadId: '1',
        servicioApoyoId: '1', estado: 'OPERATIVA', capacidad: '',
        placas: '', marca: '', modelo: '', latitud: '', longitud: '',
    });

    assert.equal(datos.capacidad, null);
    assert.equal(datos.latitud, null);
    assert.equal(datos.longitud, null);
});

test('no permite enviar una sola coordenada', async () => {
    const { prepararDatosUnidad } = await entorno().importar('unidad-formulario-datos.js');

    assert.throws(() => prepararDatosUnidad({
        nombre: 'Unidad', codigoUnidad: 'U-1', tipoUnidadId: '1',
        servicioApoyoId: '1', estado: 'OPERATIVA', latitud: '19.4', longitud: '',
    }), /latitud y longitud juntas/);
});
