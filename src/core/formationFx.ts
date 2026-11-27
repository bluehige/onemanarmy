export class FormationFxDirector {
  private timer = 0

  constructor(private readonly layer: HTMLElement) {}

  trigger(cue: string | undefined, reducedMotion: boolean) {
    window.clearTimeout(this.timer)
    this.layer.replaceChildren()
    this.layer.className = 'fx-layer'
    if (!cue) return

    if (cue === 'overload_01') {
      this.layer.classList.add('is-overload-01')
      if (reducedMotion) this.layer.classList.add('is-reduced')
      this.timer = window.setTimeout(() => this.clear(), 1500)
      return
    }

    if (cue === 'yangui_slash' || cue === 'samjae_strike') {
      const title = cue === 'yangui_slash' ? '양의분검' : '삼재추성'
      const svg =
        cue === 'yangui_slash'
          ? `<svg viewBox="0 0 800 450" class="fx-svg" aria-hidden="true">
              <path d="M90 360 L710 110" class="fx-slash fx-slash--ink"/>
              <path d="M120 115 L690 340" class="fx-slash fx-slash--steel"/>
              <path d="M190 250 L620 205" class="fx-slash fx-slash--blood"/>
            </svg>`
          : `<svg viewBox="0 0 800 450" class="fx-svg" aria-hidden="true">
              <path d="M400 28 L400 420" class="fx-slash fx-slash--ink"/>
              <path d="M110 80 L400 225" class="fx-slash fx-slash--steel"/>
              <path d="M690 85 L400 225" class="fx-slash fx-slash--steel"/>
              <path d="M400 410 L400 225" class="fx-slash fx-slash--blood"/>
            </svg>`

      this.layer.innerHTML = `${svg}<div class="fx-calli" aria-hidden="true">${title}</div>`
      this.layer.classList.add('is-strike')
      if (reducedMotion) this.layer.classList.add('is-reduced')
      this.timer = window.setTimeout(() => this.clear(), reducedMotion ? 700 : 1250)
    }
  }

  clear() {
    window.clearTimeout(this.timer)
    this.layer.className = 'fx-layer'
    this.layer.replaceChildren()
  }
}
