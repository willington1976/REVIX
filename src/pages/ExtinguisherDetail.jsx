import { useState, useEffect, useRef } from 'react'
import { Bone, Loading } from '../components/Skeletons'
import { getDoc, collection, query, orderBy, limit, getDocs } from 'firebase/firestore'
import { writeExtinguisher } from '../lib/extinguisherWrite'
import { changeLines, changeTitle } from '../lib/changeText'
import { deletedClash } from '../utils/deleted'
import { extinguisherDoc, extinguishersCol, reportsCol, extinguisherPhotoPath, purgedDoc } from '../lib/paths'
import { purgeExtinguisher } from '../lib/purgeExtinguisher'
import { useLive } from '../lib/liveQuery'
import { commit } from '../lib/offlineWrite'
import { compressImage, enqueuePhoto } from '../lib/photoQueue'
import { syncPhotos } from '../lib/photoSync'
import { toast } from '../lib/toast'
import { useAuth } from '../contexts/AuthContext'
import { useNavigate, useParams } from 'react-router-dom'
import { QRCodeCanvas as QRCode } from 'qrcode.react'
import { encodeQRPayload } from '../utils/qrHelpers'
import { TopBar, AppFooter } from '../components/AppShell'
import { ActionButton, ConfirmSheet, DateField, ErrorNote, FieldError, Icon, InspectionTag, Num, PlatePicture, StatusPlate, TagField, TagFields, inputCls, labelCls, textareaCls, typed } from '../components/ui'
import { worstStatus, LEVEL_LABEL, hydroIntervalYears, hydroExpiryDate } from '../utils/expiry'
import SiteSelect from '../components/SiteSelect'
import { agentLabel, agentState, agentValue, capacityLabel, findAgent, findHomologation, findUnit, homologationLabel, hydroState, hydroValue, suggestedHydroYears } from '../utils/catalog'
import { AgentField, CapacityFields, HomologationField, HydroField } from '../components/CatalogFields'
import { zoneModel, zoneValue, OTHER } from '../utils/otherOption'
import { formatDate, timeLabel } from '../utils/dates'
import { plural } from '../utils/plural'
import { errorText } from '../lib/errorText'
import { parseCapacity } from '../utils/capacityRules'
import { code, freeText, matchKey, properName } from '../utils/normalize'

// Lo guardado antes del catálogo se lleva a sus códigos para editarlo.
const toForm = (ext) => ({
  ...ext,
  capacityUnit: findUnit(ext.capacityUnit)?.code ?? ext.capacityUnit,
  homolograma: findHomologation(ext.homolograma)?.code ?? ext.homolograma,
})

function Field({ label, error, children, className }) {
  return (
    <div className={className}>
      <label className={labelCls}>{label}</label>
      {children}
      <FieldError>{error}</FieldError>
    </div>
  )
}

// Solo presentación: las claves guardadas del checklist no cambian.
const CHECK_NAMES = { pressure:'Presión', pasador:'Pasador', seal:'Precinto', paint:'Pintura', handle:'Manija', hose:'Manguera', nozzle:'Boquilla', cylinder:'Cilindro', signage:'Señalización' }

// La placa se muestra con los niveles que tienen fecha; sin fecha solo texto.
const LEVEL_PLATE = { vencido:'exp', critico:'due', advertencia:'due', ok:'ok' }
function statusBadge(ext) {
  const level = worstStatus(ext).level
  return { label: LEVEL_LABEL[level], level, plate: LEVEL_PLATE[level] }
}

export default function ExtinguisherDetail() {
  const { id } = useParams()
  const { user, profile, orgId, orgName, sites, readOnly } = useAuth()
  const navigate = useNavigate()

  const [ext, setExt] = useState(null)
  const [editing, setEditing] = useState(false)
  const [typeSel, setTypeSel] = useState(agentState('')) // tipo = lista + Otro (texto libre)
  const [hydro, setHydro] = useState(hydroState(''))
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({})
  const [tab, setTab] = useState('info')
  const [uploadingPhoto, setUploadingPhoto] = useState(null)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [showRemoveModal, setShowRemoveModal] = useState(false) // eliminar (recuperable)
  const [reason, setReason] = useState('')
  const [changes, setChanges] = useState([])
  const [newPhoto, setNewPhoto] = useState(null) // { file, type } pendiente de confirmar
  const [history, setHistory] = useState([])
  const [historyLoaded, setHistoryLoaded] = useState(false)
  const [errors, setErrors] = useState({})
  const photos = useRef({}) // vista previa de las fotos que aún no han subido
  const live = useLive(`ficha:${orgId}/${id}`, () => extinguisherDoc(orgId, id), { keep: false })
  const stored = live.docs[0]

  // Los campos de edición, a partir de lo guardado.
  const resetForm = (data) => {
    setForm(toForm(data))
    setTypeSel(agentState(data.type))
    setHydro(hydroState(data.hydroIntervalYears || suggestedHydroYears(data.type)))
  }
  const chooseType = (next) => {
    setTypeSel(next)
    if (next.choice === typeSel.choice) return
    setHydro(hydroState(next.choice && suggestedHydroYears(next.choice)))
    const unit = findAgent(next.choice)?.unit
    if (unit) set('capacityUnit', unit)
  }

  // Inspecciones y cambios, cada uno con su lectura: sin conexión, que falte una no tumba la otra.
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
        if (item) relevant.push({ reportId: d.id, at: r.createdAt?.toDate?.() ?? new Date(r.date), date: r.date, startTime: r.startTime, inspectorName: r.inspectorName, item })
      })
      setHistory(relevant)
    } catch(e) { console.error(e) }
    try {
      const snap = await getDocs(query(collection(extinguisherDoc(orgId, id), 'changes'), orderBy('at', 'desc')))
      setChanges(snap.docs.map(d => {
        const c = d.data({ serverTimestamps: 'estimate' })
        return { ...c, changeId: d.id, at: c.at?.toDate?.() ?? new Date() }
      }))
    } catch(e) { console.error(e) }
    setHistoryLoaded(true)
  }

  const who = () => ({ uid: user.uid, name: profile.name })
  const write = (action, patch, why) => commit(
    writeExtinguisher(extinguisherDoc(orgId, id), action, ext, patch, who(), why), { ref: extinguisherDoc(orgId, id) })

  // Mientras se edita no se toca `ext`: al guardar se compara con lo que se abrió y solo se escribe
  // lo que cambió la persona, sin deshacer lo que haya llegado del servidor entretanto.
  useEffect(() => {
    if (editing) return
    if (stored) {
      const data = { ...stored, ...photos.current }
      setExt(data)
      resetForm(data)
    } else if (!live.loading && !showDeleteModal) setExt(null)
  }, [live.docs, editing]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))
  const locked = readOnly || ext?.deleted === true // eliminado: solo restaurar o eliminar definitivamente
  const zm = zoneModel(sites.find(s => s.id === form.siteId)?.zones, form.zone) // zonas de la sede del extintor

  const handleSave = async () => {
    if (readOnly) return
    // Se guarda el código del catálogo (o el texto libre de "Otro").
    const finalType = agentValue(typeSel) || ext.type
    const hydroIntervalYears = hydroValue(hydro)
    setErrors({})
    const zone = properName(form.zone)
    if (!zone) { setErrors({ zone: 'Indica la zona', save: 'Indica la zona' }); return }
    const data = { serial: code(form.serial), placa: code(form.placa), zone, exactLocation: freeText(form.exactLocation) }
    if (!data.serial) { setErrors({ save: 'Indica el serial' }); return }
    if (!data.exactLocation) { setErrors({ exactLocation: 'Indica la ubicación exacta', save: 'Indica la ubicación exacta' }); return }
    if (!hydroIntervalYears) { setErrors({ hydro: hydro.choice === 'otro' ? 'Escribe los años (1 a 30)' : 'Elige el intervalo', save: 'Elige el intervalo hidrostático' }); return }
    if (form.capacity) {
      const { value, error } = parseCapacity(form.capacity, form.capacityUnit)
      if (error) { setErrors({ capacity: error, save: error }); return }
      data.capacity = value
    }
    setSaving(true)
    try {
      // Solo si cambió el serial o la placa.
      const renamed = ['serial', 'placa'].filter(k => matchKey(data[k]) !== matchKey(ext[k]))
      if (renamed.length) {
        const others = (await getDocs(extinguishersCol(orgId))).docs.filter(d => d.id !== id).map(d => d.data())
        const gone = deletedClash(others, data, renamed)
        if (gone) { setErrors({ save: gone }); return }
        const dup = renamed.includes('serial') && others.find(d => matchKey(d.serial) === matchKey(data.serial))
        if (dup) { setErrors({ save: `Ya existe un extintor con serial "${dup.serial}" en el inventario.` }); return }
      }
      await write('update', {
        ...data,
        siteId: form.siteId || '',
        type: finalType,
        capacityUnit: form.capacityUnit,
        expiryDate: form.expiryDate,
        lastRecharge: form.lastRecharge,
        lastHydroTest: form.lastHydroTest || '',
        hydroIntervalYears,
        homolograma: form.homolograma || '',
      })
      setHistoryLoaded(false)
      setForm(p => ({ ...p, ...data }))
      setExt(f => ({ ...f, ...form, ...data, type: finalType, hydroIntervalYears }))
      setEditing(false)
    } catch (err) {
      setErrors({ save: 'Error al guardar: ' + errorText(err) })
    } finally {
      setSaving(false)
    }
  }

  const downloadQR = async () => {
    setErrors({})
    try {
      const { buildLabelsPDF } = await import('../utils/qrLabels') // jsPDF solo al descargar
      buildLabelsPDF(orgId, [ext]).save(`QR_${ext.placa || ext.serial}.pdf`)
    } catch (err) { setErrors({ download: 'No se pudo generar el PDF: ' + errorText(err) }) }
  }

  const handleDelete = async () => {
    if (readOnly) return
    const ref = extinguisherDoc(orgId, id)
    const current = await getDoc(ref) // copia exacta de lo guardado: las reglas la comparan
    if (!current.exists()) throw new Error('El extintor ya no existe')
    await commit(purgeExtinguisher(ref, purgedDoc(orgId, id), current.data(), who(), freeText(reason)), { ref })
    navigate('/extinguishers', { state: { purged: { ...ext, id } } })
  }

  // Eliminar recuperable: sale del inventario y un admin puede restaurarlo.
  const handleRemove = async () => {
    if (readOnly) return
    await write('delete', { deleted: true }, freeText(reason))
    navigate('/extinguishers')
  }

  const handleRestore = async () => {
    setErrors({})
    try {
      await write('restore', { deleted: false })
      setExt(p => ({ ...p, deleted: false }))
      setHistoryLoaded(false)
      toast('Extintor restaurado')
    } catch (err) { setErrors({ restore: 'No se pudo restaurar: ' + errorText(err) }) }
  }

  // La foto se comprime (JPEG 0.8, máx. 1600 px) y se encola: se sube sola cuando hay conexión
  // y entonces se guarda su URL en el extintor. Mientras tanto se muestra la copia local.
  const handlePhotoUpload = (e, type) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file || locked) return
    if (ext[type === 'context' ? 'photoContext' : 'photoClose']) setNewPhoto({ file, type })
    else uploadPhoto(file, type)
  }

  const uploadPhoto = async (file, type) => {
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
      photos.current[field] = URL.createObjectURL(blob)
      setExt(p => ({ ...p, [field]: photos.current[field] }))
      toast(navigator.onLine === false ? 'Foto guardada — se subirá al recuperar conexión' : 'Subiendo foto…')
      syncPhotos(user.uid).catch(() => {})
    } catch (err) {
      setErrors({ photo: 'No se pudo guardar la foto: ' + errorText(err) })
    } finally {
      setUploadingPhoto(null)
    }
  }

  if (!ext && (live.loading || stored)) return (
    <div className="min-h-dvh bg-page pb-16">
      <TopBar title="Detalle del extintor" back/>
      <Loading className="lg:[&>div]:grid lg:[&>div]:grid-cols-[360px_minmax(0,1fr)] lg:[&>div]:items-start">
        <div className="px-4 pt-4 pb-3"><div className="h-56 rounded-xl bg-line" /></div>
        <div className="min-w-0 lg:pt-4">
          <Bone className="h-14 mx-4 mb-4" />
          <div className="card mx-4 px-4">
            {[0,1,2,3,4,5,6,7].map(i => (
              <div key={i} className="flex justify-between gap-4 py-3 border-b border-line last:border-b-0">
                <Bone className="h-5 w-32" /><Bone className="h-5 w-24" />
              </div>
            ))}
          </div>
        </div>
      </Loading>
    </div>
  )

  if (!ext) return (
    <div className="min-h-dvh bg-page flex items-center justify-center">
      <p className="font-medium px-4 text-center">{live.error ? 'No se pudo cargar el extintor: ' + errorText(live.error)
        : live.missing ? 'Sin conexión: este extintor todavía no se ha descargado en este dispositivo' : 'Extintor no encontrado'}</p>
    </div>
  )

  const qrValue = encodeQRPayload(orgId, id)
  const isAdmin = profile?.role === 'admin' && !readOnly
  const name = ext.placa || ext.serial
  const timeline = [...history, ...changes].sort((a, b) => b.at - a.at)
  const badge = statusBadge(ext)
  const TABS = [['info','Datos','file'],['qr','QR','qr'],['photos','Fotos','camera'],['history','Historial','history']]

  const photoSlot = ({ type, field, title, help, emptyTitle, emptyHint, alt }) => (
    <div>
      <p className="font-title text-[17px] mb-1">{title}</p>
      <p className="text-[15px] text-ink-2 mb-3">{help}</p>
      {ext[field] ? (
        <div className="relative">
          <img src={ext[field]} alt={alt} className="w-full rounded-xl border border-line object-cover" style={{maxHeight:240}}/>
          {!locked && (
            <label className="absolute bottom-3 right-3 min-h-12 px-4 flex items-center bg-surface border border-border rounded-md font-medium text-[15px] cursor-pointer">
              Actualizar
              <input type="file" accept="image/*" capture="environment"
                onChange={e => handlePhotoUpload(e,type)} disabled={locked} className="hidden"/>
            </label>
          )}
        </div>
      ) : (
        <label className="flex flex-col items-center justify-center gap-1 w-full min-h-36 bg-surface border border-dashed border-border rounded-xl cursor-pointer text-center px-4">
          {uploadingPhoto === type ? (
            <span role="status" className="font-medium">Guardando foto...</span>
          ) : (
            <>
              <Icon name="camera" size={24} className="text-ink-3" />
              <span className="font-medium">{emptyTitle}</span>
              <span className="text-[14px] text-ink-2">{emptyHint}</span>
            </>
          )}
          <input type="file" accept="image/*" capture="environment"
            onChange={e => handlePhotoUpload(e,type)} disabled={locked} className="hidden"/>
        </label>
      )}
    </div>
  )

  return (
    <div className="min-h-dvh bg-page pb-16">
      <TopBar title="Detalle del extintor" back/>

      {ext.deleted && (
        <div className="px-4 pt-4 flex flex-col gap-2.5 lg:max-w-[512px]">
          <p role="status" className="alert-warn px-3.5 py-3 font-medium">Este extintor fue eliminado del inventario</p>
          <ErrorNote>{errors.restore}</ErrorNote>
          {isAdmin && (
            <>
              <ActionButton variant="primary" icon="refresh" onClick={handleRestore}>Restaurar extintor</ActionButton>
              <ActionButton variant="danger" icon="trash" onClick={() => { setReason(''); setShowDeleteModal(true) }}>Eliminar definitivamente</ActionButton>
            </>
          )}
        </div>
      )}

      {/* En escritorio: datos generales a la izquierda, pestañas a la derecha */}
      <div className="lg:grid lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start">
      {/* Tarjeta del extintor */}
      <div className="px-4 pt-4 pb-3">
        <InspectionTag serial={ext.serial} subtitle={orgName} icon={<Icon name="ext" size={28} />}>
          <TagFields>
            <TagField label="Zona" left>{ext.zone}</TagField>
            <TagField label="Estado">
              {badge.plate
                ? <StatusPlate status={badge.plate} size="md" label={badge.label} className="mt-0.5" />
                : <span className="sentence inline-block">{badge.label}</span>}
            </TagField>
            <TagField label="Ubicación" wide>{ext.exactLocation}</TagField>
            <TagField label="Tipo" left>{agentLabel(ext.type)}</TagField>
            <TagField label="Capacidad">{capacityLabel(ext)}</TagField>
          </TagFields>
        </InspectionTag>
      </div>

      <div className="min-w-0 lg:pt-4">
      {/* Pestañas */}
      <div className="flex border-b border-border px-1 mb-4" role="tablist">
        {TABS.map(([v,l,ic]) => (
          <button key={v} role="tab" aria-selected={tab===v} onClick={() => { setTab(v); if(v==='history') loadHistory() }}
            className={`relative flex-1 min-h-14 flex flex-col items-center justify-center gap-0.5 text-[14px] ${tab===v ? 'font-medium text-ink' : 'text-ink-3'}`}>
            <Icon name={ic} size={20} />
            {l}
            {tab===v && <span aria-hidden="true" className="absolute inset-x-3 -bottom-px h-0.5 bg-ink" />}
          </button>
        ))}
      </div>

      {/* ── TAB: INFO ── */}
      {tab === 'info' && (
        <div className="px-4 space-y-4">
          {editing ? (
            <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-4 lg:items-start">
              <Field label="Serial / Código">
                <input {...typed.code} value={form.serial} onChange={e=>set('serial',e.target.value)} className={inputCls}/>
              </Field>
              <SiteSelect sites={sites} value={form.siteId||''} onChange={v=>set('siteId',v)}/>
              {zm.freeOnly ? (
                <Field label="Zona" error={errors.zone}>
                  <input {...typed.text} value={form.zone||''} onChange={e=>set('zone',e.target.value)} className={inputCls}/>
                </Field>
              ) : (
                <Field label="Zona" error={errors.zone}>
                  <select value={zm.choice} onChange={e=>set('zone', zoneValue(zm,{choice:e.target.value}))} className={inputCls}>
                    <option value="">Selecciona zona</option>
                    {zm.options.map(z=><option key={z} value={z}>{z}</option>)}
                  </select>
                  {zm.choice===OTHER && (
                    <input {...typed.text} value={zm.custom} onChange={e=>set('zone', zoneValue(zm,{custom:e.target.value}))}
                      placeholder="Especifica la zona" className={`${inputCls} mt-2`}/>
                  )}
                </Field>
              )}
              <Field label="Ubicación exacta" error={errors.exactLocation} className="lg:col-span-2">
                <input {...typed.text} value={form.exactLocation} onChange={e=>set('exactLocation',e.target.value)} className={inputCls}/>
              </Field>
              <AgentField label="Tipo" value={typeSel} onChange={chooseType}/>
              <CapacityFields label="Capacidad" type={typeSel.choice} capacity={form.capacity} unit={form.capacityUnit}
                onCapacity={v=>set('capacity',v)} onUnit={v=>set('capacityUnit',v)} error={errors.capacity}/>
              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3 lg:contents">
                <DateField label="Próxima recarga (vence)" value={form.expiryDate} onChange={e=>set('expiryDate',e.target.value)}/>
                <DateField label="Última recarga" value={form.lastRecharge} onChange={e=>set('lastRecharge',e.target.value)}/>
              </div>

              <div className="w-full h-px bg-border lg:col-span-2"/>
              <p className="font-title text-[18px] lg:col-span-2">Datos institucionales</p>

              <Field label="# Placa de inventario">
                <input {...typed.code} value={form.placa||''} onChange={e=>set('placa',e.target.value)}
                  placeholder="PLACA-2024-001" className={`${inputCls} num`}/>
              </Field>

              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3 lg:contents">
                <DateField label="Último test hidrostático" value={form.lastHydroTest||''} onChange={e=>set('lastHydroTest',e.target.value)}/>
                <HydroField value={hydro} onChange={setHydro} error={errors.hydro}/>
                <HomologationField value={form.homolograma} onChange={v=>set('homolograma',v)}/>
              </div>

              <ErrorNote className="lg:col-span-2">{errors.save}</ErrorNote>
              <div className="grid grid-cols-2 gap-3 pt-2 lg:col-span-2">
                <ActionButton variant="secondary" onClick={() => { setEditing(false); resetForm(ext) }}>
                  Cancelar
                </ActionButton>
                <ActionButton variant="primary" onClick={handleSave} disabled={saving}>
                  {saving ? 'Guardando...' : 'Guardar cambios'}
                </ActionButton>
              </div>
            </div>
          ) : (
            <>
              <div className="card px-4">
                {[
                  ...(sites.length>1 ? [{ l:'Sede', v: sites.find(s=>s.id===ext.siteId)?.name || '—' }] : []),
                  { l:'Próxima recarga (vence)', v: formatDate(ext.expiryDate) || '—' },
                  { l:'Última recarga', v: formatDate(ext.lastRecharge) || '—' },
                  { l:'# Placa inventario', v: ext.placa || '—' },
                  { l:'Último test hidrostático', v: formatDate(ext.lastHydroTest) || '—' },
                  { l:'Intervalo hidrostático', v: hydroIntervalYears(ext) === null ? 'No aplica' : `${hydroIntervalYears(ext)} ${plural(hydroIntervalYears(ext), 'año', 'años')}${hydroExpiryDate(ext) ? ' · vence ' + formatDate(hydroExpiryDate(ext)) : ''}` },
                  { l:'Homologación', v: homologationLabel(ext.homolograma) || '—' },
                  { l:'Registrado por', v: ext.createdBy || '—' },
                ].map(row => (
                  <div key={row.l} className="flex items-start justify-between gap-4 py-3 border-b border-line last:border-b-0">
                    <span className="text-[15px] text-ink-2 shrink-0">{row.l}</span>
                    <span className="font-medium text-right min-w-0 break-words"><Num>{String(row.v)}</Num></span>
                  </div>
                ))}
              </div>
              {!locked && (
                <ActionButton variant="primary" icon="pen" onClick={() => setEditing(true)} className="mt-4">
                  Editar datos
                </ActionButton>
              )}
              {!locked && (
                <ActionButton variant="danger" icon="trash" onClick={() => { setReason(''); setShowRemoveModal(true); setErrors({}) }} className="mt-2">
                  Eliminar extintor
                </ActionButton>
              )}
              {!locked && isAdmin && (
                <ActionButton variant="danger" icon="trash" onClick={() => { setReason(''); setShowDeleteModal(true); setErrors({}) }} className="mt-2">
                  Eliminar definitivamente
                </ActionButton>
              )}
            </>
          )}
        </div>
      )}

      {/* ── TAB: QR ── */}
      {tab === 'qr' && (
        <div className="px-4 text-center space-y-4 lg:max-w-[512px]">
          <div className="card p-5">
            <p className="font-title text-[17px] mb-4">QR original, permanente</p>
            <div className="inline-block bg-white p-3 border border-line rounded-md">
              <QRCode value={qrValue} size={200} level="H"/>
            </div>
            <p className="mt-3 font-medium"><span className="font-cond">{ext.serial}</span> · {orgName}</p>
          </div>
          <div className="card px-4 py-3 text-left">
            <p className="text-[15px] text-ink-2">
              Este QR es idéntico al original. El ID del extintor nunca cambia, por lo que puedes reimprimir este QR cuantas veces necesites sin perder el historial de inspecciones.
            </p>
          </div>
          <ErrorNote>{errors.download}</ErrorNote>
          <ActionButton variant="primary" icon="download" onClick={downloadQR}>
            Descargar QR (PDF) — Reimprimir
          </ActionButton>
        </div>
      )}

      {/* ── TAB: FOTOS ── */}
      {tab === 'photos' && (
        <div className="px-4 space-y-6 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-4">
          <ErrorNote className="lg:col-span-2">{errors.photo}</ErrorNote>
          {photoSlot({ type: 'context', field: 'photoContext', alt: 'contexto', title: 'Foto 1 — Entorno / Contexto', help: 'Vista amplia del área. Muestra el pasillo, sala o zona donde está el extintor.', emptyTitle: 'Foto de entorno', emptyHint: 'Vista desde 3-4 metros' })}
          {photoSlot({ type: 'close', field: 'photoClose', alt: 'primer plano', title: 'Foto 2 — Identificación directa', help: 'Primer plano del extintor con el QR visible. Confirma que es el equipo correcto.', emptyTitle: 'Foto de extintor', emptyHint: 'Primer plano con QR visible' })}
        </div>
      )}

      {/* HISTORY TAB */}
      {tab === 'history' && (
        <div className="pb-4">
          {!historyLoaded ? (
            <Loading>
              {[0,1,2].map(i => (
                <div key={i} className="bg-surface border-b border-line px-4 py-3 flex flex-col gap-2">
                  <Bone className="h-5 w-40" /><Bone className="h-4 w-56" />
                </div>
              ))}
            </Loading>
          ) : timeline.length === 0 ? (
            <div className="text-center py-12 px-4">
              <p className="font-title text-[20px]">Sin historial</p>
              <p className="text-ink-2 mt-1">Este extintor no tiene inspecciones ni cambios</p>
            </div>
          ) : (
            timeline.map(h => !h.item ? (
              <div key={h.changeId} className="bg-surface border-b border-line px-4 py-3">
                <p className="font-medium leading-tight">{changeTitle(h)}</p>
                {changeLines(h, sites).map(line => <p key={line} className="text-[15px] break-words"><Num>{line}</Num></p>)}
                {h.reason && <p className="text-[15px] break-words">Motivo: {h.reason}</p>}
                <p className="text-[14px] text-ink-2"><Num>{`${h.byName} · ${formatDate(h.at)} ${timeLabel(h.at)}`}</Num></p>
              </div>
            ) : (
              <div key={h.reportId} className="bg-surface border-b border-line px-4 py-3">
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div>
                    <p className="num font-medium leading-tight">{formatDate(h.date)}</p>
                    <p className="text-[14px] text-ink-2">{h.inspectorName}</p>
                  </div>
                  <StatusPlate status={h.item.result==='ok' ? 'ok' : 'nov'} label={h.item.result==='ok' ? 'OK' : undefined} />
                </div>
                {/* Resumen del checklist */}
                <div className="flex gap-1.5 flex-wrap mb-2">
                  {Object.entries(h.item.checks||{}).map(([k,v]) => (
                    <span key={k} className={`inline-flex items-center gap-1 text-[13px] font-medium px-1.5 py-0.5 rounded-xs ${v ? 'alert-ok' : 'alert-danger'}`}>
                      <Icon name={v ? 'check' : 'x'} size={12} strokeWidth={3} />
                      {CHECK_NAMES[k] || k}
                    </span>
                  ))}
                </div>
                {h.item.novedad && (
                  <p className="flex items-start gap-1.5 text-[15px] font-medium">
                    <PlatePicture status="nov" className="size-4 mt-0.5" />
                    <span>{h.item.novedad}</span>
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      </div>
      </div>

      {showDeleteModal && (
        <ConfirmSheet title={`¿Eliminar definitivamente el extintor ${name}?`} confirmLabel="Eliminar"
          requireText={ext.placa || ext.serial} requireLabel="Escribe la placa para confirmar"
          onConfirm={handleDelete} onCancel={()=>setShowDeleteModal(false)}>
          <p>Sale del inventario para siempre. Sus datos y su historial quedan archivados, solo para consulta. Los informes anteriores no cambian.</p>
          <label className="block">
            <span className={labelCls}>Motivo (opcional)</span>
            <textarea {...typed.text} value={reason} onChange={e=>setReason(e.target.value)} rows={2} maxLength={200} className={textareaCls}/>
          </label>
        </ConfirmSheet>
      )}
      {showRemoveModal && (
        <ConfirmSheet title={`¿Eliminar el extintor ${name}?`} confirmLabel="Eliminar"
          onConfirm={handleRemove} onCancel={()=>setShowRemoveModal(false)}>
          <p>Sale del inventario y de las inspecciones. Un admin puede restaurarlo.</p>
          <label className="block">
            <span className={labelCls}>Motivo (opcional)</span>
            <textarea {...typed.text} value={reason} onChange={e=>setReason(e.target.value)} rows={2} maxLength={200} className={textareaCls}/>
          </label>
        </ConfirmSheet>
      )}
      {newPhoto && (
        <ConfirmSheet title={`¿Reemplazar la foto ${newPhoto.type === 'context' ? 'de entorno' : 'del extintor'} ${ext.placa || ext.serial}?`}
          confirmLabel="Reemplazar" onConfirm={()=>{ setNewPhoto(null); uploadPhoto(newPhoto.file, newPhoto.type) }}
          onCancel={()=>setNewPhoto(null)}>
          <p>La foto actual se pierde.</p>
        </ConfirmSheet>
      )}

      <AppFooter/>
    </div>
  )
}
