import { useEffect, useState } from 'react'
import { readStored, writeStored } from '../../lib/storage'
import { getVisualizerEngine, type VisualizerSettings } from './VisualizerEngine'

const VIZ_STORAGE_KEY = 'mheu_viz_settings'

const DEFAULT_SETTINGS: VisualizerSettings = {
  animationSpeed: 1,
  blendTime:      2.5,
  cycleSpeed:     45, // 0 = AUTO-SHUFFLE OFF; otherwise seconds between random advances
}

const NUM_KEYS: (keyof VisualizerSettings)[] = [
  'animationSpeed', 'blendTime', 'cycleSpeed',
]

function loadVizSettingsRaw(): Record<string, unknown> {
  try {
    const raw = readStored(VIZ_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

function saveVizSettingsRaw(data: Record<string, unknown>): void {
  writeStored(VIZ_STORAGE_KEY, JSON.stringify({ ...loadVizSettingsRaw(), ...data }))
}

interface UseVizSettings {
  settings: VisualizerSettings
  selectedPreset: string
  updateSettings: (patch: Partial<VisualizerSettings>) => void
  setPreset: (preset: string) => void
  applyPersistedToEngine: (enginePreset: string) => void
}

export function useVizSettings(): UseVizSettings {
  const [settings, setSettings] = useState<VisualizerSettings>(() => {
    const s = loadVizSettingsRaw()
    return {
      animationSpeed: typeof s.animationSpeed === 'number' ? s.animationSpeed : DEFAULT_SETTINGS.animationSpeed,
      blendTime:      typeof s.blendTime      === 'number' ? s.blendTime      : DEFAULT_SETTINGS.blendTime,
      cycleSpeed:     typeof s.cycleSpeed     === 'number' ? s.cycleSpeed     : DEFAULT_SETTINGS.cycleSpeed,
    }
  })
  const [selectedPreset, setSelectedPreset] = useState<string>(() => {
    const s = loadVizSettingsRaw()
    return typeof s.selectedPreset === 'string' ? s.selectedPreset : ''
  })

  // Sync React state with engine-side preset changes (auto-shuffle advances).
  // Do NOT persist: auto-shuffle is ephemeral; only user-driven setPreset persists.
  useEffect(() => {
    const eng = getVisualizerEngine()
    return eng.subscribePresetChange(name => setSelectedPreset(name))
  }, [])

  const updateSettings = (patch: Partial<VisualizerSettings>) => {
    const updated = { ...settings, ...patch }
    setSettings(updated)
    getVisualizerEngine().updateSettings(patch)
    saveVizSettingsRaw({ ...updated, selectedPreset })
  }

  const setPreset = (preset: string) => {
    setSelectedPreset(preset)
    getVisualizerEngine().loadPreset(preset)
    saveVizSettingsRaw({ ...settings, selectedPreset: preset })
  }

  const applyPersistedToEngine = (enginePreset: string) => {
    const stored = loadVizSettingsRaw()
    const eng    = getVisualizerEngine()
    const storedPreset = typeof stored.selectedPreset === 'string' && stored.selectedPreset
    setSelectedPreset(storedPreset || enginePreset)
    if (storedPreset) eng.loadPreset(storedPreset)
    const patch: Partial<VisualizerSettings> = {}
    for (const k of NUM_KEYS) {
      if (typeof stored[k] === 'number') patch[k] = stored[k] as number
    }
    if (Object.keys(patch).length > 0) eng.updateSettings(patch)
  }

  return {
    settings,
    selectedPreset,
    updateSettings,
    setPreset,
    applyPersistedToEngine,
  }
}
