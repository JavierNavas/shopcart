import type { Operacion } from '../../docs/openapi.js';
import * as controlador from './bitacora.controller.js';

export const operaciones: Operacion[] = [
  {
    metodo: 'get',
    ruta: '/admin/bitacora',
    etiqueta: 'Bitácora',
    resumen: 'Consultar la bitácora',
    descripcion: [
      'Registro inmutable de crear, modificar, desactivar, eliminar y cambios de estado en usuarios, catálogo y precios, inventario, cupones y pedidos. Lo escriben los procedimientos de cada módulo en la misma transacción del cambio; nadie puede modificarlo ni borrarlo.',
      'Filtros: `modulo`, `entidad` con `idEntidad` (por ejemplo `Pedido` y `15`), `idUsuario`, `accion`, `desde` (incluida) y `hasta` (excluida) con zona horaria. Del más reciente al más antiguo. `usuario: null` = el sistema.',
    ].join('\n\n'),
    acceso: ['ADMIN'],
    controlador: controlador.listar,
    respuestas: {
      200: '`{ items: [{ idBitacora, modulo, entidad, idEntidad, accion, valorAnterior, valorNuevo, usuario: { idUsuario, nombre, correo, rol }, fecha }], page, pageSize, total }`',
    },
  },
];
