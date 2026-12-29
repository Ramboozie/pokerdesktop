import { v4 as uuid } from 'uuid'
import defaultContent from './defaultPlanContent.json'
import { seedGoals, addDays } from '../lib/goalModel.js'
import { isoDay } from '../lib/goalPeriods.js'

// Wraps the raw plan content (goal strip, gantt, sections) with the
// plan-level metadata (id, name, season range) that the multi-plan data
// model needs. This is what originally shipped as the standalone
// "Poker Season Plan" HTML/JSON tool, ported in as the first seeded plan.
export function createDefaultPlan() {
  const plan = {
    id: uuid(),
    name: 'Winter Season 2026-27',
    seasonStart: '2026-09-29',
    seasonEnd: '2027-04-25',
    createdAt: new Date().toISOString(),
    content: JSON.parse(JSON.stringify(defaultContent)),
  }
  plan.goals = seedGoals(plan)
  return plan
}

// An empty goal set: no goals, no plan text. Goals are added with the goal builder.
export function createBlankPlan(name) {
  const today = isoDay(new Date())
  return {
    id: uuid(),
    name: name || 'New goal set',
    seasonStart: today,
    seasonEnd: addDays(today, 179),
    createdAt: new Date().toISOString(),
    content: { meta: { title: name || 'New goal set', subtitle: '' }, goalStrip: [], ganttMermaid: '', sections: [] },
    goals: [],
  }
}
