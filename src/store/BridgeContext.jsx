import { createContext, useContext, useMemo, useState } from 'react'
import {
  readLivePokerAppData, readImportedData, storeImportedData, clearImportedData,
  parseBackupFile, aggregateByMonth, enrichHands, SAMPLE_DATA_URL,
} from '../lib/pokerBridge.js'

const BridgeContext = createContext(null)

export function BridgeProvider({ children }) {
  const live = readLivePokerAppData()
  const [imported, setImported] = useState(() => readImportedData())

  const source = live ? 'live' : imported ? 'import' : 'none'
  const data = live || imported || { sessions: [], hands: [], tells: [] }

  const monthlyStats = useMemo(() => aggregateByMonth(data.sessions, data.hands), [data])
  const hands = useMemo(() => enrichHands(data.sessions, data.hands), [data])

  const importBackup = async (file) => {
    const text = await file.text()
    const parsed = parseBackupFile(text)
    storeImportedData(parsed)
    setImported(parsed)
  }

  const loadSample = async () => {
    const res = await fetch(SAMPLE_DATA_URL)
    if (!res.ok) throw new Error('Sample data file not found.')
    const parsed = parseBackupFile(await res.text())
    storeImportedData(parsed)
    setImported(parsed)
  }

  const clearImport = () => {
    clearImportedData()
    setImported(null)
  }

  return (
    <BridgeContext.Provider value={{
      source, sessions: data.sessions, handsRaw: data.hands, tells: data.tells,
      hands, monthlyStats, importBackup, loadSample, clearImport,
      isSample: source === 'import' && !!data.isSample,
    }}>
      {children}
    </BridgeContext.Provider>
  )
}

export const useBridge = () => {
  const ctx = useContext(BridgeContext)
  if (!ctx) throw new Error('useBridge must be used within BridgeProvider')
  return ctx
}
