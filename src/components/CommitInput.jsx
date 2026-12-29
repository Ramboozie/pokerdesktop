import { useEffect, useState } from 'react'

// A text / number / date input that keeps its own text while you type and saves when you leave the field
// (or press Enter), so editing a goal does not re-save it on every keystroke.
export default function CommitInput({ value, onCommit, multiline = false, className = '', ...rest }) {
  const [text, setText] = useState(value ?? '')
  useEffect(() => { setText(value ?? '') }, [value])
  const commit = () => { if (text !== (value ?? '')) onCommit(text) }
  const common = {
    value: text,
    onChange: e => setText(e.target.value),
    onBlur: commit,
    className: `bg-gray-950 border border-gray-800 rounded-lg px-2.5 py-1.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-emerald-600 [color-scheme:dark] ${className}`,
    ...rest,
  }
  return multiline
    ? <textarea {...common} />
    : <input {...common} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
}
