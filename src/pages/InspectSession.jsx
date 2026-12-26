import { useState, useEffect, useRef } from 'react'
import { doc, getDoc, setDoc, deleteDoc, getDocs, serverTimestamp } from 'firebase/firestore'
import { extinguishersCol, extinguisherDoc, reportsCol, draftDoc, inspectionPhotoPath } from '../lib/paths'
import { commit } from '../lib/offlineWrite'
import { compressImage, enqueuePhoto } from '../lib/photoQueue'
import { syncPhotos } from '../lib/photoSync'
import { saveInspection, loadInspection, clearInspection } from '../lib/inspectionStore'
import { toast } from '../lib/toast'
import { useAuth } from '../contexts/AuthContext'
import { useNavigate } from 'react-router-dom'
import { Html5Qrcode } from 'html5-qrcode'
import { TopBar, AppFooter } from '../components/AppShell'
import { reportTitle } from '../utils/reportMeta'
import { decodeQRPayload } from '../utils/qrHelpers'
import { loadOrgBranding } from '../utils/branding'
import { useSiteSelection } from '../hooks/useSiteSelection'
import SiteSelect from '../components/SiteSelect'
import { ActionButton, DateField, ErrorNote, FieldError, GaugeIllustration, HoseIllustration, Icon, Logo, Num, PlatePicture, ProgressBoxes, Sheet, StatusPlate, labelCls, textareaCls } from '../components/ui'
import { formatDate } from '../utils/formatDate'
import { byPlaca } from '../utils/byPlaca'
import { plural } from '../utils/plural'
import { errorText } from '../lib/errorText'

const CHECKS = [
  { key:'pressure', label:'Manómetro en zona verde' },
  { key:'pasador',  label:'Pasador de seguridad intacto' },
  { key:'seal',     label:'Sello/seguro sin violación' },
  { key:'paint',    label:'Pintura sin corrosión ni daños' },
  { key:'handle',   label:'Manija de transporte OK' },
  { key:'hose',     label:'Manguera sin daños u obstr.' },
  { key:'nozzle',   label:'Corneta/boquilla sin obstr.' },
  { key:'cylinder', label:'Estado físico del cilindro OK' },
  { key:'signage',  label:'Señalización visible y legible' },
]
// Ilustraciones de apoyo junto al texto del ítem (el texto de cada ítem no cambia)
const ILLUSTRATION = {
  pressure: <GaugeIllustration className="max-h-24" />,
  hose: <HoseIllustration className="max-h-24" />,
}
const defaultChecks = () => ({ pressure:null,pasador:null,seal:null,paint:null,handle:null,hose:null,nozzle:null,cylinder:null,signage:null })

export default function InspectSession() {
  const { user, profile, orgId, org, orgName } = useAuth()
  const sel = useSiteSelection()
  const navigate = useNavigate()
  const scannerRef = useRef(null)
  const qrInstanceRef = useRef(null)
  const lockRef = useRef(false)

  const [phase, setPhase] = useState('start')
  const [compactHead, setCompactHead] = useState(false)
  const [genPdf, setGenPdf] = useState(false)

  // Encabezado del checklist: se compacta al bajar y se expande al volver arriba (histéresis para evitar saltos).
  useEffect(() => {
    if (phase !== 'checklist') return
    const onScroll = () => setCompactHead(c => (c ? window.scrollY > 40 : window.scrollY > 140))
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { window.removeEventListener('scroll', onScroll); setCompactHead(false) }
  }, [phase])
  const [sessionDate, setSessionDate] = useState(new Date().toISOString().split('T')[0])
  const [startTime, setStartTime] = useState(new Date().toLocaleTimeString('es-CO',{hour:'2-digit',minute:'2-digit'}))
  const [rawExt, setRawExt] = useState([])
  const [currentExt, setCurrentExt] = useState(null)
  const [checks, setChecks] = useState(defaultChecks())
  const [novedad, setNovedad] = useState('')
  const [photo, setPhoto] = useState(null)
  const [photoPreview, setPhotoPreview] = useState(null)
  const [inspected, setInspected] = useState([])
  const [scanError, setScanError] = useState('')
  const [camError, setCamError] = useState('')
  const [saving, setSaving] = useState(false)
  const [showWarning, setShowWarning] = useState(false)
  const [editandoLast, setEditandoLast] = useState(false)
  const [draftExists, setDraftExists] = useState(false)
  const [savingDraft, setSavingDraft] = useState(false)
  const [actionError, setActionError] = useState('')
  const [novedadError, setNovedadError] = useState('')
  const [showDraftModal, setShowDraftModal] = useState(false)
  // Inspección en curso guardada en el dispositivo: null = aún no se revisó · false = no hay · objeto = hay
  const [localDraft, setLocalDraft] = useState(null)

  useEffect(() => {
    let alive = true
    loadInspection(orgId, user.uid)
      .then(d => { if (alive) setLocalDraft(d?.inspected?.length ? d : false) })
      .catch(() => { if (alive) setLocalDraft(false) })
    return () => { alive = false }
  }, [orgId, user.uid])

  // Autoguardado en cada cambio (solo cuando ya se decidió retomar/descartar)
  useEffect(() => {
    if (localDraft !== false || inspected.length === 0) return
    saveInspection(orgId, user.uid, { sessionDate, startTime, siteId: sel.siteId, inspected }).catch(console.error)
  }, [inspected, sessionDate, startTime, sel.siteId, localDraft, orgId, user.uid])

  const resumeLocal = () => {
    setSessionDate(localDraft.sessionDate || sessionDate)
    if (localDraft.startTime) setStartTime(localDraft.startTime)
    if (localDraft.siteId) sel.setSiteId(localDraft.siteId)
    setInspected(localDraft.inspected)
    setLocalDraft(false)
  }
  const discardLocal = () => { clearInspection(orgId, user.uid).catch(console.error); setLocalDraft(false) }

  useEffect(() => {
    const init = async () => {
      const [extSnap, draftSnap] = await Promise.all([
        getDocs(extinguishersCol(orgId)),
        getDoc(draftDoc(orgId, user.uid))
      ])
      setRawExt(extSnap.docs.map(d=>({id:d.id,...d.data()})))
      if (draftSnap.exists()) setDraftExists(true)
    }
    init()
  }, [orgId])

  const allExt = rawExt.filter(sel.matches).sort(byPlaca)
  const pending  = allExt.filter(e => !inspected.find(i => i.extinguisherId === e.id))
  const progress = allExt.length > 0 ? Math.round((inspected.length/allExt.length)*100) : 0
  const allChecked = Object.values(checks).every(v => v !== null)
  const hasNovedad = Object.values(checks).some(v => v === false)
  const doneCount  = Object.values(checks).filter(v => v !== null).length

  useEffect(() => {
    if (phase !== 'scanning') return
    if (!scannerRef.current) return
    lockRef.current = false
    setScanError(''); setCamError('')

    const qr = new Html5Qrcode('qr-viewport')
    qrInstanceRef.current = qr

    qr.start(
      { facingMode: 'environment' },
      { fps: 12, qrbox: { width: 230, height: 230 }, aspectRatio: 1.0 },
      async (text) => {
        if (lockRef.current) return
        lockRef.current = true
        const payload = decodeQRPayload(text)
        if (!payload || payload.orgId !== orgId) {
          setScanError('QR inválido o de otra organización')
          setTimeout(() => { lockRef.current = false; setScanError('') }, 2500)
          return
        }
        if (inspected.find(i => i.extinguisherId === payload.extinguisherId)) {
          setScanError('Este extintor ya fue inspeccionado')
          setTimeout(() => { lockRef.current = false; setScanError('') }, 2500)
          return
        }
        try {
          await qr.stop()
          const snap = await getDoc(extinguisherDoc(orgId,payload.extinguisherId))
          if (!snap.exists()) { setScanError('Extintor no encontrado'); lockRef.current = false; return }
          if (sel.multiple && sel.siteId && snap.data().siteId !== sel.siteId) {
            setScanError('Este extintor pertenece a otra sede'); lockRef.current = false; return
          }
          setCurrentExt({ id:snap.id, ...snap.data() })
          setChecks(defaultChecks()); setNovedad(''); setPhoto(null); setPhotoPreview(null)
          setPhase('checklist')
        } catch { setScanError('Error al cargar extintor'); lockRef.current = false }
      },
      () => {}
    ).catch(e => { setCamError('Sin acceso a cámara trasera. Verifica permisos.'); console.error(e) })

    return () => { try { qr.stop().catch(()=>{}) } catch {} }
  }, [phase])

  const handleSaveCheck = () => {
    if (!allChecked) return   // el botón ya está deshabilitado y el pie dice cuántos faltan
    if (hasNovedad && !novedad.trim()) { setNovedadError('Describe la novedad encontrada'); return }
    setNovedadError(''); setActionError('')
    setInspected(prev => [...prev, {
      extinguisherId:currentExt.id, serial:currentExt.serial, placa:currentExt.placa||'',
      zone:currentExt.zone, exactLocation:currentExt.exactLocation, type:currentExt.type,
      capacity:`${currentExt.capacity} ${currentExt.capacityUnit}`,
      lastHydroTest:currentExt.lastHydroTest||'', homolograma:currentExt.homolograma||'',
      checks, novedad: novedad.trim(), photo, result:hasNovedad?'novedad':'ok',
    }])
    setEditandoLast(false)
    setPhase('scanning')
  }

  const handleEditLast = () => {
    if (inspected.length === 0) return
    const last = inspected[inspected.length - 1]
    // Restore ext data
    setCurrentExt({
      id: last.extinguisherId,
      serial: last.serial,
      placa: last.placa,
      zone: last.zone,
      exactLocation: last.exactLocation,
      type: last.type?.split(' ')[0] || last.type,
      capacity: last.capacity?.split(' ')[0] || last.capacity,
      capacityUnit: last.capacity?.split(' ')[1] || '',
      lastHydroTest: last.lastHydroTest,
      homolograma: last.homolograma,
    })
    setChecks({ ...last.checks })
    setNovedad(last.novedad || '')
    setPhoto(null)
    setPhotoPreview(null)
    // Remove last from inspected
    setInspected(prev => prev.slice(0, -1))
    setEditandoLast(true)
    setPhase('checklist')
  }

  const handleSaveDraft = async () => {
    if (inspected.length === 0) return
    setActionError('')
    setSavingDraft(true)
    try {
      const out = await commit(setDoc(draftDoc(orgId, user.uid), {
        sessionDate,
        startTime,
        inspectorName: profile.name,
        inspectorUid: user.uid,
        inspected: inspected.map(({photo:_,...rest})=>rest), // exclude File objects
        savedAt: serverTimestamp(),
      }), { ref: draftDoc(orgId, user.uid), onSynced: () => clearInspection(orgId, user.uid).catch(console.error) })
      setDraftExists(true)
      toast(`Sesión ${out==='queued'?'pendiente de sincronizar':'guardada'}. Llevas ${inspected.length} ${plural(inspected.length, 'extintor inspeccionado', 'extintores inspeccionados')}. Puedes retomar mañana.`, { ms:8000 })
      navigate('/')
    } catch(err) { setActionError('Error al guardar: '+errorText(err)) }
    finally { setSavingDraft(false) }
  }

  const handleResumeDraft = async () => {
    setActionError('')
    try {
      const snap = await getDoc(draftDoc(orgId, user.uid))
      if (!snap.exists()) return
      const draft = snap.data()
      setSessionDate(draft.sessionDate || sessionDate)
      setInspected(draft.inspected || [])
      setDraftExists(false)
      setShowDraftModal(false)
    } catch(err) { setActionError('Error al retomar: '+errorText(err)) }
  }

  const handleDiscardDraft = async () => {
    await commit(deleteDoc(draftDoc(orgId, user.uid)), { ref: draftDoc(orgId, user.uid) })
    setDraftExists(false)
    setShowDraftModal(false)
  }

  const handleFinish = async () => {
    if (!inspected.length) return
    setActionError('')
    setSaving(true)
    try {
      // Id del informe local: sirve para rutas de fotos deterministas y funciona sin conexión.
      const reportRef = doc(reportsCol(orgId))
      const photos = []
      const items = inspected.map(item => {
        const { photo, ...rest } = item
        // Las fotos NO se suben aquí: se encolan y suben solas; el informe solo guarda la ruta.
        const photoPath = photo ? inspectionPhotoPath(orgId, reportRef.id, item.extinguisherId) : null
        if (photo) photos.push({ blob: photo, storagePath: photoPath })
        return { ...rest, photoPath }
      })
      const endTime = new Date().toLocaleTimeString('es-CO',{hour:'2-digit',minute:'2-digit'})
      const omitidos = pending.map(e=>({serial:e.serial,zone:e.zone,exactLocation:e.exactLocation}))
      const data = {
        orgId, orgName:orgName||orgId, orgNit:org?.nit||'',
        siteId:sel.siteId||'', siteName:sel.site?.name||'',
        date:sessionDate, startTime, endTime, inspectorName:profile.name, inspectorUid:user.uid,
        items, omitidos, totalRegistered:allExt.length, totalInspected:items.length,
        totalOk:items.filter(e=>e.result==='ok').length,
        totalNovedad:items.filter(e=>e.result==='novedad').length,
        totalOmitidos:omitidos.length, createdAt:serverTimestamp(),
      }
      // 1) El informe primero: nunca se pierde por una foto pendiente
      await commit(setDoc(reportRef, data), { ref: reportRef, onSynced: () => clearInspection(orgId, user.uid).catch(console.error) })
      // 2) Fotos a la cola persistente (si una no se puede guardar, se avisa pero el informe ya existe)
      let lostPhotos = 0
      for (const p of photos) {
        try { await enqueuePhoto({ uid:user.uid, orgId, blob:p.blob, storagePath:p.storagePath }) }
        catch { lostPhotos++ }
      }
      if (lostPhotos) toast(`${lostPhotos} ${plural(lostPhotos, 'foto no se pudo guardar', 'fotos no se pudieron guardar')}; el informe sí quedó registrado`, { ms:7000 })
      else if (photos.length && navigator.onLine === false) toast('Informe guardado — las fotos se subirán al recuperar conexión', { ms:6000 })
      syncPhotos(user.uid).catch(()=>{})

      // 3) PDF (si falla, el informe ya está guardado y se puede regenerar desde Informes)
      try {
        setGenPdf(true)
        // jsPDF y las fuentes del PDF se descargan solo ahora
        const { generateInspectionPDF } = await import('../utils/generatePDF')
        const pdfDoc = generateInspectionPDF(data,items,omitidos,await loadOrgBranding(org))
        const { file: fileName, title } = reportTitle(data)
        const file = new File([pdfDoc.output('blob')], fileName, { type:'application/pdf' })
        if (navigator.canShare && navigator.canShare({ files:[file] })) {
          await navigator.share({ files:[file], title })
        } else {
          pdfDoc.save(fileName)
        }
      } catch(err) {
        if (err?.name !== 'AbortError') toast('Informe guardado. No se pudo generar el PDF: '+errorText(err)+' (puedes generarlo desde Informes)', { ms:8000 })
      }
      // 4) Borrador, si existía (la copia local se borra al confirmar el servidor el informe)
      try { await commit(deleteDoc(draftDoc(orgId, user.uid)), { ref: draftDoc(orgId, user.uid) }) } catch { /* el borrador sobrante no es crítico */ }
      navigate('/reports')
    } catch(err) { setActionError('Error: '+errorText(err)) } finally { setSaving(false); setGenPdf(false) }
  }

  const itemResults = CHECKS.map(c => checks[c.key]===true ? 'ok' : checks[c.key]===false ? 'no' : null)

  // START
  if (phase==='start') return (
    <div className="min-h-dvh bg-paper pb-16">
      <TopBar title="Nueva inspección" back/>
      <div className="px-4 py-5 space-y-4">
        <div>
          <p className="text-[15px] text-ink-2">Inspector</p>
          <p className="font-cond-x font-extrabold text-[34px] leading-none">{profile?.name}</p>
          <p className="text-[15px] text-ink-2 mt-1">{orgName}{sel.site ? ` · ${sel.site.name}` : ''}</p>
        </div>

        <div className="grid grid-cols-2 border-y-2 border-ink">
          <div className="py-3 pr-3 border-r border-ink">
            <p className="font-cond-x font-extrabold text-[44px] leading-none tabular-nums">{allExt.length}</p>
            <p className="text-[15px] text-ink-2 mt-1">A inspeccionar</p>
          </div>
          <div className="py-3 pl-4">
            <p className="font-cond-x font-extrabold text-[44px] leading-none tabular-nums">9</p>
            <p className="text-[15px] text-ink-2 mt-1">Ítems por extintor</p>
          </div>
        </div>

        <DateField label="Fecha" value={sessionDate} onChange={e=>setSessionDate(e.target.value)} />

        <div>
          <p className="font-cond font-bold text-[20px] pb-1 border-b-2 border-ink">Ítems de revisión</p>
          <ol className="list-none">
            {CHECKS.map((c,i) => (
              <li key={c.key} className="flex items-center gap-3 min-h-11 border-b border-rule text-[16px]">
                <span className="font-cond-x font-bold text-[20px] w-5 text-ink-2 tabular-nums">{i+1}</span>
                {c.label}
              </li>
            ))}
          </ol>
        </div>

        {draftExists && (
          <ActionButton variant="secondary" icon="file" onClick={()=>setShowDraftModal(true)}>
            Retomar sesión guardada
          </ActionButton>
        )}

        <SiteSelect sites={sel.sites} value={sel.siteId} onChange={sel.setSiteId}/>

        <ActionButton variant="primary" size="lg" icon="scan" onClick={()=>setPhase('scanning')} disabled={sel.multiple && !sel.siteId}>
          Iniciar nueva inspección
        </ActionButton>
      </div>

      {localDraft && (
        <Sheet onClose={()=>{}} title="Inspección sin terminar"
          subtitle={`${localDraft.inspected.length} ${plural(localDraft.inspected.length, 'extintor ya revisado', 'extintores ya revisados')} en este dispositivo.`}>
          <div className="grid grid-cols-2 gap-3 px-4">
            <ActionButton variant="secondary" onClick={discardLocal} className="!text-[16px]">Descartar</ActionButton>
            <ActionButton variant="primary" onClick={resumeLocal} className="!text-[16px]">Retomar inspección</ActionButton>
          </div>
        </Sheet>
      )}

      {showDraftModal && (
        <Sheet onClose={()=>setShowDraftModal(false)} title="Sesión guardada encontrada">
          <p className="px-4 pb-4 text-[16px]">Tienes una inspección en progreso. ¿Deseas retomar donde la dejaste?</p>
          <ErrorNote className="mx-4 mb-3">{actionError}</ErrorNote>
          <div className="grid grid-cols-2 gap-3 px-4">
            <ActionButton variant="secondary" onClick={handleDiscardDraft} className="!text-[16px]">
              Descartar y empezar de nuevo
            </ActionButton>
            <ActionButton variant="primary" onClick={handleResumeDraft} className="!text-[16px]">
              Retomar sesión
            </ActionButton>
          </div>
        </Sheet>
      )}
      <AppFooter/>
    </div>
  )

  // SCANNING
  if (phase==='scanning') return (
    <div className="min-h-dvh bg-paper flex flex-col pb-4">
      <div className="sticky z-10 bg-paper px-4 pt-3 pb-3 border-b-2 border-ink" style={{ top: 'var(--support-offset, 0px)' }}>
        <div className="flex items-center justify-between mb-2">
          <p className="font-cond font-bold text-[22px]">Escanear extintor</p>
          <span className="font-cond font-bold text-[26px] tabular-nums">{inspected.length}<span className="text-ink-2">/{allExt.length}</span></span>
        </div>
        <div className="h-[22px] border-2 border-ink bg-card p-0.5" role="img" aria-label={`${progress}% completado`}>
          <div className={`h-full ${progress===100 ? 'bg-green' : 'bg-ink'}`} style={{width:`${progress}%`}}/>
        </div>
        <div className="flex justify-between mt-1 text-[14px] text-ink-2">
          <p><Num>{`${progress}%`}</Num> completado</p>
          <p><Num>{`${pending.length}`}</Num> {plural(pending.length, 'pendiente', 'pendientes')}</p>
        </div>
      </div>

      <div className="flex-1 px-4 pt-4 flex flex-col gap-3">
        {camError && (
          <div role="alert" className="bg-card border-2 border-red rounded-md p-4 text-center">
            <Icon name="cloudoff" size={32} className="mx-auto text-red mb-2" />
            <p className="font-cond font-bold text-[22px] mb-1">Cámara no disponible</p>
            <p className="text-[16px] text-ink-2 mb-3">REVIX necesita acceso a la cámara trasera para escanear QRs.</p>
            <div className="bg-paper border border-rule rounded-md p-3 text-left">
              <p className="font-bold text-[15px] mb-1">Cómo activarlo</p>
              <p className="text-[15px] text-ink-2 leading-relaxed">
                Android: Configuración → Aplicaciones → Chrome → Permisos → Cámara → Permitir<br/>
                iOS: Configuración → Safari → Cámara → Permitir
              </p>
            </div>
            <ActionButton variant="primary" icon="refresh" onClick={()=>window.location.reload()} className="mt-3">
              Reintentar
            </ActionButton>
          </div>
        )}
        {scanError && (
          <div role="alert" className="flex items-start gap-2.5 border-2 border-ink bg-yellow rounded-md px-3.5 py-3">
            <Icon name="alert" /><p className="font-bold text-[16px]">{scanError}</p>
          </div>
        )}

        {/* Cámara */}
        <div className="relative border-2 border-ink bg-ink overflow-hidden shrink-0 aspect-square">
          <div id="qr-viewport" ref={scannerRef} className="w-full h-full"/>
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="relative size-[200px]">
              {['top-0 left-0 border-t-[5px] border-l-[5px]','top-0 right-0 border-t-[5px] border-r-[5px]',
                'bottom-0 left-0 border-b-[5px] border-l-[5px]','bottom-0 right-0 border-b-[5px] border-r-[5px]'].map((c,i) => (
                <div key={i} className={`absolute size-10 border-paper ${c}`}/>
              ))}
            </div>
          </div>
          <div className="absolute bottom-2 inset-x-0 flex justify-center">
            <span className="text-[13px] font-bold text-paper">Cámara trasera</span>
          </div>
        </div>
        <p className="text-[17px] font-bold text-center">Apunta al QR pegado en el extintor</p>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="bg-card border-2 border-ink rounded-md p-3">
            <p className="flex items-center gap-1.5 font-cond font-bold text-[17px] mb-2"><Icon name="history" size={18} /><span>{plural(pending.length, 'Pendiente', 'Pendientes')} (<span className="tabular-nums">{pending.length}</span>)</span></p>
            <div className="overflow-y-auto space-y-1" style={{maxHeight:120}}>
              {pending.map((e,i)=><p key={i} className="font-cond font-semibold text-[16px] truncate tabular-nums">{e.serial}</p>)}
            </div>
          </div>
          <div className="bg-card border-2 border-ink rounded-md p-3">
            <p className="flex items-center gap-1.5 font-cond font-bold text-[17px] mb-2"><Icon name="check" size={18} /><span>{plural(inspected.length, 'Revisado', 'Revisados')} (<span className="tabular-nums">{inspected.length}</span>)</span></p>
            <div className="overflow-y-auto space-y-1" style={{maxHeight:120}}>
              {inspected.map((item,i)=>(
                <p key={i} className="flex items-center justify-between gap-1">
                  <span className="font-cond font-semibold text-[16px] truncate tabular-nums">{item.serial}</span>
                  {item.result==='ok' ? <Icon name="check" size={16} strokeWidth={3} className="text-green" /> : <PlatePicture status="nov" className="size-4" />}
                </p>
              ))}
            </div>
          </div>
        </div>

        <ErrorNote>{actionError}</ErrorNote>
        {inspected.length > 0 && (
          <ActionButton variant="secondary" icon="history" onClick={handleSaveDraft} disabled={savingDraft} className="!text-[17px]">
            {savingDraft ? 'Guardando...' : `Pausar y guardar (${inspected.length} ${plural(inspected.length, 'listo', 'listos')})`}
          </ActionButton>
        )}

        {inspected.length > 0 && (
          <ActionButton variant="secondary" icon="pen" onClick={handleEditLast} className="!text-[17px]">
            Corregir último ({inspected[inspected.length-1]?.serial})
          </ActionButton>
        )}

        <ActionButton variant={pending.length===0 ? 'primary' : 'secondary'} size="lg"
          onClick={() => pending.length>0?setShowWarning(true):setPhase('summary')}>
          {pending.length===0 ? 'Finalizar inspeccion' : `Finalizar (${plural(pending.length, 'falta', 'faltan')} ${pending.length})`}
        </ActionButton>
      </div>

      {showWarning && (
        <Sheet onClose={()=>setShowWarning(false)} title="Extintores sin revisar"
          subtitle={`${pending.length} ${plural(pending.length, 'quedará omitido', 'quedarán omitidos')} en el informe.`}>
          <div className="px-4 overflow-y-auto space-y-2 mb-4" style={{maxHeight:'45vh'}}>
            {pending.map((e,i)=>(
              <div key={i} className="bg-paper border border-rule rounded-md px-3.5 py-2.5">
                <div className="flex items-baseline gap-2">
                  <span className="font-cond font-bold text-[20px] tabular-nums">{e.serial}</span>
                  <span className="text-[14px] text-ink-2">{e.type?.split(' ')[0]}</span>
                </div>
                <p className="text-[15px] font-bold">{e.zone}</p>
                <p className="text-[14px] text-ink-2">{e.exactLocation}</p>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 px-4">
            <ActionButton variant="secondary" onClick={()=>setShowWarning(false)} className="!text-[16px]">Seguir escaneando</ActionButton>
            <ActionButton variant="primary" onClick={()=>{setShowWarning(false);setPhase('summary')}} className="!text-[16px]">Finalizar igual</ActionButton>
          </div>
        </Sheet>
      )}
    </div>
  )

  // CHECKLIST
  if (phase==='checklist') return (
    <div className="min-h-dvh bg-paper flex flex-col pb-40">
      {/* Encabezado del flujo: al hacer scroll se compacta a una línea (serial + casillas) */}
      {compactHead ? (
        <div className="sticky z-10 bg-paper border-b-2 border-ink px-4 py-2 flex items-center gap-3" style={{ top: 'var(--support-offset, 0px)' }}>
          <p className="font-cond-x font-extrabold text-[22px] leading-none tabular-nums shrink-0 max-w-[40%] truncate">{currentExt?.serial}</p>
          <ProgressBoxes small results={itemResults} className="flex-1 min-w-0" />
          <span className="num text-[14px] font-bold shrink-0">{doneCount}/9</span>
        </div>
      ) : (
      <div className="sticky z-10 bg-paper border-b-2 border-ink px-4 pt-3 pb-3" style={{ top: 'var(--support-offset, 0px)' }}>
        <div className="flex items-center gap-3.5">
          <Logo size="sm" />
          <span aria-hidden="true" className="self-stretch w-0.5 bg-ink" />
          <div className="flex-1 min-w-0">
            <p className="font-cond font-semibold text-[12px] tracking-[.1em] uppercase text-ink-2 leading-none">ID. equipo</p>
            <p className="font-cond-x font-extrabold text-[32px] leading-[1.02] tabular-nums break-words">{currentExt?.serial}</p>
          </div>
          <div className="text-right shrink-0">
            {editandoLast ? (
              <span className="inline-flex items-center gap-1.5 font-cond font-bold uppercase text-[15px] border-2 border-ink px-2 py-1"><Icon name="pen" size={16} />Corrigiendo</span>
            ) : (
              <>
                <p className="font-cond-x font-extrabold text-[30px] leading-none tabular-nums">{inspected.length+1}</p>
                <p className="text-[14px] text-ink-2">de <Num>{`${allExt.length}`}</Num></p>
              </>
            )}
          </div>
        </div>
        <p className="mt-1 text-[15px]"><b>{currentExt?.zone}</b>{currentExt?.exactLocation ? `, ${currentExt.exactLocation}` : ''}</p>
        <ProgressBoxes results={itemResults} className="mt-2" />
        <p className="text-[14px] text-ink-2 mt-1"><Num>{`${doneCount}/9`}</Num> ítems completados</p>
      </div>
      )}

      <div className="flex-1 pt-4">
        <div className="px-4 space-y-3">
          {(currentExt?.photoContext||currentExt?.photoClose) && (
            <div className="bg-card border-2 border-ink rounded-md overflow-hidden">
              <p className="font-cond font-bold text-[17px] px-3 pt-2.5 pb-2">Guía de ubicación</p>
              <div className={`grid gap-1.5 px-3 pb-3 ${currentExt.photoContext&&currentExt.photoClose?'grid-cols-2':'grid-cols-1'}`}>
                {currentExt.photoContext&&<div><img src={currentExt.photoContext} alt="" className="w-full rounded-md object-cover" style={{height:96}}/><p className="text-[13px] font-bold text-ink-2 text-center mt-1">Entorno</p></div>}
                {currentExt.photoClose&&<div><img src={currentExt.photoClose} alt="" className="w-full rounded-md object-cover" style={{height:96}}/><p className="text-[13px] font-bold text-ink-2 text-center mt-1">Extintor</p></div>}
              </div>
            </div>
          )}

          <div className="bg-card border-2 border-ink rounded-md px-4 py-3 grid grid-cols-3 gap-2 text-center">
            <div><p className="text-[14px] text-ink-2">Tipo</p><p className="font-cond font-bold text-[18px] leading-tight">{currentExt?.type?.split(' ')[0]}</p></div>
            <div><p className="text-[14px] text-ink-2">Capacidad</p><p className="font-cond font-bold text-[18px] leading-tight tabular-nums">{currentExt?.capacity} {currentExt?.capacityUnit}</p></div>
            <div><p className="text-[14px] text-ink-2">Recarga</p><p className={`font-cond font-bold text-[18px] leading-tight tabular-nums ${currentExt?.expiryDate&&(new Date(currentExt.expiryDate)-new Date())<0?'text-red':''}`}>{currentExt?.expiryDate?formatDate(currentExt.expiryDate):'--'}</p></div>
          </div>
        </div>

        <ol className="list-none mt-4 border-t-2 border-ink">
          {CHECKS.map((item, idx) => {
            const val = checks[item.key]
            return (
              <li key={item.key} className="bg-card border-b border-rule px-4 py-3">
                <div className="flex items-start gap-3 mb-2.5">
                  <span className="font-cond-x font-extrabold text-[30px] leading-[.95] w-8 tabular-nums">{idx+1}</span>
                  <p className="flex-1 font-cond font-bold text-[21px] leading-[1.1] pt-0.5">{item.label}</p>
                  {val!==null && (
                    <span className={`inline-flex items-center gap-1 font-cond font-bold text-[15px] pt-1 ${val?'text-green':'text-red'}`}>
                      <Icon name={val?'check':'x'} size={16} strokeWidth={3} />{val?'OK':'FALLA'}
                    </span>
                  )}
                </div>
                {ILLUSTRATION[item.key] && (
                  <div className="bg-paper border border-rule rounded-md px-2 py-1 mb-2.5">{ILLUSTRATION[item.key]}</div>
                )}
                <div className="grid grid-cols-2 gap-2.5">
                  <ActionButton size="answer" icon="check" aria-pressed={val===true}
                    variant={val===true ? 'ok' : 'secondary'} className={val===true ? '' : '!border-green !text-green'}
                    onClick={()=>setChecks(p=>({...p,[item.key]:true}))}>OK</ActionButton>
                  <ActionButton size="answer" icon="x" aria-pressed={val===false}
                    variant={val===false ? 'fail' : 'secondary'} className={val===false ? '' : '!text-red'}
                    onClick={()=>setChecks(p=>({...p,[item.key]:false}))}>Falla</ActionButton>
                </div>
              </li>
            )
          })}
        </ol>

        {/* Todo OK: acción secundaria, después del último ítem */}
        <div className="px-4 pt-2 flex justify-center">
          <ActionButton variant="text" icon="check" block={false} className="!text-[16px] !min-h-12"
            onClick={() => {
              const allOk = {}
              CHECKS.forEach(c => { allOk[c.key] = true })
              setChecks(allOk)
            }}>
            Marcar todo como OK
          </ActionButton>
        </div>

        <div className="px-4 pt-4 space-y-4">
          <div className="bg-card border-2 border-ink rounded-md p-4">
            <label className={labelCls} htmlFor="obs-novedad">
              Observaciones {hasNovedad?<span className="text-red">· requerida</span>:'· opcional'}
            </label>
            <textarea id="obs-novedad" value={novedad} onChange={e=>{setNovedad(e.target.value); setNovedadError('')}} rows={3}
              placeholder="Describe la novedad encontrada..."
              className={`${textareaCls} ${hasNovedad&&!novedad ? '!border-red' : ''}`}/>
            <FieldError>{novedadError}</FieldError>
          </div>

          <div className="bg-card border-2 border-ink rounded-md p-4">
            <p className="font-bold text-[15px] mb-2.5">Foto de evidencia (opcional)</p>
            {photoPreview?(
              <div>
                <img src={photoPreview} alt="" className="w-full rounded-md border-2 border-ink object-cover" style={{maxHeight:160}}/>
                <ActionButton variant="secondary" icon="x" onClick={()=>{setPhoto(null);setPhotoPreview(null)}} className="mt-2.5 !text-[17px]">Quitar foto</ActionButton>
              </div>
            ):(
              <label className="flex flex-col items-center justify-center gap-1 w-full min-h-24 border-2 border-dashed border-rule rounded-md cursor-pointer">
                <Icon name="camera" size={28} />
                <span className="font-cond font-bold uppercase tracking-wide text-[17px]">Tomar foto</span>
                <input type="file" accept="image/*" capture="environment" onChange={async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const b=await compressImage(f);setPhoto(b);setPhotoPreview(URL.createObjectURL(b))}catch(err){toast('No se pudo procesar la foto: '+errorText(err))}}} className="hidden"/>
              </label>
            )}
          </div>
        </div>
      </div>

      <div className="fixed bottom-0 inset-x-0 z-20 bg-paper border-t-2 border-ink px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {!allChecked&&<p className="text-[15px] font-bold text-center mb-2">{plural(9-doneCount, 'Falta', 'Faltan')} <Num>{`${9-doneCount}`}</Num> {plural(9-doneCount, 'ítem', 'ítems')} por marcar</p>}
        <ActionButton variant="primary" size="lg" onClick={handleSaveCheck} disabled={!allChecked} className="!text-[19px]">
          Guardar y escanear siguiente
        </ActionButton>
      </div>
    </div>
  )

  // SUMMARY
  if (phase==='summary' && inspected.length === 0) {
    setPhase('scanning')
    return null
  }
  if (phase==='summary') return (
    <div className="min-h-dvh bg-paper pb-28">
      <TopBar title="Resumen de inspección" back/>
      <div className="py-4 space-y-4">
        <div className="px-4">
          <div className="grid grid-cols-2 gap-x-5">
            {[{l:'Total',v:allExt.length,pic:<Icon name="ext" size={18}/>},
              {l:'Revisados',v:inspected.length,pic:<Icon name="today" size={18}/>},
              {l:'OK',v:inspected.filter(e=>e.result==='ok').length,pic:<PlatePicture status="ok" className="size-[18px]"/>},
              {l:'Novedad',v:inspected.filter(e=>e.result==='novedad').length,pic:<PlatePicture status="nov" className="size-[18px]"/>}].map(s=>(
              <div key={s.l} className="flex items-center gap-2 min-h-11 border-b border-grid text-[16px]">
                {s.pic}{s.l}<b className="ml-auto font-cond text-[22px] tabular-nums">{s.v}</b>
              </div>
            ))}
          </div>
        </div>

        <div className="px-4">
          <div className="flex justify-between mb-1 text-[15px]"><p className="text-ink-2">Cobertura</p><p className="font-cond font-bold text-[20px] tabular-nums">{progress}%</p></div>
          <div className="h-[26px] border-2 border-ink bg-card p-0.5" role="img" aria-label={`Cobertura ${progress}%`}>
            <div className={`h-full ${progress===100?'bg-green':'bg-ink'}`} style={{width:`${progress}%`}}/>
          </div>
        </div>

        {pending.length>0&&(
          <div className="mx-4 bg-yellow border-2 border-ink rounded-md p-4">
            <p className="flex items-center gap-2 font-cond font-bold text-[19px] mb-2"><Icon name="alert" /><span>{plural(pending.length, 'No inspeccionado', 'No inspeccionados')} (<span className="tabular-nums">{pending.length}</span>)</span></p>
            {pending.map((e,i)=><p key={i} className="text-[16px]"><b className="font-cond text-[18px] tabular-nums">{e.serial}</b> · {e.zone}</p>)}
          </div>
        )}

        <div className="border-t-2 border-ink">
          {inspected.map((item,i)=>(
            <div key={i} className="bg-card border-b border-rule px-4 py-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-cond font-bold text-[22px] leading-tight tabular-nums">{item.serial}</p>
                <p className="text-[15px] text-ink-2">{item.zone}</p>
                {item.novedad&&<p className="text-[15px] font-bold mt-0.5">{item.novedad}</p>}
              </div>
              <StatusPlate status={item.result==='ok'?'ok':'nov'} label={item.result==='ok'?'OK':'NOV'} />
            </div>
          ))}
        </div>
      </div>
      <div className="fixed bottom-0 inset-x-0 z-20 bg-paper border-t-2 border-ink px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <ErrorNote className="mb-2">{actionError}</ErrorNote>
        <ActionButton variant="primary" size="lg" icon="download" onClick={handleFinish} disabled={saving}>
          {genPdf ? 'Generando PDF…' : saving ? 'Guardando...' : 'Finalizar y generar PDF'}
        </ActionButton>
      </div>
    </div>
  )
}
