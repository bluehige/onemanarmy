import type { EpisodeData, SaveData, UserPreferences } from '../types.ts'
import { SAVE_VERSION, findBeat, findScene } from './story.ts'

const SAVE_KEY = 'ilin360.save.EP01.v1'
const PREF_KEY = 'ilin360.prefs.v1'
const LEDGER_KEY = 'ilin360.ledger.v1'

export type SaveLoadResult =
  | { status: 'empty' }
  | { status: 'ok'; data: SaveData }
  | { status: 'corrupted'; raw: string }

export function validateSaveData(episode: EpisodeData, data: unknown): data is SaveData {
  if (!data || typeof data !== 'object') return false
  const s = data as Partial<SaveData>
  if (s.version !== SAVE_VERSION || s.episodeId !== episode.episodeId) return false
  if (s.phase !== 'title' && s.phase !== 'playing' && s.phase !== 'epilogue' && s.phase !== 'review360') return false
  if (typeof s.sceneId !== 'string' || typeof s.beatId !== 'string') return false
  if (!Array.isArray(s.discoveredHotspots) || !Array.isArray(s.unlockedSwords) || !Array.isArray(s.completedInteractions)) {
    return false
  }
  if (!s.choices || typeof s.choices !== 'object' || !s.viewByPanorama || typeof s.viewByPanorama !== 'object') {
    return false
  }
  if (typeof s.updatedAt !== 'string' || Number.isNaN(Date.parse(s.updatedAt))) return false
  try {
    const scene = findScene(episode, s.sceneId)
    findBeat(scene, s.beatId)
  } catch {
    return false
  }
  return true
}

export function loadSave(episode: EpisodeData, storage: Storage | undefined = safeLocalStorage()): SaveLoadResult {
  if (!storage) return { status: 'empty' }
  try {
    const raw = storage.getItem(SAVE_KEY)
    if (!raw) return { status: 'empty' }
    const parsed = JSON.parse(raw) as unknown
    if (!validateSaveData(episode, parsed)) return { status: 'corrupted', raw }
    return { status: 'ok', data: parsed }
  } catch {
    const raw = storage.getItem(SAVE_KEY) ?? ''
    return raw ? { status: 'corrupted', raw } : { status: 'empty' }
  }
}

export function writeSave(save: SaveData, storage: Storage | undefined = safeLocalStorage()): boolean {
  if (!storage) return false
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(save))
    writeGlobalLedger(save.unlockedSwords, storage)
    return true
  } catch {
    return false
  }
}

export function backupAndClearSave(raw: string, storage: Storage | undefined = safeLocalStorage()): boolean {
  if (!storage) return false
  try {
    storage.setItem(`${SAVE_KEY}.backup.${Date.now()}`, raw)
    storage.removeItem(SAVE_KEY)
    return true
  } catch {
    return false
  }
}

export function loadGlobalLedger(storage: Storage | undefined = safeLocalStorage()): string[] {
  if (!storage) return []
  try {
    const raw = storage.getItem(LEDGER_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function writeGlobalLedger(unlockedSwords: string[], storage: Storage | undefined = safeLocalStorage()): void {
  if (!storage) return
  try {
    const prev = loadGlobalLedger(storage)
    const merged = [...new Set([...prev, ...unlockedSwords])]
    storage.setItem(LEDGER_KEY, JSON.stringify(merged))
  } catch {
    // Ignore storage quota failure
  }
}

export function loadPreferences(storage: Storage | undefined = safeLocalStorage()): UserPreferences {
  const prefersReduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const defaults: UserPreferences = {
    viewMode: 'panorama',
    reducedMotion: prefersReduced,
    assetPreference: 'auto',
  }
  if (!storage) return defaults
  try {
    const raw = storage.getItem(PREF_KEY)
    if (!raw) return defaults
    const parsed = JSON.parse(raw) as Partial<UserPreferences>
    return {
      viewMode: parsed.viewMode === 'basic' ? 'basic' : 'panorama',
      reducedMotion: typeof parsed.reducedMotion === 'boolean' ? parsed.reducedMotion : defaults.reducedMotion,
      assetPreference:
        parsed.assetPreference === 'placeholder' || parsed.assetPreference === 'final'
          ? parsed.assetPreference
          : 'auto',
    }
  } catch {
    return defaults
  }
}

export function writePreferences(prefs: UserPreferences, storage: Storage | undefined = safeLocalStorage()): void {
  if (!storage) return
  try {
    storage.setItem(PREF_KEY, JSON.stringify(prefs))
  } catch {
    // Ignore
  }
}

function safeLocalStorage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined
  } catch {
    return undefined
  }
}
