import { PACE_LABELS } from '../lib/goalProgress.js'

export const PACE_STYLE = {
  done: 'text-emerald-300 border-emerald-500/50 bg-emerald-500/10',
  met: 'text-emerald-300 border-emerald-500/50 bg-emerald-500/10',
  ahead: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10',
  on: 'text-sky-300 border-sky-500/40 bg-sky-500/10',
  behind: 'text-amber-300 border-amber-500/40 bg-amber-500/10',
  below: 'text-amber-300 border-amber-500/40 bg-amber-500/10',
  missed: 'text-red-300 border-red-500/40 bg-red-500/10',
  upcoming: 'text-gray-400 border-gray-700 bg-gray-800/50',
  none: 'text-gray-500 border-gray-800 bg-transparent',
}

const BAR_COLOR = { done: 'bg-emerald-500', met: 'bg-emerald-500', ahead: 'bg-emerald-500', on: 'bg-sky-500', behind: 'bg-amber-500', below: 'bg-amber-500', missed: 'bg-red-500', upcoming: 'bg-gray-600', none: 'bg-gray-700' }

export const PaceChip = ({ pace }) => pace && (
  <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-lg border whitespace-nowrap ${PACE_STYLE[pace]}`}>{PACE_LABELS[pace]}</span>
)

const STATUS_STYLE = {
  active: 'text-emerald-400 border-emerald-600/40 bg-emerald-600/10',
  upcoming: 'text-gray-400 border-gray-700 bg-gray-800/50',
  done: 'text-gray-500 border-gray-800 bg-transparent',
}
const STATUS_LABEL = { active: 'In progress', upcoming: 'Upcoming', done: 'Finished' }

export const StatusChip = ({ status }) => (
  <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-lg border whitespace-nowrap ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>
)

// ratio 0..1+ (capped at full); `expected` is where a steady pace would be, shown as a tick.
export function ProgressBar({ ratio, pace, expected }) {
  const pct = Math.max(0, Math.min(ratio || 0, 1)) * 100
  const tick = expected != null ? Math.max(0, Math.min(expected, 1)) * 100 : null
  return (
    <div className="relative h-2 rounded-full bg-gray-800 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
      <div className={`h-full rounded-full ${BAR_COLOR[pace] || 'bg-gray-600'}`} style={{ width: `${pct}%` }} />
      {tick != null && tick > 0 && tick < 100 && <div className="absolute top-0 bottom-0 w-px bg-white/60" style={{ left: `${tick}%` }} title="Where a steady pace would be today" />}
    </div>
  )
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

// "12 days left" / "Starts in 3 days" / "Finished"
export function timeText(progress) {
  if (progress.status === 'upcoming') return `Starts in ${plural(progress.daysToStart, 'day')}`
  if (progress.status === 'done') return 'Finished'
  return progress.daysLeft === 0 ? 'Last day' : `${plural(progress.daysLeft, 'day')} left`
}
