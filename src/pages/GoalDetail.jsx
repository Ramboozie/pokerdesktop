import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, BarChart3, Copy, Pencil, Trash2 } from 'lucide-react'
import { usePlans } from '../store/PlanContext.jsx'
import { useBridge } from '../store/BridgeContext.jsx'
import { useFilters } from '../store/FilterContext.jsx'
import { EMPTY_FILTERS } from '../lib/dashboardData.js'
import { GOAL_KINDS } from '../lib/goalModel.js'
import { isoDay, formatRange } from '../lib/goalPeriods.js'
import { computeGoalProgress, overallPace } from '../lib/goalProgress.js'
import { formatMetric } from '../lib/format.js'
import GoalBuilder from '../components/GoalBuilder.jsx'
import GoalTimeline from '../components/GoalTimeline.jsx'
import GoalCharts from '../components/GoalCharts.jsx'
import GoalMilestones from '../components/GoalMilestones.jsx'
import GoalResources from '../components/GoalResources.jsx'
import CommitInput from '../components/CommitInput.jsx'
import { PaceChip, ProgressBar, StatusChip, timeText } from '../components/goalUi.jsx'

function Section({ title, note, action, children }) {
  return (
    <section className="bg-gray-900 border border-gray-800 rounded-2xl p-4 sm:p-5 min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 mb-4">
        <h2 className="text-sm font-bold uppercase tracking-wide text-amber-400">{title}</h2>
        {action || (note && <span className="text-[11px] text-gray-500">{note}</span>)}
      </div>
      {children}
    </section>
  )
}

function MetricCard({ m, progress }) {
  const active = progress.status === 'active'
  return (
    <div className="bg-gray-950 border border-gray-800 rounded-xl p-4 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] uppercase tracking-wide text-gray-500">{m.label}</span>
        <PaceChip pace={m.pace} />
      </div>
      <div className="mt-1.5 text-2xl font-bold text-white truncate">{formatMetric(m.key, m.actual)}</div>
      <div className="text-xs text-gray-500">target {formatMetric(m.key, m.target)}</div>
      <div className="mt-3"><ProgressBar ratio={m.ratio} pace={m.pace} expected={m.kind === 'cumulative' && active ? progress.elapsed : null} /></div>
      {m.kind === 'cumulative' && (
        <ul className="mt-3 space-y-0.5 text-xs text-gray-500">
          {m.remaining > 0 && <li>{formatMetric(m.key, m.remaining)} to go</li>}
          {active && m.expected != null && <li>Steady pace would be {formatMetric(m.key, m.expected)} by now</li>}
          {m.projected != null && <li>On track for {formatMetric(m.key, m.projected)}</li>}
          {m.neededPerWeek != null && <li>Needs {formatMetric(m.key, m.neededPerWeek)} per week from here</li>}
        </ul>
      )}
    </div>
  )
}

export default function GoalDetail() {
  const { goalId } = useParams()
  const navigate = useNavigate()
  const { goals, activePlan, updateGoal, deleteGoal, duplicateGoal } = usePlans()
  const { sessions, hands } = useBridge()
  const { setFilters } = useFilters()
  const [editing, setEditing] = useState(false)
  const [timelineEdit, setTimelineEdit] = useState(false)

  const goal = goals.find(g => g.id === goalId) || null
  const today = isoDay(new Date())
  const progress = useMemo(() => (goal ? computeGoalProgress(goal, { sessions, hands }, today) : null), [goal, sessions, hands, today])
  if (!goal) {
    return (
      <div>
        <Link to="/goals" className="inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-white mb-4"><ArrowLeft size={15} /> All goals</Link>
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-10 text-center text-gray-500 text-sm">That goal no longer exists.</div>
      </div>
    )
  }

  const save = (patch) => updateGoal(goal.id, patch)
  const kindLabel = GOAL_KINDS.find(k => k.id === goal.kind)?.label
  const pace = overallPace(progress.metrics)
  const anyShown = Object.values(goal.show).some(Boolean)

  const viewStats = () => { setFilters({ ...EMPTY_FILTERS, periodId: goal.id }); navigate('/dashboard') }
  const remove = () => { if (confirm(`Delete "${goal.title}"? This cannot be undone.`)) { deleteGoal(goal.id); navigate('/goals') } }
  const duplicate = () => { const id = duplicateGoal(goal.id); if (id) navigate(`/goals/${id}`) }
  const BTN = 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium border border-gray-800 bg-gray-900 text-gray-300 hover:text-white hover:border-gray-700'

  return (
    <div>
      <Link to="/goals" className="inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-white mb-4"><ArrowLeft size={15} /> All goals</Link>

      <header className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{kindLabel}</span>
            <StatusChip status={progress.status} />
            {pace && <PaceChip pace={pace} />}
          </div>
          <h1 className="text-2xl font-bold text-white break-words">{goal.title}</h1>
          <p className="text-sm text-gray-500 mt-1">{formatRange(goal.start, goal.end)} · {timeText(progress)}</p>
          {goal.description && <p className="text-sm text-gray-400 mt-2 max-w-3xl whitespace-pre-wrap">{goal.description}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={viewStats} className={BTN}><BarChart3 size={15} /> View stats</button>
          <button onClick={() => setEditing(true)} className={BTN}><Pencil size={15} /> Edit</button>
          <button onClick={duplicate} className={BTN} aria-label="Duplicate goal"><Copy size={15} /></button>
          <button onClick={remove} className={`${BTN} hover:text-red-400 hover:border-red-600/40`} aria-label="Delete goal"><Trash2 size={15} /></button>
        </div>
      </header>

      {!anyShown && (
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-8 text-center text-sm text-gray-500">
          Every section of this goal is hidden. Use Edit to choose what its page shows.
        </div>
      )}

      <div className="space-y-6">
        {goal.show.progress && (
          <Section title="Progress" note={progress.metrics.length ? 'tick = where a steady pace would be today' : undefined}>
            {progress.metrics.length === 0 ? (
              <p className="text-sm text-gray-500">No targets yet. <button onClick={() => setEditing(true)} className="text-emerald-400 hover:text-emerald-300 font-medium">Add some</button> to see progress here.</p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {progress.metrics.map(m => <MetricCard key={m.key} m={m} progress={progress} />)}
              </div>
            )}
          </Section>
        )}

        {goal.show.graphs && <GoalCharts goal={goal} sessions={progress.sessions} hands={progress.hands} onChange={charts => save({ charts })} />}

        {goal.show.timeline && (
          <Section title="Timeline" action={
            <button onClick={() => setTimelineEdit(v => !v)} aria-pressed={timelineEdit}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${timelineEdit ? 'bg-amber-500 text-gray-950 border-amber-500' : 'border-gray-800 bg-gray-950 text-gray-300 hover:text-white'}`}>
              <Pencil size={13} /> {timelineEdit ? 'Done editing' : 'Edit timeline'}
            </button>}>
            <GoalTimeline goal={goal} sessions={progress.sessions} today={today} editable={timelineEdit} onChange={save} />
          </Section>
        )}

        {(goal.show.milestones || goal.show.resources) && (
          <div className="grid xl:grid-cols-2 gap-6 items-start">
            {goal.show.milestones && (
              <Section title="Milestones">
                <GoalMilestones goal={goal} today={today} onChange={milestones => save({ milestones })} />
              </Section>
            )}
            {goal.show.resources && (
              <Section title="Resources" note="study items and links">
                <GoalResources goal={goal} plan={activePlan} onChange={resources => save({ resources })} />
              </Section>
            )}
          </div>
        )}

        {goal.show.notes && (
          <Section title="Notes">
            <CommitInput multiline rows={5} value={goal.notes} onCommit={notes => save({ notes })} placeholder="Why this goal, what to remember, how it went…" aria-label="Goal notes" className="w-full" />
          </Section>
        )}
      </div>

      {editing && (
        <GoalBuilder initial={goal} plan={activePlan} onClose={() => setEditing(false)} onSave={(g) => { save(g); setEditing(false) }} />
      )}
    </div>
  )
}
