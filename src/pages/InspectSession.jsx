import { useState, useEffect, useRef } from 'react'
import { doc, getDoc, setDoc, deleteDoc, getDocs, serverTimestamp } from 'firebase/firestore'
import { orgDoc, extinguishersCol, extinguisherDoc, reportsCol, draftDoc, inspectionPhotoPath } from '../lib/paths'
import { commit } from '../lib/offlineWrite'
import { compressImage, enqueuePhoto } from '../lib/photoQueue'
import { syncPhotos } from '../lib/photoSync'
import { vibrate, OK_PULSE, ERROR_PULSE } from '../lib/motion'
import { saveInspection, clearInspection, clearInspectionIf } from '../lib/inspectionStore'
import { loadPending } from '../lib/pendingInspection'
import { NO_INVENTORY, notDownloaded } from '../lib/offlineCache'
import { toast } from '../lib/toast'
import { useAuth } from '../contexts/AuthContext'
import { useLocation, useNavigate } from 'react-router-dom'
import { Html5Qrcode } from 'html5-qrcode'
import { TopBar, AppFooter } from '../components/AppShell'
import { reportTitle } from '../utils/reportMeta'
import { decodeQRPayload } from '../utils/qrHelpers'
import { loadOrgBranding } from '../utils/branding'
import { useSiteSelection } from '../hooks/useSiteSelection'
import SiteSelect from '../components/SiteSelect'
import LoadingNote from '../components/LoadingNote'
import SignerField from '../components/SignerField'
import { NO_SIGNER, signerName } from '../utils/signers'
import { printedData } from '../utils/printed'
import { formatSource, pdfBranding } from '../lib/templates'
import { withTimeout } from '../lib/withTimeout'
import { loadSigners } from '../lib/signerList'
import { resolveSignatureLabels } from '../utils/signatureLabels'
import { ActionButton, ConfirmSheet, DateField, DrawCheck, ErrorNote, FieldError, GaugeIllustration, Icon, Logo, Num, PlatePicture, ProgressBoxes, Sheet, StatusPlate, labelCls, textareaCls, typed } from '../components/ui'
import { formatDate, timeLabel, todayKey } from '../utils/dates'
import { daysUntil } from '../utils/expiry'
import { byPlaca } from '../utils/byPlaca'
import { notDeleted } from '../utils/deleted'
import { plural } from '../utils/plural'
import { errorText } from '../lib/errorText'
import { freeText } from '../utils/normalize'
import { agentLabel, unitLabel } from '../utils/catalog'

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
}
const defaultChecks = () => ({ pressure:null,pasador:null,seal:null,paint:null,handle:null,hose:null,nozzle:null,cylinder:null,signage:null })

export default function InspectSession() {
  const { user, profile, orgId, org, orgName } = useAuth()
  const sel = useSiteSelection()
  const navigate = useNavigate()
  const resumeAsked = useRef(useLocation().state?.resume) // "Continuar inspección" de Hoy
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
  const [sessionDate, setSessionDate] = useState(todayKey)
  const [startTime, setStartTime] = useState(() => timeLabel())
  const [rawExt, setRawExt] = useState([])
  const [removedIds, setRemovedIds] = useState([]) // eliminados: al escanearlos se avisa
  const [loaded, setLoaded] = useState(false) // false = todavía leyendo la caché
  const [inventoryError, setInventoryError] = useState('')
  const [currentExt, setCurrentExt] = useState(null)
  const [checks, setChecks] = useState(defaultChecks())
  const [novedad, setNovedad] = useState('')
  const [photo, setPhoto] = useState(null)
  const [photoPreview, setPhotoPreview] = useState(null)
  const [inspected, setInspected] = useState([])
  const [second, setSecond] = useState(NO_SIGNER)     // segundo inspector (opcional)
  const [officer, setOfficer] = useState(NO_SIGNER)   // oficial de servicio (opcional)
  const [people, setPeople] = useState([])            // usuarios activos de la organización
  const [scanError, setScanError] = useState('')
  const [camError, setCamError] = useState('')
  const [scanned, setScanned] = useState(false) // marco del visor en verde antes de seguir
  const [saving, setSaving] = useState(false)
  const [showWarning, setShowWarning] = useState(false)
  const [editandoLast, setEditandoLast] = useState(false)
  const [draft, setDraft] = useState(null) // extintores de la sesión guardada en el servidor
  const [confirm, setConfirm] = useState(null) // acción destructiva pendiente de confirmar
  const [savingDraft, setSavingDraft] = useState(false)
  const [actionError, setActionError] = useState('')
  const [novedadError, setNovedadError] = useState('')
  const [showDraftModal, setShowDraftModal] = useState(false)
  // Inspección en curso guardada en el dispositivo: null = aún no se revisó · false = no hay · objeto = hay
  const [localDraft, setLocalDraft] = useState(null)

  useEffect(() => {
    let alive = true
    loadPending(orgId, user.uid)
      .then(d => { if (alive) setLocalDraft(d?.inspected?.length ? d : false) })
      .catch(() => { if (alive) setLocalDraft(false) })
    return () => { alive = false }
  }, [orgId, user.uid])

  useEffect(() => {
    let alive = true
    loadSigners(orgId).then(list => { if (alive) setPeople(list) })
    return () => { alive = false }
  }, [orgId])

  // El formato oficial y su logo se dejan listos al empezar: al emitir puede no haber conexión.
  const formatRef = useRef(null)   // { templateId, source }
  useEffect(() => {
    if (!org?.templateId) return
    formatSource(org).then(source => { formatRef.current = { templateId: org.templateId, source }; return loadOrgBranding(source) })
      .catch(console.error)
  }, [org?.templateId])  // eslint-disable-line react-hooks/exhaustive-deps

  // Lo que se va a imprimir, con la organización y la plantilla más recientes que se puedan leer.
  const currentFormat = async () => {
    let current = org
    try {
      const snap = await withTimeout(getDoc(orgDoc(orgId)), 5000)
      if (snap.exists()) current = snap.data()
    } catch { /* sin conexión: la organización ya cargada */ }
    const missing = 'El formato oficial aún no está en este dispositivo. Tu inspección sigue guardada: emite el informe cuando vuelva la conexión.'
    if (!current && navigator.onLine === false) throw new Error(missing)
    if (!current?.templateId) return { current, source: current }
    try { return { current, source: await withTimeout(formatSource(current), 5000) } }
    catch (err) {
      if (formatRef.current?.templateId !== current.templateId) throw navigator.onLine === false ? new Error(missing) : err
      return { current, source: formatRef.current.source }
    }
  }

  // Autoguardado en cada cambio (solo cuando ya se decidió retomar/descartar)
  useEffect(() => {
    if (localDraft !== false || inspected.length === 0) return
    saveInspection(orgId, user.uid, { sessionDate, startTime, siteId: sel.siteId, inspected, second, officer }).catch(console.error)
  }, [inspected, second, officer, sessionDate, startTime, sel.siteId, localDraft, orgId, user.uid])

  const resumeLocal = () => {
    setSessionDate(localDraft.sessionDate || sessionDate)
    if (localDraft.startTime) setStartTime(localDraft.startTime)
    if (localDraft.siteId) sel.setSiteId(localDraft.siteId)
    setInspected(localDraft.inspected)
    setSecond(localDraft.second || NO_SIGNER); setOfficer(localDraft.officer || NO_SIGNER)
    setLocalDraft(false)
  }
  const discardLocal = () => { clearInspection(orgId, user.uid).catch(console.error); setLocalDraft(false); setConfirm(null) }

  useEffect(() => {
    // Independientes: sin conexión, el borrador remoto puede faltar en la caché y cuenta como inexistente.
    getDocs(extinguishersCol(orgId))
      .then(snap => {
        if (notDownloaded(snap)) setInventoryError(NO_INVENTORY)
        else {
          const all = snap.docs.map(d=>({id:d.id,...d.data()}))
          setRawExt(all.filter(notDeleted))
          setRemovedIds(all.filter(e => !notDeleted(e)).map(e => e.id))
        }
        setLoaded(true)
      })
      .catch(err => setInventoryError('No se pudo cargar el inventario: ' + errorText(err)))
    getDoc(draftDoc(orgId, user.uid))
      .then(snap => { if (snap.exists()) setDraft(snap.data().inspected || []) })
      .catch(() => {})
  }, [orgId])

  const allExt = rawExt.filter(sel.matches).sort(byPlaca)
  const pending  = allExt.filter(e => !inspected.find(i => i.extinguisherId === e.id))
  const progress = allExt.length > 0 ? Math.round((inspected.length/allExt.length)*100) : 0
  const allChecked = Object.values(checks).every(v => v !== null)
  const hasNovedad = Object.values(checks).some(v => v === false)
  // ¿Lo que hay en pantalla ya incluye todo lo de la sesión guardada? Si no, borrarla o pisarla pierde datos.
  const draftCovered = !!draft && draft.every(d => inspected.some(i => i.extinguisherId === d.extinguisherId))
  const doneCount  = Object.values(checks).filter(v => v !== null).length

  useEffect(() => {
    if (phase !== 'scanning') return
    if (!scannerRef.current) return
    lockRef.current = false
    setScanError(''); setCamError(''); setScanned(false)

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
        const removedMsg = 'Este extintor fue eliminado del inventario'
        if (removedIds.includes(payload.extinguisherId)) {
          setScanError(removedMsg)
          setTimeout(() => { lockRef.current = false; setScanError('') }, 2500)
          return
        }
        try {
          await qr.stop()
          const snap = await getDoc(extinguisherDoc(orgId,payload.extinguisherId))
          if (!snap.exists()) { setScanError('Extintor no encontrado'); lockRef.current = false; return }
          if (!notDeleted(snap.data())) { setScanError(removedMsg); lockRef.current = false; return }
          if (sel.multiple && sel.siteId && snap.data().siteId !== sel.siteId) {
            setScanError('Este extintor pertenece a otra sede'); lockRef.current = false; return
          }
          setCurrentExt({ id:snap.id, ...snap.data() })
          setChecks(defaultChecks()); setNovedad(''); setPhoto(null); setPhotoPreview(null)
          setScanned(true); vibrate(OK_PULSE)
          await new Promise(done => setTimeout(done, 300))
          setPhase('checklist')
        } catch { setScanError('Error al cargar extintor'); lockRef.current = false }
      },
      () => {}
    ).catch(e => { setCamError('Sin acceso a cámara trasera. Verifica permisos.'); console.error(e) })

    return () => { try { qr.stop().catch(()=>{}) } catch {} }
  }, [phase])

  // Todo rechazo del escáner (QR inválido, otra sede...) vibra; el marco queda en rojo mientras se ve el aviso.
  useEffect(() => { if (scanError) vibrate(ERROR_PULSE) }, [scanError])

  const handleSaveCheck = () => {
    if (!allChecked) return   // el botón ya está deshabilitado y el pie dice cuántos faltan
    if (hasNovedad && !novedad.trim()) { setNovedadError('Describe la novedad encontrada'); return }
    setNovedadError(''); setActionError('')
    setInspected(prev => [...prev, {
      extinguisherId:currentExt.id, serial:currentExt.serial, placa:currentExt.placa||'',
      zone:currentExt.zone, exactLocation:currentExt.exactLocation, type:currentExt.type,
      capacity:`${currentExt.capacity} ${currentExt.capacityUnit}`,
      lastHydroTest:currentExt.lastHydroTest||'', homolograma:currentExt.homolograma||'',
      checks, novedad: freeText(novedad), photo, result:hasNovedad?'novedad':'ok',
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
      type: last.type,
      capacity: last.capacity?.split(' ')[0] || last.capacity,
      capacityUnit: last.capacity?.split(' ')[1] || '',
      lastHydroTest: last.lastHydroTest,
      homolograma: last.homolograma,
    })
    setChecks({ ...last.checks })
    setNovedad(last.novedad || '')
    setPhoto(last.photo || null)   // corregir no descarta la foto tomada
    setPhotoPreview(last.photo ? URL.createObjectURL(last.photo) : null)
    // Remove last from inspected
    setInspected(prev => prev.slice(0, -1))
    setEditandoLast(true)
    setPhase('checklist')
  }

  const saveDraft = async () => {
    setConfirm(null); setActionError('')
    setSavingDraft(true)
    const pausedAt = Date.now()
    try {
      const out = await commit(setDoc(draftDoc(orgId, user.uid), {
        sessionDate,
        startTime,
        inspectorName: profile.name,
        inspectorUid: user.uid,
        inspected: inspected.map(({photo:_,...rest})=>rest), // exclude File objects
        second, officer,
        savedAt: serverTimestamp(),
      }), { ref: draftDoc(orgId, user.uid), onSynced: () => clearInspectionIf(orgId, user.uid, s => s.savedAt <= pausedAt).catch(console.error) })
      toast(`Sesión ${out==='queued'?'pendiente de sincronizar':'guardada'}. Llevas ${inspected.length} ${plural(inspected.length, 'extintor inspeccionado', 'extintores inspeccionados')}. Puedes retomar mañana.`, { ms:8000 })
      navigate('/')
    } catch(err) { vibrate(ERROR_PULSE); setActionError('Error al guardar: '+errorText(err)) }
    finally { setSavingDraft(false) }
  }
  const handleSaveDraft = () => {
    if (inspected.length === 0) return
    if (draft && !draftCovered) setConfirm('overwrite')
    else saveDraft()
  }

  const resumeDraft = async () => {
    setConfirm(null); setActionError('')
    try {
      const snap = await getDoc(draftDoc(orgId, user.uid))
      if (!snap.exists()) return
      const saved = snap.data()
      setSessionDate(saved.sessionDate || sessionDate)
      setInspected(saved.inspected || [])
      setSecond(saved.second || NO_SIGNER); setOfficer(saved.officer || NO_SIGNER)
      setDraft(saved.inspected || [])
      setShowDraftModal(false)
      return true
    } catch(err) { setActionError('Error al retomar: '+errorText(err)) }
  }
  // Desde Hoy se retoma con las mismas funciones de arriba y se sigue escaneando.
  useEffect(() => {
    const asked = resumeAsked.current
    if (!asked || localDraft === null || !loaded) return
    resumeAsked.current = null
    if (asked.siteId) sel.setSiteId(asked.siteId)
    const scan = () => { if (!sel.multiple || asked.siteId) setPhase('scanning') } // sin sede: la elige primero
    if (localDraft) { resumeLocal(); scan() }
    else resumeDraft().then(ok => ok && scan())
  }, [localDraft, loaded]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleResumeDraft = () => {
    // La sesión del servidor no guarda fotos: una foto en pantalla también se perdería.
    const replaced = inspected.filter(i => i.photo || !draft?.some(d => d.extinguisherId === i.extinguisherId))
    if (replaced.length) setConfirm('replace')
    else resumeDraft()
  }

  const handleDiscardDraft = async () => {
    await commit(deleteDoc(draftDoc(orgId, user.uid)), { ref: draftDoc(orgId, user.uid) })
    setDraft(null); setConfirm(null)
    setShowDraftModal(false)
  }

  const revisados = (n) => `${n} ${plural(n, 'extintor revisado', 'extintores revisados')}`
  // Todas borran revisiones para siempre: piden escribir DESCARTAR.
  const loss = {
    local: localDraft && { title:'¿Descartar la inspección sin terminar?', label:'Descartar', run:discardLocal,
      text:`Se pierden ${revisados(localDraft.inspected?.length || 0)} en este dispositivo, con sus fotos.` },
    cloud: { title:'¿Descartar la sesión guardada?', label:'Descartar', run:handleDiscardDraft,
      text:`Se pierden ${revisados(draft?.length || 0)} de la sesión guardada.` },
    overwrite: { title:'¿Reemplazar la sesión guardada?', label:'Reemplazar', run:saveDraft,
      text:`Ya hay una sesión guardada con ${revisados(draft?.length || 0)}. Se reemplaza por la actual.` },
    replace: { title:'¿Descartar la inspección en curso?', label:'Reemplazar', run:resumeDraft,
      text:`Al retomar la sesión guardada se pierde lo que llevas en pantalla (${revisados(inspected.length)}).` },
  }[confirm]
  const lossSheet = loss && (
    <ConfirmSheet key={confirm} title={loss.title} confirmLabel={loss.label} requireText="DESCARTAR"
      onConfirm={loss.run} onCancel={()=>setConfirm(null)}>
      <p>{loss.text}</p>
    </ConfirmSheet>
  )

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
      const endTime = timeLabel()
      const omitidos = pending.map(e=>({serial:e.serial,zone:e.zone,exactLocation:e.exactLocation}))
      const { current, source } = await currentFormat()
      const printed = printedData({
        source, org:current, orgName:current?.name||orgName, siteName:sel.site?.name,
        inspector:profile.name, second:signerName(second), officer:signerName(officer),
      })
      const data = {
        orgId, orgName:orgName||orgId, orgNit:org?.nit||'', printed,
        siteId:sel.siteId||'', siteName:sel.site?.name||'',
        date:sessionDate, startTime, endTime, inspectorName:profile.name, inspectorUid:user.uid,
        items, omitidos, totalRegistered:allExt.length, totalInspected:items.length,
        totalOk:items.filter(e=>e.result==='ok').length,
        totalNovedad:items.filter(e=>e.result==='novedad').length,
        totalOmitidos:omitidos.length, createdAt:serverTimestamp(),
      }
      // 1) El informe primero: nunca se pierde por una foto pendiente
      // La copia queda marcada con el informe: mientras esté en cola no se ofrece retomarla.
      await saveInspection(orgId, user.uid, { sessionDate, startTime, siteId:sel.siteId, inspected, second, officer, reportId:reportRef.id }).catch(console.error)
      await commit(setDoc(reportRef, data), { ref: reportRef, onSynced: () => clearInspectionIf(orgId, user.uid, s => s.reportId === reportRef.id).catch(console.error) })
      vibrate(OK_PULSE)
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
        const pdfDoc = generateInspectionPDF(data,items,omitidos,await pdfBranding(printed))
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
      // 4) Sesión guardada: se borra solo si el informe la incluye completa (la copia local, al confirmar el servidor)
      if (draftCovered) try { await commit(deleteDoc(draftDoc(orgId, user.uid)), { ref: draftDoc(orgId, user.uid) }) } catch { /* el borrador sobrante no es crítico */ }
      navigate('/reports', { state: { closed: true } })
    } catch(err) { vibrate(ERROR_PULSE); setActionError('Error: '+errorText(err)) } finally { setSaving(false); setGenPdf(false) }
  }

  const markAllOk = () => { setChecks(Object.fromEntries(CHECKS.map(c => [c.key, true]))); setConfirm(null) }

  const itemResults = CHECKS.map(c => checks[c.key]===true ? 'ok' : checks[c.key]===false ? 'no' : null)

  if (inventoryError) return (
    <div className="tap-56 min-h-dvh bg-page">
      <TopBar title="Nueva inspección" back/>
      <div className="px-4 py-5 space-y-3">
        <div role="alert" className="alert-warn px-3.5 py-3 flex items-start gap-2.5">
          <Icon name="cloudoff" size={20} /><p className="font-medium">{inventoryError}</p>
        </div>
        <ActionButton variant="secondary" icon="refresh" onClick={()=>window.location.reload()}>Reintentar</ActionButton>
      </div>
    </div>
  )

  if (!loaded) return (
    <div className="min-h-dvh bg-page">
      <TopBar title="Nueva inspección" back/>
      <LoadingNote label="Cargando inventario..." />
    </div>
  )

  // START
  if (phase==='start') return (
    <div className="tap-56 min-h-dvh bg-page pb-16">
      <TopBar title="Nueva inspección" back/>
      <div className="px-4 py-5 space-y-4">
        <div>
          <p className="text-[15px] text-ink-2">Inspector</p>
          <p className="font-title text-[24px] leading-tight">{profile?.name}</p>
          <p className="text-[15px] text-ink-2 mt-1">{orgName}{sel.site ? ` · ${sel.site.name}` : ''}</p>
        </div>

        <div className="grid grid-cols-2 card">
          <div className="py-3 px-4 border-r border-line">
            <p className="font-title text-[32px] leading-none num">{allExt.length}</p>
            <p className="text-[15px] text-ink-2 mt-1">A inspeccionar</p>
          </div>
          <div className="py-3 px-4">
            <p className="font-title text-[32px] leading-none num">9</p>
            <p className="text-[15px] text-ink-2 mt-1">Ítems por extintor</p>
          </div>
        </div>

        <DateField label="Fecha" value={sessionDate} onChange={e=>setSessionDate(e.target.value)} />

        <div>
          <p className="font-title text-[18px] pb-2 border-b border-border">Ítems de revisión</p>
          <ol className="list-none">
            {CHECKS.map((c,i) => (
              <li key={c.key} className="flex items-center gap-3 min-h-11 border-b border-border">
                <span className="num w-5 text-ink-3">{i+1}</span>
                {c.label}
              </li>
            ))}
          </ol>
        </div>

        {draft && !draftCovered && (
          <ActionButton variant="secondary" icon="file" onClick={()=>setShowDraftModal(true)}>
            Retomar sesión guardada
          </ActionButton>
        )}

        <SiteSelect sites={sel.sites} value={sel.siteId} onChange={sel.setSiteId}/>

        <ActionButton variant="primary" size="lg" icon="scan" onClick={()=>setPhase('scanning')} disabled={sel.multiple && !sel.siteId}>
          Iniciar nueva inspección
        </ActionButton>
      </div>

      {localDraft && !confirm && (
        <Sheet title="Inspección sin terminar"
          subtitle={`${localDraft.inspected.length} ${plural(localDraft.inspected.length, 'extintor ya revisado', 'extintores ya revisados')} en este dispositivo.`}>
          <div className="grid grid-cols-2 gap-3 px-4">
            <ActionButton variant="secondary" onClick={()=>setConfirm('local')}>Descartar</ActionButton>
            <ActionButton variant="primary" onClick={resumeLocal}>Retomar inspección</ActionButton>
          </div>
        </Sheet>
      )}

      {showDraftModal && !confirm && (
        <Sheet title="Sesión guardada encontrada">
          <p className="px-4 pb-4">Tienes una inspección en progreso. ¿Deseas retomar donde la dejaste?</p>
          <ErrorNote className="mx-4 mb-3">{actionError}</ErrorNote>
          <div className="grid grid-cols-2 gap-3 px-4">
            <ActionButton variant="secondary" onClick={()=>setConfirm('cloud')}>
              Descartar y empezar de nuevo
            </ActionButton>
            <ActionButton variant="primary" onClick={handleResumeDraft}>
              Retomar sesión
            </ActionButton>
            <ActionButton variant="text" className="col-span-2 min-h-12" onClick={()=>setShowDraftModal(false)}>
              Cancelar
            </ActionButton>
          </div>
        </Sheet>
      )}
      {lossSheet}
      <AppFooter/>
    </div>
  )

  // SCANNING
  if (phase==='scanning') return (
    <div className="tap-56 min-h-dvh bg-page flex flex-col pb-4">
      <div className="sticky z-10 bg-surface px-4 pt-3 pb-3 border-b border-line" style={{ top: 'var(--support-offset, 0px)' }}>
        <div className="flex items-center justify-between mb-2">
          <p className="font-title text-[18px]">Escanear extintor</p>
          <span className="font-title text-[20px] num">{inspected.length}<span className="text-ink-3">/{allExt.length}</span></span>
        </div>
        <div className="h-2 rounded-xs bg-line overflow-hidden" role="img" aria-label={`${progress}% completado`}>
          <div className={`h-full ${progress===100 ? 'bg-green' : 'bg-ink'}`} style={{width:`${progress}%`}}/>
        </div>
        <div className="flex justify-between mt-1 text-[14px] text-ink-2">
          <p><Num>{`${progress}%`}</Num> completado</p>
          <p><Num>{`${pending.length}`}</Num> {plural(pending.length, 'pendiente', 'pendientes')}</p>
        </div>
      </div>

      <div className="flex-1 px-4 pt-4 flex flex-col gap-3">
        {camError && (
          <div role="alert" className="alert-danger p-4 text-center">
            <Icon name="cloudoff" size={32} className="mx-auto mb-2" />
            <p className="font-title text-[20px] mb-1">Cámara no disponible</p>
            <p className="mb-3">REVIX necesita acceso a la cámara trasera para escanear QRs.</p>
            <div className="bg-surface border border-line rounded-md p-3 text-left">
              <p className="font-medium text-[15px] mb-1">Cómo activarlo</p>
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
          <div role="alert" className="flex items-start gap-2.5 alert-warn px-3.5 py-3">
            <Icon name="alert" size={20} /><p className="font-medium">{scanError}</p>
          </div>
        )}

        {/* Cámara */}
        <div className="relative rounded-xl bg-ink overflow-hidden shrink-0 aspect-square">
          <div id="qr-viewport" ref={scannerRef} className="w-full h-full"/>
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="relative size-[200px]">
              <svg viewBox="0 0 200 200" aria-hidden="true" className={`size-full fill-none stroke-[3] ${scanError ? 'stroke-red-num' : scanned ? 'stroke-green-num' : 'stroke-white'}`} strokeLinecap="round">
                <path d="M2 40V2h38M160 2h38v38M198 160v38h-38M40 198H2v-38"/>
              </svg>
            </div>
          </div>
          <div className="absolute bottom-2 inset-x-0 flex justify-center">
            <span className="text-[13px] text-white">Cámara trasera</span>
          </div>
        </div>
        <p className="font-medium text-center">Apunta al QR pegado en el extintor</p>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="card p-3">
            <p className="flex items-center gap-1.5 font-medium text-[15px] mb-2"><Icon name="history" size={18} /><span>{plural(pending.length, 'Pendiente', 'Pendientes')} (<span className="tabular-nums">{pending.length}</span>)</span></p>
            <div className="overflow-y-auto space-y-1" style={{maxHeight:120}}>
              {pending.map((e,i)=><p key={i} className="font-cond text-[16px] truncate">{e.serial}</p>)}
            </div>
          </div>
          <div className="card p-3">
            <p className="flex items-center gap-1.5 font-medium text-[15px] mb-2"><Icon name="check" size={18} /><span>{plural(inspected.length, 'Revisado', 'Revisados')} (<span className="tabular-nums">{inspected.length}</span>)</span></p>
            <div className="overflow-y-auto space-y-1" style={{maxHeight:120}}>
              {inspected.map((item,i)=>(
                <p key={i} className="flex items-center justify-between gap-1">
                  <span className="font-cond text-[16px] truncate">{item.serial}</span>
                  {item.result==='ok' ? <Icon name="check" size={16} strokeWidth={3} className="text-green" /> : <PlatePicture status="nov" className="size-4" />}
                </p>
              ))}
            </div>
          </div>
        </div>

        <ErrorNote>{actionError}</ErrorNote>
        {inspected.length > 0 && (
          <ActionButton variant="secondary" icon="history" onClick={handleSaveDraft} disabled={savingDraft}>
            {savingDraft ? 'Guardando...' : `Pausar y guardar (${inspected.length} ${plural(inspected.length, 'listo', 'listos')})`}
          </ActionButton>
        )}

        {inspected.length > 0 && (
          <ActionButton variant="secondary" icon="pen" onClick={handleEditLast}>
            Corregir último ({inspected[inspected.length-1]?.serial})
          </ActionButton>
        )}

        <ActionButton variant={pending.length===0 ? 'primary' : 'secondary'} size="lg"
          onClick={() => pending.length>0?setShowWarning(true):setPhase('summary')}>
          {pending.length===0 ? 'Finalizar inspección' : `Finalizar (${plural(pending.length, 'falta', 'faltan')} ${pending.length})`}
        </ActionButton>
      </div>

      {showWarning && (
        <Sheet title="Extintores sin revisar"
          subtitle={`${pending.length} ${plural(pending.length, 'quedará omitido', 'quedarán omitidos')} en el informe.`}>
          <div className="px-4 overflow-y-auto mb-4" style={{maxHeight:'45vh'}}>
            {pending.map((e,i)=>(
              <div key={i} className="border-b border-line py-2.5">
                <div className="flex items-baseline gap-2">
                  <span className="font-cond text-[18px]">{e.serial}</span>
                  <span className="text-[14px] text-ink-2">{agentLabel(e.type)}</span>
                </div>
                <p className="text-[15px] font-medium">{e.zone}</p>
                <p className="text-[14px] text-ink-2">{e.exactLocation}</p>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 px-4">
            <ActionButton variant="secondary" onClick={()=>setShowWarning(false)}>Seguir escaneando</ActionButton>
            <ActionButton variant="primary" onClick={()=>{setShowWarning(false);setPhase('summary')}}>Finalizar igual</ActionButton>
          </div>
        </Sheet>
      )}
      {lossSheet}
    </div>
  )

  // CHECKLIST
  if (phase==='checklist') return (
    <div className="tap-56 min-h-dvh bg-page flex flex-col pb-40">
      {/* Encabezado del flujo: al hacer scroll se compacta a una línea (serial + casillas) */}
      {compactHead ? (
        <div className="sticky z-10 bg-surface border-b border-line px-4 py-2 flex items-center gap-3" style={{ top: 'var(--support-offset, 0px)' }}>
          <p className="font-cond text-[20px] leading-none shrink-0 max-w-[40%] truncate">{currentExt?.serial}</p>
          <ProgressBoxes small results={itemResults} className="flex-1 min-w-0" />
          <span className="num text-[14px] font-medium shrink-0">{doneCount}/9</span>
        </div>
      ) : (
      <div className="sticky z-10 bg-surface border-b border-line px-4 pt-3 pb-3" style={{ top: 'var(--support-offset, 0px)' }}>
        <div className="flex items-center gap-3.5">
          <Logo size="sm" />
          <span aria-hidden="true" className="self-stretch w-px bg-border" />
          <div className="flex-1 min-w-0">
            <p className="text-[13px] text-ink-3 leading-none">ID. equipo</p>
            <p className="font-cond text-[28px] leading-tight break-words">{currentExt?.serial}</p>
          </div>
          <div className="text-right shrink-0">
            {editandoLast ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-[14px] border border-border rounded-md px-2 py-1"><Icon name="pen" size={16} />Corrigiendo</span>
            ) : (
              <>
                <p className="font-title text-[24px] leading-none num">{inspected.length+1}</p>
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
            <div className="card overflow-hidden">
              <p className="font-medium text-[15px] px-3 pt-2.5 pb-2">Guía de ubicación</p>
              <div className={`grid gap-1.5 px-3 pb-3 ${currentExt.photoContext&&currentExt.photoClose?'grid-cols-2':'grid-cols-1'}`}>
                {currentExt.photoContext&&<div><img src={currentExt.photoContext} alt="" className="w-full rounded-md object-cover" style={{height:96}}/><p className="text-[13px] text-ink-2 text-center mt-1">Entorno</p></div>}
                {currentExt.photoClose&&<div><img src={currentExt.photoClose} alt="" className="w-full rounded-md object-cover" style={{height:96}}/><p className="text-[13px] text-ink-2 text-center mt-1">Extintor</p></div>}
              </div>
            </div>
          )}

          <div className="card px-4 py-3 grid grid-cols-3 gap-2 text-center">
            <div><p className="text-[14px] text-ink-2">Tipo</p><p className="font-medium leading-tight">{agentLabel(currentExt?.type)}</p></div>
            <div><p className="text-[14px] text-ink-2">Capacidad</p><p className="font-medium leading-tight num">{currentExt?.capacity} {unitLabel(currentExt?.capacityUnit)}</p></div>
            <div><p className="text-[14px] text-ink-2">Recarga</p><p className={`font-medium leading-tight num ${daysUntil(currentExt?.expiryDate)<0?'text-red':''}`}>{currentExt?.expiryDate?formatDate(currentExt.expiryDate):'--'}</p></div>
          </div>
        </div>

        <ol className="list-none mt-4 border-t border-line">
          {CHECKS.map((item, idx) => {
            const val = checks[item.key]
            return (
              <li key={item.key} className="bg-surface border-b border-line px-4 py-3">
                <div className="flex items-start gap-3 mb-2.5">
                  <span className="font-title text-[18px] leading-snug w-6 num text-ink-3">{idx+1}</span>
                  <p className="flex-1 font-title text-[18px] leading-snug">{item.label}</p>
                  {val!==null && (
                    <span className={`inline-flex items-center gap-1 font-medium text-[14px] pt-0.5 ${val?'text-green':'text-red'}`}>
                      {val ? <DrawCheck size={16} strokeWidth={3} short /> : <Icon name="x" size={16} strokeWidth={3} />}{val?'OK':'Falla'}
                    </span>
                  )}
                </div>
                {ILLUSTRATION[item.key] && (
                  <div className="border border-line rounded-md px-2 py-1 mb-2.5">{ILLUSTRATION[item.key]}</div>
                )}
                <div className="grid grid-cols-2 gap-2.5">
                  <ActionButton size="answer" icon="check" aria-pressed={val===true}
                    variant={val===true ? 'ok' : 'secondary'} className={val===true ? '' : '!text-green'}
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
          <ActionButton variant="text" icon="check" block={false}
            onClick={() => hasNovedad ? setConfirm('allOk') : markAllOk()}>
            Marcar todo como OK
          </ActionButton>
        </div>

        <div className="px-4 pt-4 space-y-4">
          <div className="card p-4">
            <label className={labelCls} htmlFor="obs-novedad">
              Observaciones {hasNovedad?<span className="text-red">· requerida</span>:'· opcional'}
            </label>
            <textarea id="obs-novedad" {...typed.text} value={novedad} onChange={e=>{setNovedad(e.target.value); setNovedadError('')}} rows={3}
              placeholder="Describe la novedad encontrada..."
              className={`${textareaCls} ${hasNovedad&&!novedad ? '!border-red' : ''}`}/>
            <FieldError>{novedadError}</FieldError>
          </div>

          <div className="card p-4">
            <p className="font-medium text-[14px] mb-2.5">Foto de evidencia (opcional)</p>
            {photoPreview?(
              <div>
                <img src={photoPreview} alt="" className="w-full rounded-md border border-line object-cover" style={{maxHeight:160}}/>
                <ActionButton variant="secondary" icon="x" onClick={()=>setConfirm('photo')} className="mt-2.5">Quitar foto</ActionButton>
              </div>
            ):(
              <label className="flex flex-col items-center justify-center gap-1 w-full min-h-24 border border-dashed border-border rounded-md cursor-pointer">
                <Icon name="camera" size={24} className="text-ink-3" />
                <span className="font-medium">Tomar foto</span>
                <input type="file" accept="image/*" capture="environment" onChange={async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const b=await compressImage(f);setPhoto(b);setPhotoPreview(URL.createObjectURL(b))}catch(err){toast('No se pudo procesar la foto: '+errorText(err))}}} className="hidden"/>
              </label>
            )}
          </div>
        </div>
      </div>

      <div className="fixed bottom-0 inset-x-0 app-width z-20 bg-surface border-t border-card px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {!allChecked&&<p className="text-[15px] font-medium text-center mb-2">{plural(9-doneCount, 'Falta', 'Faltan')} <Num>{`${9-doneCount}`}</Num> {plural(9-doneCount, 'ítem', 'ítems')} por marcar</p>}
        <ActionButton variant="primary" size="lg" onClick={handleSaveCheck} disabled={!allChecked}>
          Guardar y escanear siguiente
        </ActionButton>
      </div>

      {confirm==='allOk' && (
        <ConfirmSheet title={`¿Marcar todo como OK en ${currentExt?.serial}?`} confirmLabel="Marcar OK"
          onConfirm={markAllOk} onCancel={()=>setConfirm(null)}>
          <p>Se cambian a OK los ítems que marcaste como Falla.</p>
        </ConfirmSheet>
      )}
      {confirm==='photo' && (
        <ConfirmSheet title={`¿Quitar la foto de ${currentExt?.serial}?`} confirmLabel="Quitar foto"
          onConfirm={()=>{ setPhoto(null); setPhotoPreview(null); setConfirm(null) }} onCancel={()=>setConfirm(null)}>
          <p>La foto de evidencia se descarta.</p>
        </ConfirmSheet>
      )}
    </div>
  )

  // SUMMARY
  if (phase==='summary' && inspected.length === 0) {
    setPhase('scanning')
    return null
  }
  if (phase==='summary') return (
    <div className="tap-56 min-h-dvh bg-page pb-28">
      <TopBar title="Resumen de inspección" back/>
      <div className="py-4 space-y-4">
        <div className="px-4">
          <div className="grid grid-cols-2 gap-x-5">
            {[{l:'Total',v:allExt.length,pic:<Icon name="ext" size={18}/>},
              {l:'Revisados',v:inspected.length,pic:<Icon name="today" size={18}/>},
              {l:'OK',v:inspected.filter(e=>e.result==='ok').length,pic:<PlatePicture status="ok" className="size-[18px]"/>},
              {l:'Novedad',v:inspected.filter(e=>e.result==='novedad').length,pic:<PlatePicture status="nov" className="size-[18px]"/>}].map(s=>(
              <div key={s.l} className="flex items-center gap-2 min-h-11 border-b border-border">
                {s.pic}{s.l}<b className="ml-auto font-title text-[18px] num">{s.v}</b>
              </div>
            ))}
          </div>
        </div>

        <div className="px-4">
          <div className="flex justify-between mb-1 text-[15px]"><p className="text-ink-2">Cobertura</p><p className="font-title text-[18px] num">{progress}%</p></div>
          <div className="h-2 rounded-xs bg-border overflow-hidden" role="img" aria-label={`Cobertura ${progress}%`}>
            <div className={`h-full ${progress===100?'bg-green':'bg-ink'}`} style={{width:`${progress}%`}}/>
          </div>
        </div>

        {pending.length>0&&(
          <div className="mx-4 alert-warn p-4">
            <p className="flex items-center gap-2 font-medium text-yellow-ink mb-2"><Icon name="alert" /><span>{plural(pending.length, 'No inspeccionado', 'No inspeccionados')} (<span className="tabular-nums">{pending.length}</span>)</span></p>
            {pending.map((e,i)=><p key={i}><b className="font-cond">{e.serial}</b> · {e.zone}</p>)}
          </div>
        )}

        <div className="px-4 space-y-3">
          <p className="font-title text-[18px] pb-2 border-b border-border">Firmas del informe</p>
          <div>
            <p className="text-[14px] text-ink-2">{resolveSignatureLabels(org?.signatureLabels).inspector}</p>
            <p className="font-medium">{profile?.name}</p>
          </div>
          <SignerField label="Segundo inspector" value={second} onChange={setSecond}
            names={people.filter(p => p.uid !== user.uid).map(p => p.name)}/>
          <SignerField label={resolveSignatureLabels(org?.signatureLabels).responsable} value={officer} onChange={setOfficer}
            names={people.map(p => p.name)}/>
        </div>

        <div className="border-t border-line">
          {inspected.map((item,i)=>(
            <div key={i} className="bg-surface border-b border-line px-4 py-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-cond text-[20px] leading-tight">{item.serial}</p>
                <p className="text-[15px] text-ink-2">{item.zone}</p>
                {item.novedad&&<p className="text-[15px] font-medium mt-0.5">{item.novedad}</p>}
              </div>
              <StatusPlate status={item.result==='ok'?'ok':'nov'} label={item.result==='ok'?'OK':undefined} />
            </div>
          ))}
        </div>
      </div>
      <div className="fixed bottom-0 inset-x-0 app-width z-20 bg-surface border-t border-card px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <ErrorNote className="mb-2">{actionError}</ErrorNote>
        <ActionButton variant="primary" size="lg" icon="download" onClick={()=>setConfirm('finish')} disabled={saving}>
          {genPdf ? 'Generando PDF…' : saving ? 'Guardando...' : 'Finalizar y generar PDF'}
        </ActionButton>
      </div>

      {confirm==='finish' && (
        <ConfirmSheet title={`¿Emitir el informe de ${revisados(inspected.length)}?`} confirmLabel="Emitir informe" variant="primary"
          onConfirm={()=>{ setConfirm(null); handleFinish() }} onCancel={()=>setConfirm(null)}>
          <p>El informe no se puede editar después.{pending.length>0 ? ` ${pending.length} ${plural(pending.length, 'quedará omitido', 'quedarán omitidos')}.` : ''}</p>
        </ConfirmSheet>
      )}
    </div>
  )
}
