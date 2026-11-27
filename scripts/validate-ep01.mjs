import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const releaseMode = process.argv.includes('--release')

const episode = JSON.parse(readFileSync(join(ROOT, 'content/EP01.json'), 'utf8'))
const manifest = JSON.parse(readFileSync(join(ROOT, 'content/ep01_asset_manifest.json'), 'utf8'))

const errors = []

// 1. Canon & Language Lint (U16 no Hanja, U13 no premature term, no modern 해요체)
const hanjaRe = /[\u4E00-\u9FFF]/
const haeyoRe = /(?:해요|예요|이에요|세요|네요|군요|어요|아요)[.!?…"]?$/

function walkStrings(node, path) {
  if (path === 'EP01.languagePolicy') return
  if (typeof node === 'string') {
    if (hanjaRe.test(node)) errors.push(`Hanja detected at ${path}: ${node}`)
    for (const term of episode.languagePolicy.forbiddenTerms ?? []) {
      if (node.includes(term)) errors.push(`Forbidden term "${term}" at ${path}`)
    }
    if (path.includes('scenes') && haeyoRe.test(node.trim())) {
      errors.push(`Modern 해요체 detected at ${path}: ${node}`)
    }
    return
  }
  if (Array.isArray(node)) {
    node.forEach((v, i) => walkStrings(v, `${path}[${i}]`))
  } else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) walkStrings(v, `${path}.${k}`)
  }
}
walkStrings(episode, 'EP01')

if (episode.voiceEnabled !== false) {
  errors.push('voiceEnabled must remain false for the voiceless prototype phase.')
}

// 2. Reference integrity
const panoIds = new Set(episode.panoramas.map((p) => p.id))
const hotspotIds = new Set(episode.hotspots.map((h) => h.id))
const swordIds = new Set(episode.swordCards.map((s) => s.id))
const sceneMap = new Map(episode.scenes.map((s) => [s.id, s]))

if (!sceneMap.has(episode.startSceneId)) {
  errors.push(`Invalid startSceneId: ${episode.startSceneId}`)
}

for (const p of episode.panoramas) {
  if (!manifest.assets[p.assetId]) errors.push(`Missing manifest asset ${p.assetId}`)
  for (const dir of ['front', 'right', 'back', 'left']) {
    const aid = p.basicViewAssetIds?.[dir]
    if (!aid || !manifest.assets[aid]) errors.push(`Missing basicView asset ${dir} for ${p.id}`)
  }
  for (const hid of p.hotspotIds) {
    if (!hotspotIds.has(hid)) errors.push(`Unknown hotspot ${hid} in ${p.id}`)
  }
}

const rad = Math.PI / 180
const dirYaw = { front: 0, right: 90, back: 180, left: -90 }

function projectPoint(point, camera, aspect) {
  const yaw = (point.yaw - camera.yaw) * rad
  const pitch = point.pitch * rad
  const tilt = camera.pitch * rad
  const forward = Math.cos(pitch) * Math.cos(yaw)
  const depth = forward * Math.cos(tilt) + Math.sin(pitch) * Math.sin(tilt)
  if (depth <= 0) return null
  const right = Math.cos(pitch) * Math.sin(yaw)
  const up = Math.sin(pitch) * Math.cos(tilt) - forward * Math.sin(tilt)
  const scale = 0.5 / (depth * Math.tan((camera.hfov * rad) / 2))
  const x = 0.5 + right * scale
  const y = 0.5 - up * scale * aspect
  if (x < 0 || x > 1 || y < 0 || y > 1) return null
  return { x, y }
}

for (const h of episode.hotspots) {
  if (!panoIds.has(h.panoramaId)) errors.push(`Unknown panoramaId ${h.panoramaId} on hotspot ${h.id}`)
  if (h.swordCardId && !swordIds.has(h.swordCardId)) errors.push(`Unknown swordCardId ${h.swordCardId} on ${h.id}`)
  const pos = projectPoint(h, { yaw: dirYaw[h.basicDirection], pitch: -4, hfov: 100 }, 1280 / 960)
  if (!pos || pos.x < 0.08 || pos.x > 0.92 || pos.y < 0.08 || pos.y > 0.92) {
    errors.push(`Hotspot ${h.id} projects outside safe BasicView bounds (${h.basicDirection})`)
  }
  if (releaseMode && h.coordinateStatus !== 'verified') {
    errors.push(`Release gate requires verified coordinateStatus on ${h.id}`)
  }
}

for (const s of episode.scenes) {
  if (s.nextSceneId && !sceneMap.has(s.nextSceneId)) {
    errors.push(`Scene ${s.id} references unknown nextSceneId ${s.nextSceneId}`)
  }
  if (s.mode === '360' && (!s.panoramaId || !panoIds.has(s.panoramaId))) {
    errors.push(`360 scene ${s.id} has invalid panoramaId`)
  }
  const beatIds = new Set(s.beats.map((b) => b.id))
  for (const b of s.beats) {
    if (b.cgAssetId && !manifest.assets[b.cgAssetId]) {
      errors.push(`Beat ${b.id} references unknown cgAssetId ${b.cgAssetId}`)
    }
    if (b.nextBeatId && !beatIds.has(b.nextBeatId)) {
      errors.push(`Beat ${b.id} references unknown nextBeatId ${b.nextBeatId}`)
    }
    for (const opt of b.options ?? []) {
      if (!beatIds.has(opt.nextBeatId)) {
        errors.push(`Choice option ${opt.id} references unknown nextBeatId ${opt.nextBeatId}`)
      }
    }
  }
}

// 3. Asset file existence check
for (const [id, entry] of Object.entries(manifest.assets)) {
  const rel = releaseMode ? entry.final : entry.placeholder
  const abs = join(ROOT, 'public', rel)
  if (!existsSync(abs)) {
    errors.push(`Missing ${releaseMode ? 'final' : 'placeholder'} asset for ${id}: public/${rel}`)
  }
}

if (errors.length) {
  console.error('VALIDATION FAILED:')
  for (const err of errors) console.error(' -', err)
  process.exit(1)
}

console.log(
  `VALIDATION PASSED (${releaseMode ? 'RELEASE' : 'PROTOTYPE'}): ${episode.scenes.length} scenes, ${episode.panoramas.length} panoramas, ${episode.hotspots.length} hotspots, ${Object.keys(manifest.assets).length} assets.`,
)
