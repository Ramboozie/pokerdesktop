// Reference preflop opening ranges, so your own opens can be compared with published charts.
// These are generic starting points, NOT a live 2/5 exploitative strategy: live games reward wider value
// ranges against stations and tighter 3-bet defence than any solver chart shows. Each entry says where it came from.

export const SEATS = ['UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'SB']

export const RANGE_SOURCES = {
  'preflopwizard-9max': {
    id: 'preflopwizard-9max',
    label: 'PreflopWizard 9-max chart',
    kind: 'Published chart (generic GTO, 100bb)',
    url: 'https://www.preflopwizard.app/blog/preflop-charts',
    note: 'Raise-first-in ranges for full ring at 100bb. Live games are usually deeper, so treat it as a baseline. This chart has no UTG+1 range.',
    ranges: {
      UTG: '22+,ATs+,KTs+,QTs+,JTs,AJo+,KQo',
      MP: '22+,A9s+,KTs+,QTs+,J9s+,T9s,AJo+,KQo',
      HJ: '22+,A7s+,K9s+,Q9s+,J9s+,T9s,98s,ATo+,KJo+',
      CO: '22+,A2s+,K8s+,Q9s+,J8s+,T8s+,97s+,87s,76s,A9o+,KTo+,QJo',
      BTN: '22+,A2s+,K2s+,Q5s+,J7s+,T7s+,96s+,86s+,75s+,65s,54s,A2o+,K8o+,Q9o+,J9o+,T9o',
      SB: '22+,A2s+,K5s+,Q8s+,J8s+,T8s+,97s+,86s+,76s,65s,A2o+,K9o+,QTo+,JTo',
    },
  },
}

// Overall open frequency (% of all hands) from other sources, used to sanity-check the ranges above.
export const FREQUENCY_BENCHMARKS = [
  {
    id: 'gtoranges-live200', label: 'GTO Ranges+ live 200bb 9-max (live rake)', kind: 'Solver-derived',
    url: 'https://thinkgto.com/charts', note: 'No Lojack seat here, so that figure (16.2%) is left out.',
    pct: { UTG: 11.3, 'UTG+1': 12.5, MP: 14, HJ: 19.9, CO: 27.9, BTN: 42.8 },
  },
  {
    id: 'upswing-live', label: 'Upswing live cash 9-handed (3bb opens)', kind: 'Coaching site',
    url: 'https://upswingpoker.com/charts/', note: 'Only UTG and BTN are quoted.',
    pct: { UTG: 10.2, BTN: 40.8 },
  },
]

export const REFERENCE_CAVEAT = 'Reference charts are a baseline, not a rule. A hand outside the chart is not automatically a mistake, especially against loose live players.'
