import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  build: { rollupOptions: { input: {
    portada: resolve(process.cwd(), 'index.html'),
    login: resolve(process.cwd(), 'login.html'),
    registro: resolve(process.cwd(), 'registro.html'),
    home: resolve(process.cwd(), 'home.html'),
    usuarios: resolve(process.cwd(), 'usuarios.html'),
    usuarioDetalle: resolve(process.cwd(), 'usuario-detalle.html'),
    usuarioFormulario: resolve(process.cwd(), 'usuario-formulario.html'),
    unidades: resolve(process.cwd(), 'unidades.html'),
    unidadDetalle: resolve(process.cwd(), 'unidad-detalle.html'),
    unidadFormulario: resolve(process.cwd(), 'unidad-formulario.html'),
    incidentes: resolve(process.cwd(), 'incidentes.html'),
    incidenteDetalle: resolve(process.cwd(), 'incidente-detalle.html'),
    incidenteFormulario: resolve(process.cwd(), 'incidente-formulario.html'),
    tiposIncidente: resolve(process.cwd(), 'tipos-incidente.html'),
    tipoIncidenteDetalle: resolve(process.cwd(), 'tipo-incidente-detalle.html'),
    tipoIncidenteFormulario: resolve(process.cwd(), 'tipo-incidente-formulario.html'),
    serviciosApoyo: resolve(process.cwd(), 'servicios-apoyo.html'),
    servicioApoyoDetalle: resolve(process.cwd(), 'servicio-apoyo-detalle.html'),
    servicioApoyoFormulario: resolve(process.cwd(), 'servicio-apoyo-formulario.html'),
  } } },
});
