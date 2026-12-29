// Forma del documento que crea el formulario manual de extintores. La comprueban el formulario
// (src/lib/inventoryExcel.test.js) y la importación (tests/rules/import-inventory.test.js).
export const EXTINGUISHER_SCHEMA = {
  serial: 'string', placa: 'string', zone: 'string', exactLocation: 'string', type: 'string',
  capacity: 'string', capacityUnit: 'string', expiryDate: 'string', lastRecharge: 'string',
  lastHydroTest: 'string', hydroIntervalYears: 'number', homolograma: 'string', siteId: 'string',
  createdBy: 'string', active: 'boolean', createdAt: 'object',
}
export const shapeOf = (data) => Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v]))
