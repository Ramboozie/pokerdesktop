import { Link } from 'react-router-dom'
import { BarChart3, ChevronRight } from 'lucide-react'
import { formatRange } from '../lib/goalPeriods.js'
import { overallPace } from '../lib/goalProgress.js'
import { formatMetric } from '../lib/format.js'
import { PaceChip, ProgressBar, StatusChip, timeText } from './goalUi.jsx'

const MAX_SHOWN = 4

// One goal in the overview: dates, how it is going, and its main targets.
export default function GoalCard({ goal, progress, onViewStats }) {
  const shown = progress.metrics.slice(0, MAX_SHOWN)
  const extra = progress.metrics.length - shown.length
  const pace = overallPace(progress.metrics)

  return (
    <article className="bg-gray-900 border border-gray-800 hover:border-gray-700 rounded-2xl p-4 sm:p-5 flex flex-col min-w-0 transition-colors">
      <div className="flex items-start justify-between gap-3">
        <Link to={`/goals/${goal.id}`} className="min-w-0 group">
          <h3 className="text-base font-bold text-white group-hover:text-emerald-300 truncate">{goal.title || 'Untitled goal'}</h3>
          <p className="text-xs text-gray-500 mt-0.5">{formatRange(goal.start, goal.end)}</p>
        </Link>
        <StatusChip status={progress.status} />
      </div>

      <div className="flex items-center gap-2 mt-2 text-xs text-gray-500">
        <span>{timeText(progress)}</span>
        {pace && <><span aria-hidden>·</span><PaceChip pace={pace} /></>}
      </div>

      <div className="mt-4 space-y-3 flex-1">
        {shown.length === 0 ? (
          <p className="text-sm text-gray-500">No targets set. Open the goal to add some.</p>
        ) : shown.map(m => (
          <div key={m.key}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="text-gray-400">{m.label}</span>
              <span className="text-white font-semibold">
                {formatMetric(m.key, m.actual)}<span className="text-gray-500 font-normal"> / {formatMetric(m.key, m.target)}</span>
              </span>
            </div>
            <div className="mt-1.5"><ProgressBar ratio={m.ratio} pace={m.pace} expected={m.kind === 'cumulative' && progress.status === 'active' ? progress.elapsed : null} /></div>
          </div>
        ))}
        {extra > 0 && <p className="text-xs text-gray-600">+ {extra} more target{extra === 1 ? '' : 's'}</p>}
      </div>

      <div className="flex items-center justify-between gap-3 mt-5 pt-3 border-t border-gray-800">
        <button onClick={onViewStats} className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-400 hover:text-emerald-300">
          <BarChart3 size={14} /> View stats
        </button>
        <Link to={`/goals/${goal.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300">
          Open <ChevronRight size={14} />
        </Link>
      </div>
    </article>
  )
}
