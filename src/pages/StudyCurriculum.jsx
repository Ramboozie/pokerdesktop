import { usePlans } from '../store/PlanContext.jsx'
import SectionRenderer from '../components/SectionRenderer.jsx'

// Read-only for now: surfaces the curriculum/roadmap sections already defined
// in the active plan. Edit them on Dashboard > Plan.
const STUDY_SECTION_IDS = ['clp-roadmap', 'phase1-curriculum', 'phase2-curriculum', 'phase3-curriculum']

export default function StudyCurriculum() {
  const { activePlan } = usePlans()
  const sections = activePlan.content.sections.filter(s => STUDY_SECTION_IDS.includes(s.id))

  return (
    <div>
      <p className="text-gray-500 text-sm mb-6">Curriculum pulled from "{activePlan.name}". Edit it on the Goals page.</p>

      {sections.length === 0 ? (
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-10 text-center text-gray-500">No curriculum sections found on this plan.</div>
      ) : (
        sections.map(section => (
          <SectionRenderer key={section.id} section={section} editing={false} onMutate={() => {}} onTitleChange={() => {}} />
        ))
      )}
    </div>
  )
}
