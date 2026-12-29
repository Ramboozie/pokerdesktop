import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { PlanProvider } from './store/PlanContext.jsx'
import { BridgeProvider } from './store/BridgeContext.jsx'
import { FilterProvider } from './store/FilterContext.jsx'
import { ReferenceProvider } from './store/ReferenceContext.jsx'
import Sidebar from './components/Sidebar.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Goals from './pages/Goals.jsx'
import GoalDetail from './pages/GoalDetail.jsx'
import Replay from './pages/Replay.jsx'
import Hands from './pages/Hands.jsx'
import Study from './pages/Study.jsx'
import StudyCurriculum from './pages/StudyCurriculum.jsx'
import StudyNotes from './pages/StudyNotes.jsx'
import Equity from './pages/Equity.jsx'
import Analysis from './pages/Analysis.jsx'
import SimilarSpots from './pages/SimilarSpots.jsx'
import Reference from './pages/Reference.jsx'

export default function App() {
  return (
    <BridgeProvider>
      <PlanProvider>
        <FilterProvider>
        <ReferenceProvider>
        <BrowserRouter>
          <div className="min-h-dvh flex flex-col md:flex-row bg-gray-950">
            <Sidebar />
            <main className="flex-1 min-w-0 w-full max-w-[2200px] mx-auto px-4 sm:px-6 lg:px-8 2xl:px-12 py-5 sm:py-6 md:py-8">
              <Routes>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/goals" element={<Goals />} />
                <Route path="/goals/:goalId" element={<GoalDetail />} />
                <Route path="/plan" element={<Navigate to="/goals" replace />} />
                <Route path="/dashboard/plan" element={<Navigate to="/goals" replace />} />
                <Route path="/stats" element={<Navigate to="/dashboard" replace />} />
                <Route path="/hands" element={<Hands />} />
                <Route path="/replay/:handId" element={<Replay />} />
                <Route path="/study" element={<Study />}>
                  <Route index element={<StudyCurriculum />} />
                  <Route path="notes" element={<StudyNotes />} />
                </Route>
                <Route path="/study/equity" element={<Navigate to="/analysis/equity" replace />} />
                <Route path="/analysis" element={<Analysis />}>
                  <Route index element={<Navigate to="/analysis/equity" replace />} />
                  <Route path="equity" element={<Equity />} />
                  <Route path="similar" element={<SimilarSpots />} />
                  <Route path="reference" element={<Reference />} />
                </Route>
              </Routes>
            </main>
          </div>
        </BrowserRouter>
        </ReferenceProvider>
        </FilterProvider>
      </PlanProvider>
    </BridgeProvider>
  )
}
