import episodeJson from '../../content/EP01.json' with { type: 'json' }
import manifestJson from '../../content/ep01_asset_manifest.json' with { type: 'json' }
import type {
  AssetEntry,
  AssetManifest,
  AssetPreference,
  EpisodeData,
  HotspotDef,
  PanoramaDef,
  SceneDef,
  SwordCardDef,
} from '../types.ts'

export class ContentCatalog {
  private readonly scenesMap = new Map<string, SceneDef>()
  private readonly panosMap = new Map<string, PanoramaDef>()
  private readonly hotspotsMap = new Map<string, HotspotDef>()
  private readonly swordsMap = new Map<string, SwordCardDef>()
  private readonly resolvedUrls = new Map<string, string>()
  private readonly usingPlaceholderIds = new Set<string>()

  constructor(
    readonly episode: EpisodeData,
    readonly manifest: AssetManifest,
    readonly baseUrl: string,
    readonly preference: AssetPreference = 'auto',
  ) {
    for (const s of episode.scenes) this.scenesMap.set(s.id, s)
    for (const p of episode.panoramas) this.panosMap.set(p.id, p)
    for (const h of episode.hotspots) this.hotspotsMap.set(h.id, h)
    for (const sw of episode.swordCards) this.swordsMap.set(sw.id, sw)
  }

  sceneById(id: string): SceneDef {
    const s = this.scenesMap.get(id)
    if (!s) throw new Error(`Unknown scene: ${id}`)
    return s
  }

  panoramaById(id: string): PanoramaDef {
    const p = this.panosMap.get(id)
    if (!p) throw new Error(`Unknown panorama: ${id}`)
    return p
  }

  hotspotById(id: string): HotspotDef {
    const h = this.hotspotsMap.get(id)
    if (!h) throw new Error(`Unknown hotspot: ${id}`)
    return h
  }

  swordById(id: string): SwordCardDef {
    const sw = this.swordsMap.get(id)
    if (!sw) throw new Error(`Unknown sword card: ${id}`)
    return sw
  }

  assetEntry(id: string): AssetEntry {
    const entry = this.manifest.assets[id]
    if (!entry) throw new Error(`Unknown asset id: ${id}`)
    return entry
  }

  private toAbsoluteUrl(relativePath: string): string {
    return new URL(relativePath, new URL(this.baseUrl, document.baseURI)).href
  }

  async resolveAssetUrl(id: string): Promise<{ url: string; isPlaceholder: boolean }> {
    const entry = this.assetEntry(id)
    const cached = this.resolvedUrls.get(id)
    if (cached) {
      return { url: cached, isPlaceholder: this.usingPlaceholderIds.has(id) }
    }

    if (this.preference === 'placeholder') {
      const url = this.toAbsoluteUrl(entry.placeholder)
      this.resolvedUrls.set(id, url)
      this.usingPlaceholderIds.add(id)
      return { url, isPlaceholder: true }
    }

    if (this.preference === 'final') {
      const url = this.toAbsoluteUrl(entry.final)
      this.resolvedUrls.set(id, url)
      return { url, isPlaceholder: false }
    }

    const finalUrl = this.toAbsoluteUrl(entry.final)
    const exists = await probeImage(finalUrl)
    if (exists) {
      this.resolvedUrls.set(id, finalUrl)
      return { url: finalUrl, isPlaceholder: false }
    }

    const placeholderUrl = this.toAbsoluteUrl(entry.placeholder)
    this.resolvedUrls.set(id, placeholderUrl)
    this.usingPlaceholderIds.add(id)
    return { url: placeholderUrl, isPlaceholder: true }
  }

  hasAnyPlaceholderInUse(): boolean {
    return this.usingPlaceholderIds.size > 0
  }
}

function probeImage(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image()
    let settled = false
    const done = (ok: boolean) => {
      if (settled) return
      settled = true
      img.onload = null
      img.onerror = null
      resolve(ok)
    }
    img.onload = () => done(img.naturalWidth > 0)
    img.onerror = () => done(false)
    img.src = url
  })
}

export async function loadEpisodeCatalog(baseUrl: string, preference: AssetPreference): Promise<ContentCatalog> {
  const episode = episodeJson as unknown as EpisodeData
  const manifest = manifestJson as unknown as AssetManifest
  return new ContentCatalog(episode, manifest, baseUrl, preference)
}
