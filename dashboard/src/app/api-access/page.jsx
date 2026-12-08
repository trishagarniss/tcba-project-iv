'use client'

import { useEffect, useState } from 'react'
import { ArrowUpRight, Check, Copy, KeyRound, MailCheck, ShieldCheck } from 'lucide-react'

const API_URL = 'https://func-tcba-idxsector-ctg8beftf8hgbqev.indonesiacentral-01.azurewebsites.net/api/consumer-data?dataset=overview'

export default function ApiAccessPage() {
  const [email, setEmail] = useState('')
  const [organization, setOrganization] = useState('')
  const [busy, setBusy] = useState(false)
  const [pendingVerification, setPendingVerification] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [issued, setIssued] = useState(null)
  const [copied, setCopied] = useState(false)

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

  async function copyToken() {
    if (!issued?.access_token) return
    await navigator.clipboard.writeText(issued.access_token)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div className="page-wrap api-access-page">
      <header className="simple-heading api-access-heading">
        <p className="eyebrow">LENSAHAM · DATA API</p>
        <h1>Akses data untuk organisasi</h1>
        <p>Daftarkan email organisasi untuk menerima token API. Token memberi akses ke data overview dan berlaku selama 12 jam.</p>
      </header>

      <div className="api-access-grid">
        <section className="api-access-card">
          <div className="api-access-card-icon"><MailCheck size={19} /></div>
          <p className="eyebrow">VERIFIKASI EMAIL</p>
          <h2>Minta akses API</h2>
          <p className="api-access-copy">Tautan verifikasi dikirim lewat email dan hanya dapat dipakai sekali. Setelah diverifikasi, token muncul di halaman ini.</p>
          {pendingVerification && (
            <div className="api-verify-confirm">
              <strong>Konfirmasi email</strong>
              <span>Tautan valid. Tekan tombol untuk menyelesaikan verifikasi dan menerbitkan token.</span>
              <button className="api-access-submit" type="button" onClick={confirmVerification} disabled={busy}>{busy ? 'Memverifikasi…' : 'Verifikasi dan terbitkan token'} <Check size={16} /></button>
            </div>
          )}
          <form className="api-access-form" onSubmit={requestVerification}>
            <label htmlFor="api-org">Nama organisasi</label>
            <input id="api-org" name="organization" autoComplete="organization" maxLength={120} required value={organization} onChange={(event) => setOrganization(event.target.value)} placeholder="Contoh: Riset Nusantara" />
            <label htmlFor="api-email">Email organisasi</label>
            <input id="api-email" name="email" type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nama@organisasi.id" />
            <button className="api-access-submit" type="submit" disabled={busy}>
              {busy ? 'Memproses…' : 'Kirim tautan verifikasi'} <ArrowUpRight size={16} />
            </button>
          </form>
          {notice && <p className="api-access-notice" role="status"><Check size={16} />{notice}</p>}
          {error && <p className="api-access-error" role="alert">{error}</p>}
        </section>

        <aside className="api-access-card api-access-guide">
          <div className="api-access-card-icon"><ShieldCheck size={19} /></div>
          <p className="eyebrow">CARA PAKAI</p>
          <h2>Token singkat, akses terkontrol</h2>
          <ol>
            <li>Verifikasi email yang kamu daftarkan.</li>
            <li>Salin token dan simpan di aplikasi/server organisasi, jangan taruh di kode frontend publik.</li>
            <li>Kirim token sebagai header <code>Authorization: Bearer</code> saat meminta data.</li>
          </ol>
          <div className="api-endpoint"><span>OVERVIEW ENDPOINT</span><code>{API_URL}</code></div>
          <p className="api-access-copy">Token kedaluwarsa setelah 12 jam. Minta tautan email baru untuk menerbitkan token pengganti. Akses dapat dicabut oleh pengelola.</p>
        </aside>
      </div>

      {issued && (
        <section className="api-issued-token" aria-live="polite">
          <div className="api-issued-heading"><KeyRound size={19} /><div><strong>Token API berhasil diterbitkan</strong><span>Berlaku sampai {new Date(issued.expires_at).toLocaleString('id-ID')}</span></div></div>
          <div className="api-token-value"><code>{issued.access_token}</code><button type="button" onClick={copyToken} aria-label="Salin token API">{copied ? <Check size={17} /> : <Copy size={17} />}{copied ? 'Tersalin' : 'Salin token'}</button></div>
          <p>Simpan token sekarang. Demi keamanan, token tidak disimpan sebagai teks terbaca dan tidak dapat ditampilkan ulang.</p>
        </section>
      )}
    </div>
  )
}
