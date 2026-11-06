// Identidad del PDF por organización (campos opcionales en organizations/{orgId}):
// logoUrl, formCode, formVersion, formApprovalDate.
// El logo se precarga a base64 porque jsPDF necesita los bytes de la imagen.
// Requiere CORS configurado en el bucket de Storage (ver README).

const LOGO_TIMEOUT_MS = 5000

function readAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

function imageSize(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => reject(new Error('imagen inválida'))
    img.src = dataUrl
  })
}

// -> { logo: {dataUrl,width,height} | null, formCode, formVersion, formApprovalDate }
// Nunca lanza: si el logo no se puede descargar (sin conexión, CORS...) se usa el de REVIX.
export async function loadOrgBranding(org) {
  const branding = {
    logo: null,
    formCode: org?.formCode || '',
    formVersion: org?.formVersion || '',
    formApprovalDate: org?.formApprovalDate || '',
    signatureLabels: org?.signatureLabels || {},
  }
  if (!org?.logoUrl) return branding
  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), LOGO_TIMEOUT_MS)
    const res = await fetch(org.logoUrl, { signal: ctrl.signal })
    clearTimeout(timer)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const dataUrl = await readAsDataUrl(await res.blob())
    branding.logo = { dataUrl, ...(await imageSize(dataUrl)) }
  } catch (err) {
    console.warn('No se pudo cargar el logo de la organización; se usa el de REVIX:', err.message)
  }
  return branding
}
