import { useState, useRef } from 'react'
import { doc, setDoc, serverTimestamp, getDocs, query, where } from 'firebase/firestore'
import { commit } from '../lib/offlineWrite'
import { extinguishersCol } from '../lib/paths'
import { useAuth } from '../contexts/AuthContext'
import { useNavigate } from 'react-router-dom'
import { QRCodeCanvas as QRCode } from 'qrcode.react'
import { encodeQRPayload } from '../utils/qrHelpers'
import { TopBar, AppFooter } from '../components/AppShell'
import { EXTINGUISHER_TYPES, defaultHydroYears } from '../utils/extinguisherTypes'
import { fromOptionState, zoneModel, zoneValue } from '../utils/otherOption'
import { useSiteSelection } from '../hooks/useSiteSelection'
import SiteSelect from '../components/SiteSelect'
import { ActionButton, DateField, ErrorNote, Field, FieldError, PlatePicture, Section, inputCls } from '../components/ui'

const TYPES = EXTINGUISHER_TYPES

export default function ExtinguisherForm() {
  const { profile, orgId, orgName } = useAuth()
  const sel = useSiteSelection()
  const navigate = useNavigate()
  const qrRef = useRef()
  const [saving, setSaving] = useState(false)
  const [savedId, setSavedId] = useState(null)
  const [customType, setCustomType] = useState('')
  const [form, setForm] = useState({
    serial:'', placa:'', zone:'', exactLocation:'', type:'',
    capacity:'', capacityUnit:'kg', expiryDate:'', lastRecharge:'',
    lastHydroTest:'', hydroIntervalYears:'', homolograma:''
  })
  const [errors, setErrors] = useState({})
  const set = (k,v) => { setForm(p=>({...p,[k]:v})); setErrors({}) }
  const zm = zoneModel(sel.site?.zones, form.zone) // zonas de la sede elegida

  const handleSave = async () => {
    const finalType = fromOptionState({choice:form.type, custom:customType})
    const finalZone = form.zone.trim()
    const found = {}
    if (!form.serial) found.serial = 'Campo obligatorio'
    if (!finalZone) found.zone = 'Campo obligatorio'
    if (!finalType) found.type = 'Campo obligatorio'
    if (!form.capacity) found.capacity = 'Campo obligatorio'
    if (sel.sites.length>0 && !sel.siteId) found.site = 'Selecciona la sede'
    if (Object.keys(found).length) found.save = 'Completa los campos obligatorios'
    setErrors(found)
    if (found.save) return
    setSaving(true)
    try {
      // Check for duplicate serial
      const dupSnap = await getDocs(query(
        extinguishersCol(orgId),
        where('serial','==',form.serial.trim())
      ))
      if (!dupSnap.empty) {
        const msg = `Ya existe un extintor con serial "${form.serial}" en el inventario.`
        setErrors({ serial: msg, save: msg })
        setSaving(false); return
      }
      const ref = doc(extinguishersCol(orgId)) // id local: el QR se puede generar sin conexión
      await commit(setDoc(ref, {
        ...form,
        type: finalType,
        zone: finalZone,
        siteId: sel.siteId || '',
        hydroIntervalYears: Number(form.hydroIntervalYears) || defaultHydroYears(finalType),
        serial: form.serial.trim(),
        createdAt:serverTimestamp(), createdBy:profile.name||'admin', active:true,
      }), { ref })
      setSavedId(ref.id)
    } catch(err) { setErrors({ save: 'Error: '+err.message }) } finally { setSaving(false) }
  }

  const downloadQR = async () => {
    const canvas = qrRef.current?.querySelector('canvas')
    if (!canvas) return
    const { default: jsPDF } = await import('jspdf')
    const pdf = new jsPDF({format:[80,80],unit:'mm'})
    pdf.setFillColor(255,255,255); pdf.rect(0,0,80,80,'F')
    pdf.addImage(canvas.toDataURL('image/png'),'PNG',10,6,60,60)
    pdf.setFontSize(7); pdf.setFont('helvetica','bold')
    pdf.text(form.serial,40,70,{align:'center'})
    pdf.text(form.zone,40,74,{align:'center'})
    pdf.text(orgId,40,78,{align:'center'})
    pdf.save(`QR_${form.serial}_${orgId}.pdf`)
  }

  const qrValue = savedId ? encodeQRPayload(orgId, savedId) : ''

  if (savedId) return (
    <div className="min-h-dvh bg-paper pb-20">
      <TopBar title="Extintor registrado" back/>
      <div className="px-4 py-5 flex flex-col gap-4 items-center">
        <div className="w-full text-center bg-card border-2 border-ink rounded-md p-5">
          <span className="inline-flex"><PlatePicture status="ok" className="size-10" /></span>
          <p className="font-bold text-[16px] text-green mt-2">Registrado correctamente</p>
          <p className="font-cond-x font-black text-[44px] leading-none tabular-nums mt-1 break-words">{form.serial}</p>
          <p className="text-[15px] text-ink-2 mt-1.5">{orgName}{sel.site ? ` · ${sel.site.name}` : ''} · {form.zone}</p>
        </div>

        {/* QR */}
        <div className="bg-white p-4 border-2 border-ink">
          <div ref={qrRef}><QRCode value={qrValue} size={200} level="H"/></div>
        </div>
        <p className="text-[15px] text-ink-2 text-center">Imprime y pega este QR en el extintor físico</p>

        <div className="w-full flex flex-col gap-2.5">
          <ActionButton variant="primary" size="lg" icon="download" onClick={downloadQR}>Descargar QR (PDF)</ActionButton>
          <ActionButton variant="secondary" icon="plus"
            onClick={()=>{ setSavedId(null); setForm({serial:'',placa:'',zone:'',exactLocation:'',type:'',capacity:'',capacityUnit:'kg',expiryDate:'',lastRecharge:'',lastHydroTest:'',hydroIntervalYears:'',homolograma:''}); setCustomType('') }}>
            Registrar otro extintor
          </ActionButton>
        </div>
      </div>
      <AppFooter/>
    </div>
  )

  return (
    <div className="min-h-dvh bg-paper pb-20">
      <TopBar title="Registrar extintor" back/>
      <div className="px-4 py-5 flex flex-col gap-6">

        {/* Sección: Identificación */}
        <Section title="Identificación">
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3.5">
            <Field label="Serial *" error={errors.serial}>
              <input value={form.serial} onChange={e=>set('serial',e.target.value)} placeholder="EXT-001" className={`${inputCls} num`}/>
            </Field>
            <Field label="# Placa inventario">
              <input value={form.placa} onChange={e=>set('placa',e.target.value)} placeholder="PLACA-001" className={`${inputCls} num`}/>
            </Field>
          </div>
          <Field label="Tipo *" error={form.type==='Otro' ? '' : errors.type}>
            <select value={form.type} onChange={e=>setForm(p=>({...p,type:e.target.value,hydroIntervalYears:defaultHydroYears(e.target.value)}))} className={inputCls}>
              <option value="">Selecciona tipo</option>
              {TYPES.map(t=><option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
          {form.type==='Otro' && (
            <Field label="Especifica el tipo" error={errors.type}>
              <input value={customType} onChange={e=>setCustomType(e.target.value)}
                placeholder="Ej: Halón 1301, Agua nebulizada..." className={inputCls}/>
            </Field>
          )}
          <div className="grid grid-cols-[1fr_7rem] gap-3.5">
            <Field label="Capacidad *" error={errors.capacity}>
              <input type="number" value={form.capacity} onChange={e=>set('capacity',e.target.value)} placeholder="5" className={`${inputCls} num`}/>
            </Field>
            <Field label="Unidad">
              <select value={form.capacityUnit} onChange={e=>set('capacityUnit',e.target.value)} className={inputCls}>
                <option value="kg">kg</option>
                <option value="lb">lb</option>
                <option value="L">L</option>
              </select>
            </Field>
          </div>
        </Section>

        {/* Sección: Ubicación */}
        <Section title="Ubicación">
          <SiteSelect sites={sel.sites} value={sel.siteId} onChange={sel.setSiteId} label="Sede *"/>
          <FieldError>{errors.site}</FieldError>
          {zm.freeOnly ? (
            <Field label="Zona *" error={errors.zone}>
              <input value={form.zone} onChange={e=>set('zone',e.target.value)}
                placeholder="Ej: Bodega norte, Sala técnica..." className={inputCls}/>
            </Field>
          ) : (
            <>
              <Field label="Zona *" error={errors.zone}>
                <select value={zm.choice} onChange={e=>set('zone', zoneValue(zm,{choice:e.target.value}))} className={inputCls}>
                  <option value="">Selecciona zona</option>
                  {zm.options.map(z=><option key={z} value={z}>{z}</option>)}
                </select>
              </Field>
              {zm.choice==='Otro' && (
                <Field label="Especifica la zona">
                  <input value={zm.custom} onChange={e=>set('zone', zoneValue(zm,{custom:e.target.value}))}
                    placeholder="Ej: Bodega norte, Sala técnica..." className={inputCls}/>
                </Field>
              )}
            </>
          )}
          <Field label="Ubicación exacta *">
            <input value={form.exactLocation} onChange={e=>set('exactLocation',e.target.value)}
              placeholder="Frente a puerta 3, columna izquierda" className={inputCls}/>
          </Field>
        </Section>

        {/* Sección: Fechas */}
        <Section title="Fechas y certificaciones">
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3.5">
            <DateField label="Vencimiento agente" value={form.expiryDate} onChange={e=>set('expiryDate',e.target.value)}/>
            <DateField label="Última recarga" value={form.lastRecharge} onChange={e=>set('lastRecharge',e.target.value)}/>
            <DateField label="Último test hidrostático" value={form.lastHydroTest} onChange={e=>set('lastHydroTest',e.target.value)}/>
            <Field label="Intervalo hidrostático (años)">
              <input type="number" min="1" value={form.hydroIntervalYears}
                onChange={e=>set('hydroIntervalYears',e.target.value)}
                placeholder={String(defaultHydroYears(form.type))} className={`${inputCls} num`}/>
              <p className="text-[14px] text-ink-2 mt-1.5">5 años si es de cartucho o cilindro de acero inoxidable</p>
            </Field>
            <Field label="Homolograma">
              <select value={form.homolograma} onChange={e=>set('homolograma',e.target.value)} className={inputCls}>
                <option value="">Selecciona</option>
                <option value="vigente">Vigente</option>
                <option value="vencido">Vencido</option>
                <option value="sin_homolograma">Sin homolograma</option>
              </select>
            </Field>
          </div>
        </Section>

        <ErrorNote>{errors.save}</ErrorNote>
        <ActionButton variant="primary" size="lg" icon="check" onClick={handleSave} disabled={saving}>
          {saving ? 'Guardando...' : 'Guardar y generar QR'}
        </ActionButton>
      </div>
      <AppFooter/>
    </div>
  )
}
