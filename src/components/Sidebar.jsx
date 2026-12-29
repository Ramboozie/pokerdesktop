import { NavLink, useLocation } from 'react-router-dom'
import { LayoutDashboard, Target, Layers, BookOpen, Calculator } from 'lucide-react'

// Study owns sub-tabs (Curriculum/Notes), so its sidebar link matches any nested path (no `end`).
const LINKS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/goals', label: 'Goals', icon: Target },
  { to: '/hands', label: 'Hands', icon: Layers },
  { to: '/analysis', label: 'Analysis', icon: Calculator },
  { to: '/study', label: 'Study', icon: BookOpen },
]

export default function Sidebar() {
  const { pathname } = useLocation()
  return (
    <nav className="w-full md:w-56 md:shrink-0 md:border-r border-gray-800 md:min-h-dvh px-3 py-5 md:py-8">
      <div className="flex items-center gap-2.5 px-2 mb-8">
        <div className="w-9 h-9 rounded-xl bg-emerald-600/20 border border-emerald-600/30 flex items-center justify-center text-lg">♠</div>
        <div>
          <div className="text-sm font-bold text-white leading-tight">Poker Planner</div>
          <div className="text-[11px] text-gray-500 leading-tight">Season home base</div>
        </div>
      </div>
      <div className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible">
        {LINKS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-colors ${
                isActive || (to === '/hands' && pathname.startsWith('/replay')) ? 'bg-emerald-600/15 text-emerald-400 border border-emerald-600/30' : 'text-gray-400 hover:bg-gray-900 hover:text-gray-200 border border-transparent'
              }`
            }
          >
            <Icon size={16} />
            {label}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
