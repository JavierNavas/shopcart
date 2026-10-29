import type { Operacion } from '../../docs/openapi.js';
import * as controlador from './direcciones.controller.js';

const etiqueta = 'Direcciones';
const acceso: Operacion['acceso'] = ['CLIENTE'];
const NO_EXISTE = 'No existe o es de otro cliente (`NO_ENCONTRADO`)';
const ejemplo = {
  nombreRecibe: 'Ana Pérez',
  linea1: '6a avenida 1-23',
  linea2: 'Edificio Las Flores, apto. 4',
  zona: 10,
  municipio: 'Guatemala',
  departamento: 'Guatemala',
  telefono: '55551234',
  referencias: 'Portón negro',
};

export const operaciones: Operacion[] = [
  {
    metodo: 'get',
    ruta: '/direcciones',
    etiqueta,
    resumen: 'Mis direcciones',
    acceso,
    controlador: controlador.listar,
    respuestas: { 200: '`{ items: [direccion] }`' },
  },
  {
    metodo: 'post',
    ruta: '/direcciones',
    etiqueta,
    resumen: 'Registrar una dirección',
    acceso,
    controlador: controlador.crear,
    ejemplo,
    respuestas: { 201: '`{ direccion }`' },
  },
  {
    metodo: 'put',
    ruta: '/direcciones/:id',
    etiqueta,
    resumen: 'Modificar una dirección',
    descripcion: 'Los pedidos ya hechos conservan la dirección con la que se compraron.',
    acceso,
    controlador: controlador.actualizar,
    ejemplo,
    respuestas: { 200: '`{ direccion }`', 404: NO_EXISTE },
  },
  {
    metodo: 'delete',
    ruta: '/direcciones/:id',
    etiqueta,
    resumen: 'Eliminar una dirección',
    descripcion: 'Deja de aparecer en la lista; los pedidos que la usaron no cambian.',
    acceso,
    controlador: controlador.eliminar,
    respuestas: { 204: 'Eliminada', 404: NO_EXISTE },
  },
];
