import { Outlet } from 'react-router-dom'
import TabBar from '../components/TabBar.jsx'

const TABS = [
  { to: '/study', label: 'Curriculum', end: true },
  { to: '/study/notes', label: 'Notes' },
  { to: '/study/equity', label: 'Equity calculator' },
]

export default function Study() {
  return (
    <div>
      <header className="mb-4">
        <h1 className="text-2xl font-bold text-white">Study</h1>
        <p className="text-gray-500 text-sm mt-1">Curriculum and your own study notes.</p>
      </header>
      <TabBar tabs={TABS} />
      <Outlet />
    </div>
  )
}
