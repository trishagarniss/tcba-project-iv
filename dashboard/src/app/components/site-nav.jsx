'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Activity, BookOpen, ChartNoAxesCombined, LayoutDashboard, CircleHelp, Waves } from 'lucide-react'

const links = [
  { href: '/', label: 'Ringkasan', icon: LayoutDashboard },
  { href: '/predictions/', label: 'Prediksi saham', icon: ChartNoAxesCombined },
  { href: '/monitoring/', label: 'Pemantauan', icon: Activity },
  { href: '/methodology/', label: 'Metode', icon: BookOpen },
]

export default function SiteNav() {
  const pathname = usePathname()
  return <>
    <header className="site-nav-shell">
      <Link href="/" className="site-brand" aria-label="StockLens — ringkasan">
        <span className="brand-symbol"><Waves size={19} strokeWidth={1.8} /></span>
        <span className="brand-lockup"><span className="brand-name">StockLens</span><small>RISET SAHAM BEI</small></span>
      </Link>
      <div className="nav-meta"><span className="nav-status"><i /> SNAPSHOT LOKAL</span><Link href="/methodology/" className="nav-help" aria-label="Tentang metode"><CircleHelp size={16} /></Link></div>
    </header>
    <nav className="primary-nav" aria-label="Navigasi utama">
      {links.map(({ href, label, icon: Icon }) => {
        const active = href === '/' ? pathname === '/' : pathname.startsWith(href)
        return <Link key={href} href={href} title={label} aria-label={label} aria-current={active ? 'page' : undefined} className={active ? 'primary-link active' : 'primary-link'}><Icon size={19} strokeWidth={1.8} /><span className="nav-tooltip">{label}</span></Link>
      })}
    </nav>
  </>
}
