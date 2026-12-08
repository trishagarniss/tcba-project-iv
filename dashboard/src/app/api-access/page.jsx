'use client'

import { useEffect, useState } from 'react'
import { ArrowUpRight, Check, Copy, KeyRound } from 'lucide-react'

const API_URL = 'https://func-tcba-idxsector-ctg8beftf8hgbqev.indonesiacentral-01.azurewebsites.net/api/consumer-data?dataset=overview'

export default function ApiAccessPage() {
  const [email, setEmail] = useState('')
  const [organization, setOrganization] = useState('')
  const [busy, setBusy] = useState(false)
  const [pendingVerification, setPendingVerification] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [issued, setIssued] = useState(null)
  const [copiedField, setCopiedField] = useState('')

  useEffect(() => {
    const verification = new URLSearchParams(window.location.hash.slice(1)).get('verification')
    if (!verification) return

    window.history.replaceState({}, '', window.location.pathname + window.location.search)
    const timer = window.setTimeout(() => setPendingVerification(verification), 0)
    return () => window.clearTimeout(timer)
  }, [])

  async function confirmVerification() {
    if (!pendingVerification) return
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/consumer/verify/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verification_token: pendingVerification }),
        cache: 'no-store',
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Verifikasi gagal. Minta tautan baru.')
      setIssued(result)
      setPendingVerification('')
      setNotice('Email berhasil diverifikasi. Salin token ini sekarang; token hanya ditampilkan pada halaman ini.')
    } catch (cause) {
      setError(cause.message || 'Verifikasi gagal.')
    } finally {
      setBusy(false)
    }
  }

  async function requestVerification(event) {
    event.preventDefault()
    setBusy(true)
    setNotice('')
    setError('')
    setIssued(null)
    try {
      const response = await fetch('/api/consumer/register/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, organization }),
        cache: 'no-store',
      })
      const result = await response.json()
      if (!response.ok || result.error) throw new Error(result.error || 'Tidak dapat mengirim tautan verifikasi.')
      setNotice(result.message || 'Periksa email untuk membuka tautan verifikasi.')
    } catch (cause) {
      setError(cause.message || 'Permintaan gagal. Coba lagi.')
    } finally {
      setBusy(false)
    }
  }

  async function copyText(field, value) {
    if (!value) return
    await navigator.clipboard.writeText(value)
    setCopiedField(field)
    window.setTimeout(() => setCopiedField(''), 1800)
  }

  const curlExample = `curl -sS -H "Authorization: Bearer ${issued?.access_token || '<token>'}" "${API_URL}"`

  return (
    <div className="page-wrap page-wrap-wide api-access-page">
      <header className="simple-heading">
        <h1>Akses API</h1>
        <p>Daftarkan email organisasi untuk menerbitkan token Bearer berdurasi 12 jam ke endpoint data overview.</p>
      </header>

      {issued && (
        <section className="api-issued-token" aria-live="polite">
          <div className="api-issued-heading">
            <KeyRound size={18} />
            <div>
              <strong>Token API aktif</strong>
              <span>Berlaku sampai {new Date(issued.expires_at).toLocaleString('id-ID')}</span>
            </div>
          </div>
          <div className="api-token-value">
            <code>{issued.access_token}</code>
            <button type="button" onClick={() => copyText('token', issued.access_token)} aria-label="Salin token API">
              {copiedField === 'token' ? <Check size={16} /> : <Copy size={16} />}
              {copiedField === 'token' ? 'Tersalin' : 'Salin token'}
            </button>
          </div>
          <p>Simpan token sekarang. Token tidak disimpan sebagai teks terbaca dan tidak dapat ditampilkan ulang.</p>
        </section>
      )}

      <div className="api-access-grid">
        <section className="api-access-panel">
          <h2>Pendaftaran token</h2>
          <p className="api-access-copy">Tautan verifikasi dikirim sekali pakai ke email yang didaftarkan. Setelah dikonfirmasi, token langsung terbit di halaman ini.</p>

          {pendingVerification && (
            <div className="api-verify-confirm">
              <strong>Konfirmasi verifikasi email</strong>
              <span>Tautan valid. Lanjutkan untuk menerbitkan token akses.</span>
              <button className="api-access-submit" type="button" onClick={confirmVerification} disabled={busy}>
                {busy ? 'Memverifikasi…' : 'Terbitkan token'} <Check size={16} />
              </button>
            </div>
          )}

          <form className="api-access-form" onSubmit={requestVerification}>
            <div className="api-field">
              <label htmlFor="api-org">Nama organisasi</label>
              <input
                id="api-org"
                name="organization"
                autoComplete="organization"
                maxLength={120}
                required
                value={organization}
                onChange={(event) => setOrganization(event.target.value)}
                placeholder="Contoh: Riset Nusantara"
              />
            </div>
            <div className="api-field">
              <label htmlFor="api-email">Email organisasi</label>
              <input
                id="api-email"
                name="email"
                type="email"
                autoComplete="email"
                maxLength={254}
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="nama@organisasi.id"
              />
            </div>
            <button className="api-access-submit" type="submit" disabled={busy}>
              {busy ? 'Memproses…' : 'Kirim tautan verifikasi'} <ArrowUpRight size={16} />
            </button>
          </form>

          {notice && <p className="api-access-notice" role="status"><Check size={16} /><span>{notice}</span></p>}
          {error && <p className="api-access-error" role="alert">{error}</p>}

          <p className="api-access-note">Simpan token di sisi server organisasi, jangan di kode frontend publik. Token yang kedaluwarsa atau dicabut dapat diperbarui dengan meminta tautan verifikasi baru.</p>
        </section>

        <aside className="api-access-panel api-access-spec">
          <h2>Spesifikasi endpoint</h2>
          <dl className="api-spec-list">
            <div className="api-spec-row">
              <dt>Metode &amp; rute</dt>
              <dd><code>GET /api/consumer-data</code></dd>
            </div>
            <div className="api-spec-row">
              <dt>Dataset</dt>
              <dd><code>overview</code></dd>
            </div>
            <div className="api-spec-row">
              <dt>Autentikasi</dt>
              <dd><code>Authorization: Bearer &lt;token&gt;</code></dd>
            </div>
            <div className="api-spec-row">
              <dt>Masa berlaku</dt>
              <dd className="tabular">12 jam</dd>
            </div>
            <div className="api-spec-row">
              <dt>Batas permintaan</dt>
              <dd className="tabular">60 / menit</dd>
            </div>
          </dl>

          <div className="api-code-block">
            <div className="api-code-head">
              <span>Endpoint URL</span>
              <button type="button" onClick={() => copyText('url', API_URL)}>
                {copiedField === 'url' ? <Check size={14} /> : <Copy size={14} />}
                {copiedField === 'url' ? 'Tersalin' : 'Salin'}
              </button>
            </div>
            <code>{API_URL}</code>
          </div>

          <div className="api-code-block">
            <div className="api-code-head">
              <span>Contoh curl</span>
              <button type="button" onClick={() => copyText('curl', curlExample)}>
                {copiedField === 'curl' ? <Check size={14} /> : <Copy size={14} />}
                {copiedField === 'curl' ? 'Tersalin' : 'Salin'}
              </button>
            </div>
            <code>{curlExample}</code>
          </div>
        </aside>
      </div>
    </div>
  )
}
