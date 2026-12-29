import { NavLink } from 'react-router-dom'

// tabs: [{ to, label, end? }]
export default function TabBar({ tabs }) {
  return (
    <div className="flex gap-1 border-b border-gray-800 mb-6">
      {tabs.map(({ to, label, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            `px-4 py-2.5 text-sm font-semibold -mb-px border-b-2 transition-colors ${
              isActive ? 'text-emerald-400 border-emerald-500' : 'text-gray-500 border-transparent hover:text-gray-300'
            }`
          }
        >
          {label}
        </NavLink>
      ))}
    </div>
  )
}
