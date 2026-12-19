import * as THREE from 'three'
import { BAKERY_COST, DOCK_COST, RECIPES, displayBadgeText, displayCap } from './bakery'
import { orderProgressText } from './bakerySim'
import { PAD_LABEL, PLOTS, standBadgeText, standCap } from './economy'
import {
  ANIMALS,
  ANIMALS_NORTH,
  BAKERY_BODY,
  BAKERY_PAD,
  BOARD,
  CASHIER_POINT,
  COOP_BODY,
  COOP_BODY_NORTH,
  CROPS,
  CROPS_NORTH,
  DISPLAY_POINT,
  DOCK_BODY,
  DOCK_PAD,
  FEEDERS,
  PADS,
  SCARECROW,
  STAND_BODY,
  TRUCK_PARK,
  fenceRect,
} from './layout'
import type { FarmState, SimEvent } from './sim'
import { EXPAND_PLOT_IDS, ITEM_IDS, RECIPE_IDS, type GoodId, type ItemId, type PlotId, type RecipeId } from './types'

const SKY = 0x9fd4f5

interface Rig {
  group: THREE.Group
  bob: THREE.Group
  legL: THREE.Object3D
  legR: THREE.Object3D
  armL: THREE.Object3D
  armR: THREE.Object3D
  stack: THREE.Group
  items: THREE.Mesh[]
  key: string
}

interface CropView {
  plant: THREE.Group
  weeds: THREE.Object3D
  shown: number
  pop: number
  phase: number
}

interface PadView {
  group: THREE.Group
  ring: THREE.Object3D
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  tex: THREE.CanvasTexture
  paid: number
}

interface Mote {
  mesh: THREE.Mesh
  life: number
  vy: number
  vx: number
  vz: number
}

interface StandBadge {
  sprite: THREE.Sprite
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  tex: THREE.CanvasTexture
}

interface FloatNote {
  sprite: THREE.Sprite
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  tex: THREE.CanvasTexture
  life: number
}

/** Goods sit on the road-facing shelf, in front of the awning, then in the open crates. */
const STAND_SPOTS: readonly { x: number; y: number; z: number }[] = [
  ...[0, 1, 2].flatMap((layer) =>
    [0, 1, 2, 3].map((col) => ({
      x: -0.63 + col * 0.42,
      y: 0.9 + layer * 0.22,
      z: -0.82,
    })),
  ),
  { x: -1.12, y: 0.36, z: -0.76 },
  { x: -1.12, y: 0.58, z: -0.76 },
  { x: 1.12, y: 0.36, z: -0.76 },
  { x: 1.12, y: 0.58, z: -0.76 },
]

const ITEM_MAT: Record<GoodId, THREE.Material> = {
  hay: new THREE.MeshLambertMaterial({ color: 0xf0c14a }),
  corn: new THREE.MeshLambertMaterial({ color: 0xf2c21b }),
  flower: new THREE.MeshLambertMaterial({ color: 0xf27caa }),
  berry: new THREE.MeshLambertMaterial({ color: 0xc23b78 }),
  egg: new THREE.MeshLambertMaterial({ color: 0xf6f1e6 }),
  milk: new THREE.MeshLambertMaterial({ color: 0xf7f7f5 }),
  cornbread: new THREE.MeshLambertMaterial({ color: 0xe0b15a }),
  berryTart: new THREE.MeshLambertMaterial({ color: 0xd45a86 }),
  sweetCustard: new THREE.MeshLambertMaterial({ color: 0xf3e0a8 }),
  countryPie: new THREE.MeshLambertMaterial({ color: 0xc9844a }),
  harvestFeast: new THREE.MeshLambertMaterial({ color: 0xd9783a }),
}

const ITEM_GEO: Record<GoodId, THREE.BufferGeometry> = {
  hay: new THREE.BoxGeometry(0.22, 0.09, 0.16),
  corn: new THREE.CapsuleGeometry(0.07, 0.1, 3, 6),
  flower: new THREE.SphereGeometry(0.09, 8, 6),
  berry: new THREE.SphereGeometry(0.08, 8, 6),
  egg: new THREE.SphereGeometry(0.08, 8, 6),
  milk: new THREE.CylinderGeometry(0.05, 0.06, 0.16, 7),
  cornbread: new THREE.BoxGeometry(0.2, 0.1, 0.14),
  berryTart: new THREE.CylinderGeometry(0.1, 0.1, 0.06, 8),
  sweetCustard: new THREE.CylinderGeometry(0.08, 0.09, 0.1, 8),
  countryPie: new THREE.CylinderGeometry(0.12, 0.12, 0.07, 8),
  harvestFeast: new THREE.BoxGeometry(0.22, 0.1, 0.16),
}

const DISPLAY_SPOTS: readonly { x: number; y: number; z: number }[] = [0, 1, 2].flatMap((row) =>
  [0, 1, 2, 3].map((col) => ({
    x: -0.36 + col * 0.24,
    y: 0.42 + row * 0.2,
    z: 0.08,
  })),
)

export class World {
  readonly scene = new THREE.Scene()
  readonly camera: THREE.OrthographicCamera
  readonly renderer: THREE.WebGLRenderer
  private readonly sun: THREE.DirectionalLight
  private readonly player: Rig
  private readonly hands: Rig[]
  private readonly bakers: Rig[]
  private readonly customers: Rig[]
  private readonly cashier: Rig
  private readonly crops = new Map<string, CropView>()
  private readonly pads: PadView[] = []
  private readonly coinPool: THREE.Mesh[] = []
  private readonly motes: Mote[] = []
  private readonly notes: FloatNote[] = []
  private readonly eggs = new Map<string, THREE.Object3D>()
  private readonly chickens: THREE.Group[] = []
  private readonly cows: THREE.Group[] = []
  private cropBits: THREE.Object3D[] = []
  private coop: THREE.Group
  private pasture: THREE.Group
  private coopNorth: THREE.Group | null = null
  private pastureNorth: THREE.Group | null = null
  private fence: THREE.InstancedMesh | null = null
  private trees: THREE.Group[] = []
  private readonly standGoods: THREE.Mesh[] = []
  private readonly displayGoods: THREE.Mesh[] = []
  private bakery: THREE.Group
  private displayCase: THREE.Group
  private dock: THREE.Group
  private truck: THREE.Group
  private bakeryPad: THREE.Group
  private dockPad: THREE.Group
  private bakeryBadge: StandBadge
  private truckBadge: StandBadge
  private bakeryLabel = '\0'
  private truckLabel = '\0'
  private displayKey = ''
  private readonly focus = new THREE.Vector3(0.15, 0, -0.2)
  private readonly look = new THREE.Vector3()
  private readonly camGoal = new THREE.Vector3()
  private readonly dprCap: number
  private standKey = ''
  private standLabel = '\0'
  private readonly standBadge: StandBadge
  private reduced: boolean
  private time = 0
  private cashierHop = 0
  private farmDoubled = false
  private viewHalf = 5.15

  constructor(canvas: HTMLCanvasElement) {
    const coarse = window.matchMedia('(pointer: coarse)').matches
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    this.dprCap = coarse ? 1.5 : 2
    const shadow = coarse ? 512 : 1024

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.setClearColor(SKY, 1)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap

    this.scene.background = new THREE.Color(SKY)
    this.scene.fog = new THREE.Fog(SKY, 26, 52)

    this.camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 80)
    this.scene.add(new THREE.HemisphereLight(0xd7f0ff, 0x6eae4a, 0.72))
    this.scene.add(new THREE.AmbientLight(0xfff4e4, 0.28))
    this.sun = new THREE.DirectionalLight(0xfff1d2, 1.85)
    this.sun.position.set(8, 16, 5)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(shadow, shadow)
    this.sun.shadow.camera.near = 1
    this.sun.shadow.camera.far = 40
    this.sun.shadow.camera.left = -10
    this.sun.shadow.camera.right = 10
    this.sun.shadow.camera.top = 10
    this.sun.shadow.camera.bottom = -10
    this.sun.shadow.bias = -0.0006
    this.sun.shadow.normalBias = 0.03
    this.scene.add(this.sun)
    this.scene.add(this.sun.target)

    this.buildGround()
    this.buildFence(false)
    this.buildTrees(false)
    this.scene.add(buildStand())
    this.scene.add(buildBoard())
    this.scene.add(buildScarecrow())
    this.bakery = buildBakery()
    this.displayCase = buildDisplayCase()
    this.dock = buildDock()
    this.truck = buildTruck()
    this.bakeryPad = buildBuyPad('bakery', BAKERY_PAD.x, BAKERY_PAD.z, 'Bakery', String(BAKERY_COST))
    this.dockPad = buildBuyPad('dock', DOCK_PAD.x, DOCK_PAD.z, 'Loading Dock', String(DOCK_COST))
    this.scene.add(this.bakery, this.displayCase, this.dock, this.truck, this.bakeryPad, this.dockPad)
    this.bakery.visible = false
    this.displayCase.visible = false
    this.dock.visible = false
    this.truck.visible = false
    this.bakeryPad.visible = false
    this.dockPad.visible = false
    this.coop = buildCoop(COOP_BODY.x, COOP_BODY.z)
    this.scene.add(this.coop)
    this.pasture = buildPasture(FEEDERS.pasture.x, FEEDERS.pasture.z, FEEDERS.coop.x, FEEDERS.coop.z)
    this.scene.add(this.pasture)
    this.buildCrops(CROPS)
    this.buildAnimals(ANIMALS)
    this.buildPads()
    this.player = makePerson({ shirt: 0x3d8ebf, pants: 0x3a4e86, hat: 0xf0d36b, skin: 0xf0c3a0, pack: true })
    this.scene.add(this.player.group)
    this.hands = [0x3c9a62, 0x2f8f7b, 0x6aaa3a].map((shirt) => {
      const rig = makePerson({ shirt, pants: 0x35543a, hat: 0xd8a24a, skin: 0xf0c3a0, pack: true, band: 0x2d6b2a })
      rig.group.visible = false
      this.scene.add(rig.group)
      return rig
    })
    this.bakers = [0xf4efe4, 0xfff4dc, 0xf7e7c8].map((shirt) => {
      const rig = makePerson({ shirt, pants: 0x6a4a32, hat: 0xf7f1e4, skin: 0xf0c3a0, pack: true, apron: 0xe8d2a8, tallHat: true })
      rig.group.visible = false
      this.scene.add(rig.group)
      return rig
    })
    this.customers = [0xd4654a, 0x7a6bb5, 0x3aa0b8, 0xe0a15a, 0xc47a4a, 0x5b8f6a, 0xb85a7a, 0x4a7ab8, 0xd4a04a, 0x6a5aa8, 0x3a9a88, 0xc46858].map((shirt) => {
      const rig = makePerson({ shirt, pants: 0x4d4458, hat: 0xf4efe4, skin: 0xf0c3a0, pack: false })
      rig.group.visible = false
      this.scene.add(rig.group)
      return rig
    })
    this.cashier = makePerson({
      shirt: 0xf7f1e4,
      pants: 0x3a4e86,
      hat: 0xc4473a,
      skin: 0xf0c3a0,
      pack: false,
      apron: 0xd4533c,
    })
    this.cashier.group.visible = false
    this.scene.add(this.cashier.group)
    this.buildCoinPool()
    this.buildMotes()
    this.buildNotes()
    this.buildStandGoods()
    const stand = this.scene.children.find((child) => child.name === 'stand')
    if (!stand) throw new Error('stand')
    this.standBadge = buildStandBadge(stand)
    this.bakeryBadge = buildWorldBadge(this.bakery, 2.55)
    this.truckBadge = buildWorldBadge(this.truck, 2.15)
    this.buildDisplayGoods()
    this.resize()
  }

  resize(): void {
    const canvas = this.renderer.domElement
    const width = canvas.clientWidth || window.innerWidth
    const height = canvas.clientHeight || window.innerHeight
    if (width < 2 || height < 2) return
    const dpr = Math.min(window.devicePixelRatio || 1, this.dprCap)
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(width, height, false)
    const aspect = width / height
    const halfW = this.viewHalf
    if (aspect < 1) {
      this.camera.left = -halfW
      this.camera.right = halfW
      this.camera.top = halfW / aspect
      this.camera.bottom = -halfW / aspect
    } else {
      this.camera.top = halfW
      this.camera.bottom = -halfW
      this.camera.left = -halfW * aspect
      this.camera.right = halfW * aspect
    }
    this.camera.updateProjectionMatrix()
  }

  sync(state: FarmState, events: readonly SimEvent[], dt: number): void {
    this.time += dt
    if (state.farmDoubled !== this.farmDoubled) this.rebuildYard(state.farmDoubled)
    for (const event of events) this.onEvent(state, event)
    this.syncCrops(state, dt)
    this.syncPads(state)
    this.syncActors(state)
    this.syncCoins(state)
    this.syncStand(state)
    this.syncBakeryWorld(state)
    this.syncAnimals(state)
    this.coop.visible = state.plots.coop.unlocked
    this.pasture.visible = state.plots.pasture.unlocked
    if (this.coopNorth) this.coopNorth.visible = state.plots.coop2.unlocked
    if (this.pastureNorth) this.pastureNorth.visible = state.plots.pasture2.unlocked
    this.cashier.group.visible = state.upgrades.cashier > 0 || state.upgrades.autoBank > 0
    if (this.cashier.group.visible) {
      this.cashierHop = Math.max(0, this.cashierHop - dt)
      poseRig(this.cashier, this.time * 2, false, 0, this.reduced)
      this.cashier.group.position.set(CASHIER_POINT.x, this.cashierHop * 0.18, CASHIER_POINT.z)
    }
    this.syncMotes(dt)
    this.syncNotes(dt)
    this.follow(state, dt)
    this.renderer.render(this.scene, this.camera)
  }

  destroy(): void {
    this.clearFx()
    this.syncPadSet(false)
    for (const pad of this.pads) {
      this.scene.remove(pad.group)
      disposeObject(pad.group)
      pad.tex.dispose()
    }
    this.pads.length = 0
    this.clearYardExtras()
    this.renderer.dispose()
  }

  private onEvent(state: FarmState, event: SimEvent): void {
    if (event.type === 'harvest') {
      const view = this.crops.get(event.cropId)
      if (view) {
        view.pop = 1
        view.shown = 1.15
      }
      this.burst(event.x, event.z, 0xf0c14a, 4)
    } else if (event.type === 'unlock') {
      for (const crop of state.crops) {
        if (crop.plot !== event.plot) continue
        const view = this.crops.get(crop.id)
        if (!view) continue
        view.shown = 0.08
        view.pop = 1
      }
      this.burst(event.x, event.z, 0xf0b429, 8)
    } else if (event.type === 'buy') {
      this.cashierHop = 1
    } else if (event.type === 'bank') {
      this.cashierHop = 1
      this.burst(event.x, event.z, 0xf0b429, 5)
      this.floatNote(event.x, event.z, `+${event.value}`)
    } else if (event.type === 'expand') {
      this.clearFx()
      this.burst(0, 8.4, 0xf0b429, 10)
    } else if (event.type === 'act3' || event.type === 'bakery' || event.type === 'dock' || event.type === 'festival') {
      this.burst(event.type === 'dock' ? DOCK_BODY.x : BAKERY_BODY.x, event.type === 'dock' ? DOCK_BODY.z : BAKERY_BODY.z, 0xf0b429, 8)
    } else if (event.type === 'bakeDone' || event.type === 'stockBake') {
      this.burst(BAKERY_BODY.x, BAKERY_BODY.z, 0xe0b15a, 4)
    } else if (event.type === 'truckDone' || event.type === 'truckTimeout') {
      this.burst(TRUCK_PARK.x, TRUCK_PARK.z, 0xf0b429, 8)
      if (event.value > 0) this.floatNote(DOCK_BODY.x, DOCK_BODY.z, `+${event.value}`)
    } else if (event.type === 'ready') {
      this.burst(event.x, event.z, event.item === 'egg' ? 0xf6f1e6 : 0xd7ecff, 3)
    }
  }

  private syncCrops(state: FarmState, dt: number): void {
    for (const crop of state.crops) {
      const view = this.crops.get(crop.id)
      if (!view) continue
      const open = state.plots[crop.plot].unlocked
      view.weeds.visible = !open
      view.plant.visible = open
      if (!open) continue
      const grown = crop.growth <= 0 ? 0.08 : 0.16 + 0.84 * (1 - Math.pow(1 - Math.min(1, crop.growth), 3))
      view.pop = Math.max(0, view.pop - dt * 3.4)
      const follow = 1 - Math.exp(-dt * (view.pop > 0 ? 14 : 7))
      view.shown += (grown - view.shown) * follow
      const ripe = crop.growth >= 1 && !this.reduced ? 1 + Math.sin(this.time * 6 + view.phase) * 0.04 : 1
      const pop = view.pop > 0 ? 1 + Math.sin(view.pop * Math.PI) * 0.38 : 1
      const scale = Math.max(0.05, view.shown) * ripe * pop * 1.25
      view.plant.scale.setScalar(scale)
    }
  }

  private syncPads(state: FarmState): void {
    for (const pad of this.pads) {
      const id = pad.group.name as Exclude<PlotId, 'home'>
      const plot = state.plots[id]
      pad.group.visible = !plot.unlocked
      if (!pad.group.visible) continue
      const pulse = this.reduced ? 1 : 1 + Math.sin(this.time * 3 + pad.paid) * 0.07
      pad.ring.scale.setScalar(pulse)
      if (pad.paid !== plot.paid) {
        pad.paid = plot.paid
        paintPad(pad.ctx, PAD_LABEL[id], plot.paid > 0 ? `${plot.paid}/${PLOTS[id].cost}` : String(PLOTS[id].cost))
        pad.tex.needsUpdate = true
      }
    }
  }

  private syncActors(state: FarmState): void {
    placeRig(this.player, state.player.x, state.player.z, state.player.yaw, state.player.walk, state.player.moving, state.player.carry, this.reduced)
    state.helpers.forEach((helper, index) => {
      const rig = this.hands[index]
      if (!rig) return
      rig.group.visible = true
      placeRig(rig, helper.x, helper.z, helper.yaw, helper.walk, helper.moving, helper.carry, this.reduced)
    })
    for (let i = state.helpers.length; i < this.hands.length; i++) this.hands[i].group.visible = false
    state.bakers.forEach((baker, index) => {
      const rig = this.bakers[index]
      if (!rig) return
      rig.group.visible = true
      placeRig(rig, baker.x, baker.z, baker.yaw, baker.walk, baker.moving, [...baker.carry, ...baker.baked], this.reduced)
    })
    for (let i = state.bakers.length; i < this.bakers.length; i++) this.bakers[i].group.visible = false
    state.customers.forEach((customer, index) => {
      const rig = this.customers[index]
      if (!rig) return
      rig.group.visible = true
      const pace = customer.moving ? this.time * 8 + index : 0
      placeRig(rig, customer.x, customer.z, customer.yaw, pace, customer.moving, [], this.reduced)
    })
    for (let i = state.customers.length; i < this.customers.length; i++) this.customers[i].group.visible = false
  }

  private syncCoins(state: FarmState): void {
    for (let i = 0; i < this.coinPool.length; i++) {
      const mesh = this.coinPool[i]
      const coin = state.coinsWorld[i]
      mesh.visible = Boolean(coin)
      if (!coin) continue
      const bob = coin.phase === 'sit' ? Math.sin(this.time * 3 + i) * 0.05 : 0
      mesh.position.set(coin.x, Math.max(0.12, coin.y) + bob, coin.z)
      mesh.rotation.x = coin.phase === 'arc' ? this.time * 8 + i : Math.PI / 2
      mesh.rotation.y = this.time * 1.5 + i
    }
  }

  private syncStand(state: FarmState): void {
    const key = `${state.stand.hay},${state.stand.corn},${state.stand.flower},${state.stand.berry},${state.stand.egg},${state.stand.milk}`
    if (key === this.standKey) return
    this.standKey = key
    const shown = visibleStandGoods(state.stand, this.standGoods.length)
    this.standGoods.forEach((mesh, index) => {
      const item = shown[index]
      mesh.visible = Boolean(item)
      if (!item) return
      const spot = STAND_SPOTS[index] ?? STAND_SPOTS[0]
      mesh.geometry = ITEM_GEO[item]
      mesh.material = ITEM_MAT[item]
      const scale = item === 'hay' ? 1.85 : item === 'egg' ? 1.7 : item === 'milk' ? 1.55 : 1.65
      mesh.scale.setScalar(scale)
      mesh.position.set(spot.x, spot.y, spot.z)
      mesh.rotation.set(item === 'corn' ? 0.5 : 0, index * 0.4, 0)
    })
    const label = standBadgeText(state.stand, standCap(state.upgrades))
    if (label === this.standLabel) return
    this.standLabel = label
    const badge = this.standBadge
    badge.sprite.visible = label.length > 0
    if (!label) return
    paintStandBadge(badge.ctx, label)
    badge.tex.needsUpdate = true
  }

  private syncBakeryWorld(state: FarmState): void {
    const showAct3 = state.act3Open
    this.bakery.visible = showAct3 && state.bakery.unlocked
    this.displayCase.visible = showAct3 && state.bakery.unlocked
    this.dock.visible = showAct3 && state.dock.unlocked
    this.bakeryPad.visible = showAct3 && !state.bakery.unlocked
    this.dockPad.visible = showAct3 && !state.dock.unlocked
    this.truck.visible = state.dock.unlocked && state.truck.phase !== 'away'
    if (this.truck.visible) {
      this.truck.position.set(state.truck.x, 0, state.truck.z)
      this.truck.rotation.y = state.truck.phase === 'leaving' ? Math.PI / 2 : -Math.PI / 2
    }
    paintPadSprite(this.bakeryPad, 'Bakery', state.bakery.paid > 0 ? `${state.bakery.paid}/${BAKERY_COST}` : String(BAKERY_COST))
    paintPadSprite(this.dockPad, 'Loading Dock', state.dock.paid > 0 ? `${state.dock.paid}/${DOCK_COST}` : String(DOCK_COST))

    const oven = state.bakery.oven
    const ovenLabel = oven.recipe ? `Oven ${RECIPES[oven.recipe].name} ${Math.ceil(Math.max(0, oven.remaining))}s` : ''
    const bakeryText = state.bakery.unlocked ? displayBadgeText(state.bakery.display, displayCap(state.bakery.upgrades), ovenLabel) : ''
    if (bakeryText !== this.bakeryLabel) {
      this.bakeryLabel = bakeryText
      this.bakeryBadge.sprite.visible = bakeryText.length > 0
      if (bakeryText) {
        paintStandBadge(this.bakeryBadge.ctx, bakeryText)
        this.bakeryBadge.tex.needsUpdate = true
      }
    }
    const truckText = orderProgressText(state.truck)
    if (truckText !== this.truckLabel) {
      this.truckLabel = truckText
      this.truckBadge.sprite.visible = truckText.length > 0 && this.truck.visible
      if (truckText) {
        paintStandBadge(this.truckBadge.ctx, truckText)
        this.truckBadge.tex.needsUpdate = true
      }
    }

    const key = RECIPE_IDS.map((id) => state.bakery.display[id] ?? 0).join(',')
    if (key === this.displayKey) return
    this.displayKey = key
    const shown = visibleDisplayGoods(state.bakery.display, this.displayGoods.length)
    this.displayGoods.forEach((mesh, index) => {
      const item = shown[index]
      mesh.visible = Boolean(item)
      if (!item) return
      const spot = DISPLAY_SPOTS[index] ?? DISPLAY_SPOTS[0]
      mesh.geometry = ITEM_GEO[item]
      mesh.material = ITEM_MAT[item]
      mesh.scale.setScalar(1.35)
      mesh.position.set(spot.x, spot.y, spot.z)
    })
  }

  private buildDisplayGoods(): void {
    for (let i = 0; i < DISPLAY_SPOTS.length; i++) {
      const mesh = new THREE.Mesh(ITEM_GEO.cornbread, ITEM_MAT.cornbread)
      mesh.visible = false
      mesh.castShadow = true
      this.displayCase.add(mesh)
      this.displayGoods.push(mesh)
    }
  }

  private syncAnimals(state: FarmState): void {
    let hen = 0
    let cow = 0
    for (const animal of state.animals) {
      const open = state.plots[animal.plot].unlocked
      if (animal.kind === 'chicken') {
        const group = this.chickens[hen++]
        if (!group) continue
        group.visible = open
        const phase = hen * 1.7
        const bob = this.reduced ? 0 : Math.abs(Math.sin(this.time * 3.2 + phase)) * 0.035
        group.position.set(
          animal.x + (this.reduced ? 0 : Math.sin(this.time * 0.8 + phase) * 0.06),
          bob,
          animal.z,
        )
        const head = group.getObjectByName('head')
        if (head && !this.reduced) head.rotation.x = Math.max(0, Math.sin(this.time * 5 + phase)) * 0.45
        const egg = this.eggs.get(animal.id)
        if (egg) egg.visible = open && animal.ready
      } else {
        const group = this.cows[cow++]
        if (!group) continue
        group.visible = open
        group.position.set(animal.x, 0, animal.z)
        group.rotation.z = this.reduced ? 0 : Math.sin(this.time * 1.3 + cow) * 0.035
        const milk = this.eggs.get(animal.id)
        if (milk) milk.visible = open && animal.ready
      }
    }
  }

  private syncMotes(dt: number): void {
    for (const mote of this.motes) {
      if (mote.life <= 0) continue
      mote.life -= dt
      mote.mesh.position.x += mote.vx * dt
      mote.mesh.position.y += mote.vy * dt
      mote.mesh.position.z += mote.vz * dt
      mote.vy -= dt * 4
      const s = Math.max(0.01, mote.life)
      mote.mesh.scale.setScalar(s)
      mote.mesh.visible = mote.life > 0
    }
  }

  private burst(x: number, z: number, color: number, count: number): void {
    let left = count
    for (const mote of this.motes) {
      if (left <= 0) break
      if (mote.life > 0) continue
      mote.life = 0.45
      mote.mesh.visible = true
      mote.mesh.position.set(x, 0.4, z)
      ;(mote.mesh.material as THREE.MeshBasicMaterial).color.setHex(color)
      const angle = Math.random() * Math.PI * 2
      mote.vx = Math.cos(angle) * 1.4
      mote.vz = Math.sin(angle) * 1.4
      mote.vy = 2.2
      left -= 1
    }
  }

  private follow(state: FarmState, dt: number): void {
    const blend = 1 - Math.exp(-4.5 * dt)
    const maxZ = state.farmDoubled ? 16.4 : 4.4
    this.focus.x += (clamp(state.player.x, -2.4, 2.4) - this.focus.x) * blend
    this.focus.z += (clamp(state.player.z, -1.4, maxZ) - this.focus.z) * blend
    this.look.set(this.focus.x, 0.15, this.focus.z + 0.6)
    this.camGoal.set(this.look.x - 9.4, 12.6, this.look.z - 9.4)
    this.camera.position.lerp(this.camGoal, blend)
    this.camera.lookAt(this.look)
    this.sun.position.set(this.focus.x + 7, 15, this.focus.z + 4)
    this.sun.target.position.set(this.focus.x, 0, this.focus.z)
    this.sun.target.updateMatrixWorld()
    const shadow = state.farmDoubled ? 16 : 10
    if (this.sun.shadow.camera.top !== shadow) {
      this.sun.shadow.camera.left = -shadow
      this.sun.shadow.camera.right = shadow
      this.sun.shadow.camera.top = shadow
      this.sun.shadow.camera.bottom = -shadow
      this.sun.shadow.camera.far = state.farmDoubled ? 56 : 40
      this.sun.shadow.camera.updateProjectionMatrix()
    }
  }

  private rebuildYard(doubled: boolean): void {
    this.farmDoubled = doubled
    this.viewHalf = doubled ? 6.05 : 5.15
    this.scene.fog = new THREE.Fog(SKY, doubled ? 34 : 26, doubled ? 68 : 52)
    this.resize()
    this.clearYardExtras()
    this.buildFence(doubled)
    this.buildTrees(doubled)
    this.scene.remove(this.coop)
    this.scene.remove(this.pasture)
    this.coop = buildCoop(COOP_BODY.x, COOP_BODY.z)
    this.pasture = buildPasture(FEEDERS.pasture.x, FEEDERS.pasture.z, FEEDERS.coop.x, FEEDERS.coop.z)
    this.scene.add(this.coop)
    this.scene.add(this.pasture)
    this.chickens.length = 0
    this.cows.length = 0
    this.eggs.clear()
    this.crops.clear()
    this.buildCrops(CROPS)
    this.buildAnimals(ANIMALS)
    this.syncPadSet(doubled)
    if (doubled) {
      this.coopNorth = buildCoop(COOP_BODY_NORTH.x, COOP_BODY_NORTH.z)
      this.pastureNorth = buildPasture(FEEDERS.pasture2.x, FEEDERS.pasture2.z, FEEDERS.coop2.x, FEEDERS.coop2.z)
      this.scene.add(this.coopNorth)
      this.scene.add(this.pastureNorth)
      this.buildCrops(CROPS_NORTH)
      this.buildAnimals(ANIMALS_NORTH)
    }
  }

  clearFx(): void {
    for (const mote of this.motes) {
      mote.life = 0
      mote.mesh.visible = false
    }
    for (const note of this.notes) {
      note.life = 0
      note.sprite.visible = false
    }
  }

  private clearYardExtras(): void {
    if (this.fence) {
      this.scene.remove(this.fence)
      this.fence.geometry.dispose()
      this.fence = null
    }
    for (const tree of this.trees) {
      this.scene.remove(tree)
      disposeObject(tree)
    }
    this.trees = []
    for (const bit of this.cropBits) {
      this.scene.remove(bit)
      disposeObject(bit)
    }
    this.cropBits = []
    for (const hen of this.chickens) {
      this.scene.remove(hen)
      disposeObject(hen)
    }
    for (const cow of this.cows) {
      this.scene.remove(cow)
      disposeObject(cow)
    }
    this.chickens.length = 0
    this.cows.length = 0
    if (this.coop) {
      this.scene.remove(this.coop)
      disposeObject(this.coop)
    }
    if (this.pasture) {
      this.scene.remove(this.pasture)
      disposeObject(this.pasture)
    }
    if (this.coopNorth) {
      this.scene.remove(this.coopNorth)
      disposeObject(this.coopNorth)
      this.coopNorth = null
    }
    if (this.pastureNorth) {
      this.scene.remove(this.pastureNorth)
      disposeObject(this.pastureNorth)
      this.pastureNorth = null
    }
  }

  private buildGround(): void {
    const tex = grassTexture()
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(56, 56), new THREE.MeshLambertMaterial({ map: tex }))
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    this.scene.add(ground)
    const path = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 4.4),
      new THREE.MeshLambertMaterial({ color: 0xd7b07a }),
    )
    path.rotation.x = -Math.PI / 2
    path.position.set(0, 0.025, -1.5)
    path.receiveShadow = true
    this.scene.add(path)
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(12.4, 2.4),
      new THREE.MeshLambertMaterial({ color: 0xc6b49a }),
    )
    road.rotation.x = -Math.PI / 2
    road.position.set(0, 0.02, -5.15)
    road.receiveShadow = true
    this.scene.add(road)
  }

  private buildFence(doubled: boolean): void {
    const rect = fenceRect(doubled)
    const posts: THREE.Vector3[] = []
    const addLine = (x0: number, z0: number, x1: number, z1: number, gap = false) => {
      const len = Math.hypot(x1 - x0, z1 - z0)
      const steps = Math.max(1, Math.round(len / 1.35))
      for (let i = 0; i <= steps; i++) {
        const t = i / steps
        const x = x0 + (x1 - x0) * t
        const z = z0 + (z1 - z0) * t
        if (gap && Math.abs(x) < 1.15) continue
        posts.push(new THREE.Vector3(x, 0, z))
      }
    }
    addLine(rect.minX, rect.minZ, rect.maxX, rect.minZ, true)
    addLine(rect.minX, rect.maxZ, rect.maxX, rect.maxZ)
    addLine(rect.minX, rect.minZ, rect.minX, rect.maxZ)
    addLine(rect.maxX, rect.minZ, rect.maxX, rect.maxZ)
    const geo = new THREE.BoxGeometry(0.12, 0.62, 0.12)
    geo.translate(0, 0.31, 0)
    const mesh = new THREE.InstancedMesh(geo, lambert(0x8a5a32), posts.length)
    mesh.castShadow = true
    mesh.receiveShadow = true
    const dummy = new THREE.Object3D()
    posts.forEach((post, index) => {
      dummy.position.copy(post)
      dummy.updateMatrix()
      mesh.setMatrixAt(index, dummy.matrix)
    })
    this.fence = mesh
    this.scene.add(mesh)
  }

  private buildTrees(doubled: boolean): void {
    const spots = [
      [-6.5, -3.1],
      [6.4, -2.6],
      [-6.6, 6.4],
      [-6.3, 1.2],
    ]
    if (doubled) {
      spots.push([-6.6, 12.4], [6.5, 13.2], [-6.4, 18.6], [6.6, 19.4], [0.1, 20.2], [-6.2, 15.4], [6.6, 8.8])
    } else {
      spots.push([6.6, 8], [0.2, 8.5])
    }
    for (const [x, z] of spots) {
      const tree = buildTree(x, z)
      this.scene.add(tree)
      this.trees.push(tree)
    }
  }

  private buildCrops(spots: readonly { id: string; kind: string; x: number; z: number; growth: number }[]): void {
    spots.forEach((spot, index) => {
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.08, 10), lambert(0xc9955c))
      soil.position.set(spot.x, 0.05, spot.z)
      soil.receiveShadow = true
      this.scene.add(soil)
      const plant = buildPlant(spot.kind)
      plant.position.set(spot.x, 0.09, spot.z)
      this.scene.add(plant)
      const weeds = buildWeeds()
      weeds.position.set(spot.x, 0.1, spot.z)
      this.scene.add(weeds)
      this.cropBits.push(soil, plant, weeds)
      this.crops.set(spot.id, { plant, weeds, shown: spot.growth, pop: 0, phase: index * 0.7 })
    })
  }

  private buildAnimals(spots: readonly { id: string; kind: string; x: number; z: number }[]): void {
    for (const animal of spots) {
      if (animal.kind === 'chicken') {
        const hen = buildChicken()
        hen.position.set(animal.x, 0, animal.z)
        this.scene.add(hen)
        this.chickens.push(hen)
        const egg = new THREE.Mesh(ITEM_GEO.egg, ITEM_MAT.egg)
        egg.scale.set(0.85, 1.05, 0.85)
        egg.position.set(0.22, 0.1, 0.18)
        egg.castShadow = true
        egg.visible = false
        hen.add(egg)
        this.eggs.set(animal.id, egg)
      } else {
        const cow = buildCow()
        cow.position.set(animal.x, 0, animal.z)
        this.scene.add(cow)
        this.cows.push(cow)
        const bottle = new THREE.Mesh(ITEM_GEO.milk, ITEM_MAT.milk)
        bottle.position.set(0.42, 0.2, 0.35)
        bottle.castShadow = true
        bottle.visible = false
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 6), lambert(0x3d8ebf))
        cap.position.y = 0.09
        bottle.add(cap)
        cow.add(bottle)
        this.eggs.set(animal.id, bottle)
      }
    }
  }

  private buildPads(): void {
    this.syncPadSet(false)
  }

  private syncPadSet(doubled: boolean): void {
    const want = new Set<string>(['corn', 'coop', 'flowers', 'berries', 'pasture', ...(doubled ? EXPAND_PLOT_IDS : [])])
    for (let i = this.pads.length - 1; i >= 0; i--) {
      const pad = this.pads[i]
      if (want.has(pad.group.name)) continue
      this.scene.remove(pad.group)
      disposeObject(pad.group)
      pad.tex.dispose()
      this.pads.splice(i, 1)
    }
    for (const id of want) {
      if (this.pads.some((pad) => pad.group.name === id)) continue
      this.addPad(id as Exclude<PlotId, 'home'>)
    }
  }

  private addPad(id: Exclude<PlotId, 'home'>): void {
    const spot = PADS[id]
    const group = new THREE.Group()
    group.name = id
    group.position.set(spot.x, 0, spot.z)
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.72, 20), new THREE.MeshBasicMaterial({ color: 0x16351c, transparent: true, opacity: 0.35 }))
    disc.rotation.x = -Math.PI / 2
    disc.position.y = 0.07
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 8, 22), new THREE.MeshBasicMaterial({ color: 0xb6ff6a }))
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.1
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 128
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    paintPad(ctx, PAD_LABEL[id], String(PLOTS[id].cost))
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }))
    sprite.position.y = 1.15
    sprite.scale.set(1.7, 0.85, 1)
    group.add(disc, ring, sprite)
    this.scene.add(group)
    this.pads.push({ group, ring, canvas, ctx, tex, paid: 0 })
  }

  private buildCoinPool(): void {
    const geo = new THREE.CylinderGeometry(0.2, 0.2, 0.06, 12)
    const mat = new THREE.MeshBasicMaterial({ color: 0xf0b429 })
    for (let i = 0; i < 56; i++) {
      const mesh = new THREE.Mesh(geo, mat)
      mesh.visible = false
      mesh.castShadow = false
      this.scene.add(mesh)
      this.coinPool.push(mesh)
    }
  }

  private buildMotes(): void {
    const geo = new THREE.SphereGeometry(0.08, 6, 5)
    for (let i = 0; i < 16; i++) {
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xf0c14a }))
      mesh.visible = false
      this.scene.add(mesh)
      this.motes.push({ mesh, life: 0, vy: 0, vx: 0, vz: 0 })
    }
  }

  private buildNotes(): void {
    for (let i = 0; i < 6; i++) {
      const canvas = document.createElement('canvas')
      canvas.width = 128
      canvas.height = 64
      const ctx = canvas.getContext('2d')
      if (!ctx) continue
      const tex = new THREE.CanvasTexture(canvas)
      tex.colorSpace = THREE.SRGBColorSpace
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }))
      sprite.visible = false
      sprite.scale.set(1.1, 0.55, 1)
      this.scene.add(sprite)
      this.notes.push({ sprite, canvas, ctx, tex, life: 0 })
    }
  }

  private floatNote(x: number, z: number, text: string): void {
    const note = this.notes.find((entry) => entry.life <= 0)
    if (!note) return
    note.life = 0.85
    note.ctx.clearRect(0, 0, 128, 64)
    note.ctx.fillStyle = 'rgba(255,248,236,0.94)'
    roundRect(note.ctx, 8, 10, 112, 44, 18)
    note.ctx.fill()
    note.ctx.fillStyle = '#8a5a12'
    note.ctx.font = '700 28px sans-serif'
    note.ctx.textAlign = 'center'
    note.ctx.textBaseline = 'middle'
    note.ctx.fillText(text, 64, 34)
    note.tex.needsUpdate = true
    note.sprite.visible = true
    note.sprite.position.set(x, 1.35, z)
  }

  private syncNotes(dt: number): void {
    for (const note of this.notes) {
      if (note.life <= 0) {
        note.sprite.visible = false
        continue
      }
      note.life -= dt
      note.sprite.position.y += dt * 0.7
      note.sprite.visible = note.life > 0
    }
  }

  private buildStandGoods(): void {
    const stand = this.scene.children.find((child) => child.name === 'stand')
    if (!stand) return
    for (let i = 0; i < STAND_SPOTS.length; i++) {
      const mesh = new THREE.Mesh(ITEM_GEO.hay, ITEM_MAT.hay)
      mesh.visible = false
      mesh.castShadow = true
      stand.add(mesh)
      this.standGoods.push(mesh)
    }
  }
}

const BADGE_W = 768
const BADGE_H = 220

function buildStandBadge(stand: THREE.Object3D): StandBadge {
  const canvas = document.createElement('canvas')
  canvas.width = BADGE_W
  canvas.height = BADGE_H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('stand badge canvas')
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }))
  sprite.position.set(0, 2.78, -0.2)
  sprite.scale.set(4.25, 4.25 * (BADGE_H / BADGE_W), 1)
  sprite.visible = false
  sprite.renderOrder = 2
  stand.add(sprite)
  return { sprite, canvas, ctx, tex }
}

function placeRig(
  rig: Rig,
  x: number,
  z: number,
  yaw: number,
  walk: number,
  moving: boolean,
  carry: readonly GoodId[],
  reduced: boolean,
): void {
  rig.group.position.set(x, 0, z)
  poseRig(rig, walk, moving, yaw, reduced)
  const key = carry.join(',')
  if (key === rig.key) return
  rig.key = key
  const start = Math.max(0, carry.length - rig.items.length)
  rig.items.forEach((mesh, index) => {
    const item = carry[start + index]
    mesh.visible = Boolean(item)
    if (!item) return
    mesh.geometry = ITEM_GEO[item]
    mesh.material = ITEM_MAT[item]
    const gap = carry.length > 12 ? 0.055 : carry.length > 6 ? 0.085 : 0.12
    mesh.position.set((index % 2) * 0.03, index * gap, 0)
    mesh.rotation.y = index * 0.45
    mesh.scale.set(item === 'egg' ? 1.3 : 1.7, item === 'egg' ? 1.6 : 1.7, item === 'milk' ? 1.4 : 1.7)
  })
}

function poseRig(rig: Rig, walk: number, moving: boolean, yaw: number, reduced: boolean): void {
  rig.group.rotation.y = yaw
  const swing = moving && !reduced ? Math.sin(walk) : 0
  rig.legL.rotation.x = swing * 0.7
  rig.legR.rotation.x = -swing * 0.7
  rig.armL.rotation.x = -swing * 0.45
  rig.armR.rotation.x = swing * 0.45
  rig.bob.position.y = moving && !reduced ? Math.abs(Math.sin(walk * 2)) * 0.055 : 0
}

function makePerson(opts: {
  shirt: number
  pants: number
  hat: number
  skin: number
  pack: boolean
  apron?: number
  band?: number
  tallHat?: boolean
}): Rig {
  const group = new THREE.Group()
  const bob = new THREE.Group()
  group.add(bob)
  const legGeo = new THREE.BoxGeometry(0.14, 0.36, 0.14)
  legGeo.translate(0, -0.18, 0)
  const legL = new THREE.Mesh(legGeo, lambert(opts.pants))
  const legR = new THREE.Mesh(legGeo, lambert(opts.pants))
  legL.position.set(-0.09, 0.4, 0)
  legR.position.set(0.09, 0.4, 0)
  legL.castShadow = legR.castShadow = true
  const bootGeo = new THREE.BoxGeometry(0.15, 0.08, 0.2)
  const bootL = new THREE.Mesh(bootGeo, lambert(0x5a3a28))
  const bootR = new THREE.Mesh(bootGeo, lambert(0x5a3a28))
  bootL.position.set(0, -0.34, 0.03)
  bootR.position.copy(bootL.position)
  legL.add(bootL)
  legR.add(bootR)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.38, 0.24), lambert(opts.shirt))
  torso.position.y = 0.66
  torso.castShadow = true
  const armGeo = new THREE.BoxGeometry(0.1, 0.32, 0.1)
  armGeo.translate(0, -0.14, 0)
  const armL = new THREE.Mesh(armGeo, lambert(opts.shirt))
  const armR = new THREE.Mesh(armGeo, lambert(opts.shirt))
  armL.position.set(-0.26, 0.78, 0)
  armR.position.set(0.26, 0.78, 0)
  armL.castShadow = armR.castShadow = true
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), lambert(opts.skin))
  head.position.y = 1.05
  head.castShadow = true
  const eyeGeo = new THREE.SphereGeometry(0.035, 6, 5)
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x24180f })
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat)
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat)
  eyeL.position.set(-0.07, 0.03, 0.17)
  eyeR.position.set(0.07, 0.03, 0.17)
  head.add(eyeL, eyeR)
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(opts.tallHat ? 0.22 : 0.28, opts.tallHat ? 0.22 : 0.28, 0.04, 12), lambert(opts.hat))
  brim.position.y = 0.16
  const crown = new THREE.Mesh(
    new THREE.CylinderGeometry(opts.tallHat ? 0.14 : 0.12, opts.tallHat ? 0.16 : 0.16, opts.tallHat ? 0.28 : 0.16, 10),
    lambert(opts.hat),
  )
  crown.position.y = opts.tallHat ? 0.32 : 0.24
  head.add(brim, crown)
  if (opts.band) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.04, 10), lambert(opts.band))
    band.position.y = 0.18
    head.add(band)
  }
  bob.add(legL, legR, torso, armL, armR, head)
  if (opts.apron) {
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.06), lambert(opts.apron))
    apron.position.set(0, 0.58, 0.14)
    bob.add(apron)
  }
  const stack = new THREE.Group()
  stack.position.set(0.02, 1.28, -0.12)
  const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.16), lambert(0x8a5a32))
  if (opts.pack) stack.add(satchel)
  const items: THREE.Mesh[] = []
  const pool = opts.pack ? 16 : 0
  for (let i = 0; i < pool; i++) {
    const mesh = new THREE.Mesh(ITEM_GEO.hay, ITEM_MAT.hay)
    mesh.castShadow = true
    mesh.visible = false
    stack.add(mesh)
    items.push(mesh)
  }
  bob.add(stack)
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.32, 12),
    new THREE.MeshBasicMaterial({ color: 0x1c2a14, transparent: true, opacity: 0.18, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.03
  group.add(shadow)
  return { group, bob, legL, legR, armL, armR, stack, items, key: '' }
}

function buildPlant(kind: string): THREE.Group {
  const group = new THREE.Group()
  if (kind === 'hay') {
    for (let i = 0; i < 5; i++) {
      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.82, 0.07), lambert(i % 2 ? 0xf6d34d : 0xe6a820))
      stalk.position.set((i - 2) * 0.09, 0.41, (i % 2) * 0.05)
      stalk.rotation.z = (i - 2) * 0.14
      stalk.castShadow = true
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), lambert(0xffe08a))
      head.position.y = 0.4
      stalk.add(head)
      group.add(stalk)
    }
  } else if (kind === 'corn') {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.7, 6), lambert(0x3f8f3a))
    stalk.position.y = 0.35
    stalk.castShadow = true
    const cob = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.12, 3, 6), lambert(0xf2c21b))
    cob.rotation.z = 0.8
    cob.position.set(0.1, 0.32, 0.06)
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.1), lambert(0x2f6d2c))
    leaf.position.set(0.05, 0.48, 0)
    leaf.rotation.z = 0.4
    group.add(stalk, cob, leaf)
  } else if (kind === 'flower') {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.42, 5), lambert(0x3f8f3a))
    stem.position.y = 0.21
    const colors = [0xf27caa, 0xf2d56b, 0xc98bf0, 0xf27caa]
    const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), lambert(colors[Math.floor(Math.random() * colors.length)]))
    bloom.position.y = 0.46
    const center = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), lambert(0xf0b429))
    center.position.set(0, 0.46, 0.08)
    group.add(stem, bloom, center)
  } else {
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), lambert(0x3c8c3a))
    bush.position.y = 0.24
    bush.scale.y = 0.8
    bush.castShadow = true
    group.add(bush)
    for (let i = 0; i < 4; i++) {
      const berry = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), lambert(0xc23b78))
      berry.position.set(Math.cos(i) * 0.12, 0.28 + (i % 2) * 0.06, Math.sin(i) * 0.12)
      group.add(berry)
    }
  }
  return group
}

function buildWeeds(): THREE.Group {
  const group = new THREE.Group()
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 4), lambert(0x5a8f3c))
    blade.position.set((i - 1) * 0.12, 0.1, 0)
    group.add(blade)
  }
  return group
}

function buildBakery(): THREE.Group {
  const group = new THREE.Group()
  group.name = 'bakery'
  group.position.set(BAKERY_BODY.x, 0, BAKERY_BODY.z)
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.15, 1.25), lambert(0xf6e2c4))
  body.position.y = 0.68
  body.castShadow = true
  body.receiveShadow = true
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.2, 0.55, 4), lambert(0xc4543a))
  roof.position.y = 1.48
  roof.rotation.y = Math.PI / 4
  roof.castShadow = true
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.52, 0.06), lambert(0x7a4a28))
  door.position.set(0, 0.34, 0.64)
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.18), lambert(0x8a5a32))
  chimney.position.set(0.42, 1.55, -0.2)
  const sign = signBoard('Bakery')
  sign.position.set(0, 1.18, 0.66)
  sign.scale.setScalar(0.72)
  group.add(body, roof, door, chimney, sign)
  return group
}

function buildDisplayCase(): THREE.Group {
  const group = new THREE.Group()
  group.name = 'display'
  group.position.set(DISPLAY_POINT.x, 0, DISPLAY_POINT.z)
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.55, 0.55), lambert(0xc9854a))
  base.position.y = 0.32
  base.castShadow = true
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.42, 0.5),
    new THREE.MeshLambertMaterial({ color: 0xd7f0ff, transparent: true, opacity: 0.28 }),
  )
  glass.position.y = 0.78
  group.add(base, glass)
  return group
}

function buildDock(): THREE.Group {
  const group = new THREE.Group()
  group.name = 'dock'
  group.position.set(DOCK_BODY.x, 0, DOCK_BODY.z)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.18, 1.05), lambert(0x8a5a32))
  deck.position.y = 0.12
  deck.castShadow = true
  deck.receiveShadow = true
  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.7, 0.1), lambert(0x7a4a28))
  const postR = postL.clone()
  postL.position.set(-0.52, 0.4, -0.38)
  postR.position.set(0.52, 0.4, -0.38)
  const sign = signBoard('Dock')
  sign.position.set(0, 0.95, -0.2)
  sign.scale.setScalar(0.62)
  group.add(deck, postL, postR, sign)
  return group
}

function buildTruck(): THREE.Group {
  const group = new THREE.Group()
  group.name = 'truck'
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.7, 0.78), lambert(0x3d8ebf))
  body.position.y = 0.62
  body.castShadow = true
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.74), lambert(0xf0d36b))
  cab.position.set(0.85, 0.55, 0)
  cab.castShadow = true
  const wheelGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.12, 10)
  for (const [x, z] of [[-0.45, 0.4], [0.45, 0.4], [-0.45, -0.4], [0.7, -0.4]] as const) {
    const wheel = new THREE.Mesh(wheelGeo, lambert(0x2b2b2b))
    wheel.rotation.z = Math.PI / 2
    wheel.position.set(x, 0.18, z)
    group.add(wheel)
  }
  group.add(body, cab)
  return group
}

function buildBuyPad(name: string, x: number, z: number, title: string, cost: string): THREE.Group {
  const group = new THREE.Group()
  group.name = name
  group.position.set(x, 0, z)
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.72, 20), new THREE.MeshBasicMaterial({ color: 0x16351c, transparent: true, opacity: 0.35 }))
  disc.rotation.x = -Math.PI / 2
  disc.position.y = 0.07
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 8, 22), new THREE.MeshBasicMaterial({ color: 0xffd36a }))
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.1
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  if (ctx) paintPad(ctx, title, cost)
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }))
  sprite.position.y = 1.15
  sprite.scale.set(1.7, 0.85, 1)
  sprite.name = 'label'
  group.add(disc, ring, sprite)
  group.userData.pad = { canvas, ctx, tex, title, label: `${title}|${cost}` }
  return group
}

function paintPadSprite(group: THREE.Group, title: string, sub: string): void {
  const pad = group.userData.pad as { ctx: CanvasRenderingContext2D | null; tex: THREE.CanvasTexture; label: string } | undefined
  if (!pad?.ctx) return
  const next = `${title}|${sub}`
  if (pad.label === next) return
  pad.label = next
  paintPad(pad.ctx, title, sub)
  pad.tex.needsUpdate = true
}

function buildWorldBadge(parent: THREE.Object3D, y: number): StandBadge {
  const canvas = document.createElement('canvas')
  canvas.width = BADGE_W
  canvas.height = BADGE_H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('world badge canvas')
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }))
  sprite.position.set(0, y, 0)
  sprite.scale.set(3.6, 3.6 * (BADGE_H / BADGE_W), 1)
  sprite.visible = false
  sprite.renderOrder = 2
  parent.add(sprite)
  return { sprite, canvas, ctx, tex }
}

function visibleDisplayGoods(display: Record<RecipeId, number>, limit: number): RecipeId[] {
  const out: RecipeId[] = []
  for (const id of RECIPE_IDS) {
    const count = Math.min(display[id] ?? 0, limit - out.length)
    for (let i = 0; i < count; i++) out.push(id)
    if (out.length >= limit) break
  }
  return out
}

function buildStand(): THREE.Group {
  const group = new THREE.Group()
  group.name = 'stand'
  group.position.set(STAND_BODY.x, 0, STAND_BODY.z)
  const counter = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.7, 0.7), lambert(0xa56b3c))
  counter.position.y = 0.5
  counter.castShadow = true
  counter.receiveShadow = true
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.08, 0.82), lambert(0xc9854a))
  top.position.y = 0.88
  const cloth = stripedAwning()
  cloth.position.set(0, 1.45, 0)
  const postGeo = new THREE.BoxGeometry(0.08, 0.7, 0.08)
  for (const x of [-0.8, 0.8]) {
    const post = new THREE.Mesh(postGeo, lambert(0x7a4a28))
    post.position.set(x, 1.2, -0.28)
    post.castShadow = true
    group.add(post)
  }
  const sign = signBoard('PluckAndPocket')
  sign.position.set(0, 1.15, 0.42)
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.08, 0.5), lambert(0xe0b56a))
  shelf.position.set(0, 0.78, -0.82)
  shelf.castShadow = true
  shelf.receiveShadow = true
  const legGeo = new THREE.BoxGeometry(0.08, 0.74, 0.08)
  for (const x of [-0.72, 0.72]) {
    const leg = new THREE.Mesh(legGeo, lambert(0x7a4a28))
    leg.position.set(x, 0.37, -0.9)
    leg.castShadow = true
    group.add(leg)
  }
  const leftCrate = openCrate()
  leftCrate.position.set(-1.12, 0, -0.78)
  const rightCrate = openCrate()
  rightCrate.position.set(1.12, 0, -0.78)
  group.add(counter, top, cloth, sign, shelf, leftCrate, rightCrate)
  return group
}

function openCrate(): THREE.Group {
  const group = new THREE.Group()
  const floor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.4), lambert(0x8a5a32))
  floor.position.y = 0.2
  floor.castShadow = true
  floor.receiveShadow = true
  const wallH = 0.26
  const wood = lambert(0xa56b3c)
  const sideGeo = new THREE.BoxGeometry(0.05, wallH, 0.4)
  const endGeo = new THREE.BoxGeometry(0.46, wallH, 0.05)
  const left = new THREE.Mesh(sideGeo, wood)
  const right = new THREE.Mesh(sideGeo, wood)
  const front = new THREE.Mesh(endGeo, wood)
  const back = new THREE.Mesh(endGeo, wood)
  left.position.set(-0.2, 0.2 + wallH / 2, 0)
  right.position.set(0.2, 0.2 + wallH / 2, 0)
  front.position.set(0, 0.2 + wallH / 2, -0.175)
  back.position.set(0, 0.2 + wallH / 2, 0.175)
  for (const wall of [left, right, front, back]) wall.castShadow = true
  group.add(floor, left, right, front, back)
  return group
}

function buildBoard(): THREE.Group {
  const group = new THREE.Group()
  group.position.set(BOARD.x, 0, BOARD.z)
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.1), lambert(0x7a4a28))
  post.position.y = 0.45
  post.castShadow = true
  const board = signBoard('Upgrades')
  board.position.y = 1.05
  group.add(post, board)
  return group
}

function buildScarecrow(): THREE.Group {
  const group = new THREE.Group()
  group.position.set(SCARECROW.x, 0, SCARECROW.z)
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.08), lambert(0x8a5a32))
  post.position.y = 0.55
  const arms = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 0.07), lambert(0x8a5a32))
  arms.position.y = 0.85
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), lambert(0xf0c3a0))
  head.position.y = 1.15
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.12, 8), lambert(0xf0d36b))
  hat.position.y = 1.28
  group.add(post, arms, head, hat)
  return group
}

function buildCoop(x: number, z: number): THREE.Group {
  const group = new THREE.Group()
  group.position.set(x, 0, z)
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.05, 1.2), lambert(0xf4efe4))
  body.position.y = 0.62
  body.castShadow = true
  body.receiveShadow = true
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.55, 4), lambert(0xc4473a))
  roof.position.y = 1.35
  roof.rotation.y = Math.PI / 4
  roof.castShadow = true
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.5, 0.06), lambert(0x7a4a28))
  door.position.set(0, 0.32, 0.6)
  group.add(body, roof, door)
  return group
}

function buildPasture(troughX: number, troughZ: number, feederX: number, feederZ: number): THREE.Group {
  const group = new THREE.Group()
  const trough = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, 0.4), lambert(0x8aa4b0))
  trough.position.set(troughX, 0.16, troughZ)
  trough.castShadow = true
  const feeder = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.28, 0.42), lambert(0x8a5a32))
  feeder.position.set(feederX, 0.16, feederZ)
  feeder.castShadow = true
  group.add(trough, feeder)
  return group
}

function disposeObject(root: THREE.Object3D): void {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh
    if (mesh.geometry) mesh.geometry.dispose()
  })
}

function buildChicken(): THREE.Group {
  const group = new THREE.Group()
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), lambert(0xf7f4ee))
  body.scale.set(1, 0.85, 1.25)
  body.position.y = 0.24
  body.castShadow = true
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), lambert(0xf7f4ee))
  head.name = 'head'
  head.position.set(0, 0.4, 0.12)
  const comb = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.06), lambert(0xd23b3b))
  comb.position.y = 0.1
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.08, 4), lambert(0xf0a030))
  beak.rotation.x = Math.PI / 2
  beak.position.set(0, 0, 0.1)
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 5, 4), new THREE.MeshBasicMaterial({ color: 0x24180f }))
  eye.position.set(0.04, 0.02, 0.08)
  head.add(comb, beak, eye)
  group.add(body, head)
  return group
}

function buildCow(): THREE.Group {
  const group = new THREE.Group()
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.42, 0.38), lambert(0xf4f1ea))
  body.position.y = 0.48
  body.castShadow = true
  const spot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), lambert(0x2b2b2b))
  spot.position.set(0.1, 0.08, 0.16)
  body.add(spot)
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.22), lambert(0xf4f1ea))
  head.position.set(0.42, 0.08, 0)
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.16), lambert(0xf0c3a0))
  snout.position.set(0.18, -0.04, 0)
  head.add(snout)
  body.add(head)
  const legGeo = new THREE.BoxGeometry(0.1, 0.28, 0.1)
  for (const [x, z] of [[-0.22, -0.1], [0.18, -0.1], [-0.22, 0.1], [0.18, 0.1]] as const) {
    const leg = new THREE.Mesh(legGeo, lambert(0xf4f1ea))
    leg.position.set(x, 0.16, z)
    group.add(leg)
  }
  group.add(body)
  return group
}

function buildTree(x: number, z: number): THREE.Group {
  const group = new THREE.Group()
  group.position.set(x, 0, z)
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.7, 6), lambert(0x7a4a28))
  trunk.position.y = 0.35
  const puff = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), lambert(0x3f8f3a))
  puff.position.y = 1.05
  puff.castShadow = true
  group.add(trunk, puff)
  return group
}

const MATS = new Map<number, THREE.MeshLambertMaterial>()

function lambert(color: number): THREE.MeshLambertMaterial {
  let mat = MATS.get(color)
  if (!mat) {
    mat = new THREE.MeshLambertMaterial({ color })
    MATS.set(color, mat)
  }
  return mat
}

function grassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return new THREE.CanvasTexture(canvas)
  ctx.fillStyle = '#67a83f'
  ctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#78b84e' : '#5b9736'
    ctx.beginPath()
    ctx.ellipse(Math.random() * 256, Math.random() * 256, 6 + Math.random() * 16, 3 + Math.random() * 7, Math.random(), 0, Math.PI * 2)
    ctx.fill()
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(8, 8)
  tex.anisotropy = 4
  return tex
}

function stripedAwning(): THREE.Mesh {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 32
  const ctx = canvas.getContext('2d')
  if (ctx) {
    for (let x = 0; x < 128; x += 16) {
      ctx.fillStyle = (x / 16) % 2 === 0 ? '#e25b4a' : '#fff8ee'
      ctx.fillRect(x, 0, 16, 32)
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.9), new THREE.MeshLambertMaterial({ map: tex }))
  mesh.castShadow = true
  return mesh
}

function signBoard(text: string): THREE.Mesh {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 160
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#fff8ee'
    ctx.fillRect(0, 0, 512, 160)
    ctx.strokeStyle = '#7a4a28'
    ctx.lineWidth = 12
    ctx.strokeRect(8, 8, 496, 144)
    ctx.fillStyle = '#243022'
    ctx.font = '700 64px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, 256, 84)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.4, 0.06), new THREE.MeshLambertMaterial({ map: tex }))
  mesh.castShadow = true
  return mesh
}

function visibleStandGoods(stand: Record<ItemId, number>, limit: number): ItemId[] {
  const stocked = ITEM_IDS.filter((id) => (stand[id] ?? 0) > 0)
  const show = new Map<ItemId, number>()
  let remaining = 0
  for (const id of stocked) remaining += stand[id] ?? 0
  remaining = Math.min(limit, remaining)
  for (const id of stocked) {
    if (remaining <= 0) break
    show.set(id, 1)
    remaining -= 1
  }
  let guard = 0
  while (remaining > 0 && guard < limit) {
    guard += 1
    let placed = false
    for (const id of stocked) {
      if (remaining <= 0) break
      const have = show.get(id) ?? 0
      if (have >= (stand[id] ?? 0)) continue
      show.set(id, have + 1)
      remaining -= 1
      placed = true
    }
    if (!placed) break
  }
  const out: ItemId[] = []
  for (const id of ITEM_IDS) {
    const count = show.get(id) ?? 0
    for (let i = 0; i < count; i++) out.push(id)
  }
  return out
}

function paintStandBadge(ctx: CanvasRenderingContext2D, text: string): void {
  ctx.clearRect(0, 0, BADGE_W, BADGE_H)
  const parts = text.split(' · ')
  const maxW = BADGE_W - 72
  let font = 56
  let lines = [text]
  while (font >= 32) {
    ctx.font = `700 ${font}px sans-serif`
    lines = wrapBadge(ctx, parts, maxW)
    const widest = Math.max(...lines.map((line) => ctx.measureText(line).width))
    if (widest <= maxW && lines.length <= 3) break
    font -= 2
  }
  ctx.font = `700 ${font}px sans-serif`
  const lineH = font + 8
  const pillH = Math.min(BADGE_H - 10, lines.length * lineH + 24)
  const pillW = BADGE_W - 16
  const y = (BADGE_H - pillH) / 2
  ctx.fillStyle = 'rgba(255,248,236,0.96)'
  roundRect(ctx, 8, y, pillW, pillH, Math.min(28, pillH / 2))
  ctx.fill()
  ctx.fillStyle = '#245024'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const startY = BADGE_H / 2 - ((lines.length - 1) * lineH) / 2
  lines.forEach((line, index) => ctx.fillText(line, BADGE_W / 2, startY + index * lineH))
}

function wrapBadge(ctx: CanvasRenderingContext2D, parts: string[], maxW: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const part of parts) {
    const next = line ? `${line} · ${part}` : part
    if (line && ctx.measureText(next).width > maxW) {
      lines.push(line)
      line = part
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  return lines
}

function paintPad(ctx: CanvasRenderingContext2D, title: string, sub: string): void {
  ctx.clearRect(0, 0, 256, 128)
  ctx.fillStyle = 'rgba(255,248,236,0.94)'
  roundRect(ctx, 8, 18, 240, 96, 28)
  ctx.fill()
  ctx.fillStyle = '#245024'
  ctx.textAlign = 'center'
  let size = 28
  ctx.font = `700 ${size}px sans-serif`
  while (size > 18 && ctx.measureText(title).width > 216) {
    size -= 1
    ctx.font = `700 ${size}px sans-serif`
  }
  ctx.fillText(title, 128, 58)
  ctx.fillStyle = '#8a5a12'
  ctx.font = '700 30px sans-serif'
  ctx.fillText(sub, 128, 96)
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}
