import { BookOpen, LayoutDashboard, Menu, ReceiptText, UsersRound } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { ROUTES } from '../constants/routes'

const TABS = [
  { to: ROUTES.dashboard, label: 'Home', icon: LayoutDashboard },
  { to: ROUTES.sales, label: 'Sales', icon: ReceiptText },
  { to: ROUTES.customers, label: 'Customers', icon: UsersRound },
  { to: ROUTES.cashBook, label: 'Cash Book', icon: BookOpen },
] as const

// Phone-only bottom navigation for the most used pages; "More" opens the full menu.
export function MobileTabBar({ onMore, moreOpen }: { onMore: () => void; moreOpen: boolean }) {
  return <nav className="mobile-tabbar" aria-label="Quick navigation">
    {TABS.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} className={({ isActive }) => `mobile-tab ${isActive ? 'is-active' : ''}`}>
      <Icon size={20} aria-hidden="true" /><span>{label}</span>
    </NavLink>)}
    <button type="button" className={`mobile-tab ${moreOpen ? 'is-active' : ''}`} onClick={onMore} aria-label="Open full menu" aria-expanded={moreOpen} aria-controls="primary-navigation">
      <Menu size={20} aria-hidden="true" /><span>More</span>
    </button>
  </nav>
}
