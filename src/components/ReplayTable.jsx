import Card, { CardBack } from './Card.jsx'
import { POSITION_COLORS } from '../constants/gameConstants.js'

const money = (n) => `$${Math.round(n * 100) / 100}`
const BOARD_STREETS = ['flop', 'turn', 'river']
const BOARD_SLOTS = { flop: 3, turn: 1, river: 1 }
const SEAT_HALF_W = 52, SEAT_HALF_H = 88      // half the size of a seat, in px

const ORDER = ['preflop', 'flop', 'turn', 'river']
const streetDealt = (step, street) => step.kind !== 'deal' && ORDER.indexOf(street) <= ORDER.indexOf(step.street)

// The board as five slots: dealt cards face up, streets not reached yet empty, and reached streets whose
// cards were not logged shown as "?".
function Board({ step }) {
  return (
    <div className="flex items-center justify-center gap-1.5 sm:gap-2" aria-label="Board">
      {BOARD_STREETS.map(street => {
        const cards = step.board[street] || []
        const dealt = streetDealt(step, street)
        return (
          <div key={street} className="flex gap-1 sm:gap-1.5 [&:not(:first-child)]:ml-1">
            {Array.from({ length: BOARD_SLOTS[street] }, (_, i) =>
              cards[i] ? <Card key={i} card={cards[i]} size="lg" /> : <CardBack key={i} size="lg" unknown={dealt} />)}
          </div>
        )
      })}
    </div>
  )
}

function Seat({ seat, hand, step, isHero, cards, showCards, compact }) {
  const folded = step.folded.includes(seat)
  const allIn = step.allIn.includes(seat)
  const acting = step.actor === seat
  const next = step.toAct === seat
  const bet = step.streetBets[seat] || 0
  const stack = step.stacks[seat]
  const posCls = POSITION_COLORS[seat] || 'bg-gray-700/20 text-gray-400 border-gray-600/40'

  return (
    <div className={`rounded-xl border px-2.5 py-2 bg-gray-900/95 transition-all ${compact ? 'w-full min-w-0' : 'min-w-[6rem]'}
      ${acting ? 'border-amber-400 ring-2 ring-amber-400/40' : next ? 'border-emerald-400/70 ring-1 ring-emerald-400/30' : isHero ? 'border-blue-500/50' : 'border-gray-700'}
      ${folded ? 'opacity-45' : ''}`}>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded-md border ${posCls}`}>{seat}</span>
        {isHero && <span className="text-[10px] font-semibold uppercase tracking-wide text-blue-300">You</span>}
      </div>
      <div className="flex gap-1 justify-center min-h-[2.25rem] items-center">
        {cards && cards.length
          ? cards.map((c, i) => (showCards || isHero ? <Card key={i} card={c} /> : <CardBack key={i} />))
          : <><CardBack unknown /><CardBack unknown /></>}
      </div>
      <div className="mt-1.5 text-center text-[11px] leading-tight min-h-[1.9rem]">
        {folded ? <span className="text-gray-500 font-semibold">Folded</span>
          : allIn ? <span className="text-amber-300 font-bold">ALL-IN</span>
          : next ? <span className="text-emerald-300 font-semibold">To act</span> : null}
        {stack != null && !folded && <div className="text-gray-500">{money(stack)} behind</div>}
      </div>
      {bet > 0 && <div className="mt-1 text-center"><span className="inline-block px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-200 text-[11px] font-bold">{money(bet)}</span></div>}
    </div>
  )
}

// Seats are drawn clockwise round an oval with you at the bottom. On narrow screens they stack in a grid instead.
export default function ReplayTable({ hand, replay, step, showVillainCards }) {
  const { seats, ctx } = replay
  const cardsFor = (seat) => (seat === hand.position
    ? hand.heroCards
    : (hand.villainHands && hand.villainHands[seat] && hand.villainHands[seat].length ? hand.villainHands[seat]
      : (seats.filter(s => s !== hand.position).length === 1 ? hand.villainCards : null)))

  const center = (
    <div className="flex flex-col items-center gap-3 text-center">
      <div>
        <div className="text-[11px] uppercase tracking-wide text-emerald-200/70">Pot</div>
        <div className="text-2xl sm:text-3xl font-bold text-white">{money(step.pot)}</div>
        {step.kind === 'result' && step.refund > 0 && <div className="text-xs text-gray-400">{money(step.refund)} uncalled, returned</div>}
        {step.kind === 'result' && step.sidePots.length > 0 && <div className="text-xs text-gray-400">side pots: {step.sidePots.map(money).join(', ')}</div>}
      </div>
      <Board step={step} />
    </div>
  )

  const seatEl = (seat, compact) => (
    <Seat key={seat} seat={seat} hand={hand} step={step} isHero={seat === hand.position} cards={cardsFor(seat)} showCards={showVillainCards} compact={compact} />
  )

  const n = seats.length
  return (
    <>
      {/* wide screens: round the table. Seats sit on an oval inset by half a seat on every side, so they always stay inside the box. */}
      <div className="hidden sm:block relative w-full max-w-3xl mx-auto h-[32rem]">
        <div className="absolute inset-[64px_36px] rounded-[50%] bg-emerald-900/30 border-2 border-emerald-800/60 shadow-inner" />
        <div className="absolute inset-0 flex items-center justify-center">{center}</div>
        <div className="absolute" style={{ top: SEAT_HALF_H, bottom: SEAT_HALF_H, left: SEAT_HALF_W, right: SEAT_HALF_W }}>
          {seats.map((seat, i) => {
            const theta = (Math.PI / 2) + (i * 2 * Math.PI) / n
            const x = 50 + 50 * Math.cos(theta), y = 50 + 50 * Math.sin(theta)
            return <div key={seat} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${y}%` }}>{seatEl(seat, false)}</div>
          })}
        </div>
      </div>

      {/* narrow screens: board and pot, then seats in a grid */}
      <div className="sm:hidden">
        <div className="rounded-2xl bg-emerald-900/30 border border-emerald-800/60 py-4 px-2 mb-3">{center}</div>
        <div className="grid grid-cols-2 gap-2 min-w-0">{seats.map(seat => seatEl(seat, true))}</div>
      </div>
      <span className="sr-only">{ctx.players.length} players in this hand</span>
    </>
  )
}
