/** Datos de ejemplo para las pruebas (no se exportan desde el paquete). */
export const triageValido = {
  tipo: 'derrame',
  zona: '3',
  ubicacion: 'cerca de la chancadora',
  descripcion: 'Derrame de aceite',
  personasAfectadas: 0,
  severidad: 'ambar',
  esEmergencia: false,
  confianza: 0.85,
  emocionInferida: 'calma',
  faltantes: [],
};

export const reportValido = {
  id: 'r1',
  autorId: 'u1',
  zonaId: 'z3',
  tipo: 'derrame',
  ubicacion: null,
  descripcion: 'Derrame de aceite',
  transcripcion: 'reporto derrame de aceite en zona 3',
  personasAfectadas: null,
  severidadIA: 'ambar',
  severidadFinal: null,
  confianza: 0.85,
  emergencia: false,
  anonimo: false,
  provisional: false,
  estado: 'BORRADOR',
  protocoloId: 'p1',
  creadoEn: '2026-11-26T10:00:00.000Z',
};
