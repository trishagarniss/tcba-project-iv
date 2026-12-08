import Link from 'next/link'

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <span>LenSaham · Analitik Saham BEI &amp; Riset ML</span>
      <span className="footer-links">
        <Link href="/model-performance/">Evaluasi Model</Link>
        <span aria-hidden="true">·</span>
        <Link href="/api-access/">Akses API</Link>
        <span aria-hidden="true">·</span>
        <span>Bukan rekomendasi investasi</span>
      </span>
    </footer>
  )
}
