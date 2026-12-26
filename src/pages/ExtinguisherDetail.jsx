import { useState, useRef, useEffect } from 'react'
import LoadingNote from '../components/LoadingNote'
import { getDoc, updateDoc, deleteDoc, serverTimestamp, query, orderBy, limit, getDocs } from 'firebase/firestore'
import { extinguisherDoc, reportsCol, extinguisherPhotoPath } from '../lib/paths'
import { commit } from '../lib/offlineWrite'
import { compressImage, enqueuePhoto } from '../lib/photoQueue'
import { syncPhotos } from '../lib/photoSync'
import { toast } from '../lib/toast'
import { useAuth } from '../contexts/AuthContext'
import { useNavigate, useParams } from 'react-router-dom'
import { QRCodeCanvas as QRCode } from 'qrcode.react'
import { encodeQRPayload } from '../utils/qrHelpers'
import { TopBar, AppFooter } from '../components/AppShell'
import { ActionButton, DateField, ErrorNote, FieldError, Icon, InspectionTag, Num, PlatePicture, Sheet, StatusPlate, TagField, TagFields, inputCls, labelCls } from '../components/ui'
import { worstStatus, LEVEL_LABEL, hydroIntervalYears, hydroExpiryDate } from '../utils/expiry'
import SiteSelect from '../components/SiteSelect'
import { EXTINGUISHER_TYPES, defaultHydroYears } from '../utils/extinguisherTypes'
import { toOptionState, fromOptionState, zoneModel, zoneValue, OTHER } from '../utils/otherOption'
import { formatDate } from '../utils/formatDate'

const TYPES = EXTINGUISHER_TYPES

function Field({ label, error, children }) {
  return (
    <div>
      <label className={labelCls}>{label}</label>
      {children}
      <FieldError>{error}</FieldError>
    </div>
  )
}

// La placa se muestra con los niveles que tienen fecha; sin fecha solo texto.
const LEVEL_PLATE = { vencido:'exp', critico:'due', advertencia:'due', ok:'ok' }
function statusBadge(ext) {
  const level = worstStatus(ext).level
  return { label: LEVEL_LABEL[level], level, plate: LEVEL_PLATE[level] }
}

export default function ExtinguisherDetail() {
  const { id } = useParams()
  const { user, orgId, orgName, sites, readOnly } = useAuth()
  const navigate = useNavigate()
  const qrRef = useRef()

  const [ext, setExt] = useState(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [typeSel, setTypeSel] = useState({ choice:'', custom:'' }) // tipo = lista + Otro (texto libre)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({})
  const [tab, setTab] = useState('info')
  const [uploadingPhoto, setUploadingPhoto] = useState(null)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [history, setHistory] = useState([])
  const [historyLoaded, setHistoryLoaded] = useState(false)
  const [errors, setErrors] = useState({})

  const loadHistory = async () => {
    if (historyLoaded) return
    try {
      const snap = await getDocs(
        query(
          reportsCol(orgId),
          orderBy('createdAt', 'desc'),
          limit(20)
        )
      )
      const relevant = []
      snap.docs.forEach(d => {
        const r = d.data()
        const item = (r.items || []).find(i => i.extinguisherId === id)
        if (item) relevant.push({ reportId: d.id, date: r.date, startTime: r.startTime, inspectorName: r.inspectorName, item })
      })
      setHistory(relevant)
      setHistoryLoaded(true)
    } catch(e) { console.error(e) }
  }

  useEffect(() => {
    getDoc(extinguisherDoc(orgId, id))
      .then(snap => {
        if (snap.exists()) {
          const data = { id: snap.id, ...snap.data() }
          setExt(data)
          setForm(data)
          setTypeSel(toOptionState(data.type, TYPES))
        }
        setLoading(false)
      })
  }, [id, orgId])

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))
  const zm = zoneModel(sites.find(s => s.id === form.siteId)?.zones, form.zone) // zonas de la sede del extintor

  const handleSave = async () => {
    if (readOnly) return
    // Si el usuario no tocó el tipo, se conserva exactamente el guardado.
    const finalType = fromOptionState(typeSel) || ext.type
    setErrors({})
    if (!String(form.zone || '').trim()) { setErrors({ zone: 'Indica la zona', save: 'Indica la zona' }); return }
    setSaving(true)
    try {
      await commit(updateDoc(extinguisherDoc(orgId, id), {
        serial: form.serial,
        placa: form.placa || '',
        zone: form.zone,
        siteId: form.siteId || '',
        exactLocation: form.exactLocation,
        type: finalType,
        capacity: form.capacity,
        capacityUnit: form.capacityUnit,
        expiryDate: form.expiryDate,
        lastRecharge: form.lastRecharge,
        lastHydroTest: form.lastHydroTest || '',
        hydroIntervalYears: Number(form.hydroIntervalYears) || defaultHydroYears(finalType),
        homolograma: form.homolograma || '',
        updatedAt: serverTimestamp(),
      }), { ref: extinguisherDoc(orgId, id) })
      setExt(f => ({ ...f, ...form, type: finalType, hydroIntervalYears: Number(form.hydroIntervalYears) || defaultHydroYears(finalType) }))
      setEditing(false)
    } catch (err) {
      setErrors({ save: 'Error al guardar: ' + err.message })
    } finally {
      setSaving(false)
    }
  }

  const downloadQR = async () => {
    const canvas = qrRef.current?.querySelector('canvas')
    if (!canvas) return
    const { default: jsPDF } = await import('jspdf')
    const pdf = new jsPDF({ format: [80, 80], unit: 'mm' })
    pdf.setFillColor(255, 255, 255)
    pdf.rect(0, 0, 80, 80, 'F')
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 10, 6, 60, 60)
    pdf.setFontSize(7)
    pdf.setFont('helvetica', 'bold')
    pdf.text(ext.serial, 40, 70, { align: 'center' })
    pdf.text(ext.zone, 40, 74, { align: 'center' })
    pdf.text(orgId, 40, 78, { align: 'center' })
    pdf.save(`QR_${ext.serial}_${orgId}.pdf`)
  }

  const handleDelete = async () => {
    if (readOnly) return
    if (deleteConfirm !== ext.serial) return   // el botón ya está deshabilitado
    setErrors({})
    setDeleting(true)
    try {
      await commit(deleteDoc(extinguisherDoc(orgId, id)), { ref: extinguisherDoc(orgId, id) })
      navigate('/extinguishers')
    } catch(err) {
      setErrors({ delete: 'Error al eliminar: ' + err.message })
    } finally {
      setDeleting(false)
    }
  }

  // La foto se comprime (JPEG 0.8, máx. 1600 px) y se encola: se sube sola cuando hay conexión
  // y entonces se guarda su URL en el extintor. Mientras tanto se muestra la copia local.
  const handlePhotoUpload = async (e, type) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file || readOnly) return
    setErrors({})
    setUploadingPhoto(type)
    try {
      const blob = await compressImage(file)
      const field = type === 'context' ? 'photoContext' : 'photoClose'
      await enqueuePhoto({
        uid: user.uid, orgId, blob,
        storagePath: extinguisherPhotoPath(orgId, id, type),
        target: { docPath: extinguisherDoc(orgId, id).path, field },
      })
      setExt(p => ({ ...p, [field]: URL.createObjectURL(blob) }))
      toast(navigator.onLine === false ? 'Foto guardada — se subirá al recuperar conexión' : 'Subiendo foto…')
      syncPhotos(user.uid).catch(() => {})
    } catch (err) {
      setErrors({ photo: 'No se pudo guardar la foto: ' + err.message })
    } finally {
      setUploadingPhoto(null)
    }
  }

  if (loading) return (
    <div className="min-h-dvh bg-paper flex items-center justify-center" role="status">
      <LoadingNote className="text-[17px] text-ink-2" label="Cargando..." />
    </div>
  )

  if (!ext) return (
    <div className="min-h-dvh bg-paper flex items-center justify-center">
      <p className="text-[17px] font-bold">Extintor no encontrado</p>
    </div>
  )

  const qrValue = encodeQRPayload(orgId, id)
  const badge = statusBadge(ext)
  const TABS = [['info','Datos','file'],['qr','QR','qr'],['photos','Fotos','camera'],['history','Historial','history']]

  const photoSlot = ({ type, field, title, help, emptyTitle, emptyHint, alt }) => (
    <div>
      <p className="font-cond font-bold text-[19px] mb-1">{title}</p>
      <p className="text-[15px] text-ink-2 mb-3">{help}</p>
      {ext[field] ? (
        <div className="relative">
          <img src={ext[field]} alt={alt} className="w-full rounded-md border-2 border-ink object-cover" style={{maxHeight:240}}/>
          {!readOnly && (
            <label className="absolute bottom-3 right-3 min-h-14 px-4 flex items-center bg-card border-2 border-ink rounded-md font-cond font-bold uppercase text-[17px] cursor-pointer">
              Actualizar
              <input type="file" accept="image/*" capture="environment"
                onChange={e => handlePhotoUpload(e,type)} disabled={readOnly} className="hidden"/>
            </label>
          )}
        </div>
      ) : (
        <label className="flex flex-col items-center justify-center gap-1 w-full min-h-36 bg-card border-2 border-dashed border-rule rounded-md cursor-pointer text-center px-4">
          {uploadingPhoto === type ? (
            <span role="status" className="font-bold">Guardando foto...</span>
          ) : (
            <>
              <Icon name="camera" size={32} />
              <span className="font-cond font-bold uppercase tracking-wide text-[18px]">{emptyTitle}</span>
              <span className="text-[14px] text-ink-2">{emptyHint}</span>
            </>
          )}
          <input type="file" accept="image/*" capture="environment"
            onChange={e => handlePhotoUpload(e,type)} disabled={readOnly} className="hidden"/>
        </label>
      )}
    </div>
  )

  return (
    <div className="min-h-dvh bg-paper pb-16">
      <TopBar title="Detalle del extintor" back/>

      {/* Tarjeta del extintor */}
      <div className="px-4 pt-4 pb-3">
        <InspectionTag serial={ext.serial} subtitle={orgName} icon={<Icon name="ext" size={30} />}>
          <TagFields>
            <TagField label="Zona" left>{ext.zone}</TagField>
            <TagField label="Estado">
              {badge.plate
                ? <StatusPlate status={badge.plate} size="md" label={badge.label} className="mt-0.5 !text-[17px]" />
                : badge.label}
            </TagField>
            <TagField label="Ubicación" wide body>{ext.exactLocation}</TagField>
            <TagField label="Tipo" left>{ext.type}</TagField>
            <TagField label="Capacidad">{`${ext.capacity} ${ext.capacityUnit}`}</TagField>
          </TagFields>
        </InspectionTag>
      </div>

      {/* Pestañas */}
      <div className="flex border-b-2 border-ink px-1 mb-4" role="tablist">
        {TABS.map(([v,l,ic]) => (
          <button key={v} role="tab" aria-selected={tab===v} onClick={() => { setTab(v); if(v==='history') loadHistory() }}
            className={`relative flex-1 min-h-14 flex flex-col items-center justify-center gap-0.5 text-[14px] ${tab===v ? 'font-extrabold text-ink' : 'text-ink-2'}`}>
            <Icon name={ic} size={20} />
            {l}
            {tab===v && <span aria-hidden="true" className="absolute inset-x-2 -bottom-0.5 h-[5px] bg-ink" />}
          </button>
        ))}
      </div>

      {/* ── TAB: INFO ── */}
      {tab === 'info' && (
        <div className="px-4 space-y-4">
          {editing ? (
            <>
              <Field label="Serial / Código">
                <input value={form.serial} onChange={e=>set('serial',e.target.value)} className={inputCls}/>
              </Field>
              <SiteSelect sites={sites} value={form.siteId||''} onChange={v=>set('siteId',v)}/>
              {zm.freeOnly ? (
                <Field label="Zona" error={errors.zone}>
                  <input value={form.zone||''} onChange={e=>set('zone',e.target.value)} className={inputCls}/>
                </Field>
              ) : (
                <Field label="Zona" error={errors.zone}>
                  <select value={zm.choice} onChange={e=>set('zone', zoneValue(zm,{choice:e.target.value}))} className={inputCls}>
                    <option value="">Selecciona zona</option>
                    {zm.options.map(z=><option key={z} value={z}>{z}</option>)}
                  </select>
                  {zm.choice===OTHER && (
                    <input value={zm.custom} onChange={e=>set('zone', zoneValue(zm,{custom:e.target.value}))}
                      placeholder="Especifica la zona" className={`${inputCls} mt-2`}/>
                  )}
                </Field>
              )}
              <Field label="Ubicación exacta">
                <input value={form.exactLocation} onChange={e=>set('exactLocation',e.target.value)} className={inputCls}/>
              </Field>
              <Field label="Tipo">
                <select value={typeSel.choice}
                  onChange={e=>{ const next={...typeSel,choice:e.target.value}; setTypeSel(next)
                                 setForm(p=>({...p,hydroIntervalYears:defaultHydroYears(fromOptionState(next))})) }}
                  className={inputCls}>
                  <option value="">Selecciona tipo</option>
                  {TYPES.map(t=><option key={t} value={t}>{t}</option>)}
                </select>
                {typeSel.choice===OTHER && (
                  <input value={typeSel.custom} onChange={e=>setTypeSel(p=>({...p,custom:e.target.value}))}
                    placeholder="Especifica el tipo" className={`${inputCls} mt-2`}/>
                )}
              </Field>
              <div className="flex gap-3">
                <div className="flex-1">
                  <Field label="Capacidad">
                    <input type="number" value={form.capacity} onChange={e=>set('capacity',e.target.value)} className={`${inputCls} num`}/>
                  </Field>
                </div>
                <div className="w-28">
                  <Field label="Unidad">
                    <select value={form.capacityUnit} onChange={e=>set('capacityUnit',e.target.value)} className={inputCls}>
                      <option value="kg">kg</option>
                      <option value="lb">lb</option>
                      <option value="L">L</option>
                    </select>
                  </Field>
                </div>
              </div>
              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                <DateField label="Vencimiento" value={form.expiryDate} onChange={e=>set('expiryDate',e.target.value)}/>
                <DateField label="Última recarga" value={form.lastRecharge} onChange={e=>set('lastRecharge',e.target.value)}/>
              </div>

              <div className="w-full h-0.5 bg-ink"/>
              <p className="font-cond font-bold text-[19px]">Datos institucionales</p>

              <Field label="# Placa de inventario">
                <input value={form.placa||''} onChange={e=>set('placa',e.target.value)}
                  placeholder="PLACA-2024-001" className={`${inputCls} num`}/>
              </Field>

              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                <DateField label="Último test hidrostático" value={form.lastHydroTest||''} onChange={e=>set('lastHydroTest',e.target.value)}/>
                <Field label="Intervalo hidrostático (años)">
                  <input type="number" min="1" value={form.hydroIntervalYears ?? hydroIntervalYears(form)}
                    onChange={e=>set('hydroIntervalYears',e.target.value)} className={`${inputCls} num`}/>
                  <p className="text-[14px] text-ink-2 mt-1">5 años si es de cartucho o cilindro de acero inoxidable</p>
                </Field>
                <Field label="Homolograma">
                  <select value={form.homolograma||''} onChange={e=>set('homolograma',e.target.value)} className={inputCls}>
                    <option value="">Selecciona</option>
                    <option value="vigente">Vigente</option>
                    <option value="vencido">Vencido</option>
                    <option value="sin_homolograma">Sin homolograma</option>
                  </select>
                </Field>
              </div>

              <ErrorNote>{errors.save}</ErrorNote>
              <div className="grid grid-cols-2 gap-3 pt-2">
                <ActionButton variant="secondary" onClick={() => { setEditing(false); setForm(ext); setTypeSel(toOptionState(ext.type, TYPES)) }}>
                  Cancelar
                </ActionButton>
                <ActionButton variant="primary" onClick={handleSave} disabled={saving}>
                  {saving ? 'Guardando...' : 'Guardar cambios'}
                </ActionButton>
              </div>
            </>
          ) : (
            <>
              <div className="border-t border-rule">
                {[
                  ...(sites.length>1 ? [{ l:'Sede', v: sites.find(s=>s.id===ext.siteId)?.name || '—' }] : []),
                  { l:'Fecha vencimiento', v: formatDate(ext.expiryDate) || '—' },
                  { l:'Última recarga', v: formatDate(ext.lastRecharge) || '—' },
                  { l:'# Placa inventario', v: ext.placa || '—' },
                  { l:'Último test hidrostático', v: formatDate(ext.lastHydroTest) || '—' },
                  { l:'Intervalo hidrostático', v: `${hydroIntervalYears(ext)} años${hydroExpiryDate(ext) ? ' · vence ' + formatDate(hydroExpiryDate(ext)) : ''}` },
                  { l:'Homolograma', v: ext.homolograma ? ext.homolograma.replace('_',' ').toUpperCase() : '—' },
                  { l:'Registrado por', v: ext.createdBy || '—' },
                ].map(row => (
                  <div key={row.l} className="flex items-start justify-between gap-4 py-3 border-b border-rule">
                    <span className="text-[15px] text-ink-2 shrink-0">{row.l}</span>
                    <span className="text-[17px] font-bold text-right min-w-0 break-words"><Num>{String(row.v)}</Num></span>
                  </div>
                ))}
              </div>
              {!readOnly && (
                <ActionButton variant="primary" icon="pen" onClick={() => setEditing(true)} className="mt-4">
                  Editar datos
                </ActionButton>
              )}
              {!readOnly && (
                <ActionButton variant="danger" icon="trash" onClick={() => { setShowDeleteModal(true); setDeleteConfirm(''); setErrors({}) }} className="mt-2">
                  Dar de baja o eliminar extintor
                </ActionButton>
              )}
            </>
          )}
        </div>
      )}

      {/* ── TAB: QR ── */}
      {tab === 'qr' && (
        <div className="px-4 text-center space-y-4">
          <div className="bg-card border-2 border-ink rounded-md p-5">
            <p className="font-cond font-bold text-[19px] mb-4">QR original, permanente</p>
            <div ref={qrRef} className="inline-block bg-white p-3 border-2 border-ink">
              <QRCode value={qrValue} size={200} level="H"/>
            </div>
            <p className="mt-3 text-[16px] font-bold"><span className="num">{ext.serial}</span> · {orgName}</p>
            <p className="text-[14px] text-ink-2 mt-1">ID: <span className="num">{id.slice(0,12)}</span>...</p>
          </div>
          <div className="border-2 border-rule bg-card rounded-md px-4 py-3 text-left">
            <p className="text-[15px] text-ink-2">
              Este QR es idéntico al original. El ID del extintor nunca cambia, por lo que puedes reimprimir este QR cuantas veces necesites sin perder el historial de inspecciones.
            </p>
          </div>
          <ActionButton variant="primary" icon="download" onClick={downloadQR}>
            Descargar QR (PDF) — Reimprimir
          </ActionButton>
        </div>
      )}

      {/* ── TAB: FOTOS ── */}
      {tab === 'photos' && (
        <div className="px-4 space-y-6">
          <ErrorNote>{errors.photo}</ErrorNote>
          {photoSlot({ type: 'context', field: 'photoContext', alt: 'contexto', title: 'Foto 1 — Entorno / Contexto', help: 'Vista amplia del área. Muestra el pasillo, sala o zona donde está el extintor.', emptyTitle: 'Foto de entorno', emptyHint: 'Vista desde 3-4 metros' })}
          {photoSlot({ type: 'close', field: 'photoClose', alt: 'primer plano', title: 'Foto 2 — Identificación directa', help: 'Primer plano del extintor con el QR visible. Confirma que es el equipo correcto.', emptyTitle: 'Foto de extintor', emptyHint: 'Primer plano con QR visible' })}
        </div>
      )}

      {/* HISTORY TAB */}
      {tab === 'history' && (
        <div className="pb-4">
          {!historyLoaded ? (
            <LoadingNote className="px-4 py-10 text-center text-[17px] text-ink-2" label="Cargando historial..." />
          ) : history.length === 0 ? (
            <div className="text-center py-12 px-4">
              <p className="font-cond font-bold text-[22px]">Sin historial</p>
              <p className="text-[16px] text-ink-2 mt-1">Este extintor aún no ha sido inspeccionado</p>
            </div>
          ) : (
            history.map((h, i) => (
              <div key={i} className="bg-card border-b border-rule px-4 py-3">
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div>
                    <p className="num font-bold text-[20px] leading-tight">{formatDate(h.date)}</p>
                    <p className="text-[14px] text-ink-2">{h.inspectorName}</p>
                  </div>
                  <StatusPlate status={h.item.result==='ok' ? 'ok' : 'nov'} label={h.item.result==='ok' ? 'OK' : 'NOV'} />
                </div>
                {/* Resumen del checklist */}
                <div className="flex gap-1.5 flex-wrap mb-2">
                  {Object.entries(h.item.checks||{}).map(([k,v]) => (
                    <span key={k} className={`inline-flex items-center gap-1 text-[13px] font-bold px-1.5 py-0.5 rounded-xs border-2 ${v ? 'bg-green border-green text-white' : 'border-red text-red bg-card'}`}>
                      <Icon name={v ? 'check' : 'x'} size={12} strokeWidth={3} />
                      {k.charAt(0).toUpperCase()+k.slice(1,4)}
                    </span>
                  ))}
                </div>
                {h.item.novedad && (
                  <p className="flex items-start gap-1.5 text-[15px] font-bold">
                    <PlatePicture status="nov" className="size-5 mt-0.5" />
                    <span>{h.item.novedad}</span>
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Confirmación de eliminación */}
      {showDeleteModal && (
        <Sheet onClose={() => { setShowDeleteModal(false); setDeleteConfirm('') }} title="Eliminar extintor">
          <div className="px-4 pb-1">
            <p className="text-[16px] mb-1">Esta acción es <b>permanente e irreversible.</b></p>
            <p className="text-[15px] text-ink-2 mb-4">Se eliminará el extintor <b className="num text-ink">{ext?.serial}</b> y todo su registro. El historial de inspecciones pasadas que lo incluyen no se verá afectado.</p>

            <label className={labelCls}>Escribe el serial para confirmar</label>
            <input value={deleteConfirm} onChange={e => setDeleteConfirm(e.target.value)} placeholder={ext?.serial}
              className={`${inputCls} num mb-4 ${deleteConfirm === ext?.serial ? '!border-red' : ''}`} />

            <ErrorNote className="mb-3">{errors.delete}</ErrorNote>
            <div className="grid grid-cols-2 gap-3">
              <ActionButton variant="secondary" onClick={() => { setShowDeleteModal(false); setDeleteConfirm('') }}>
                Cancelar
              </ActionButton>
              <ActionButton variant="primary" onClick={handleDelete} disabled={deleteConfirm !== ext?.serial || deleting} className="!text-[16px]">
                {deleting ? 'Eliminando...' : 'Eliminar definitivamente'}
              </ActionButton>
            </div>
          </div>
        </Sheet>
      )}

      <AppFooter/>
    </div>
  )
}
