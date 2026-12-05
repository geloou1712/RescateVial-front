export const permisos = {
    usuarios: ['administrador'],
    'usuario-detalle': ['administrador'],
    'usuario-formulario': ['administrador'],
    'incidente-formulario': ['ciudadano'],
    'tipos-incidente': ['ciudadano', 'operador', 'administrador'],
    'tipo-incidente-detalle': ['ciudadano', 'operador', 'administrador'],
    'tipo-incidente-formulario': ['administrador'],
    'servicios-apoyo': ['administrador'],
    'servicio-apoyo-detalle': ['administrador'],
    'servicio-apoyo-formulario': ['administrador'],
    'unidad-formulario': ['ciudadano', 'operador', 'administrador'],
    'unidad-detalle': ['ciudadano', 'operador', 'administrador'],
    unidades: ['ciudadano', 'operador', 'administrador'],
};

export function puedeEntrar(pagina, rol) {
    const roles = Object.hasOwn(permisos, pagina) ? permisos[pagina] : undefined;
    return !roles || roles.includes(rol);
}
