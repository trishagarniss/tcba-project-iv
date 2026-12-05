import Link from 'next/link'

export default function NotFound() {
  return <div className="page-wrap not-found"><p className="eyebrow">TICKER TIDAK DITEMUKAN</p><h1>Halaman ini belum tersedia.</h1><Link href="/predictions/">Kembali ke daftar saham</Link></div>
}
