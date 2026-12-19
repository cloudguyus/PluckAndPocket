import * as THREE from 'three'
import { Sfx } from './audio'
import { Hud } from './hud'
import { MoveInput } from './input'
import { FarmSim, type SimEvent } from './sim'
import { clearState, loadState, writeState } from './storage'
import { World } from './world'

const STEP = 1 / 60

export class Game {
  private readonly sim: FarmSim
  private readonly world: World
  private readonly hud: Hud
  private readonly input: MoveInput
  private readonly sfx = new Sfx()
  private raf = 0
  private last = 0
  private acc = 0
  private saveAcc = 0
  private running = false

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement) {
    this.sim = new FarmSim(loadState(localStorage))
    this.sfx.muted = this.sim.state.muted
    this.world = new World(canvas)
    this.hud = new Hud(ui, {
      toggleMute: () => this.toggleMute(),
      buy: (id) => this.buy(id),
      buyBakery: () => this.buyBakery(),
      buyRecipe: (id) => this.buyRecipe(id),
      buyBakeryUpgrade: (id) => this.buyBakeryUpgrade(id),
      buyDock: () => this.buyDock(),
      buyTruckUpgrade: (id) => this.buyTruckUpgrade(id),
      buyFestival: () => this.buyFestival(),
      doubleFarm: () => this.doubleFarm(),
      reset: () => this.reset(),
      keepFarming: () => this.keepFarming(),
    })
    if (this.sim.checkWin()) this.persist()
    this.play(this.sim.drainEvents())
    this.input = new MoveInput(this.hud.stick, this.hud.knob, () => this.engage())
    this.hud.sync(this.sim.state)
    window.addEventListener('resize', this.onResize)
    window.addEventListener('orientationchange', this.onResize)
    window.visualViewport?.addEventListener('resize', this.onResize)
    window.addEventListener('pointerdown', this.engage, { capture: true })
    document.addEventListener('visibilitychange', this.onHide)
    window.addEventListener('pagehide', this.persist)
  }

  start(): void {
    this.running = true
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.frame)
  }

  destroy(): void {
    this.running = false
    cancelAnimationFrame(this.raf)
    this.input.destroy()
    this.world.destroy()
    window.removeEventListener('resize', this.onResize)
    window.removeEventListener('orientationchange', this.onResize)
    window.visualViewport?.removeEventListener('resize', this.onResize)
    window.removeEventListener('pointerdown', this.engage, { capture: true })
    document.removeEventListener('visibilitychange', this.onHide)
    window.removeEventListener('pagehide', this.persist)
  }

  private frame = (now: number): void => {
    if (!this.running) return
    this.raf = requestAnimationFrame(this.frame)
    let dt = Math.min(0.05, (now - this.last) / 1000)
    if (!Number.isFinite(dt) || dt < 0) dt = 0
    this.last = now
    this.acc += dt
    const events: SimEvent[] = []
    let steps = 0
    const paused = this.hud.sheetOpen()
    while (this.acc >= STEP && steps < 4) {
      const wish = paused ? { x: 0, y: 0 } : this.input.read()
      const intent = screenToWorld(wish.x, wish.y, this.world.camera)
      this.sim.tick(STEP, intent.x, intent.z)
      events.push(...this.sim.drainEvents())
      this.acc -= STEP
      steps += 1
    }
    this.play(events)
    this.world.sync(this.sim.state, events, dt)
    this.hud.sync(this.sim.state, dt)
    this.saveAcc += dt
    if (this.saveAcc > 2) {
      this.saveAcc = 0
      this.persist()
    }
  }

  private play(events: readonly SimEvent[]): void {
    for (const event of events) {
      if (event.type === 'harvest' || event.type === 'pickup') this.sfx.harvest()
      else if (event.type === 'stock') this.sfx.stock()
      else if (event.type === 'feed') this.sfx.feed()
      else if (event.type === 'coin' || event.type === 'bank') this.sfx.coin()
      else if (event.type === 'buy') this.sfx.buy()
      else if (event.type === 'ready') this.sfx.ready()
      else if (event.type === 'unlock') {
        this.sfx.unlockPlot()
        this.persist()
      }       else if (event.type === 'upgrade' || event.type === 'expand' || event.type === 'bakery' || event.type === 'dock' || event.type === 'recipe') this.sfx.upgrade()
      else if (event.type === 'act3') {
        this.sfx.unlockPlot()
        this.hud.showAct3Toast()
        this.persist()
      } else if (event.type === 'bakeStart' || event.type === 'bakeDone' || event.type === 'stockBake') this.sfx.bake()
      else if (event.type === 'truckArrive' || event.type === 'truckPark') this.sfx.truck()
      else if (event.type === 'truckLoad') this.sfx.stock()
      else if (event.type === 'truckDone' || event.type === 'truckTimeout') this.sfx.truckDone()
      else if (event.type === 'win') {
        this.sfx.victory()
        this.hud.showWin()
        this.persist()
      }
    }
  }

  private engage = (): void => {
    this.sfx.unlock()
    this.hud.dismissVeil()
  }

  private toggleMute(): void {
    this.sim.state.muted = !this.sim.state.muted
    this.sfx.muted = this.sim.state.muted
    this.sfx.unlock()
    this.persist()
    this.hud.sync(this.sim.state)
  }

  private buy(id: Parameters<FarmSim['buy']>[0]): void {
    if (!this.sim.buy(id)) return
    this.sfx.unlock()
    this.play(this.sim.drainEvents())
    this.persist()
    this.hud.sync(this.sim.state)
  }

  private buyBakery(): void {
    if (!this.sim.buyBakery()) return
    this.sfx.unlock()
    this.play(this.sim.drainEvents())
    this.persist()
    this.hud.sync(this.sim.state)
  }

  private buyRecipe(id: Parameters<FarmSim['buyRecipe']>[0]): void {
    if (!this.sim.buyRecipe(id)) return
    this.sfx.unlock()
    this.play(this.sim.drainEvents())
    this.persist()
    this.hud.sync(this.sim.state)
  }

  private buyBakeryUpgrade(id: Parameters<FarmSim['buyBakeryUpgrade']>[0]): void {
    if (!this.sim.buyBakeryUpgrade(id)) return
    this.sfx.unlock()
    this.play(this.sim.drainEvents())
    this.persist()
    this.hud.sync(this.sim.state)
  }

  private buyDock(): void {
    if (!this.sim.buyDock()) return
    this.sfx.unlock()
    this.play(this.sim.drainEvents())
    this.persist()
    this.hud.sync(this.sim.state)
  }

  private buyTruckUpgrade(id: Parameters<FarmSim['buyTruckUpgrade']>[0]): void {
    if (!this.sim.buyTruckUpgrade(id)) return
    this.sfx.unlock()
    this.play(this.sim.drainEvents())
    this.persist()
    this.hud.sync(this.sim.state)
  }

  private buyFestival(): void {
    if (!this.sim.buyFestival()) return
    this.sfx.unlock()
    this.play(this.sim.drainEvents())
    this.persist()
    this.hud.sync(this.sim.state)
  }

  private doubleFarm(): void {
    if (!this.sim.doubleFarm()) return
    this.sfx.unlock()
    this.play(this.sim.drainEvents())
    this.persist()
    this.hud.sync(this.sim.state)
  }

  private keepFarming(): void {
    this.hud.hideWin()
    this.hud.sync(this.sim.state)
  }

  private reset(): void {
    clearState(localStorage)
    const fresh = new FarmSim()
    this.sim.state.seed = fresh.state.seed
    Object.assign(this.sim.state, fresh.state)
    this.sfx.muted = false
    this.hud.hideWin()
    this.world.clearFx()
    this.persist()
    this.hud.sync(this.sim.state)
  }

  private persist = (): void => {
    writeState(this.sim.state, localStorage)
  }

  private onResize = (): void => {
    this.world.resize()
  }

  private onHide = (): void => {
    if (document.hidden) this.persist()
  }
}

function screenToWorld(x: number, y: number, camera: THREE.Camera): { x: number; z: number } {
  camera.updateMatrixWorld()
  const e = camera.matrixWorld.elements
  let rx = e[0]
  let rz = e[2]
  let fx = -e[8]
  let fz = -e[10]
  const rl = Math.hypot(rx, rz) || 1
  const fl = Math.hypot(fx, fz) || 1
  rx /= rl
  rz /= rl
  fx /= fl
  fz /= fl
  const wx = rx * x + fx * y
  const wz = rz * x + fz * y
  const mag = Math.hypot(wx, wz)
  if (mag < 1e-5) return { x: 0, z: 0 }
  const scale = Math.min(1, Math.hypot(x, y))
  return { x: (wx / mag) * scale, z: (wz / mag) * scale }
}
