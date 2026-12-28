import { DEFAULT_SIGNATURE_LABELS, SIGNATURE_LIMITS } from '../utils/signatureLabels'
import { headerErrors } from '../utils/headerForm'
import { ActionButton, ErrorNote, Field, inputCls } from './ui'

// Encabezado del informe (logo, control documental y cargos que firman). Lo comparten el editor de
// la organización y el de las plantillas oficiales.
const SIG_FIELDS = [
  { key: 'inspector', formKey: 'sigInspector', label: 'Inspector (firma 1)', options: ['Bombero Inspector', 'Brigadista', 'Inspector SST', 'Técnico HSE', 'Coordinador de brigada'] },
  { key: 'responsable', formKey: 'sigResponsable', label: 'Responsable (firma 2)', options: ['Oficial de Servicio', 'Coordinador SST', 'Jefe de mantenimiento', 'Responsable de la sede'] },
  { key: 'supervisor', formKey: 'sigSupervisor', label: 'Supervisor (firma 3)', options: ['Líder de Estación', 'Jefe de brigada', 'Supervisor HSE', 'Gerente de la sede'] },
  { key: 'column', formKey: 'sigColumn', label: 'Encabezado de la columna de firma', options: ['FIRMA BOMBERO QUE EFECTUÓ LA REVISIÓN', 'FIRMA BRIGADISTA QUE EFECTUÓ LA REVISIÓN', 'FIRMA DE QUIEN EFECTUÓ LA REVISIÓN'] },
]

const Sub = ({ children }) => <h3 className="font-title text-[16px] leading-tight pt-2 lg:col-span-2">{children}</h3>

export default function HeaderFields({ title, form, set, setForm, logoUrl, uploading, onLogo, error, readOnly }) {
  const sigErrors = readOnly ? {} : headerErrors(form)
  const reset = () => setForm(p => ({ ...p, sigInspector: '', sigResponsable: '', sigSupervisor: '', sigColumn: '' }))
  const lock = readOnly ? 'bg-page text-ink-2' : ''
  return (
    <>
      <Sub>{title}</Sub>
      <div className="flex items-center gap-3.5 lg:col-span-2">
        <div className="size-16 shrink-0 bg-white border border-border rounded-md flex items-center justify-center overflow-hidden">
          {logoUrl ? <img src={logoUrl} alt="logo" className="max-w-full max-h-full"/>
                   : <span className="font-title text-[14px]">REVIX</span>}
        </div>
        {!readOnly && (
          <label className={`inline-flex items-center justify-center min-h-12 px-4 rounded-md bg-surface border border-border font-medium text-[15px] cursor-pointer ${uploading ? 'text-ink-2' : ''}`}>
            {uploading ? 'Subiendo...' : (logoUrl ? 'Cambiar logo' : 'Subir logo')}
            <input type="file" accept="image/png,image/jpeg" disabled={uploading} className="hidden"
              onChange={e => { const file = e.target.files[0]; e.target.value = ''; if (file) onLogo(file) }}/>
          </label>
        )}
      </div>
      {!readOnly && <p className="text-[14px] text-ink-2">PNG o JPG, máximo 1 MB. Sin logo se usa el de REVIX.</p>}
      <ErrorNote>{error}</ErrorNote>
      <div className="grid grid-cols-1 min-[480px]:grid-cols-3 gap-3 lg:col-span-2">
        {[['formCode', 'Código', 'MSER 5.0-12-006'], ['formVersion', 'Versión', '04'], ['formApprovalDate', 'Aprobación', '29/11/2022']].map(([k, label, example]) => (
          <Field key={k} label={label}><input value={form[k]} onChange={e=>set(k,e.target.value)} readOnly={readOnly} placeholder={readOnly ? '' : example} className={`${inputCls} num ${lock}`}/></Field>
        ))}
      </div>
      {!readOnly && <p className="text-[14px] text-ink-2">La fila de control documental aparece siempre en el PDF. Si dejas un campo vacío, sale en blanco para llenarlo a mano.</p>}

      <Sub>Cargos que firman el formato</Sub>
      {!readOnly && <p className="text-[14px] text-ink-2">Elige una sugerencia o escribe el cargo. Vacío usa el texto del formato.</p>}
      {SIG_FIELDS.map(f => (
        <Field key={f.key} label={f.label}>
          <input list={readOnly ? undefined : `sig-${f.key}`} value={form[f.formKey]} onChange={e=>set(f.formKey,e.target.value)} readOnly={readOnly}
            placeholder={DEFAULT_SIGNATURE_LABELS[f.key]} maxLength={SIGNATURE_LIMITS[f.key] + 20}
            aria-invalid={!!sigErrors[f.key]} className={`${inputCls} ${lock}`}/>
          <datalist id={`sig-${f.key}`}>{f.options.map(o => <option key={o} value={o}/>)}</datalist>
          {sigErrors[f.key] && <p role="alert" className="text-[14px] text-red mt-1">{sigErrors[f.key]}</p>}
        </Field>
      ))}
      {!readOnly && <ActionButton variant="secondary" size="md" onClick={reset}>Restablecer textos del formato</ActionButton>}
    </>
  )
}
