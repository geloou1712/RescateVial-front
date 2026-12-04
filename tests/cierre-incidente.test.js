import test from 'node:test';
import assert from 'node:assert/strict';
import { entorno, respuesta } from './helpers/entorno.js';

async function abrirDetalle(rol, cambios) {
    const incidente = {
        id: 25, descripcion: 'Reporte de prueba', latitud: 19.43,
        longitud: -99.13, prioridad: 'ALTA', estado: 'CANCELADO',
        usuarioId: 7, tipoIncidenteId: 5,
        fechaHoraReporte: '2026-12-02T12:00:00Z',
        motivoCancelacion: null, ...cambios,
    };
    const e = entorno({
        usuario: { name: 'Usuario de prueba', role: rol },
        ruta: 'incidente-detalle.html?id=25',
        fetch: async (url, opciones) => {
            assert.equal(opciones.method, 'GET', 'Consultar el cierre no modifica datos');
            switch (new URL(url).pathname) {
                case '/api/incidentes/25': return respuesta(200, incidente);
                case '/api/tipos-incidente': return respuesta(200, [{ id: 5, nombre: 'Avería' }]);
                case '/api/asignaciones': return respuesta(200, []);
                default: throw new Error(`Petición inesperada: ${url}`);
            }
        },
    });
    await e.importar('incidente-detalle.js');
    await new Promise(resolve => setImmediate(resolve));
    return e.elemento('#detalle-incidente').children
        .flatMap(tarjeta => tarjeta.children);
}

test('el detalle cancelado muestra el motivo para ciudadano, operador y administrador como texto', async () => {
    const motivo = '<img src=x onerror=alert(1)> Reporte duplicado';
    for (const rol of ['ciudadano', 'operador', 'administrador']) {
        const campos = await abrirDetalle(rol, { motivoCancelacion: `  ${motivo}  ` });
        const campo = campos.find(item => item.textContent.startsWith('Motivo de cancelación:'));
        assert.equal(campo?.textContent, `Motivo de cancelación: ${motivo}`);
        assert.equal(campo.innerHTML, '', 'El texto del servidor nunca se interpreta como HTML');
    }
});

test('un reporte cancelado sin motivo disponible informa que no está registrado', async () => {
    for (const motivoCancelacion of [null, '', '   ', undefined]) {
        const campos = await abrirDetalle('ciudadano', { motivoCancelacion });
        assert.ok(campos.some(item => item.textContent === 'Motivo de cancelación: No registrado'));
    }
});

test('los estados distintos de cancelado no presentan un motivo de cancelación', async () => {
    for (const estado of ['PENDIENTE', 'EN_ATENCION', 'FINALIZADO']) {
        const campos = await abrirDetalle('ciudadano', { estado, motivoCancelacion: 'Dato inconsistente' });
        assert.ok(!campos.some(item => item.textContent.startsWith('Motivo de cancelación:')));
    }
});
