import { createContext, useContext, useState, useEffect } from 'react'
import { v4 as uuid } from 'uuid'
import { createDefaultPlan, createBlankPlan } from '../data/defaultPlan.js'
import { normalizeGoal, seedGoals, withSeasonStages } from '../lib/goalModel.js'

const PlanContext = createContext(null)
const STORAGE_KEY = 'poker-planner-plans-v1'

// Plans saved before goals existed get goals built from their plan text (once); every goal is made complete.
const migratePlan = (p) => ({ ...p, goals: Array.isArray(p.goals) ? withSeasonStages(p.goals).map(normalizeGoal) : seedGoals(p) })

function loadInitial() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed.plans) && parsed.plans.length > 0) return { ...parsed, plans: parsed.plans.map(migratePlan) }
    }
  } catch { /* fall through to seed */ }
  const seeded = createDefaultPlan()
  return { plans: [seeded], activePlanId: seeded.id }
}

// Clone-then-mutate helper so callers can write plain mutations without
// pulling in an Immer dependency.
function produce(value, mutator) {
  const draft = JSON.parse(JSON.stringify(value))
  mutator(draft)
  return draft
}

export function PlanProvider({ children }) {
  const [state, setState] = useState(loadInitial)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  }, [state])

  const activePlan = state.plans.find(p => p.id === state.activePlanId) || state.plans[0]

  const setActivePlanId = (id) => setState(prev => ({ ...prev, activePlanId: id }))

  const createPlan = (name) => {
    const plan = createBlankPlan(name)
    setState(prev => ({ plans: [...prev.plans, plan], activePlanId: plan.id }))
    return plan.id
  }

  const duplicatePlan = (id) => {
    const source = state.plans.find(p => p.id === id)
    if (!source) return
    const copy = { ...JSON.parse(JSON.stringify(source)), id: uuid(), name: `${source.name} (copy)`, createdAt: new Date().toISOString() }
    setState(prev => ({ plans: [...prev.plans, copy], activePlanId: copy.id }))
  }

  const deletePlan = (id) => {
    setState(prev => {
      const plans = prev.plans.filter(p => p.id !== id)
      if (plans.length === 0) plans.push(createDefaultPlan())
      const activePlanId = prev.activePlanId === id ? plans[0].id : prev.activePlanId
      return { plans, activePlanId }
    })
  }

  const renamePlan = (id, name) => {
    setState(prev => ({ ...prev, plans: prev.plans.map(p => p.id === id ? { ...p, name } : p) }))
  }

  // mutator: (content) => void — mutate the draft directly.
  const updatePlanContent = (id, mutator) => {
    setState(prev => ({
      ...prev,
      plans: prev.plans.map(p => p.id === id ? { ...p, content: produce(p.content, mutator) } : p),
    }))
  }

  // ── goals of the active plan ──────────────────────────────────────────────────────────────────
  const mutateGoals = (mutator) => setState(prev => ({
    ...prev,
    plans: prev.plans.map(p => p.id === prev.activePlanId ? { ...p, goals: mutator(p.goals || []) } : p),
  }))

  const addGoal = (goal) => {
    const g = normalizeGoal({ ...goal, id: undefined })
    mutateGoals(list => [...list, g])
    return g.id
  }

  // patch: an object of fields to change, or a function (goal) => changed goal
  const updateGoal = (id, patch) => mutateGoals(list => list.map(g => g.id === id
    ? normalizeGoal(typeof patch === 'function' ? patch(g) : { ...g, ...patch })
    : g))

  const deleteGoal = (id) => mutateGoals(list => list.filter(g => g.id !== id))

  const duplicateGoal = (id) => {
    const source = (activePlan.goals || []).find(g => g.id === id)
    if (!source) return null
    const copy = normalizeGoal({
      ...JSON.parse(JSON.stringify(source)), id: undefined, title: `${source.title} (copy)`,
      milestones: source.milestones.map(m => ({ ...m, id: undefined })), resources: source.resources.map(r => ({ ...r, id: undefined })),
    })
    mutateGoals(list => [...list, copy])
    return copy.id
  }

  return (
    <PlanContext.Provider value={{
      goals: activePlan.goals || [],
      addGoal, updateGoal, deleteGoal, duplicateGoal,
      plans: state.plans,
      activePlan,
      activePlanId: state.activePlanId,
      setActivePlanId,
      createPlan,
      duplicatePlan,
      deletePlan,
      renamePlan,
      updatePlanContent,
    }}>
      {children}
    </PlanContext.Provider>
  )
}

export const usePlans = () => {
  const ctx = useContext(PlanContext)
  if (!ctx) throw new Error('usePlans must be used within PlanProvider')
  return ctx
}
