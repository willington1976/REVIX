import { useState, useRef, useEffect } from 'react'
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
import { worstStatus, LEVEL_LABEL, hydroIntervalYears, hydroExpiryDate } from '../utils/expiry'
import SiteSelect from '../components/SiteSelect'
import { EXTINGUISHER_TYPES, defaultHydroYears } from '../utils/extinguisherTypes'
import { toOptionState, fromOptionState, zoneModel, zoneValue, OTHER } from '../utils/otherOption'
import jsPDF from 'jspdf'

const TYPES = EXTINGUISHER_TYPES

const inputCls = "w-full bg-[#0A0F1E] border border-white/8 text-white rounded-xl px-4 text-sm focus:outline-none focus:border-[#1D6FE8] transition-colors font-mono"

function Field({ label, children }) {
  return (
    <div>
      <label className="font-mono text-[10px] text-slate-500 uppercase tracking-widest block mb-2">{label}</label>
      {children}
    </div>
  )
}

const LEVEL_COLOR = { vencido:'#EF4444', critico:'#F59E0B', advertencia:'#FBBF24', ok:'#22C55E', none:'#475569' }
function statusBadge(ext) {
  const level = worstStatus(ext).level
  return { label: LEVEL_LABEL[level], color: LEVEL_COLOR[level] }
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
    if (!String(form.zone || '').trim()) { alert('Indica la zona'); return }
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
      }))
      setExt(f => ({ ...f, ...form, type: finalType, hydroIntervalYears: Number(form.hydroIntervalYears) || defaultHydroYears(finalType) }))
      setEditing(false)
    } catch (err) {
      alert('Error al guardar: ' + err.message)
    } finally {
      setSaving(false)
    }
  }

  const downloadQR = () => {
    const canvas = qrRef.current?.querySelector('canvas')
    if (!canvas) return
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
    if (deleteConfirm !== ext.serial) { alert('El serial no coincide'); return }
    setDeleting(true)
    try {
      await commit(deleteDoc(extinguisherDoc(orgId, id)))
      navigate('/extinguishers')
    } catch(err) {
      alert('Error al eliminar: ' + err.message)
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
      alert('No se pudo guardar la foto: ' + err.message)
    } finally {
      setUploadingPhoto(null)
    }
  }

  if (loading) return (
    <div className="min-h-screen bg-[#0F172A] flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin"/>
    </div>
  )

  if (!ext) return (
    <div className="min-h-screen bg-[#0F172A] flex items-center justify-center">
      <p className="font-mono text-slate-500">Extintor no encontrado</p>
    </div>
  )

  const qrValue = encodeQRPayload(orgId, id)
  const badge = statusBadge(ext)

  return (
    <div className="min-h-screen bg-[#0F172A] pb-16">
      <div className="h-0.5 w-full" style={{background:'linear-gradient(90deg,#2563EB,#16A34A)'}}/>
      <TopBar title="Detalle de Extintor" back/>

      {/* Identity strip */}
      <div className="px-4 pt-4 pb-3">
        <div className="card-highlight rounded-2xl border border-white/8 p-4"
             style={{background:'#1E293B', borderLeftColor: badge.color, borderLeftWidth: 3}}>
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-3xl font-bold text-white tracking-tight">{ext.serial}</p>
              <p className="text-slate-400 text-xs uppercase tracking-widest mt-1">{ext.zone}</p>
              <p className="text-slate-500 text-xs mt-0.5">{ext.exactLocation}</p>
              <p className="font-mono text-xs text-slate-600 mt-1">{ext.type} · {ext.capacity} {ext.capacityUnit}</p>
            </div>
            <span className="font-mono text-[10px] font-bold px-2 py-1 rounded mt-1"
                  style={{color: badge.color, background: badge.color+'22'}}>
              {badge.label}
            </span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="px-4 flex gap-2 mb-4">
        {[['info','📋 Datos'],['qr','QR'],['photos','📷 Fotos'],['history','📅 Historial']].map(([v,l]) => (
          <button key={v} onClick={() => { setTab(v); if(v==='history') loadHistory() }}
            className="flex-1 font-mono text-xs rounded-xl border transition-colors"
            style={{
              minHeight: 40,
              background: tab===v ? '#1D6FE8' : '#1E293B',
              borderColor: tab===v ? '#1D6FE8' : 'rgba(255,255,255,0.10)',
              color: tab===v ? 'white' : '#64748B'
            }}>
            {l}
          </button>
        ))}
      </div>

      {/* ── TAB: INFO ── */}
      {tab === 'info' && (
        <div className="px-4 space-y-4">
          {editing ? (
            <>
              <Field label="Serial / Código">
                <input value={form.serial} onChange={e=>set('serial',e.target.value)}
                  className={inputCls} style={{minHeight:48}}/>
              </Field>
              <SiteSelect sites={sites} value={form.siteId||''} onChange={v=>set('siteId',v)}/>
              {zm.freeOnly ? (
                <Field label="Zona">
                  <input value={form.zone||''} onChange={e=>set('zone',e.target.value)}
                    className={inputCls} style={{minHeight:48}}/>
                </Field>
              ) : (
                <Field label="Zona">
                  <select value={zm.choice} onChange={e=>set('zone', zoneValue(zm,{choice:e.target.value}))}
                    className={inputCls} style={{minHeight:48}}>
                    <option value="">Selecciona zona</option>
                    {zm.options.map(z=><option key={z} value={z}>{z}</option>)}
                  </select>
                  {zm.choice===OTHER && (
                    <input value={zm.custom} onChange={e=>set('zone', zoneValue(zm,{custom:e.target.value}))}
                      placeholder="Especifica la zona" className={inputCls} style={{minHeight:48, marginTop:8}}/>
                  )}
                </Field>
              )}
              <Field label="Ubicación exacta">
                <input value={form.exactLocation} onChange={e=>set('exactLocation',e.target.value)}
                  className={inputCls} style={{minHeight:48}}/>
              </Field>
              <Field label="Tipo">
                <select value={typeSel.choice}
                  onChange={e=>{ const next={...typeSel,choice:e.target.value}; setTypeSel(next)
                                 setForm(p=>({...p,hydroIntervalYears:defaultHydroYears(fromOptionState(next))})) }}
                  className={inputCls} style={{minHeight:48}}>
                  <option value="">Selecciona tipo</option>
                  {TYPES.map(t=><option key={t} value={t}>{t}</option>)}
                </select>
                {typeSel.choice===OTHER && (
                  <input value={typeSel.custom} onChange={e=>setTypeSel(p=>({...p,custom:e.target.value}))}
                    placeholder="Especifica el tipo" className={inputCls} style={{minHeight:48, marginTop:8}}/>
                )}
              </Field>
              <div className="flex gap-3">
                <Field label="Capacidad">
                  <input type="number" value={form.capacity} onChange={e=>set('capacity',e.target.value)}
                    className={inputCls} style={{minHeight:48}}/>
                </Field>
                <div className="w-28">
                  <Field label="Unidad">
                    <select value={form.capacityUnit} onChange={e=>set('capacityUnit',e.target.value)}
                      className={inputCls} style={{minHeight:48}}>
                      <option value="kg">kg</option>
                      <option value="lb">lb</option>
                      <option value="L">L</option>
                    </select>
                  </Field>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Vencimiento">
                  <input type="date" value={form.expiryDate} onChange={e=>set('expiryDate',e.target.value)}
                    className={inputCls} style={{minHeight:48}}/>
                </Field>
                <Field label="Última recarga">
                  <input type="date" value={form.lastRecharge} onChange={e=>set('lastRecharge',e.target.value)}
                    className={inputCls} style={{minHeight:48}}/>
                </Field>
              </div>

              <div className="w-full h-px bg-white/5"/>
              <p className="font-mono text-[10px] text-slate-600 uppercase tracking-widest">Datos institucionales</p>

              <Field label="# Placa de inventario">
                <input value={form.placa||''} onChange={e=>set('placa',e.target.value)}
                  placeholder="PLACA-2024-001" className={inputCls} style={{minHeight:48}}/>
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Último test hidrostático">
                  <input type="date" value={form.lastHydroTest||''} onChange={e=>set('lastHydroTest',e.target.value)}
                    className={inputCls} style={{minHeight:48}}/>
                </Field>
                <Field label="Intervalo hidrostático (años)">
                  <input type="number" min="1" value={form.hydroIntervalYears ?? hydroIntervalYears(form)}
                    onChange={e=>set('hydroIntervalYears',e.target.value)}
                    className={inputCls} style={{minHeight:48}}/>
                  <p className="font-mono text-[10px] text-slate-600 mt-1">5 años si es de cartucho o cilindro de acero inoxidable</p>
                </Field>
                <Field label="Homolograma">
                  <select value={form.homolograma||''} onChange={e=>set('homolograma',e.target.value)}
                    className={inputCls} style={{minHeight:48}}>
                    <option value="">Selecciona</option>
                    <option value="vigente">Vigente</option>
                    <option value="vencido">Vencido</option>
                    <option value="sin_homolograma">Sin homolograma</option>
                  </select>
                </Field>
              </div>

              <div className="flex gap-3 pt-2">
                <button onClick={() => { setEditing(false); setForm(ext); setTypeSel(toOptionState(ext.type, TYPES)) }}
                  className="flex-1 border border-white/10 text-slate-500 font-mono rounded-xl text-sm"
                  style={{minHeight:48}}>
                  Cancelar
                </button>
                <button onClick={handleSave} disabled={saving}
                  className="flex-1 bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-50 text-white font-semibold rounded-xl text-sm"
                  style={{minHeight:48}}>
                  {saving ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </>
          ) : (
            <>
              {[
                { l:'Serial', v: ext.serial },
                ...(sites.length>1 ? [{ l:'Sede', v: sites.find(s=>s.id===ext.siteId)?.name || '—' }] : []),
                { l:'Zona', v: ext.zone },
                { l:'Ubicación exacta', v: ext.exactLocation },
                { l:'Tipo', v: ext.type },
                { l:'Capacidad', v: `${ext.capacity} ${ext.capacityUnit}` },
                { l:'Fecha vencimiento', v: ext.expiryDate || '—' },
                { l:'Última recarga', v: ext.lastRecharge || '—' },
                { l:'# Placa inventario', v: ext.placa || '—' },
                { l:'Último test hidrostático', v: ext.lastHydroTest || '—' },
                { l:'Intervalo hidrostático', v: `${hydroIntervalYears(ext)} años${hydroExpiryDate(ext) ? ' · vence ' + hydroExpiryDate(ext) : ''}` },
                { l:'Homolograma', v: ext.homolograma ? ext.homolograma.replace('_',' ').toUpperCase() : '—' },
                { l:'Registrado por', v: ext.createdBy || '—' },
              ].map(row => (
                <div key={row.l} className="flex items-center justify-between py-3 border-b border-white/5">
                  <span className="font-mono text-[10px] text-slate-500 uppercase tracking-widest">{row.l}</span>
                  <span className="font-mono text-sm text-white font-medium">{row.v}</span>
                </div>
              ))}
              {!readOnly && <button onClick={() => setEditing(true)}
                className="w-full text-white font-semibold rounded-xl text-sm mt-4"
                style={{background:'#1D6FE8', minHeight:48}}>
                ✏️ Editar datos
              </button>}
              {!readOnly && <button onClick={() => { setShowDeleteModal(true); setDeleteConfirm('') }}
                style={{width:'100%',minHeight:48,borderRadius:10,border:'1px solid rgba(220,38,38,0.2)',background:'rgba(220,38,38,0.04)',color:'#F87171',fontWeight:500,fontSize:14,cursor:'pointer',marginTop:8,fontFamily:'Inter,sans-serif'}}>
                Dar de baja / Eliminar extintor
              </button>}
            </>
          )}
        </div>
      )}

      {/* ── TAB: QR ── */}
      {tab === 'qr' && (
        <div className="px-4 text-center space-y-4">
          <div className="card-highlight rounded-2xl border border-white/8 p-6" style={{background:'#1E293B'}}>
            <p className="font-mono text-[10px] text-slate-500 uppercase tracking-widest mb-4">
              QR original · permanente
            </p>
            <div ref={qrRef} className="inline-block bg-white p-3 rounded-xl">
              <QRCode value={qrValue} size={200} level="H"/>
            </div>
            <p className="font-mono text-xs text-slate-500 mt-3">{ext.serial} · {orgName}</p>
            <p className="font-mono text-[10px] text-slate-700 mt-1">ID: {id.slice(0,12)}...</p>
          </div>
          <div className="bg-[#0F172A] border border-white/5 rounded-xl px-4 py-3">
            <p className="font-mono text-[10px] text-slate-600 text-left">
              Este QR es idéntico al original. El ID del extintor nunca cambia, por lo que puedes reimprimir este QR cuantas veces necesites sin perder el historial de inspecciones.
            </p>
          </div>
          <button onClick={downloadQR}
            style={{width:'100%',minHeight:52,borderRadius:10,border:'none',background:'#1D6FE8',color:'white',fontWeight:600,fontSize:14,cursor:'pointer',fontFamily:'Inter,sans-serif'}}>
            Descargar QR (PDF) — Reimprimir
          </button>
        </div>
      )}

      {/* ── TAB: FOTOS ── */}
      {tab === 'photos' && (
        <div className="px-4 space-y-4">
          {/* Photo 1 — Context */}
          <div>
            <p className="font-mono text-[10px] text-slate-500 uppercase tracking-widest mb-2">
              Foto 1 — Entorno / Contexto
            </p>
            <p className="text-slate-600 text-xs mb-3">
              Vista amplia del área. Muestra el pasillo, sala o zona donde está el extintor.
            </p>
            {ext.photoContext ? (
              <div className="relative">
                <img src={ext.photoContext} alt="contexto"
                  className="w-full rounded-xl object-cover" style={{maxHeight:220}}/>
                {!readOnly && <label className="absolute bottom-3 right-3 bg-[#2563EB] text-white font-mono text-xs px-3 py-2 rounded-lg cursor-pointer">
                  Actualizar
                  <input type="file" accept="image/*" capture="environment"
                    onChange={e => handlePhotoUpload(e,'context')} disabled={readOnly} className="hidden"/>
                </label>}
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center w-full border-2 border-dashed border-white/10 hover:border-[#2563EB] rounded-xl cursor-pointer transition-colors"
                     style={{minHeight:140}}>
                {uploadingPhoto === 'context' ? (
                  <div className="w-6 h-6 border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin"/>
                ) : (
                  <>
                    <span className="text-3xl mb-2">📸</span>
                    <span className="font-mono text-xs text-slate-500 uppercase tracking-widest">Foto de entorno</span>
                    <span className="font-mono text-[10px] text-slate-700 mt-1">Vista desde 3-4 metros</span>
                  </>
                )}
                <input type="file" accept="image/*" capture="environment"
                  onChange={e => handlePhotoUpload(e,'context')} disabled={readOnly} className="hidden"/>
              </label>
            )}
          </div>

          {/* Photo 2 — Close up */}
          <div>
            <p className="font-mono text-[10px] text-slate-500 uppercase tracking-widest mb-2">
              Foto 2 — Identificación directa
            </p>
            <p className="text-slate-600 text-xs mb-3">
              Primer plano del extintor con el QR visible. Confirma que es el equipo correcto.
            </p>
            {ext.photoClose ? (
              <div className="relative">
                <img src={ext.photoClose} alt="primer plano"
                  className="w-full rounded-xl object-cover" style={{maxHeight:220}}/>
                {!readOnly && <label className="absolute bottom-3 right-3 bg-[#2563EB] text-white font-mono text-xs px-3 py-2 rounded-lg cursor-pointer">
                  Actualizar
                  <input type="file" accept="image/*" capture="environment"
                    onChange={e => handlePhotoUpload(e,'close')} disabled={readOnly} className="hidden"/>
                </label>}
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center w-full border-2 border-dashed border-white/10 hover:border-[#2563EB] rounded-xl cursor-pointer transition-colors"
                     style={{minHeight:140}}>
                {uploadingPhoto === 'close' ? (
                  <div className="w-6 h-6 border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin"/>
                ) : (
                  <>
                    <span className="text-3xl mb-2">🔍</span>
                    <span className="font-mono text-xs text-slate-500 uppercase tracking-widest">Foto de extintor</span>
                    <span className="font-mono text-[10px] text-slate-700 mt-1">Primer plano con QR visible</span>
                  </>
                )}
                <input type="file" accept="image/*" capture="environment"
                  onChange={e => handlePhotoUpload(e,'close')} disabled={readOnly} className="hidden"/>
              </label>
            )}
          </div>
        </div>
      )}

      {/* HISTORY TAB */}
      {tab === 'history' && (
        <div className="px-4 space-y-3 pb-4">
          {!historyLoaded ? (
            <div className="flex justify-center py-10">
              <div className="w-6 h-6 border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin"/>
            </div>
          ) : history.length === 0 ? (
            <div className="text-center py-12">
              <p className="font-mono text-slate-600 text-sm uppercase tracking-widest">Sin historial</p>
              <p className="font-mono text-slate-700 text-xs mt-1">Este extintor aún no ha sido inspeccionado</p>
            </div>
          ) : (
            history.map((h, i) => {
              const allOk = Object.values(h.item.checks||{}).every(v=>v===true)
              const GREEN = '#16A34A', RED = '#DC2626', AMBER = '#D97706'
              return (
                <div key={i} className="card-highlight rounded-xl border border-white/8 p-4"
                     style={{background:'#1E293B', borderLeftWidth:3, borderLeftColor: h.item.result==='ok' ? GREEN : RED}}>
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <p className="font-mono text-sm font-bold text-white">{h.date}</p>
                      <p className="font-mono text-[10px] text-slate-500 mt-0.5 uppercase tracking-widest">{h.inspectorName}</p>
                    </div>
                    <span className="font-mono text-xs font-bold px-2 py-1 rounded-lg"
                          style={{background: h.item.result==='ok' ? GREEN+'22':RED+'22',
                                  color: h.item.result==='ok' ? GREEN : RED}}>
                      {h.item.result==='ok' ? '✓ OK' : '⚠ NOV'}
                    </span>
                  </div>
                  {/* Mini checklist summary */}
                  <div className="flex gap-1 flex-wrap mb-2">
                    {Object.entries(h.item.checks||{}).map(([k,v]) => (
                      <span key={k} className="font-mono text-[9px] px-1.5 py-0.5 rounded"
                            style={{background: v ? GREEN+'22':RED+'22', color: v ? GREEN:RED}}>
                        {k.charAt(0).toUpperCase()+k.slice(1,4)}
                      </span>
                    ))}
                  </div>
                  {h.item.novedad && (
                    <p className="font-mono text-xs mt-1" style={{color:AMBER}}>
                      ⚠ {h.item.novedad}
                    </p>
                  )}
                </div>
              )
            })
          )}
        </div>
      )}

      {/* Delete confirmation modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 flex items-end justify-center z-50 px-4 pb-6" style={{background:'rgba(0,0,0,0.85)'}}>
          <div className="w-full max-w-md rounded-2xl border p-5 card-highlight" style={{background:'#1C0A0A', borderColor:'#EF444444'}}>
            <p className="font-bold text-base mb-1" style={{color:'#EF4444'}}>⚠ Eliminar extintor</p>
            <p className="text-slate-300 text-sm mb-1">Esta acción es <span className="font-bold text-white">permanente e irreversible.</span></p>
            <p className="text-slate-400 text-xs mb-4">Se eliminará el extintor <span className="font-mono font-bold text-white">{ext?.serial}</span> y todo su registro. El historial de inspecciones pasadas que lo incluyen no se verá afectado.</p>

            <p className="font-mono text-[10px] text-slate-500 uppercase tracking-widest mb-2">
              Escribe el serial para confirmar
            </p>
            <input
              value={deleteConfirm}
              onChange={e => setDeleteConfirm(e.target.value)}
              placeholder={ext?.serial}
              className="w-full bg-[#0F172A] border text-white rounded-xl px-4 font-mono text-sm focus:outline-none mb-4"
              style={{minHeight:48, borderColor: deleteConfirm === ext?.serial ? '#EF4444' : 'rgba(255,255,255,0.1)'}}
            />

            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => { setShowDeleteModal(false); setDeleteConfirm('') }}
                className="font-semibold rounded-xl text-sm border border-white/10 text-slate-400"
                style={{minHeight:48}}>
                Cancelar
              </button>
              <button
                onClick={handleDelete}
                disabled={deleteConfirm !== ext?.serial || deleting}
                className="font-bold rounded-xl text-sm"
                style={{
                  minHeight:48,
                  background: deleteConfirm === ext?.serial ? '#EF4444' : '#333',
                  color: deleteConfirm === ext?.serial ? 'white' : '#666',
                  opacity: deleting ? 0.6 : 1
                }}>
                {deleting ? 'Eliminando...' : 'Eliminar definitivamente'}
              </button>
            </div>
          </div>
        </div>
      )}

      <AppFooter/>
    </div>
  )
}
