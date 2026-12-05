'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Activity,
  BrainCircuit,
  BookOpen,
  ChartNoAxesCombined,
  History,
  LayoutDashboard,
  Search,
  Settings,
  X,
} from 'lucide-react'

const mainNavItems = [
  { href: '/', matchPrefixes: ['/', '/dashboard'], label: 'Overview', icon: LayoutDashboard },
  { href: '/market/', matchPrefixes: ['/market'], label: 'Market Data', icon: ChartNoAxesCombined },
  { href: '/predictions/', matchPrefixes: ['/predictions'], label: 'AI Predictions', icon: BrainCircuit },
  { href: '/stocks/', matchPrefixes: ['/stocks'], label: 'Stock Analysis', icon: Search },
  { href: '/history/', matchPrefixes: ['/history'], label: 'Historical Data', icon: History },
  {
    href: '/model-performance/',
    matchPrefixes: ['/model-performance', '/monitoring'],
    label: 'Model Performance',
    icon: Activity,
  },
  { href: '/methodology/', matchPrefixes: ['/methodology'], label: 'Metodologi', icon: BookOpen },
]

const bottomNavItem = {
  href: '/settings/',
  matchPrefixes: ['/settings'],
  label: 'Pengaturan',
  icon: Settings,
}

function isRouteActive(pathname, prefixes) {
  const clean = pathname === '/' ? '/' : pathname.replace(/\/+$/, '')
  return prefixes.some((prefix) => {
    if (prefix === '/') return clean === '/'
    return clean === prefix || clean.startsWith(`${prefix}/`)
  })
}

export default function FloatingSidebar({ drawerOpen, onCloseDrawer }) {
  const pathname = usePathname()

  useEffect(() => {
    if (!drawerOpen) return
    function onKeyDown(e) {
      if (e.key === 'Escape') onCloseDrawer()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [drawerOpen, onCloseDrawer])

  const BottomIcon = bottomNavItem.icon
  const bottomActive = isRouteActive(pathname, bottomNavItem.matchPrefixes)

  return (
    <>
      {/* Desktop / Tablet Floating Vertical Sidebar */}
      <aside className="floating-sidebar" aria-label="Navigasi utama">
        <div className="sidebar-group">
          {mainNavItems.map(({ href, matchPrefixes, label, icon: Icon }) => {
            const active = isRouteActive(pathname, matchPrefixes)
            return (
              <Link
            key={label}
                href={href}
                aria-label={label}
                aria-current={active ? 'page' : undefined}
                className={active ? 'sidebar-link active' : 'sidebar-link'}
              >
                <Icon size={20} strokeWidth={1.8} />
                <span className="sidebar-tooltip" role="tooltip">
                  {label}
                </span>
              </Link>
            )
          })}
        </div>

        <div className="sidebar-divider" aria-hidden="true" />

        <Link
          href={bottomNavItem.href}
          aria-label={bottomNavItem.label}
          aria-current={bottomActive ? 'page' : undefined}
          className={bottomActive ? 'sidebar-link active' : 'sidebar-link'}
        >
          <BottomIcon size={20} strokeWidth={1.8} />
          <span className="sidebar-tooltip" role="tooltip">
            {bottomNavItem.label}
          </span>
        </Link>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="drawer-backdrop" onClick={onCloseDrawer} aria-hidden="true" />
      )}
      <nav
        className={drawerOpen ? 'mobile-drawer open' : 'mobile-drawer'}
        aria-label="Menu navigasi seluler"
        aria-hidden={!drawerOpen}
      >
        <div className="drawer-head">
          <strong>LenSaham</strong>
          <button
            type="button"
            className="drawer-close"
            onClick={onCloseDrawer}
            aria-label="Tutup menu"
          >
            <X size={18} strokeWidth={1.8} />
          </button>
        </div>

        <div className="drawer-links">
          {[...mainNavItems, bottomNavItem].map(({ href, matchPrefixes, label, icon: Icon }) => {
            const active = isRouteActive(pathname, matchPrefixes)
            return (
              <Link
                key={label}
                href={href}
                onClick={onCloseDrawer}
                aria-current={active ? 'page' : undefined}
                className={active ? 'drawer-link active' : 'drawer-link'}
              >
                <Icon size={18} strokeWidth={1.8} />
                <span>{label}</span>
              </Link>
            )
          })}
        </div>

        <div className="drawer-foot">
          <small>Analitik Pasar BEI · Riset ML</small>
        </div>
      </nav>
    </>
  )
}
