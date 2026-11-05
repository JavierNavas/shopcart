import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

interface Plan {
  backend: string;
  frontend: string;
  e2e: string;
}

const planPara = (...archivos: string[]): Plan => {
  const salida = execFileSync('bash', ['../scripts/pruebas.sh', 'plan', ...archivos], { encoding: 'utf8' });
  const valor = (clave: string) => new RegExp(`^${clave}: (.*)$`, 'm').exec(salida)?.[1] ?? '';
  return { backend: valor('backend'), frontend: valor('frontend'), e2e: valor('e2e') };
};

const TODO: Plan = { backend: 'todo', frontend: 'si', e2e: 'todo' };

describe('selección de pruebas según los archivos cambiados', () => {
  it('sin archivos no corre nada', () => {
    expect(planPara()).toEqual({ backend: 'no', frontend: 'no', e2e: 'no' });
  });

  it('un cambio solo de documentación no corre nada', () => {
    expect(planPara('docs/guia.md', '.gitignore')).toEqual({ backend: 'no', frontend: 'no', e2e: 'no' });
  });

  it('el README corre la prueba del diagrama, que lee su bloque ER', () => {
    expect(planPara('README.md').backend).toBe('tests/db/diagrama-er');
  });

  it('un feature del frontend corre su módulo y el humo, sin tocar el backend', () => {
    expect(planPara('frontend/src/features/carrito/Carrito.tsx')).toEqual({
      backend: 'no',
      frontend: 'si',
      e2e: '@carrito|@humo',
    });
  });

  it('lo compartido del frontend corre todo el e2e, sin tocar el backend', () => {
    expect(planPara('frontend/src/components/DataTable.tsx')).toEqual({ backend: 'no', frontend: 'si', e2e: 'todo' });
    expect(planPara('frontend/src/api/cliente.ts').e2e).toBe('todo');
  });

  it('una prueba e2e corre su propio módulo', () => {
    expect(planPara('frontend/e2e/tienda.spec.ts')).toMatchObject({ backend: 'no', e2e: '@tienda' });
  });

  it('un SP corre sus pruebas y las de los módulos que dependen de él', () => {
    const plan = planPara('database/scripts/025_SP_Carrito.sql');
    expect(plan.backend.split(' ')).toEqual(
      expect.arrayContaining(['tests/api/carrito', 'tests/db/carrito', 'tests/api/checkout', 'tests/db/checkout']),
    );
    expect(plan.backend).not.toContain('reportes');
    expect(plan.e2e).toBe('@carrito|@compra');
  });

  it('un módulo del backend corre lo mismo que su SP, más la documentación del API', () => {
    const plan = planPara('backend/src/modules/reportes/reportes.service.ts');
    expect(plan.backend.split(' ')).toEqual(
      expect.arrayContaining(['tests/api/reportes', 'tests/db/reportes', 'tests/api/documentacion']),
    );
    expect(plan.e2e).toBe('@dashboard');
    expect(plan.frontend).toBe('no');
  });

  it('una prueba del backend se corre a sí misma', () => {
    expect(planPara('backend/tests/api/cupones.test.ts').backend).toBe('tests/api/cupones.test.ts');
  });

  it('las semillas no afectan al backend, pero sí al e2e', () => {
    expect(planPara('database/seeds/910_Seed_Catalogo.sql')).toEqual({ backend: 'no', frontend: 'no', e2e: 'todo' });
  });

  it.each([
    'database/scripts/003_Tablas_Catalogo.sql',
    'database/scripts/015_Ajuste_EntregaReferencias.sql',
    'database/scripts/090_Permisos_UsuarioApp.sql',
    'database/scripts/020_SP_Bitacora.sql',
    'database/scripts/021_SP_Auth.sql',
    'database/migrate.sh',
    'docker-compose.yml',
    'backend/package-lock.json',
    'frontend/package.json',
    'backend/src/db/execSp.ts',
    'backend/src/middlewares/auth.ts',
    'backend/src/modules/auth/auth.service.ts',
  ])('un archivo crítico corre todo: %s', (archivo) => {
    expect(planPara(archivo)).toEqual(TODO);
  });

  it('un archivo sin regla corre todo', () => {
    expect(planPara('algo/desconocido.xyz')).toEqual(TODO);
  });

  it('todo gana aunque también haya cambios menores', () => {
    expect(planPara('docs/guia.md', 'docker-compose.yml', 'frontend/src/features/tienda/Tienda.tsx')).toEqual(TODO);
  });

  it('une y ordena las selecciones de varios archivos', () => {
    const plan = planPara('frontend/src/features/tienda/Tienda.tsx', 'frontend/src/features/compra/Pago.tsx');
    expect(plan.e2e).toBe('@compra|@humo|@tienda');
  });
});
