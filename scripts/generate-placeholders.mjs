import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const EP01 = JSON.parse(readFileSync(join(ROOT, 'content/EP01.json'), 'utf8'))
const OUT_BASE = join(ROOT, 'public/assets/ep01/placeholder')

mkdirSync(join(OUT_BASE, 'pano'), { recursive: true })
mkdirSync(join(OUT_BASE, 'basic'), { recursive: true })
mkdirSync(join(OUT_BASE, 'cg'), { recursive: true })

const PANO_W = 2048
const PANO_H = 1024

function drawDot(buf, w, h, cx, cy, r, rgb) {
  for (let dy = -r; dy <= r; dy++) {
    const y = (cy + dy + h) % h
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue
      const x = (cx + dx + w) % w
      const idx = (y * w + x) * 3
      buf[idx] = rgb[0]
      buf[idx + 1] = rgb[1]
      buf[idx + 2] = rgb[2]
    }
  }
}

function generatePanoramaPpm(panoDef, hotspots) {
  const buf = Buffer.alloc(PANO_W * PANO_H * 3)
  const isAction = panoDef.id === 'PANO_02'
  const isAfter = panoDef.id === 'PANO_03'

  for (let y = 0; y < PANO_H; y++) {
    const v = y / PANO_H
    const isHorizon = Math.abs(v - 0.5) < 0.003
    const isGridLat = y % 128 === 0
    for (let x = 0; x < PANO_W; x++) {
      const u = x / PANO_W
      const isGridLon = x % 128 === 0
      const idx = (y * PANO_W + x) * 3

      // Bone-paper misty sky above horizon, dark wet stone/earth below
      let r = v < 0.5 ? Math.round(188 - v * 90) : Math.round(52 - (v - 0.5) * 45)
      let g = v < 0.5 ? Math.round(182 - v * 90) : Math.round(48 - (v - 0.5) * 42)
      let b = v < 0.5 ? Math.round(170 - v * 85) : Math.round(44 - (v - 0.5) * 38)

      if (isAction && v < 0.5) {
        r -= 14
        g -= 16
        b -= 16
      } else if (isAfter && v < 0.5) {
        r -= 6
        g -= 4
        b += 4
      }

      if (isHorizon) {
        r = 124
        g = 29
        b = 26
      } else if (isGridLat || isGridLon) {
        r = Math.max(0, r - 22)
        g = Math.max(0, g - 22)
        b = Math.max(0, b - 22)
      }

      // Cardinal markers along horizon (yaw 0, +90, 180, -90)
      if (Math.abs(v - 0.5) < 0.03) {
        const yawDeg = u * 360 - 180
        const nearZero = Math.abs(yawDeg) < 2
        const nearEast = Math.abs(yawDeg - 90) < 2
        const nearWest = Math.abs(yawDeg + 90) < 2
        const nearNorth = Math.abs(Math.abs(yawDeg) - 180) < 2
        if (nearZero) {
          r = 140; g = 34; b = 30
        } else if (nearEast || nearWest || nearNorth) {
          r = 210; g = 198; b = 175
        }
      }

      buf[idx] = r
      buf[idx + 1] = g
      buf[idx + 2] = b
    }
  }

  for (const h of hotspots) {
    const px = Math.round(((h.yaw + 180) / 360) * PANO_W) % PANO_W
    const py = Math.round(((90 - h.pitch) / 180) * PANO_H)
    drawDot(buf, PANO_W, PANO_H, px, py, 20, [236, 230, 218])
    drawDot(buf, PANO_W, PANO_H, px, py, 12, [124, 29, 26])
  }

  const header = Buffer.from(`P6\n${PANO_W} ${PANO_H}\n255\n`, 'ascii')
  return Buffer.concat([header, buf])
}

for (const pano of EP01.panoramas) {
  const hotspots = EP01.hotspots.filter((h) => h.panoramaId === pano.id)
  const ppmPath = join(OUT_BASE, 'pano', `${pano.id.toLowerCase()}.ppm`)
  const jpgPath = join(OUT_BASE, 'pano', `${pano.id.toLowerCase()}.jpg`)
  writeFileSync(ppmPath, generatePanoramaPpm(pano, hotspots))

  execFileSync(
    'ffmpeg',
    ['-y', '-loglevel', 'error', '-i', ppmPath, '-vf', 'scale=4096:2048', '-q:v', '4', jpgPath],
    { stdio: 'inherit' },
  )
  unlinkSync(ppmPath)

  const dirs = [
    ['front', 0],
    ['right', 90],
    ['back', 180],
    ['left', -90],
  ]
  for (const [name, yaw] of dirs) {
    const outBasic = join(OUT_BASE, 'basic', `${pano.id.toLowerCase()}_${name}.jpg`)
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-loglevel',
        'error',
        '-i',
        jpgPath,
        '-vf',
        `v360=e:flat:yaw=${yaw}:pitch=-4:h_fov=100:w=1280:h=960`,
        '-q:v',
        '4',
        outBasic,
      ],
      { stdio: 'inherit' },
    )
  }
}

// Generate 9 placeholder 2D CGs (1920x1080) with subtle Dry Ink & Blood tonal bands
const cgFiles = [
  ['cg_title_rain_cart.jpg', '#25211d'],
  ['cg_s01_descent.jpg', '#2c2722'],
  ['cg_s01_lever.jpg', '#322b25'],
  ['cg_s03_first_blade.jpg', '#2b1e1c'],
  ['cg_s03_deflect.jpg', '#242220'],
  ['cg_s05_split_form.jpg', '#1f1d1b'],
  ['cg_s05_three_stars.jpg', '#311a18'],
  ['cg_s05_burn_letter.jpg', '#261e19'],
  ['cg_s06_epilogue_hook.jpg', '#1c1d20'],
]

for (const [file, color] of cgFiles) {
  const outCg = join(OUT_BASE, 'cg', file)
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      `color=c=${color}:s=1920x1080:d=1`,
      '-vf',
      'drawbox=x=0:y=0:w=1920:h=1080:color=#ece6da@0.06:t=8,drawbox=x=560:y=80:w=800:h=920:color=#7c1d1a@0.18:t=4',
      '-frames:v',
      '1',
      '-q:v',
      '4',
      outCg,
    ],
    { stdio: 'inherit' },
  )
}

console.log('Generated EP01 placeholders: 3 panoramas + 12 basic views + 9 2D CGs.')
