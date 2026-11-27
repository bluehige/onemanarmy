export type Direction = 'front' | 'right' | 'back' | 'left'
export type ViewMode = 'panorama' | 'basic'
export type AssetPreference = 'auto' | 'placeholder' | 'final'
export type AssetKind = 'cg' | 'panorama' | 'basic'

export interface View {
  yaw: number
  pitch: number
  hfov: number
}

export interface AssetEntry {
  kind: AssetKind
  width: number
  height: number
  placeholder: string
  final: string
}

export interface AssetManifest {
  episodeId: string
  assets: Record<string, AssetEntry>
}

export interface PanoramaDef {
  id: string
  title: string
  assetId: string
  basicViewAssetIds: Record<Direction, string>
  initialView: View
  hotspotIds: string[]
}

export interface HotspotDef {
  id: string
  panoramaId: string
  yaw: number
  pitch: number
  basicDirection: Direction
  coordinateStatus: 'pending' | 'verified'
  label: string
  observationText: string
  swordCardId: string | null
}

export interface SwordCardDef {
  id: string
  slot: string
  direction: string
  role: string
  appearance: string
  habit: string
  note: string
  unlockSceneId: string
}

export interface ChoiceOption {
  id: string
  label: string
  nextBeatId: string
}

export type BeatType = 'narration' | 'dialogue' | 'choice' | 'interaction' | 'explore360'

export interface BeatDef {
  id: string
  type: BeatType
  speaker?: string
  cgAssetId?: string
  fxCue?: string
  text?: string
  prompt?: string
  options?: ChoiceOption[]
  nextBeatId?: string
  interactionKind?: 'knot_pull' | 'blade_recall'
  actionLabel?: string
  completionText?: string
  guideText?: string
}

export interface SceneDef {
  id: string
  title: string
  location: string
  timeLabel: string
  mode: '2d' | '360'
  panoramaId?: string | null
  preserveViewFrom?: string | null
  requiredObservations?: number
  overloadLevel?: number
  fxCue?: string
  nextSceneId: string | null
  beats: BeatDef[]
}

export interface EpilogueDef {
  title: string
  summary: string
  lines: string[]
  nextEpisodeHook: string
}

export interface EpisodeData {
  episodeId: string
  title: string
  subtitle: string
  canonSource: string
  voiceEnabled: boolean
  languagePolicy: {
    noHanja: boolean
    pastTenseNarration: boolean
    forbiddenTerms: string[]
  }
  startSceneId: string
  panoramas: PanoramaDef[]
  hotspots: HotspotDef[]
  swordCards: SwordCardDef[]
  scenes: SceneDef[]
  epilogue: EpilogueDef
}

export type GamePhase = 'title' | 'playing' | 'epilogue' | 'review360'

export interface LogEntry {
  id: string
  kind: 'narration' | 'dialogue' | 'choice' | 'observation' | 'interaction'
  speaker?: string
  text: string
}

export interface SaveData {
  version: number
  episodeId: string
  phase: GamePhase
  sceneId: string
  beatId: string
  discoveredHotspots: string[]
  unlockedSwords: string[]
  completedInteractions: string[]
  choices: Record<string, string>
  viewByPanorama: Record<string, View>
  logs: LogEntry[]
  completedOnce: boolean
  updatedAt: string
}

export interface UserPreferences {
  viewMode: ViewMode
  reducedMotion: boolean
  assetPreference: AssetPreference
}
