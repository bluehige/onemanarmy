import type { BeatDef, EpisodeData, LogEntry, SaveData, SceneDef, View } from '../types.ts'

export const SAVE_VERSION = 1

export function createInitialSave(episode: EpisodeData): SaveData {
  const firstScene = findScene(episode, episode.startSceneId)
  return {
    version: SAVE_VERSION,
    episodeId: episode.episodeId,
    phase: 'title',
    sceneId: firstScene.id,
    beatId: firstScene.beats[0].id,
    discoveredHotspots: [],
    unlockedSwords: [],
    completedInteractions: [],
    choices: {},
    viewByPanorama: {},
    logs: [],
    completedOnce: false,
    updatedAt: new Date().toISOString(),
  }
}

export function findScene(episode: EpisodeData, sceneId: string): SceneDef {
  const scene = episode.scenes.find((s) => s.id === sceneId)
  if (!scene) throw new Error(`Unknown scene: ${sceneId}`)
  return scene
}

export function findBeat(scene: SceneDef, beatId: string): BeatDef {
  const beat = scene.beats.find((b) => b.id === beatId)
  if (!beat) throw new Error(`Unknown beat ${beatId} in scene ${scene.id}`)
  return beat
}

export function appendLog(save: SaveData, entry: LogEntry): SaveData {
  if (save.logs.some((item) => item.id === entry.id)) return save
  const logs = [...save.logs, entry]
  return { ...save, logs: logs.slice(-120) }
}

export function startEpisode(episode: EpisodeData, previous?: SaveData): SaveData {
  const fresh = createInitialSave(episode)
  const firstScene = findScene(episode, episode.startSceneId)
  const firstBeat = firstScene.beats[0]
  let next: SaveData = {
    ...fresh,
    phase: 'playing',
    unlockedSwords: previous?.unlockedSwords ? [...previous.unlockedSwords] : [],
    completedOnce: previous?.completedOnce ?? false,
    updatedAt: new Date().toISOString(),
  }
  if (firstBeat.text) {
    next = appendLog(next, {
      id: `beat:${firstBeat.id}`,
      kind: firstBeat.type === 'dialogue' ? 'dialogue' : 'narration',
      speaker: firstBeat.speaker,
      text: firstBeat.text,
    })
  }
  return next
}

export function enterReview360(episode: EpisodeData, save: SaveData): SaveData {
  const first360 = episode.scenes.find((s) => s.mode === '360')
  if (!first360) return save
  return {
    ...save,
    phase: 'review360',
    sceneId: first360.id,
    updatedAt: new Date().toISOString(),
  }
}

export function advanceBeat(episode: EpisodeData, save: SaveData): SaveData {
  if (save.phase !== 'playing') return save
  const scene = findScene(episode, save.sceneId)
  const idx = scene.beats.findIndex((b) => b.id === save.beatId)
  if (idx === -1) throw new Error(`Beat ${save.beatId} not found in ${scene.id}`)

  const current = scene.beats[idx]
  if (current.type === 'choice' && !save.choices[current.id]) return save
  if (current.type === 'interaction' && !save.completedInteractions.includes(current.id)) return save

  let nextBeat: BeatDef | undefined
  if (current.nextBeatId) {
    nextBeat = findBeat(scene, current.nextBeatId)
  } else if (idx + 1 < scene.beats.length) {
    nextBeat = scene.beats[idx + 1]
  }

  if (nextBeat) {
    let next: SaveData = {
      ...save,
      beatId: nextBeat.id,
      updatedAt: new Date().toISOString(),
    }
    if (nextBeat.text) {
      next = appendLog(next, {
        id: `beat:${nextBeat.id}`,
        kind: nextBeat.type === 'dialogue' ? 'dialogue' : 'narration',
        speaker: nextBeat.speaker,
        text: nextBeat.text,
      })
    }
    return next
  }

  if (scene.nextSceneId) {
    const nextScene = findScene(episode, scene.nextSceneId)
    const first = nextScene.beats[0]
    let viewByPanorama = save.viewByPanorama
    if (nextScene.mode === '360' && nextScene.panoramaId && nextScene.preserveViewFrom) {
      const inherited = save.viewByPanorama[nextScene.preserveViewFrom]
      if (inherited && !viewByPanorama[nextScene.panoramaId]) {
        viewByPanorama = { ...viewByPanorama, [nextScene.panoramaId]: inherited }
      }
    }
    let next: SaveData = {
      ...save,
      sceneId: nextScene.id,
      beatId: first.id,
      viewByPanorama,
      updatedAt: new Date().toISOString(),
    }
    if (first.text) {
      next = appendLog(next, {
        id: `beat:${first.id}`,
        kind: first.type === 'dialogue' ? 'dialogue' : 'narration',
        speaker: first.speaker,
        text: first.text,
      })
    }
    return next
  }

  return {
    ...save,
    phase: 'epilogue',
    completedOnce: true,
    updatedAt: new Date().toISOString(),
  }
}

export function chooseOption(episode: EpisodeData, save: SaveData, beatId: string, optionId: string): SaveData {
  const scene = findScene(episode, save.sceneId)
  const beat = findBeat(scene, beatId)
  const opt = beat.options?.find((o) => o.id === optionId)
  if (!opt) throw new Error(`Option ${optionId} not found on beat ${beatId}`)
  const target = findBeat(scene, opt.nextBeatId)

  let next: SaveData = {
    ...save,
    beatId: target.id,
    choices: { ...save.choices, [beatId]: optionId },
    updatedAt: new Date().toISOString(),
  }
  next = appendLog(next, {
    id: `choice:${beatId}`,
    kind: 'choice',
    text: `선택 — ${opt.label}`,
  })
  if (target.text) {
    next = appendLog(next, {
      id: `beat:${target.id}`,
      kind: target.type === 'dialogue' ? 'dialogue' : 'narration',
      speaker: target.speaker,
      text: target.text,
    })
  }
  return next
}

export function completeInteraction(episode: EpisodeData, save: SaveData, beatId: string): SaveData {
  const scene = findScene(episode, save.sceneId)
  const beat = findBeat(scene, beatId)
  if (beat.type !== 'interaction') return save
  const completedInteractions = save.completedInteractions.includes(beatId)
    ? save.completedInteractions
    : [...save.completedInteractions, beatId]

  let unlockedSwords = save.unlockedSwords
  if (beat.interactionKind === 'knot_pull' && !unlockedSwords.includes('sword_1_01')) {
    unlockedSwords = [...unlockedSwords, 'sword_1_01']
  } else if (beat.interactionKind === 'blade_recall') {
    const four = ['sword_1_01', 'sword_1_02', 'sword_2_01', 'sword_2_02']
    const merged = new Set([...unlockedSwords, ...four])
    unlockedSwords = [...merged]
  }

  let next: SaveData = {
    ...save,
    completedInteractions,
    unlockedSwords,
    updatedAt: new Date().toISOString(),
  }
  if (beat.completionText) {
    next = appendLog(next, {
      id: `interaction:${beatId}`,
      kind: 'interaction',
      text: beat.completionText,
    })
  }
  return next
}

export function recordHotspotObservation(episode: EpisodeData, save: SaveData, hotspotId: string): SaveData {
  const hotspot = episode.hotspots.find((h) => h.id === hotspotId)
  if (!hotspot) return save

  const discoveredHotspots = save.discoveredHotspots.includes(hotspotId)
    ? save.discoveredHotspots
    : [...save.discoveredHotspots, hotspotId]

  const unlockedSwords =
    hotspot.swordCardId && !save.unlockedSwords.includes(hotspot.swordCardId)
      ? [...save.unlockedSwords, hotspot.swordCardId]
      : save.unlockedSwords

  let next: SaveData = {
    ...save,
    discoveredHotspots,
    unlockedSwords,
    updatedAt: new Date().toISOString(),
  }

  next = appendLog(next, {
    id: `obs:${hotspot.id}`,
    kind: 'observation',
    speaker: hotspot.label,
    text: hotspot.observationText,
  })
  return next
}

export function updatePanoramaView(save: SaveData, panoramaId: string, view: View): SaveData {
  return {
    ...save,
    viewByPanorama: {
      ...save.viewByPanorama,
      [panoramaId]: view,
    },
    updatedAt: new Date().toISOString(),
  }
}
