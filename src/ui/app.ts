import { ContentCatalog, loadEpisodeCatalog } from '../core/content.ts'
import { FormationFxDirector } from '../core/formationFx.ts'
import {
  advanceBeat,
  chooseOption,
  completeInteraction,
  createInitialSave,
  enterReview360,
  findBeat,
  findScene,
  recordHotspotObservation,
  startEpisode,
  updatePanoramaView,
} from '../core/story.ts'
import {
  backupAndClearSave,
  loadGlobalLedger,
  loadPreferences,
  loadSave,
  writePreferences,
  writeSave,
} from '../core/storage.ts'
import { PanoramaViewer, ViewerLoadError, nearestDirection, normalizeYaw } from '../core/viewer.ts'
import type {
  AssetPreference,
  Direction,
  HotspotDef,
  SaveData,
  UserPreferences,
  View,
} from '../types.ts'

const DIRECTION_LABELS: Record<Direction, string> = {
  front: '남 · 정면',
  right: '동 · 우측',
  back: '북 · 후방',
  left: '서 · 좌측',
}

export class IlinVnApp {
  private catalog!: ContentCatalog
  private save!: SaveData
  private prefs: UserPreferences
  private viewer?: PanoramaViewer
  private fx?: FormationFxDirector
  private activeObservation?: HotspotDef
  private modal: 'none' | 'ledger' | 'logs' | 'settings' | 'corrupted' = 'none'
  private corruptedRaw = ''
  private storageWarning = false
  private currentCgId = ''
  private currentPanoramaId = ''
  private currentBasicDirection: Direction = 'front'
  private lastPlayedFxBeatId = ''
  private dismissed360IntroScenes = new Set<string>()
  private dockHidden = false
  private viewSaveTimer = 0
  private currentYaw = 0

  private readonly stageEl: HTMLDivElement
  private readonly cgImgEl: HTMLImageElement
  private readonly viewerHostEl: HTMLDivElement
  private readonly fxLayerEl: HTMLDivElement
  private readonly compassEl: HTMLDivElement
  private readonly compassLabelEl: HTMLSpanElement
  private readonly intro360El: HTMLDivElement
  private readonly turnLeftBtn: HTMLButtonElement
  private readonly turnRightBtn: HTMLButtonElement
  private readonly topBadgeEl: HTMLSpanElement
  private readonly sceneTitleEl: HTMLSpanElement
  private readonly basicBarEl: HTMLDivElement
  private readonly storyDockEl: HTMLDivElement
  private readonly modalRootEl: HTMLDivElement
  private readonly toastEl: HTMLDivElement

  constructor(private readonly root: HTMLElement) {
    this.prefs = loadPreferences()
    const params = new URLSearchParams(window.location.search)
    const assetParam = params.get('assets')
    if (assetParam === 'placeholder' || assetParam === 'final' || assetParam === 'auto') {
      this.prefs = { ...this.prefs, assetPreference: assetParam as AssetPreference }
    }

    this.root.innerHTML = `
      <div class="vn-shell">
        <header class="vn-topbar">
          <div class="vn-topbar-left">
            <span class="vn-brand">일인합격진</span>
            <span class="vn-scene-title"></span>
            <span class="vn-asset-badge" hidden>임시 시안</span>
          </div>
          <div class="vn-topbar-actions">
            <button type="button" class="vn-chip-btn" data-action="open-ledger"><span class="vn-label-full">백팔검 명부</span><span class="vn-label-short">명부</span></button>
            <button type="button" class="vn-chip-btn" data-action="open-logs">기록</button>
            <button type="button" class="vn-chip-btn" data-action="open-settings">설정</button>
          </div>
        </header>

        <main class="vn-stage">
          <div class="vn-cg-wrap" hidden>
            <img class="vn-cg-img" alt="" />
          </div>
          <div class="vn-360-wrap" hidden></div>
          <div class="fx-layer"></div>

          <div class="vn-compass" hidden>
            <span class="vn-compass-dir">남 · 정면 (0°)</span>
          </div>

          <button type="button" class="vn-pano-turn-btn vn-pano-turn-btn--left" data-action="turn-360" data-delta="-65" aria-label="왼쪽으로 360도 회전" hidden>‹</button>
          <button type="button" class="vn-pano-turn-btn vn-pano-turn-btn--right" data-action="turn-360" data-delta="65" aria-label="오른쪽으로 360도 회전" hidden>›</button>

          <div class="vn-360-intro" hidden>
            <div class="vn-360-intro-card">
              <span class="vn-360-intro-badge">360° 장면 · 진사의 눈</span>
              <div class="vn-360-intro-orb" aria-hidden="true">◄  360°  ►</div>
              <h3 class="vn-360-intro-title">화면을 돌려 사방을 살피시오</h3>
              <p class="vn-360-intro-desc">이 장면은 360도로 회전합니다. 사방에 숨은 단서 인장을 눌러 이연의 판단을 확인해 보시오.</p>
              <button type="button" class="vn-360-intro-btn" data-action="start-360-look">360° 둘러보기 시작</button>
              <div class="vn-360-intro-subs">
                <button type="button" class="vn-360-intro-sub" data-action="turn-360-intro" data-delta="-70">◀ 왼쪽으로 돌리기</button>
                <button type="button" class="vn-360-intro-sub" data-action="turn-360-intro" data-delta="70">오른쪽으로 돌리기 ▶</button>
              </div>
            </div>
          </div>

          <div class="vn-basic-bar" hidden>
            <button type="button" class="vn-dir-btn" data-dir="front">남 · 정면</button>
            <button type="button" class="vn-dir-btn" data-dir="right">동 · 우측</button>
            <button type="button" class="vn-dir-btn" data-dir="back">북 · 후방</button>
            <button type="button" class="vn-dir-btn" data-dir="left">서 · 좌측</button>
          </div>

          <div class="vn-toast" hidden></div>

          <section class="vn-dock" aria-live="polite"></section>
        </main>

        <div class="vn-modal-root" hidden></div>
      </div>
    `

    this.stageEl = this.root.querySelector('.vn-stage')!
    this.cgImgEl = this.root.querySelector('.vn-cg-img')!
    this.viewerHostEl = this.root.querySelector('.vn-360-wrap')!
    this.fxLayerEl = this.root.querySelector('.fx-layer')!
    this.compassEl = this.root.querySelector('.vn-compass')!
    this.compassLabelEl = this.root.querySelector('.vn-compass-dir')!
    this.intro360El = this.root.querySelector('.vn-360-intro')!
    this.turnLeftBtn = this.root.querySelector('.vn-pano-turn-btn--left')!
    this.turnRightBtn = this.root.querySelector('.vn-pano-turn-btn--right')!
    this.topBadgeEl = this.root.querySelector('.vn-asset-badge')!
    this.sceneTitleEl = this.root.querySelector('.vn-scene-title')!
    this.basicBarEl = this.root.querySelector('.vn-basic-bar')!
    this.storyDockEl = this.root.querySelector('.vn-dock')!
    this.modalRootEl = this.root.querySelector('.vn-modal-root')!
    this.toastEl = this.root.querySelector('.vn-toast')!

    this.fx = new FormationFxDirector(this.fxLayerEl)
    this.bindGlobalEvents()
  }

  async init() {
    this.catalog = await loadEpisodeCatalog(import.meta.env.BASE_URL, this.prefs.assetPreference)
    const loaded = loadSave(this.catalog.episode)
    const globalLedger = loadGlobalLedger()

    if (loaded.status === 'corrupted') {
      this.corruptedRaw = loaded.raw
      this.save = {
        ...createInitialSave(this.catalog.episode),
        unlockedSwords: globalLedger,
      }
      this.modal = 'corrupted'
    } else if (loaded.status === 'ok') {
      this.save = {
        ...loaded.data,
        unlockedSwords: [...new Set([...loaded.data.unlockedSwords, ...globalLedger])],
      }
    } else {
      this.save = {
        ...createInitialSave(this.catalog.episode),
        unlockedSwords: globalLedger,
      }
    }

    this.viewer = new PanoramaViewer(this.viewerHostEl, this.catalog, {
      onHotspot: (id) => this.handleHotspotClick(id),
      onViewChange: (view, dir) => this.handleViewChange(view, dir),
      onInteract: () => {
        this.dismissed360IntroScenes.add(this.save.sceneId)
        this.intro360El.hidden = true
      },
      onPlaceholderNotice: (isPlaceholder) => {
        this.topBadgeEl.hidden = !isPlaceholder
      },
      onRendererLost: () => {
        this.prefs = { ...this.prefs, viewMode: 'basic' }
        writePreferences(this.prefs)
        this.showToast('360도 가속이 중단되어 4방향 기본 보기로 전환했습니다.')
        void this.render()
      },
    })

    await this.render()
  }

  private bindGlobalEvents() {
    this.root.addEventListener('click', (e) => {
      const target = e.target as HTMLElement
      const actionEl = target.closest<HTMLElement>('[data-action]')
      if (actionEl) {
        const action = actionEl.dataset.action!
        void this.handleAction(action, actionEl.dataset)
        return
      }
      const dirEl = target.closest<HTMLElement>('[data-dir]')
      if (dirEl) {
        const dir = dirEl.dataset.dir as Direction
        this.currentBasicDirection = dir
        this.currentPanoramaId = ''
        void this.render()
      }
    })

    window.addEventListener('keydown', (e) => {
      if (this.modal !== 'none') {
        if (e.key === 'Escape') {
          this.modal = 'none'
          this.renderModal()
        }
        return
      }
      if (e.key === ' ' || e.key === 'Enter') {
        const activeTag = document.activeElement?.tagName
        if (activeTag === 'BUTTON' || activeTag === 'INPUT' || activeTag === 'SELECT') return
        if (this.save?.phase === 'playing') {
          const scene = findScene(this.catalog.episode, this.save.sceneId)
          const beat = findBeat(scene, this.save.beatId)
          if (beat.type === 'narration' || beat.type === 'dialogue' || beat.type === 'explore360') {
            e.preventDefault()
            void this.handleAction('next-beat', {})
          }
        }
      }
    })
  }

  private persistSave() {
    const ok = writeSave(this.save)
    if (!ok && !this.storageWarning) {
      this.storageWarning = true
      this.showToast('이 브라우저에서는 진행을 저장할 수 없어 임시 상태로 이어갑니다.')
    }
  }

  private showToast(msg: string) {
    this.toastEl.textContent = msg
    this.toastEl.hidden = false
    window.setTimeout(() => {
      this.toastEl.hidden = true
    }, 3400)
  }

  private handleViewChange(view: View, dir: Direction) {
    this.currentYaw = Math.round(normalizeYaw(view.yaw))
    this.compassLabelEl.textContent = `${DIRECTION_LABELS[dir]} (${this.currentYaw}°)`
    if (this.save.phase !== 'playing' && this.save.phase !== 'review360') return
    const scene = findScene(this.catalog.episode, this.save.sceneId)
    if (scene.mode !== '360' || !scene.panoramaId) return
    const panoId = scene.panoramaId
    window.clearTimeout(this.viewSaveTimer)
    this.viewSaveTimer = window.setTimeout(() => {
      this.save = updatePanoramaView(this.save, panoId, view)
      this.persistSave()
    }, 220)
  }

  private handleHotspotClick(hotspotId: string) {
    const hotspot = this.catalog.hotspotById(hotspotId)
    this.save = recordHotspotObservation(this.catalog.episode, this.save, hotspotId)
    this.activeObservation = hotspot
    this.persistSave()
    this.viewer?.refreshHotspotStates(new Set(this.save.discoveredHotspots))
    this.renderDock()
  }

  private async handleAction(action: string, data: DOMStringMap) {
    switch (action) {
      case 'start-new':
        this.activeObservation = undefined
        this.lastPlayedFxBeatId = ''
        this.currentPanoramaId = ''
        this.dockHidden = false
        this.dismissed360IntroScenes.clear()
        this.save = startEpisode(this.catalog.episode, this.save)
        this.persistSave()
        await this.render()
        break
      case 'toggle-dock-hidden':
        this.dockHidden = !this.dockHidden
        this.renderDock()
        break
      case 'start-360-look':
        this.dismissed360IntroScenes.add(this.save.sceneId)
        this.intro360El.hidden = true
        if (this.prefs.viewMode === 'panorama' && !this.prefs.reducedMotion) {
          this.viewer?.lookAt(normalizeYaw(this.currentYaw + 36), -3, 84, false)
        }
        break
      case 'turn-360-intro': {
        this.dismissed360IntroScenes.add(this.save.sceneId)
        this.intro360El.hidden = true
        const delta = Number(data.delta ?? '65')
        this.turn360By(delta)
        break
      }
      case 'turn-360': {
        const delta = Number(data.delta ?? '65')
        this.turn360By(delta)
        break
      }
      case 'resume-game':
        this.save = { ...this.save, phase: 'playing' }
        await this.render()
        break
      case 'next-beat':
        this.activeObservation = undefined
        this.dockHidden = false
        this.save = advanceBeat(this.catalog.episode, this.save)
        this.persistSave()
        await this.render()
        break
      case 'choose-option':
        if (!data.beatId || !data.optionId) return
        this.activeObservation = undefined
        this.dockHidden = false
        this.save = chooseOption(this.catalog.episode, this.save, data.beatId, data.optionId)
        this.persistSave()
        await this.render()
        break
      case 'complete-interaction':
        if (!data.beatId) return
        this.dockHidden = false
        this.save = completeInteraction(this.catalog.episode, this.save, data.beatId)
        this.persistSave()
        await this.render()
        break
      case 'dismiss-obs':
        this.activeObservation = undefined
        this.renderDock()
        break
      case 'toggle-view-mode':
        this.prefs = {
          ...this.prefs,
          viewMode: this.prefs.viewMode === 'panorama' ? 'basic' : 'panorama',
        }
        writePreferences(this.prefs)
        this.currentPanoramaId = ''
        await this.render()
        break
      case 'enter-review-360':
        this.activeObservation = undefined
        this.currentPanoramaId = ''
        this.save = enterReview360(this.catalog.episode, this.save)
        await this.render()
        break
      case 'select-review-scene':
        if (!data.sceneId) return
        this.activeObservation = undefined
        this.currentPanoramaId = ''
        this.save = { ...this.save, sceneId: data.sceneId }
        await this.render()
        break
      case 'return-epilogue':
        this.activeObservation = undefined
        this.save = { ...this.save, phase: 'epilogue' }
        await this.render()
        break
      case 'open-ledger':
        this.modal = 'ledger'
        this.renderModal()
        break
      case 'open-logs':
        this.modal = 'logs'
        this.renderModal()
        break
      case 'open-settings':
        this.modal = 'settings'
        this.renderModal()
        break
      case 'close-modal':
        this.modal = 'none'
        this.renderModal()
        break
      case 'toggle-reduced-motion':
        this.prefs = { ...this.prefs, reducedMotion: !this.prefs.reducedMotion }
        writePreferences(this.prefs)
        this.renderModal()
        break
      case 'set-asset-pref':
        if (data.pref === 'auto' || data.pref === 'placeholder' || data.pref === 'final') {
          this.prefs = { ...this.prefs, assetPreference: data.pref }
          writePreferences(this.prefs)
          window.location.reload()
        }
        break
      case 'reset-corrupted':
        backupAndClearSave(this.corruptedRaw)
        this.corruptedRaw = ''
        this.modal = 'none'
        this.save = createInitialSave(this.catalog.episode)
        this.persistSave()
        await this.render()
        break
    }
  }

  private async showCg(assetId: string) {
    if (this.currentCgId === assetId && !this.cgImgEl.parentElement?.hidden) return
    this.currentCgId = assetId
    const { url, isPlaceholder } = await this.catalog.resolveAssetUrl(assetId)
    this.cgImgEl.src = url
    this.cgImgEl.alt = this.catalog.episode.title
    this.topBadgeEl.hidden = !isPlaceholder && !this.catalog.hasAnyPlaceholderInUse()
  }

  private async showPanorama(panoramaId: string) {
    const panoDef = this.catalog.panoramaById(panoramaId)
    const dir = this.currentBasicDirection
    if (
      this.currentPanoramaId === panoramaId &&
      this.viewer?.current?.mode === this.prefs.viewMode &&
      (this.prefs.viewMode === 'panorama' || this.viewer?.current?.direction === dir)
    ) {
      return
    }

    const baseView = this.save.viewByPanorama[panoramaId] ?? panoDef.initialView
    const view =
      typeof window !== 'undefined' && window.innerWidth <= 640 && !this.save.viewByPanorama[panoramaId]
        ? { ...baseView, hfov: Math.min(baseView.hfov, 78) }
        : baseView
    this.currentPanoramaId = panoramaId
    try {
      await this.viewer!.load(panoramaId, {
        view,
        mode: this.prefs.viewMode,
        direction: dir,
        reducedMotion: this.prefs.reducedMotion,
        foundHotspots: new Set(this.save.discoveredHotspots),
      })
    } catch (err) {
      if (err instanceof ViewerLoadError && err.reason === 'aborted') return
      if (this.prefs.viewMode === 'panorama') {
        this.prefs = { ...this.prefs, viewMode: 'basic' }
        writePreferences(this.prefs)
        this.showToast('360도 환경을 열 수 없어 4방향 기본 보기로 표시합니다.')
        await this.viewer!.load(panoramaId, {
          view,
          mode: 'basic',
          direction: dir,
          reducedMotion: this.prefs.reducedMotion,
          foundHotspots: new Set(this.save.discoveredHotspots),
        })
      }
    }
  }

  private async render() {
    const cgWrap = this.cgImgEl.parentElement as HTMLDivElement
    const scene = findScene(this.catalog.episode, this.save.sceneId)
    const beat = findBeat(scene, this.save.beatId)

    if (this.save.phase === 'title') {
      this.sceneTitleEl.textContent = '제1화'
      cgWrap.hidden = false
      this.viewerHostEl.hidden = true
      this.compassEl.hidden = true
      this.basicBarEl.hidden = true
      this.intro360El.hidden = true
      this.turnLeftBtn.hidden = true
      this.turnRightBtn.hidden = true
      this.currentPanoramaId = ''
      await this.showCg('ep01_cg_title')
    } else if (this.save.phase === 'epilogue') {
      this.sceneTitleEl.textContent = '제1화 완결'
      cgWrap.hidden = false
      this.viewerHostEl.hidden = true
      this.compassEl.hidden = true
      this.basicBarEl.hidden = true
      this.intro360El.hidden = true
      this.turnLeftBtn.hidden = true
      this.turnRightBtn.hidden = true
      this.currentPanoramaId = ''
      await this.showCg('ep01_cg_s06_epilogue_hook')
    } else if (this.save.phase === 'review360' || (scene.mode === '360' && !beat.cgAssetId)) {
      this.sceneTitleEl.textContent = `${scene.title} · ${scene.location}`
      cgWrap.hidden = true
      this.viewerHostEl.hidden = false
      this.compassEl.hidden = false
      const isBasic = this.prefs.viewMode === 'basic'
      this.basicBarEl.hidden = !isBasic
      this.turnLeftBtn.hidden = isBasic
      this.turnRightBtn.hidden = isBasic
      this.intro360El.hidden =
        this.save.phase !== 'playing' || this.dismissed360IntroScenes.has(this.save.sceneId)
      this.updateBasicBarSelection()
      if (scene.panoramaId) {
        await this.showPanorama(scene.panoramaId)
      }
    } else {
      this.sceneTitleEl.textContent = `${scene.title} · ${scene.location}`
      cgWrap.hidden = false
      this.viewerHostEl.hidden = true
      this.compassEl.hidden = true
      this.basicBarEl.hidden = true
      this.intro360El.hidden = true
      this.turnLeftBtn.hidden = true
      this.turnRightBtn.hidden = true
      this.currentPanoramaId = ''
      await this.showCg(beat.cgAssetId ?? 'ep01_cg_s01_descent')
    }

    if (this.save.phase === 'playing') {
      const cue = beat.fxCue ?? (scene.beats[0].id === beat.id ? scene.fxCue : undefined)
      if (cue && this.lastPlayedFxBeatId !== beat.id) {
        this.lastPlayedFxBeatId = beat.id
        this.fx?.trigger(cue, this.prefs.reducedMotion)
      }
    } else {
      this.fx?.clear()
    }

    this.stageEl.dataset.overload =
      this.save.phase === 'playing' && scene.overloadLevel ? String(scene.overloadLevel) : '0'

    this.renderDock()
    this.renderModal()
  }

  private turn360By(delta: number) {
    if (this.prefs.viewMode === 'basic') {
      const order: Direction[] = ['front', 'right', 'back', 'left']
      const idx = order.indexOf(this.currentBasicDirection)
      const nextIdx = (idx + (delta >= 0 ? 1 : -1) + order.length) % order.length
      this.currentBasicDirection = order[nextIdx]
      this.currentPanoramaId = ''
      void this.render()
      return
    }
    const baseYaw = this.viewer?.current?.view.yaw ?? this.currentYaw
    const basePitch = this.viewer?.current?.view.pitch ?? -4
    const baseHfov = this.viewer?.current?.view.hfov ?? 84
    this.viewer?.lookAt(normalizeYaw(baseYaw + delta), basePitch, baseHfov, this.prefs.reducedMotion)
  }

  private updateBasicBarSelection() {
    this.basicBarEl.querySelectorAll<HTMLButtonElement>('[data-dir]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.dir === this.currentBasicDirection)
    })
  }

  private renderDock() {
    if (this.save.phase === 'title') {
      const hasSaved = this.save.logs.length > 0 && !this.save.completedOnce
      this.storyDockEl.innerHTML = `
        <div class="vn-textbox">
          <div class="vn-textbox-body vn-title-card">
            <div class="vn-title-eyebrow">무협 360도 하이브리드 비주얼 노블</div>
            <h1 class="vn-title-main">일인합격진</h1>
            <p class="vn-title-sub">제1화 · 네 자루의 진</p>
            <p class="vn-title-desc">단전이 닫힌 사내가 죽은 이들의 검 백여덟 자루를 수레에 싣고 천목산을 내려왔다. 사방을 에워싸는 진사의 시선으로 첫 싸움을 마주하시오.</p>
            <div class="vn-title-actions">
              ${
                hasSaved
                  ? `<button type="button" class="vn-btn vn-btn--primary" data-action="resume-game">이어하기</button>
                     <button type="button" class="vn-btn" data-action="start-new">처음부터 다시</button>`
                  : `<button type="button" class="vn-btn vn-btn--primary" data-action="start-new">제1화 시작</button>`
              }
            </div>
          </div>
        </div>
      `
      return
    }

    if (this.save.phase === 'epilogue') {
      const { epilogue } = this.catalog.episode
      const foundCount = this.save.discoveredHotspots.length
      const totalObs = this.catalog.episode.hotspots.length
      const swordCount = this.save.unlockedSwords.length
      this.storyDockEl.innerHTML = `
        <div class="vn-textbox">
          <div class="vn-textbox-body vn-epilogue-card">
            <div class="vn-epilogue-head">
              <span class="vn-tag">제1화 완결</span>
              <span class="vn-stat">진사의 기록 ${foundCount}/${totalObs} · 명부 해금 ${swordCount}/4</span>
            </div>
            <h2 class="vn-epilogue-title">${epilogue.title}</h2>
            <p class="vn-epilogue-summary">${epilogue.summary}</p>
            <ul class="vn-epilogue-lines">
              ${epilogue.lines.map((line) => `<li>${line}</li>`).join('')}
            </ul>
            <p class="vn-epilogue-hook">${epilogue.nextEpisodeHook}</p>
            <div class="vn-title-actions">
              <button type="button" class="vn-btn vn-btn--primary" data-action="enter-review-360">360도 장면 다시 둘러보기</button>
              <button type="button" class="vn-btn" data-action="open-ledger">백팔검 명부 보기</button>
              <button type="button" class="vn-btn" data-action="start-new">처음부터 다시</button>
            </div>
          </div>
        </div>
      `
      return
    }

    const obsCard = this.activeObservation
      ? `<div class="vn-obs-banner">
           <div class="vn-obs-head">
             <strong>${this.activeObservation.label}</strong>
             <button type="button" class="vn-inline-btn" data-action="dismiss-obs">닫기</button>
           </div>
           <p>${this.activeObservation.observationText}</p>
         </div>`
      : ''

    if (this.save.phase === 'review360') {
      const panScenes = this.catalog.episode.scenes.filter((s) => s.mode === '360')
      this.storyDockEl.innerHTML = `
        <div class="vn-textbox">
          ${obsCard}
          <div class="vn-textbox-body vn-textbox-body--compact">
            <div class="vn-review-bar">
              <div class="vn-review-tabs">
                ${panScenes
                  .map(
                    (s) =>
                      `<button type="button" class="vn-chip-btn${s.id === this.save.sceneId ? ' is-active' : ''}" data-action="select-review-scene" data-scene-id="${s.id}">${s.title}</button>`,
                  )
                  .join('')}
              </div>
              <div class="vn-review-tools">
                <button type="button" class="vn-chip-btn" data-action="toggle-view-mode">${this.prefs.viewMode === 'panorama' ? '기본 보기' : '360도 보기'}</button>
                <button type="button" class="vn-btn vn-btn--primary" data-action="return-epilogue">완결 화면으로</button>
              </div>
            </div>
          </div>
        </div>
      `
      return
    }

    const scene = findScene(this.catalog.episode, this.save.sceneId)
    const beat = findBeat(scene, this.save.beatId)

    if (this.dockHidden && (beat.type === 'narration' || beat.type === 'dialogue' || beat.type === 'explore360')) {
      this.storyDockEl.innerHTML = `
        <div class="vn-textbox vn-textbox--hidden">
          ${obsCard}
          <button type="button" class="vn-dock-restore" data-action="toggle-dock-hidden">대화창 보기</button>
        </div>
      `
      return
    }

    if (beat.type === 'choice' && beat.options) {
      this.storyDockEl.innerHTML = `
        <div class="vn-textbox">
          ${obsCard}
          <div class="vn-speaker-plate">선택</div>
          <div class="vn-textbox-body">
            <div class="vn-choice-prompt">${beat.prompt ?? ''}</div>
            <div class="vn-choices">
              ${beat.options
                .map(
                  (opt) =>
                    `<button type="button" class="vn-choice-btn" data-action="choose-option" data-beat-id="${beat.id}" data-option-id="${opt.id}">${opt.label}</button>`,
                )
                .join('')}
            </div>
          </div>
        </div>
      `
      return
    }

    if (beat.type === 'interaction') {
      const done = this.save.completedInteractions.includes(beat.id)
      this.storyDockEl.innerHTML = `
        <div class="vn-textbox">
          ${obsCard}
          <div class="vn-speaker-plate">결단</div>
          <div class="vn-textbox-body">
            <p class="vn-text">${done ? beat.completionText : beat.prompt}</p>
            <div class="vn-textbox-footer">
              <span></span>
              ${
                done
                  ? `<button type="button" class="vn-btn vn-btn--primary" data-action="next-beat">다음 ▼</button>`
                  : `<button type="button" class="vn-btn vn-btn--blood" data-action="complete-interaction" data-beat-id="${beat.id}">${beat.actionLabel ?? '실행'}</button>`
              }
            </div>
          </div>
        </div>
      `
      return
    }

    if (beat.type === 'explore360') {
      const pano = scene.panoramaId ? this.catalog.panoramaById(scene.panoramaId) : undefined
      const total = pano?.hotspotIds.length ?? 0
      const foundInScene = pano
        ? pano.hotspotIds.filter((id) => this.save.discoveredHotspots.includes(id)).length
        : 0
      this.storyDockEl.innerHTML = `
        <div class="vn-textbox">
          ${obsCard}
          <div class="vn-speaker-plate">진사의 눈 <span class="vn-plate-stat">${foundInScene}/${total}</span></div>
          <div class="vn-textbox-body">
            <p class="vn-text">${beat.guideText ?? ''}</p>
            <div class="vn-textbox-footer">
              <div class="vn-textbox-tools">
                <button type="button" class="vn-chip-btn" data-action="toggle-dock-hidden">창 숨기기</button>
                <button type="button" class="vn-chip-btn" data-action="toggle-view-mode">${this.prefs.viewMode === 'panorama' ? '기본 보기' : '360도 보기'}</button>
              </div>
              <button type="button" class="vn-btn vn-btn--primary" data-action="next-beat"><span class="vn-label-full">살피기를 마치고 진행 ▼</span><span class="vn-label-short">진행 ▼</span></button>
            </div>
          </div>
        </div>
      `
      return
    }

    this.storyDockEl.innerHTML = `
      <div class="vn-textbox">
        ${obsCard}
        ${beat.speaker ? `<div class="vn-speaker-plate">${beat.speaker}</div>` : ''}
        <div class="vn-textbox-body vn-textbox-body--clickable" data-action="next-beat">
          <p class="vn-text">${beat.text ?? ''}</p>
          <div class="vn-textbox-footer">
            <div class="vn-textbox-tools">
              <button type="button" class="vn-chip-btn" data-action="toggle-dock-hidden">창 숨기기</button>
              ${scene.mode === '360' ? `<button type="button" class="vn-chip-btn" data-action="toggle-view-mode">${this.prefs.viewMode === 'panorama' ? '기본 보기' : '360도'}</button>` : ''}
            </div>
            <button type="button" class="vn-btn vn-btn--primary" data-action="next-beat">다음 ▼</button>
          </div>
        </div>
      </div>
    `
  }

  private renderModal() {
    if (this.modal === 'none') {
      this.modalRootEl.hidden = true
      this.modalRootEl.replaceChildren()
      return
    }

    this.modalRootEl.hidden = false
    if (this.modal === 'corrupted') {
      this.modalRootEl.innerHTML = `
        <div class="vn-modal" role="dialog" aria-modal="true" aria-label="저장 기록 오류">
          <div class="vn-modal-head">
            <h3>저장된 기록을 읽을 수 없습니다</h3>
          </div>
          <p class="vn-modal-desc">손상된 저장 데이터를 백업하고 제1화를 새로 시작할 수 있습니다.</p>
          <div class="vn-modal-actions">
            <button type="button" class="vn-btn vn-btn--primary" data-action="reset-corrupted">새로 시작하기</button>
          </div>
        </div>
      `
      return
    }

    if (this.modal === 'ledger') {
      const unlockedSet = new Set(this.save.unlockedSwords)
      const unlockedBySlot = new Map(
        this.catalog.episode.swordCards
          .filter((s) => unlockedSet.has(s.id))
          .map((s) => [s.slot, s]),
      )

      const gridCells: string[] = []
      for (let tier = 1; tier <= 6; tier++) {
        for (let col = 1; col <= 18; col++) {
          const slot = `${tier}-${String(col).padStart(2, '0')}`
          const card = unlockedBySlot.get(slot)
          gridCells.push(
            `<span class="ledger-slot${card ? ' is-unlocked' : ''}" title="${card ? `${slot} ${card.direction}` : `${slot} 미해금`}">${card ? slot : ''}</span>`,
          )
        }
      }

      const cardsHtml = this.catalog.episode.swordCards
        .map((card) => {
          const ok = unlockedSet.has(card.id)
          return ok
            ? `<article class="ledger-card is-open">
                 <div class="ledger-card-top"><strong>${card.slot}</strong><span>${card.direction} · ${card.role}</span></div>
                 <p class="ledger-app">${card.appearance}</p>
                 <p class="ledger-habit">${card.habit}</p>
                 <p class="ledger-note">${card.note}</p>
               </article>`
            : `<article class="ledger-card is-locked">
                 <div class="ledger-card-top"><strong>${card.slot}</strong><span>잠든 검</span></div>
                 <p class="ledger-habit">사상검진을 펼치거나 해당 검을 살펴보면 기록이 열립니다.</p>
               </article>`
        })
        .join('')

      this.modalRootEl.innerHTML = `
        <div class="vn-modal vn-modal--wide" role="dialog" aria-modal="true" aria-label="백팔검 명부">
          <div class="vn-modal-head">
            <h3>백팔검 명부 — 여섯 단 열여덟 칸</h3>
            <button type="button" class="vn-chip-btn" data-action="close-modal">닫기</button>
          </div>
          <p class="vn-modal-desc">오동나무 검함에 실린 백여덟 자루 중 제1화에서 깨어난 네 자루의 기록입니다.</p>
          <div class="ledger-grid" aria-label="백팔검 격자">${gridCells.join('')}</div>
          <div class="ledger-cards">${cardsHtml}</div>
        </div>
      `
      return
    }

    if (this.modal === 'logs') {
      const items = [...this.save.logs].reverse()
      this.modalRootEl.innerHTML = `
        <div class="vn-modal vn-modal--wide" role="dialog" aria-modal="true" aria-label="진행 기록">
          <div class="vn-modal-head">
            <h3>진행 기록</h3>
            <button type="button" class="vn-chip-btn" data-action="close-modal">닫기</button>
          </div>
          <div class="vn-log-list">
            ${
              items.length
                ? items
                    .map(
                      (item) =>
                        `<div class="vn-log-item vn-log-item--${item.kind}">
                           ${item.speaker ? `<span class="vn-log-speaker">${item.speaker}</span>` : ''}
                           <span class="vn-log-text">${item.text}</span>
                         </div>`,
                    )
                    .join('')
                : '<p class="vn-modal-desc">아직 기록된 내용이 없습니다.</p>'
            }
          </div>
        </div>
      `
      return
    }

    if (this.modal === 'settings') {
      this.modalRootEl.innerHTML = `
        <div class="vn-modal" role="dialog" aria-modal="true" aria-label="보기 설정">
          <div class="vn-modal-head">
            <h3>설정</h3>
            <button type="button" class="vn-chip-btn" data-action="close-modal">닫기</button>
          </div>
          <div class="vn-setting-row">
            <div>
              <strong>360도 보기 방식</strong>
              <p>360도 회전이 어렵거나 화면이 멈출 때 4방향 기본 보기로 바꿉니다.</p>
            </div>
            <button type="button" class="vn-chip-btn" data-action="toggle-view-mode">${this.prefs.viewMode === 'panorama' ? '360도 사용 중' : '기본 보기 사용 중'}</button>
          </div>
          <div class="vn-setting-row">
            <div>
              <strong>움직임 줄이기</strong>
              <p>검선 섬광과 과부하 맥동 효과를 낮춥니다.</p>
            </div>
            <button type="button" class="vn-chip-btn" data-action="toggle-reduced-motion">${this.prefs.reducedMotion ? '켜짐' : '꺼짐'}</button>
          </div>
          <div class="vn-setting-row">
            <div>
              <strong>이미지 소스 모드</strong>
              <p>자동 모드는 최종 아트가 준비된 컷부터 즉시 표시합니다.</p>
            </div>
            <div class="vn-setting-group">
              <button type="button" class="vn-chip-btn${this.prefs.assetPreference === 'auto' ? ' is-active' : ''}" data-action="set-asset-pref" data-pref="auto">자동</button>
              <button type="button" class="vn-chip-btn${this.prefs.assetPreference === 'placeholder' ? ' is-active' : ''}" data-action="set-asset-pref" data-pref="placeholder">임시</button>
              <button type="button" class="vn-chip-btn${this.prefs.assetPreference === 'final' ? ' is-active' : ''}" data-action="set-asset-pref" data-pref="final">최종</button>
            </div>
          </div>
        </div>
      `
    }
  }
}
