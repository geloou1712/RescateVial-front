import './main.js';
import { configurarFormularioCatalogo } from './catalogo-formulario.js';

configurarFormularioCatalogo({
    endpoint: '/api/tipos-incidente',
    listaUrl: 'tipos-incidente.html',
    campos: ['nombre', 'descripcion'],
    tituloEdicion: 'Editar tipo de incidente',
});