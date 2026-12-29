import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Pencil, Check, Plus, Copy, Trash2, Target } from 'lucide-react'
import { usePlans } from '../store/PlanContext.jsx'
import { useBridge } from '../store/BridgeContext.jsx'
import { useFilters } from '../store/FilterContext.jsx'
import { EMPTY_FILTERS } from '../lib/dashboardData.js'
import { GOAL_TEMPLATES } from '../lib/goalModel.js'
import { KIND_LABELS, isoDay } from '../lib/goalPeriods.js'
import { computeGoalProgress } from '../lib/goalProgress.js'
import GanttChart from '../components/GanttChart.jsx'
import EditableText from '../components/EditableText.jsx'
import SectionRenderer from '../components/SectionRenderer.jsx'
import GoalBuilder from '../components/GoalBuilder.jsx'
import GoalCard from '../components/GoalCard.jsx'

const KIND_ORDER = ['season', 'phase', 'month', 'custom']
const ICON_BTN = 'p-2 rounded-xl bg-gray-900 border border-gray-800 text-gray-400 hover:text-emerald-400 hover:border-emerald-600/40'

export default function Goals() {
  const { plans, activePlan, activePlanId, setActivePlanId, createPlan, duplicatePlan, deletePlan, updatePlanContent, goals, addGoal } = usePlans()
  const { monthlyStats, sessions, hands } = useBridge()
  const { setFilters } = useFilters()
  const navigate = useNavigate()
  const [building, setBuilding] = useState(false)
  const [editing, setEditing] = useState(false)
  const [ganttEditing, setGanttEditing] = useState(false)
  const [ganttDraft, setGanttDraft] = useState(activePlan.content.ganttMermaid)

  // Resync the draft textarea whenever we switch plans or open the editor,
  // so it never shows a stale/foreign plan's chart source.
  useEffect(() => { setGanttDraft(activePlan.content.ganttMermaid) }, [activePlanId, ganttEditing])

  const content = activePlan.content
  const mutate = (mutator) => updatePlanContent(activePlanId, mutator)
  const today = isoDay(new Date())

  const cards = useMemo(() => goals.map(goal => ({ goal, progress: computeGoalProgress(goal, { sessions, hands }, today) })), [goals, sessions, hands, today])
  const groups = KIND_ORDER
    .map(kind => ({ kind, items: cards.filter(c => c.goal.kind === kind).sort((a, b) => a.goal.start.localeCompare(b.goal.start)) }))
    .filter(g => g.items.length)

  const viewStats = (id) => { setFilters({ ...EMPTY_FILTERS, periodId: id }); navigate('/dashboard') }
  const hasReference = content.sections.length > 0 || !!content.ganttMermaid || content.goalStrip.length > 0
  const newSet = () => { const name = prompt('Name for the new goal set (for example "Summer 2027")?'); if (name && name.trim()) createPlan(name.trim()) }

  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-white">Goals</h1>
          <p className="text-gray-500 text-sm mt-1">Set targets for a stretch of play, then follow them. Every goal can be picked as the period on the Dashboard.</p>
        </div>
        <button onClick={() => setBuilding(true)} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold bg-emerald-600 text-white hover:bg-emerald-500 shadow-lg shadow-emerald-900/30">
          <Plus size={17} /> New goal
        </button>
      </header>

      <div className="flex flex-wrap items-center gap-2 mb-8">
        <span className="text-[11px] uppercase tracking-wide text-gray-500 mr-1">Goal set</span>
        <select value={activePlanId} onChange={e => { setActivePlanId(e.target.value); setGanttEditing(false); setEditing(false) }}
          aria-label="Goal set" className="bg-gray-900 border border-gray-800 text-white text-sm font-semibold rounded-xl px-3 py-2 focus:outline-none focus:border-emerald-600 max-w-full">
          {plans.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button title="New empty goal set" aria-label="New empty goal set" onClick={newSet} className={ICON_BTN}><Plus size={15} /></button>
        <button title="Duplicate this goal set" aria-label="Duplicate this goal set" onClick={() => duplicatePlan(activePlanId)} className={ICON_BTN}><Copy size={15} /></button>
        {plans.length > 1 && (
          <button title="Delete this goal set" aria-label="Delete this goal set" onClick={() => { if (confirm(`Delete the goal set "${activePlan.name}" and all of its goals?`)) deletePlan(activePlanId) }}
            className="p-2 rounded-xl bg-gray-900 border border-gray-800 text-gray-400 hover:text-red-400 hover:border-red-600/40"><Trash2 size={15} /></button>
        )}
      </div>

      {goals.length === 0 ? (
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-8 sm:p-10 text-center mb-10">
          <Target className="mx-auto text-emerald-400 mb-3" size={28} />
          <h2 className="text-lg font-bold text-white">No goals yet</h2>
          <p className="text-sm text-gray-500 mt-1 max-w-md mx-auto">Start from a template, or build one from scratch. Pick the targets, the dates, and what its page shows.</p>
          <div className="flex flex-wrap justify-center gap-2 mt-5">
            {GOAL_TEMPLATES.map(t => (
              <button key={t.id} onClick={() => setBuilding(true)} className="px-3.5 py-2 rounded-xl text-sm font-medium border border-gray-800 bg-gray-950 text-gray-300 hover:text-white hover:border-gray-700" title={t.hint}>{t.label}</button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-8 mb-12">
          {groups.map(g => (
            <section key={g.kind}>
              <h2 className="text-sm font-bold uppercase tracking-wide text-amber-400 mb-3">{KIND_LABELS[g.kind]}</h2>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {g.items.map(({ goal, progress }) => <GoalCard key={goal.id} goal={goal} progress={progress} onViewStats={() => viewStats(goal.id)} />)}
              </div>
            </section>
          ))}
        </div>
      )}

      {hasReference && (
        <section className="border-t border-gray-800 pt-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div>
              <h2 className="text-lg font-bold text-white">Plan reference</h2>
              <p className="text-sm text-gray-500 mt-0.5">The written plan, timeline and curriculum. Goal dates and targets above are edited on each goal, not here.</p>
            </div>
            <button onClick={() => setEditing(v => !v)}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold ${editing ? 'bg-amber-500 text-gray-950' : 'bg-gray-900 border border-gray-800 text-gray-300 hover:text-white'}`}>
              {editing ? <Check size={15} /> : <Pencil size={15} />}
              {editing ? 'Done editing' : 'Edit plan text'}
            </button>
          </div>

          <div className="mb-8">
            <EditableText as="h3" value={content.meta.title} editing={editing} onCommit={v => mutate(c => { c.meta.title = v })} className="text-2xl font-bold text-white block" />
            <EditableText value={content.meta.subtitle} editing={editing} onCommit={v => mutate(c => { c.meta.subtitle = v })} className="text-gray-500 text-sm block mt-1" />
          </div>

          {content.goalStrip.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-10">
              {content.goalStrip.map((g, i) => (
                <div key={i} className="bg-gray-900 border border-gray-800 rounded-xl p-4 text-center">
                  <div className="text-xl font-bold text-emerald-400">
                    <EditableText value={g.value} editing={editing} onCommit={v => mutate(c => { c.goalStrip[i].value = v })} />
                  </div>
                  <div className="text-[11px] text-gray-500 mt-1 uppercase tracking-wide">
                    <EditableText value={g.label} editing={editing} onCommit={v => mutate(c => { c.goalStrip[i].label = v })} />
                  </div>
                </div>
              ))}
            </div>
          )}

          {content.ganttMermaid && (
            <section className="mb-10">
              <div className="flex items-center justify-between border-b border-gray-800 pb-2.5 mb-4">
                <h3 className="text-sm font-bold uppercase tracking-wide text-amber-400">Timeline</h3>
                {editing && (
                  <button onClick={() => setGanttEditing(v => !v)} className="text-xs font-semibold text-emerald-400 hover:text-emerald-300">
                    {ganttEditing ? 'View chart' : 'Edit Gantt syntax'}
                  </button>
                )}
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 overflow-x-auto">
                {ganttEditing ? (
                  <div>
                    <textarea value={ganttDraft} onChange={e => setGanttDraft(e.target.value)} spellCheck={false}
                      className="w-full min-h-64 bg-gray-950 border border-gray-800 rounded-xl p-3 text-xs font-mono text-gray-200 focus:outline-none focus:border-emerald-600" />
                    <button onClick={() => mutate(c => { c.ganttMermaid = ganttDraft })} className="mt-3 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500">Re-render chart</button>
                  </div>
                ) : (
                  <GanttChart source={content.ganttMermaid} />
                )}
              </div>
            </section>
          )}

          {content.sections.map((section, idx) => (
            <SectionRenderer
              key={section.id}
              section={section}
              editing={editing}
              onTitleChange={v => mutate(c => { c.sections[idx].title = v })}
              onMutate={sectionMutator => mutate(c => sectionMutator(c.sections[idx]))}
              actualsByMonth={section.type === 'monthly' ? monthlyStats : undefined}
            />
          ))}
        </section>
      )}

      {building && (
        <GoalBuilder
          initial={null}
          plan={activePlan}
          onClose={() => setBuilding(false)}
          onSave={(goal) => { const id = addGoal(goal); setBuilding(false); navigate(`/goals/${id}`) }}
        />
      )}
    </div>
  )
}
