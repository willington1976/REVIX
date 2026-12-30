import { expiryChecks } from './expiry.js'

// Los `n` extintores con la fecha de vencimiento (recarga o hidrostática) más cercana: cada uno con su
// control más antiguo, así que los vencidos van primero, del más antiguo al más reciente.
export function nextExpiring(extinguishers, n = 5, now = new Date()) {
  return extinguishers
    .flatMap(ext => {
      const checks = expiryChecks(ext, now).filter(c => c.days !== null)
      return checks.length ? [{ ext, check: checks.reduce((a, b) => (b.days < a.days ? b : a)) }] : []
    })
    .sort((a, b) => a.check.days - b.check.days)
    .slice(0, n)
}
