// Mirrors pokerapp's constants (src/constants/gameConstants.js) so hand data
// read from pokerapp renders with the same labels/colors here.
export const POSITIONS = ['SB', 'BB', 'UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN']

export const POSITION_COLORS = {
  BTN:     'bg-emerald-500/20 text-emerald-400 border-emerald-500/40',
  CO:      'bg-blue-500/20 text-blue-400 border-blue-500/40',
  HJ:      'bg-sky-500/20 text-sky-400 border-sky-500/40',
  MP:      'bg-purple-500/20 text-purple-400 border-purple-500/40',
  'UTG+1': 'bg-yellow-500/20 text-yellow-400 border-yellow-500/40',
  UTG:     'bg-yellow-500/20 text-yellow-400 border-yellow-500/40',
  BB:      'bg-orange-500/20 text-orange-400 border-orange-500/40',
  SB:      'bg-orange-500/20 text-orange-400 border-orange-500/40',
}

export const RESULT_STYLES = {
  won:    { label: 'Won',    bg: 'bg-emerald-600', text: 'text-emerald-400' },
  lost:   { label: 'Lost',   bg: 'bg-red-600',     text: 'text-red-400'     },
  chopped:{ label: 'Chop',   bg: 'bg-amber-600',   text: 'text-amber-400'   },
  folded:          { label: 'Folded',   bg: 'bg-gray-600',   text: 'text-gray-400'   },
  'bluff-success': { label: 'Bluff \u2713', bg: 'bg-purple-600', text: 'text-purple-400' },
  'bluff-fail':    { label: 'Bluff \u2717', bg: 'bg-rose-700',   text: 'text-rose-400'   },
}

export const TELL_CATEGORY_COLOR = {
  physical: 'bg-purple-500/20 text-purple-400 border-purple-500/40',
  timing:   'bg-cyan-500/20 text-cyan-400 border-cyan-500/40',
  verbal:   'bg-orange-500/20 text-orange-400 border-orange-500/40',
  sizing:   'bg-yellow-500/20 text-yellow-400 border-yellow-500/40',
}
