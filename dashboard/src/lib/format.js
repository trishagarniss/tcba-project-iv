export const sectors = [
  { id: 'Financials', label: 'Keuangan' },
  { id: 'Healthcare', label: 'Kesehatan' },
  { id: 'Consumer Non-Cyclicals', label: 'Barang Konsumen' },
  { id: 'Properties and Real Estate', label: 'Properti & Real Estat' },
  { id: 'Consumer Cyclicals', label: 'Konsumen Non-Primer' },
]

export function sectorLabel(id) {
  return sectors.find((sector) => sector.id === id)?.label || id
}

export function tickerSlug(ticker) {
  return String(ticker || '').replace(/\.JK$/i, '')
}

export function getForecast(row, model = 'baseline') {
  if (!row) return null
  return model === 'boosting'
    ? {
        value: Number(row.predicted_return_histgb),
        probability: Number(row.probability_up_histgb),
        direction: row.predicted_direction_histgb,
        version: row.boosting_model_version ?? 1,
      }
    : {
        value: Number(row.predicted_return),
        probability: Number(row.probability_up),
        direction: row.predicted_direction,
        version: row.model_version ?? 1,
      }
}

export function formatPrice(value, numberFormat = 'id') {
  const num = Number(value)
  if (!Number.isFinite(num)) return '—'
  const locale = numberFormat === 'en' ? 'en-US' : 'id-ID'
  return `Rp ${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(num)}`
}

export function formatNumber(value, digits = 0, numberFormat = 'id') {
  const num = Number(value)
  if (!Number.isFinite(num)) return '—'
  const locale = numberFormat === 'en' ? 'en-US' : 'id-ID'
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(num)
}

export function formatCompactVolume(value, numberFormat = 'id') {
  const num = Number(value)
  if (!Number.isFinite(num)) return '—'
  const locale = numberFormat === 'en' ? 'en-US' : 'id-ID'
  if (num >= 1_000_000_000) {
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(num / 1_000_000_000)}M`
  }
  if (num >= 1_000_000) {
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(num / 1_000_000)}Jt`
  }
  if (num >= 1_000) {
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(num / 1_000)}Rb`
  }
  return new Intl.NumberFormat(locale).format(num)
}

export function formatPercent(value, digits = 2, numberFormat = 'id', includeSign = true) {
  const num = Number(value)
  if (!Number.isFinite(num)) return '—'
  const percent = num * 100
  const locale = numberFormat === 'en' ? 'en-US' : 'id-ID'
  const sign = includeSign && percent > 0 ? '+' : ''
  return `${sign}${new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(percent)}%`
}

export function formatDate(value, timezone = 'WIB') {
  if (!value) return '—'
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(String(value))
  const dateObj = isDateOnly ? new Date(`${value}T00:00:00+07:00`) : new Date(value)
  if (Number.isNaN(dateObj.getTime())) return String(value)
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: timezone === 'UTC' ? 'UTC' : 'Asia/Jakarta',
  }).format(dateObj)
}

export function formatDateTime(value, timezone = 'WIB') {
  if (!value) return '—'
  const dateObj = new Date(value)
  if (Number.isNaN(dateObj.getTime())) return String(value)
  const formatted = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: timezone === 'UTC' ? 'UTC' : 'Asia/Jakarta',
  }).format(dateObj)
  return `${formatted} ${timezone === 'UTC' ? 'UTC' : 'WIB'}`
}

export function isSnapshotStale(asOf, thresholdDays = 3) {
  if (!asOf) return false
  const asOfDate = new Date(`${asOf}T00:00:00+07:00`)
  if (Number.isNaN(asOfDate.getTime())) return false
  const diffMs = Date.now() - asOfDate.getTime()
  return diffMs > thresholdDays * 24 * 60 * 60 * 1000
}
