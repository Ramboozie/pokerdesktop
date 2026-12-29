import { useRef, useEffect } from 'react'

// Lightweight contentEditable span. Only editable when `editing` is true;
// otherwise renders as plain text. Enter commits; Shift+Enter inserts a new line.
// Line breaks are preserved (innerText on save, pre-wrap on display).
const MULTILINE = { whiteSpace: 'pre-wrap' }

export default function EditableText({ value, editing, onCommit, className = '', as = 'span' }) {
  const ref = useRef(null)
  const Tag = as

  useEffect(() => {
    if (ref.current && ref.current.innerText !== value) ref.current.innerText = value
  }, [value])

  if (!editing) return <Tag className={className} style={MULTILINE}>{value}</Tag>

  return (
    <Tag
      ref={ref}
      className={className}
      style={MULTILINE}
      contentEditable
      suppressContentEditableWarning
      onBlur={() => onCommit(ref.current.innerText.trim())}
      onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ref.current.blur() } }}
    >
      {value}
    </Tag>
  )
}
