import { SUIT_BY_ID } from '../constants/cardConstants.js'

const SIZES = {
  md: 'min-w-[26px] px-1 h-7 text-sm',
  lg: 'min-w-[28px] px-1 h-9 text-sm sm:min-w-[30px] sm:h-10 sm:text-base lg:min-w-[34px] lg:px-1.5',
  xl: 'min-w-[48px] px-1.5 h-14 text-2xl sm:min-w-[56px] sm:h-16 sm:text-3xl',
  xxl: 'min-w-[58px] px-2 h-[4.5rem] text-3xl sm:min-w-[72px] sm:h-24 sm:text-4xl',
}

export default function Card({ card, size = 'md' }) {
  if (!card) return null
  const suit = SUIT_BY_ID[card.suit]
  return (
    <span className={`inline-flex items-center justify-center rounded-md bg-gray-800 border border-gray-700 font-bold ${SIZES[size] || SIZES.md}`}>
      {card.rank}<span className={suit?.cls}>{suit?.sym}</span>
    </span>
  )
}

// A face-down or not-recorded card, same size as a real one.
export function CardBack({ size = 'md', unknown = false }) {
  return (
    <span className={`inline-flex items-center justify-center rounded-md border font-bold ${SIZES[size] || SIZES.md} ${unknown ? 'border-dashed border-gray-700 text-gray-600 bg-transparent' : 'border-gray-700 bg-gray-700/40 text-gray-500'}`}>
      {unknown ? '?' : ''}
    </span>
  )
}
