import './main.js';
import { configurarFormularioCatalogo } from './catalogo-formulario.js';

configurarFormularioCatalogo({
    endpoint: '/api/servicios-apoyo',
    listaUrl: 'servicios-apoyo.html',
    campos: [
        'nombre', 'descripcion', 'telefono', 'tipoServicio', 'direccion',
        'latitud', 'longitud', 'capacidadAtencion', 'activo',
    ],
    tituloEdicion: 'Editar servicio de apoyo',
});
