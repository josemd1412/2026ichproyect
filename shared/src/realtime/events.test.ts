import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  clientToServerSchemas,
  roomName,
  serverToClientSchemas,
  type ServerToClientEvents,
} from './events.js';
import { reportValido } from '../testing/fixtures.js';

describe('eventos WebSocket', () => {
  it('define los eventos de la arquitectura §8', () => {
    expect(Object.keys(serverToClientSchemas).sort()).toEqual(
      [
        'alert:emergency',
        'help:request',
        'recognition:new',
        'report:new',
        'report:updated',
        'report:voided',
        'room:presence',
      ].sort(),
    );
    expect(Object.keys(clientToServerSchemas)).toEqual(['room:join']);
  });

  it('roomName sigue el formato room:{zona}-{turno}', () => {
    expect(roomName('z3', 'manana')).toBe('room:z3-manana');
  });

  it('room:join exige zona y turno', () => {
    expect(
      clientToServerSchemas['room:join'].safeParse({ zonaId: 'z3', turnoId: 't1' }).success,
    ).toBe(true);
    expect(clientToServerSchemas['room:join'].safeParse({ zonaId: 'z3' }).success).toBe(false);
  });

  it('report:updated valida estados y report:voided el motivo', () => {
    const s = serverToClientSchemas;
    expect(
      s['report:updated'].safeParse({
        report: { ...reportValido, estado: 'RECIBIDO' },
        deEstado: 'ENVIADO',
        aEstado: 'RECIBIDO',
        nota: null,
      }).success,
    ).toBe(true);
    expect(
      s['report:updated'].safeParse({
        report: reportValido,
        deEstado: 'X',
        aEstado: 'RECIBIDO',
        nota: null,
      }).success,
    ).toBe(false);
    expect(s['report:voided'].safeParse({ reportId: 'r1', motivo: 'duplicado' }).success).toBe(
      true,
    );
    expect(s['report:voided'].safeParse({ reportId: 'r1', motivo: 'otro' }).success).toBe(false);
  });

  it('alert:emergency acepta protocolo null', () => {
    const r = serverToClientSchemas['alert:emergency'].safeParse({
      report: { ...reportValido, emergencia: true, severidadIA: 'rojo', estado: 'ENVIADO' },
      protocolo: null,
    });
    expect(r.success).toBe(true);
  });

  it('el mapa de tipos se deriva de los esquemas', () => {
    expectTypeOf<Parameters<ServerToClientEvents['report:voided']>[0]>().toHaveProperty('motivo');
  });
});
