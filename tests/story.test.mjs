import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import test from 'node:test'
import {
  advanceBeat,
  chooseOption,
  completeInteraction,
  createInitialSave,
  recordHotspotObservation,
  startEpisode,
} from '../src/core/story.ts'
import { validateSaveData } from '../src/core/storage.ts'

const ROOT = resolve(import.meta.dirname, '..')
const EP01 = JSON.parse(readFileSync(join(ROOT, 'content/EP01.json'), 'utf8'))

function playFullEpisode(pickS01, pickS05, inspectAllHotspots) {
  let save = startEpisode(EP01)
  if (inspectAllHotspots) {
    for (const h of EP01.hotspots) {
      save = recordHotspotObservation(EP01, save, h.id)
    }
  }

  let guard = 0
  while (save.phase === 'playing') {
    guard += 1
    assert.ok(guard < 200, 'Infinite loop detected while stepping EP01')
    const scene = EP01.scenes.find((s) => s.id === save.sceneId)
    const beat = scene.beats.find((b) => b.id === save.beatId)

    if (beat.type === 'choice') {
      const optId = beat.id === 'B01_06' ? pickS01 : pickS05
      save = chooseOption(EP01, save, beat.id, optId)
    } else if (beat.type === 'interaction') {
      save = completeInteraction(EP01, save, beat.id)
      save = advanceBeat(EP01, save)
    } else {
      save = advanceBeat(EP01, save)
    }
  }
  return save
}

test('EP01 completes cleanly with 0 hotspot observations (non-blocking rule)', () => {
  const result = playFullEpisode('OPT_S01_CART', 'OPT_S05_GAP', false)
  assert.equal(result.phase, 'epilogue')
  assert.equal(result.completedOnce, true)
  assert.equal(result.discoveredHotspots.length, 0)
  assert.equal(result.unlockedSwords.length, 4)
  assert.equal(validateSaveData(EP01, result), true)
})

test('EP01 completes all 4 choice combinations and records all 11 observations', () => {
  for (const s01 of ['OPT_S01_CART', 'OPT_S01_BOY']) {
    for (const s05 of ['OPT_S05_GAP', 'OPT_S05_BREATH']) {
      const result = playFullEpisode(s01, s05, true)
      assert.equal(result.phase, 'epilogue')
      assert.equal(result.discoveredHotspots.length, 11)
      assert.equal(result.unlockedSwords.length, 4)
    }
  }
})

test('corrupted save data fails validation safely', () => {
  const initial = createInitialSave(EP01)
  assert.equal(validateSaveData(EP01, initial), true)
  assert.equal(validateSaveData(EP01, { ...initial, sceneId: 'INVALID' }), false)
  assert.equal(validateSaveData(EP01, { ...initial, version: 999 }), false)
})
