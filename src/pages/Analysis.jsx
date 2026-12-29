import { Outlet, useSearchParams, useNavigate, Link } from 'react-router-dom'
import TabBar from '../components/TabBar.jsx'
import { useBridge } from '../store/BridgeContext.jsx'
import { handSummaryLine } from '../lib/handContext.js'
import { X, PlayCircle } from 'lucide-react'
import Card from '../components/Card.jsx'

const TABS = [
  { to: '/analysis/equity', label: 'Equity calculator' },
  { to: '/analysis/similar', label: 'Similar spots' },
  { to: '/analysis/reference', label: 'Reference ranges' },
]

// Hands picker + loaded-hand strip shared by every analysis tool. The loaded
// hand is carried in the URL (?hand=<id>&street=<street>) so deep links from
// the replayer and the hand detail work, and each tool reads the same params.
export default function Analysis() {
  const { hands } = useBridge()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const handId = params.get('hand')
  const street = params.get('street') || 'river'
  const hand = handId ? hands.find((h) => h.id === handId) : null

  const recent = [...hands]
    .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0))
    .slice(0, 200)

  const loadHand = (id) => {
    if (!id) return
    params.set('hand', id)
    if (!params.get('street')) params.set('street', 'river')
    setParams(params, { replace: true })
  }

  const setStreet = (s) => {
    params.set('street', s)
    setParams(params, { replace: true })
  }

  const clear = () => {
    params.delete('hand')
    params.delete('street')
    setParams(params, { replace: true })
  }

  return (
    <div>
      <header className="mb-4">
        <h1 className="text-2xl font-bold text-white">Analysis</h1>
        <p className="text-gray-500 text-sm mt-1">Hand analysis tools. Load a hand to prefill the inputs, or work standalone.</p>
      </header>

      <div className="bg-gray-900 border border-gray-800 rounded-2xl p-3 mb-4 flex flex-wrap items-center gap-2">
        <select
          value=""
          onChange={(e) => loadHand(e.target.value)}
          className="bg-gray-800 border border-gray-700 rounded-lg text-xs text-gray-300 px-2 py-1.5 max-w-[16rem]"
        >
          <option value="">Load a hand…</option>
          {recent.map((h) => (
            <option key={h.id} value={h.id}>{handSummaryLine(h)}</option>
          ))}
        </select>

        {hand && (
          <>
            <div className="flex items-center gap-1.5 text-xs text-gray-300">
              <span className="text-gray-500">{new Date(hand.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
              <span className="font-semibold text-white">{hand.position}</span>
              {(hand.heroCards || []).map((c, i) => <Card key={i} card={c} />)}
              {hand.result && <span className={hand.result === 'won' ? 'text-emerald-400' : hand.result === 'lost' ? 'text-red-400' : 'text-gray-400'}>{hand.result}</span>}
            </div>
            <div className="flex items-center gap-1 text-xs">
              <span className="text-gray-500 mr-1">as of</span>
              {['preflop', 'flop', 'turn', 'river'].map((s) => (
                <button
                  key={s}
                  onClick={() => setStreet(s)}
                  className={`px-2 py-1 rounded-lg capitalize ${street === s ? 'bg-emerald-600/20 text-emerald-400 border border-emerald-600/30' : 'text-gray-400 border border-transparent hover:text-gray-200'}`}
                >
                  {s}
                </button>
              ))}
            </div>
            <Link
              to={`/replay/${hand.id}`}
              className="flex items-center gap-1 text-xs text-gray-400 hover:text-emerald-300 ml-auto"
            >
              <PlayCircle size={13} /> Replayer
            </Link>
            <button onClick={clear} aria-label="Clear loaded hand" className="text-gray-500 hover:text-gray-200">
              <X size={15} />
            </button>
          </>
        )}
      </div>

      <TabBar tabs={TABS.map((t) => ({ ...t, to: `${t.to}${params.toString() ? `?${params}` : ''}` }))} />
      <Outlet />
    </div>
  )
}
