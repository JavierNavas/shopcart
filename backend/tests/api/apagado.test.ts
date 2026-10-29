import { describe, expect, it, vi } from 'vitest';
import { crearApagado } from '../../src/apagado.js';
import { iniciarLiberacionDeReservas } from '../../src/jobs/reservas.js';

// Apagado ordenado: primero termina lo que está en curso (peticiones y la tarea de reservas), al final la base.

function pendiente() {
  let resolver = () => {};
  const promesa = new Promise<void>((listo) => (resolver = listo));
  return { promesa, resolver };
}

function recursos() {
  let cerrarServidor = () => {};
  const tarea = pendiente();
  return {
    servidor: { close: (listo: () => void) => void (cerrarServidor = listo) },
    terminarPeticiones: () => cerrarServidor(),
    tarea,
    detenerTareas: vi.fn(() => tarea.promesa),
    cerrarPool: vi.fn(async () => {}),
    logger: { info: vi.fn() },
  };
}

const esperarTick = () => new Promise((listo) => setTimeout(listo, 0));

describe('apagado del API', () => {
  it('cierra la base solo después de que terminan las peticiones y la tarea en curso', async () => {
    const r = recursos();
    const apagado = crearApagado(r)('SIGTERM');

    await esperarTick();
    expect(r.cerrarPool).not.toHaveBeenCalled();
    r.terminarPeticiones();
    await esperarTick();
    expect(r.cerrarPool).not.toHaveBeenCalled();
    r.tarea.resolver();
    await apagado;
    expect(r.cerrarPool).toHaveBeenCalledTimes(1);
  });

  it('una segunda señal no adelanta el cierre de la base', async () => {
    const r = recursos();
    const apagar = crearApagado(r);
    const primera = apagar('SIGTERM');
    const segunda = apagar('SIGINT');

    await esperarTick();
    expect(r.cerrarPool).not.toHaveBeenCalled();
    r.terminarPeticiones();
    r.tarea.resolver();
    await Promise.all([primera, segunda]);
    expect(r.cerrarPool).toHaveBeenCalledTimes(1);
  });

  it('detener la liberación de reservas espera a la corrida que está en curso', async () => {
    const corrida = pendiente();
    const liberar = vi.fn(async () => {
      await corrida.promesa;
      return 0;
    });
    const detener = iniciarLiberacionDeReservas(5, liberar);
    await vi.waitFor(() => expect(liberar).toHaveBeenCalled());

    let detenido = false;
    const deteniendo = detener().then(() => (detenido = true));
    await esperarTick();
    expect(detenido).toBe(false);
    corrida.resolver();
    await deteniendo;
    expect(liberar).toHaveBeenCalledTimes(1);
  });
});
