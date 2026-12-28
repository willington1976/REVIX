// Datos del encabezado del informe: validación del logo y paso documento <-> formulario.
import { validateSignatureLabels } from './signatureLabels'

const MAX_LOGO_BYTES = 1024 * 1024
const LOGO_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg' }

export const logoExt = (file) => LOGO_TYPES[file.type]
export const logoError = (file) =>
  !logoExt(file) ? 'El logo debe ser PNG o JPG' : file.size > MAX_LOGO_BYTES ? 'El logo no puede pesar más de 1 MB' : ''

// documento (organización o plantilla) <-> campos del formulario
export const headerForm = (d = {}) => ({
  formCode: d.formCode || '', formVersion: d.formVersion || '', formApprovalDate: d.formApprovalDate || '',
  sigInspector: d.signatureLabels?.inspector || '', sigResponsable: d.signatureLabels?.responsable || '',
  sigSupervisor: d.signatureLabels?.supervisor || '', sigColumn: d.signatureLabels?.column || '',
})
export const headerData = (f) => ({
  formCode: f.formCode.trim(), formVersion: f.formVersion.trim(), formApprovalDate: f.formApprovalDate.trim(),
  signatureLabels: {
    inspector: f.sigInspector.trim(), responsable: f.sigResponsable.trim(),
    supervisor: f.sigSupervisor.trim(), column: f.sigColumn.trim(),
  },
})
export const headerErrors = (f) => validateSignatureLabels(headerData(f).signatureLabels)
