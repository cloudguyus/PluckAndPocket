const MAX = 58
const DEAD = 12

/**
 * A thumbstick that appears where the finger lands. Screen axes: x right, y up.
 * Arrows and WASD are the desktop path and share that same screen space.
 */
export class MoveInput {
  ax = 0
  ay = 0
  dragging = false

  private pointer: number | null = null
  private originX = 0
  private originY = 0
  private readonly keys = new Set<string>()

  constructor(
    private readonly stick: HTMLElement,
    private readonly knob: HTMLElement,
    private readonly onEngage: () => void,
  ) {
    window.addEventListener('pointerdown', this.onDown)
    window.addEventListener('pointermove', this.onMove)
    window.addEventListener('pointerup', this.onUp)
    window.addEventListener('pointercancel', this.onUp)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.onBlur)
    window.addEventListener('contextmenu', this.onMenu)
  }

  destroy(): void {
    window.removeEventListener('pointerdown', this.onDown)
    window.removeEventListener('pointermove', this.onMove)
    window.removeEventListener('pointerup', this.onUp)
    window.removeEventListener('pointercancel', this.onUp)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.onBlur)
    window.removeEventListener('contextmenu', this.onMenu)
  }

  /** Screen-space wish direction, about -1..1, y up. */
  read(): { x: number; y: number } {
    let x = this.ax
    let y = this.ay
    if (!this.dragging) {
      const left = this.keys.has('a') || this.keys.has('arrowleft') ? 1 : 0
      const right = this.keys.has('d') || this.keys.has('arrowright') ? 1 : 0
      const up = this.keys.has('w') || this.keys.has('arrowup') ? 1 : 0
      const down = this.keys.has('s') || this.keys.has('arrowdown') ? 1 : 0
      x = right - left
      y = up - down
    }
    const mag = Math.hypot(x, y)
    if (mag > 1) return { x: x / mag, y: y / mag }
    return { x, y }
  }

  private onMenu = (event: Event): void => {
    event.preventDefault()
  }

  private onDown = (event: PointerEvent): void => {
    if (event.button !== 0 || this.pointer !== null) return
    if (onChrome(event.target)) return
    this.onEngage()
    this.pointer = event.pointerId
    this.dragging = true
    this.originX = event.clientX
    this.originY = event.clientY
    this.ax = 0
    this.ay = 0
    this.stick.hidden = false
    this.stick.style.transform = `translate(${this.originX}px, ${this.originY}px)`
    this.knob.style.transform = 'translate(0px, 0px)'
    const target = event.target
    if (target instanceof Element && target.setPointerCapture) {
      try {
        target.setPointerCapture(event.pointerId)
      } catch {
        // The pointer can vanish before capture lands.
      }
    }
  }

  private onMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointer) return
    const dx = event.clientX - this.originX
    const dy = event.clientY - this.originY
    const dist = Math.hypot(dx, dy)
    const clamped = Math.min(MAX, dist)
    const angle = Math.atan2(dy, dx)
    this.knob.style.transform = `translate(${Math.cos(angle) * clamped}px, ${Math.sin(angle) * clamped}px)`
    if (dist < DEAD) {
      this.ax = 0
      this.ay = 0
      return
    }
    const mag = Math.min(1, (dist - DEAD) / (MAX - DEAD))
    this.ax = Math.cos(angle) * mag
    this.ay = -Math.sin(angle) * mag
  }

  private onUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointer) return
    this.pointer = null
    this.dragging = false
    this.ax = 0
    this.ay = 0
    this.stick.hidden = true
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (onChrome(event.target) && (event.key === ' ' || event.key === 'Enter')) return
    const key = event.key.toLowerCase()
    if (isMoveKey(key)) event.preventDefault()
    if (!this.keys.has(key)) {
      this.keys.add(key)
      if (isMoveKey(key)) this.onEngage()
    }
  }

  private onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.key.toLowerCase())
  }

  private onBlur = (): void => {
    this.keys.clear()
    this.pointer = null
    this.dragging = false
    this.ax = 0
    this.ay = 0
    this.stick.hidden = true
  }
}

function onChrome(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('button, a, .sheet, .scrim, input, label'))
}

function isMoveKey(key: string): boolean {
  return key === 'arrowleft' || key === 'arrowright' || key === 'arrowup' || key === 'arrowdown' || key === 'w' || key === 'a' || key === 's' || key === 'd'
}
