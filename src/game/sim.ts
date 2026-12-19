import {
  BAKERY_COST,
  DOCK_COST,
  FESTIVAL_COST,
  RECIPES,
  applyBakeryUpgrade,
  applyTruckUpgrade,
  bakeryUpgradesMaxed,
  displayCount,
  recipesMaxed,
  truckUpgradesMaxed,
} from './bakery'
import {
  bakeryBlocks,
  freshBakery,
  freshDock,
  freshTruck,
  sellBakedToCustomer,
  syncBakers,
  tickBakery,
  tickTruck,
  truckParked,
  type BakerState,
  type BakeryState,
  type DockState,
  type TruckState,
} from './bakerySim'
import {
  DOUBLE_FARM_COST,
  FEED_NEED,
  GROW_SECONDS,
  HELPER_CARRY,
  PLAYER_STOCK_INTERVAL,
  PLOTS,
  PRODUCE_SECONDS,
  SELL,
  acceptsFeed,
  allPlotsOpen,
  applyUpgrade,
  autoBankOn,
  basePlotsOpen,
  carryCap,
  checkoutWait,
  customerCap,
  emptyStand,
  freshUpgrades,
  harvestInterval,
  harvestRadius,
  helperActionInterval,
  helperMoveSpeed,
  moveSpeed,
  pickCustomerBasket,
  productOf,
  spawnInterval,
  standCap,
  standCount,
  upgradesMaxed,
  type UpgradeLevels,
} from './economy'
import {
  ANIMALS,
  ANIMALS_NORTH,
  BAKERY_PAD,
  COIN_SPILL,
  CROPS,
  CROPS_NORTH,
  CUSTOMER_ROAD,
  CUSTOMER_SPAWN_Z,
  DOCK_PAD,
  FEEDERS,
  HELPER_HOMES,
  PADS,
  PLAYER_SPAWN,
  STAND_BODY,
  STAND_POINT,
  STARTER_COINS,
  TRUCK_BODY,
  boundsOf,
  customerSlot,
  type FarmBounds,
  type Obstacle,
} from './layout'
import {
  BASE_PLOT_IDS,
  EXPAND_PLOT_IDS,
  ITEM_IDS,
  PLOT_IDS,
  RECIPE_IDS,
  isAnimalPlot,
  isCropPlot,
  type AnimalKind,
  type BakeryUpgradeId,
  type GoodId,
  type ItemId,
  type PlotId,
  type RecipeId,
  type TruckUpgradeId,
  type UpgradeId,
} from './types'

export const TUNE = {
  playerRadius: 0.32,
  padRadius: 0.9,
  stockRadius: 1.28,
  feederRadius: 1.12,
  pickupRadius: 0.95,
  helperArrive: 0.4,
  helperHarvestRadius: 0.82,
  helperPickupRadius: 0.9,
  magnetRadius: 2.45,
  magnetCollect: 0.34,
  payPerSecond: 20,
  customerSpeed: 2.1,
  customerWait: 0.3,
  customerRadius: 0.28,
  coinCap: 56,
  gravity: 14,
  autoBankRadius: 2.8,
} as const

export type HelperJobKind = 'idle' | 'harvestPlot' | 'unloadStand' | 'feedPen' | 'collectPen'

export interface HelperJob {
  kind: HelperJobKind
  plot: PlotId | null
}

export interface CropState {
  id: string
  kind: (typeof CROPS)[number]['kind']
  plot: PlotId
  x: number
  z: number
  growth: number
}

export interface AnimalState {
  id: string
  kind: AnimalKind
  plot: PlotId
  x: number
  z: number
  feed: number
  timer: number
  ready: boolean
}

export interface HelperState {
  id: string
  x: number
  z: number
  yaw: number
  carry: ItemId[]
  cooldown: number
  walk: number
  moving: boolean
  /** Seconds spent without getting closer to the current job. */
  stall: number
  /** Closest this job has been. */
  bestDist: number
  aimX: number
  aimZ: number
  /** Committed orbit direction around one obstacle: -1, 0, or 1. */
  bypass: number
  bypassX: number
  bypassZ: number
  /** Seconds spent barely moving while a travel target is still ahead. */
  stuck: number
  job: HelperJob
}

export interface CustomerState {
  id: number
  x: number
  z: number
  yaw: number
  phase: 'approach' | 'queue' | 'buy' | 'leave'
  wait: number
  moving: boolean
  /** -1 leaves to the left of the road, +1 to the right. */
  lane: number
}

export interface CoinState {
  id: number
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  value: number
  phase: 'arc' | 'sit' | 'magnet'
}

export interface FarmStats {
  harvested: number
  stocked: number
  sold: number
  earned: number
  fed: number
}

export interface FarmState {
  seed: number
  coins: number
  muted: boolean
  payAcc: number
  customerTimer: number
  nextId: number
  farmDoubled: boolean
  won: boolean
  act3Open: boolean
  act3Announced: boolean
  bakery: BakeryState
  dock: DockState
  truck: TruckState
  bakers: BakerState[]
  player: {
    x: number
    z: number
    yaw: number
    walk: number
    carry: ItemId[]
    cooldown: number
    moving: boolean
    /** Wide coin magnet stays off until the farmer has actually walked. */
    movedOnce: boolean
  }
  plots: Record<PlotId, { paid: number; unlocked: boolean }>
  crops: CropState[]
  animals: AnimalState[]
  helpers: HelperState[]
  customers: CustomerState[]
  coinsWorld: CoinState[]
  stand: Record<ItemId, number>
  upgrades: UpgradeLevels
  stats: FarmStats
}

export type SimEvent =
  | { type: 'harvest'; x: number; z: number; item: ItemId; cropId: string }
  | { type: 'stock'; x: number; z: number; item: ItemId }
  | { type: 'feed'; x: number; z: number; item: ItemId }
  | { type: 'pickup'; x: number; z: number; item: ItemId; animalId: string }
  | { type: 'buy'; x: number; z: number; item: GoodId; value: number }
  | { type: 'coin'; x: number; z: number; value: number }
  | { type: 'bank'; x: number; z: number; value: number }
  | { type: 'unlock'; plot: PlotId; x: number; z: number }
  | { type: 'upgrade'; id: UpgradeId | BakeryUpgradeId | TruckUpgradeId }
  | { type: 'pay'; x: number; z: number }
  | { type: 'ready'; x: number; z: number; item: ItemId }
  | { type: 'expand' }
  | { type: 'act3' }
  | { type: 'bakery' }
  | { type: 'dock' }
  | { type: 'recipe'; id: RecipeId }
  | { type: 'bakeStart'; recipe: RecipeId }
  | { type: 'bakeDone'; recipe: RecipeId }
  | { type: 'stockBake'; recipe: RecipeId }
  | { type: 'truckArrive' }
  | { type: 'truckPark' }
  | { type: 'truckLoad'; id: ItemId | RecipeId }
  | { type: 'truckDone'; value: number; express: boolean }
  | { type: 'truckTimeout'; value: number; express: boolean }
  | { type: 'truckLeave' }
  | { type: 'festival' }
  | { type: 'win' }

const EVENT_CAP = 80

function emptyPlots(): FarmState['plots'] {
  return {
    home: { paid: 0, unlocked: true },
    corn: { paid: 0, unlocked: false },
    coop: { paid: 0, unlocked: false },
    flowers: { paid: 0, unlocked: false },
    berries: { paid: 0, unlocked: false },
    pasture: { paid: 0, unlocked: false },
    home2: { paid: 0, unlocked: false },
    corn2: { paid: 0, unlocked: false },
    coop2: { paid: 0, unlocked: false },
    flowers2: { paid: 0, unlocked: false },
    berries2: { paid: 0, unlocked: false },
    pasture2: { paid: 0, unlocked: false },
  }
}

function idleJob(): HelperJob {
  return { kind: 'idle', plot: null }
}

export function freshState(): FarmState {
  const state: FarmState = {
    seed: 0x51f00d,
    coins: 0,
    muted: false,
    payAcc: 0,
    customerTimer: 0.4,
    nextId: 1,
    farmDoubled: false,
    won: false,
    act3Open: false,
    act3Announced: false,
    bakery: freshBakery(),
    dock: freshDock(),
    truck: freshTruck(),
    bakers: [],
    player: {
      x: PLAYER_SPAWN.x,
      z: PLAYER_SPAWN.z,
      yaw: 0,
      walk: 0,
      carry: [],
      cooldown: 0,
      moving: false,
      movedOnce: false,
    },
    plots: emptyPlots(),
    crops: CROPS.map((crop) => ({ ...crop })),
    animals: ANIMALS.map((animal) => ({ ...animal, feed: 0, timer: 0, ready: false })),
    helpers: [],
    customers: [],
    coinsWorld: [],
    stand: emptyStand(),
    upgrades: freshUpgrades(),
    stats: { harvested: 0, stocked: 0, sold: 0, earned: 0, fed: 0 },
  }
  for (const spot of STARTER_COINS) {
    state.coinsWorld.push({
      id: state.nextId++,
      x: spot.x,
      y: 0.14,
      z: spot.z,
      vx: 0,
      vy: 0,
      vz: 0,
      value: 1,
      phase: 'sit',
    })
  }
  return state
}

export class FarmSim {
  readonly state: FarmState
  private events: SimEvent[] = []

  constructor(state?: FarmState) {
    this.state = state ?? freshState()
    ensureFarmLayout(this.state)
    maybeOpenAct3(this.state, this.events)
    unstickFarmActors(this.state)
  }

  placePlayer(x: number, z: number): void {
    this.state.player.x = x
    this.state.player.z = z
  }

  tick(dt: number, intentX = 0, intentZ = 0): void {
    if (!(dt > 0)) return
    const state = this.state
    syncHelpers(state)
    syncBakers(state)
    grow(state, dt)
    animals(state, this.events, dt)
    movePlayer(state, intentX, intentZ, dt)
    playerActions(state, this.events, dt)
    helpers(state, this.events, dt)
    tickBakery(state, this.events, dt)
    tickTruck(state, this.events, dt)
    customers(state, this.events, dt)
    coins(state, this.events, dt)
    if (autoBankOn(state.upgrades)) sweepStandCoins(state, this.events)
    maybeOpenAct3(state, this.events)
    if (this.events.length > EVENT_CAP) this.events.splice(0, this.events.length - EVENT_CAP)
  }

  drainEvents(): SimEvent[] {
    const out = this.events
    this.events = []
    return out
  }

  buy(id: UpgradeId): boolean {
    const next = applyUpgrade(this.state.upgrades, this.state.coins, id)
    if (next === null) return false
    this.state.coins = next
    syncHelpers(this.state)
    this.events.push({ type: 'upgrade', id })
    if (id === 'autoBank') sweepStandCoins(this.state, this.events)
    return true
  }

  buyBakery(): boolean {
    if (!this.state.act3Open || this.state.bakery.unlocked) return false
    if (this.state.coins < BAKERY_COST) return false
    this.state.coins -= BAKERY_COST
    unlockBakery(this.state, this.events)
    return true
  }

  buyRecipe(id: RecipeId): boolean {
    if (!this.state.bakery.unlocked || this.state.bakery.recipes[id]) return false
    const cost = RECIPES[id].unlockCost
    if (cost <= 0 || this.state.coins < cost) return false
    this.state.coins -= cost
    this.state.bakery.recipes[id] = true
    this.events.push({ type: 'recipe', id })
    return true
  }

  buyBakeryUpgrade(id: BakeryUpgradeId): boolean {
    const next = applyBakeryUpgrade(this.state.bakery.unlocked, this.state.bakery.upgrades, this.state.coins, id)
    if (next === null) return false
    this.state.coins = next
    syncBakers(this.state)
    this.events.push({ type: 'upgrade', id })
    return true
  }

  buyDock(): boolean {
    if (!this.state.act3Open || this.state.dock.unlocked) return false
    if (this.state.coins < DOCK_COST) return false
    this.state.coins -= DOCK_COST
    unlockDock(this.state, this.events)
    return true
  }

  buyTruckUpgrade(id: TruckUpgradeId): boolean {
    const next = applyTruckUpgrade(this.state.dock.unlocked, this.state.dock.upgrades, this.state.coins, id)
    if (next === null) return false
    this.state.coins = next
    this.events.push({ type: 'upgrade', id })
    return true
  }

  buyFestival(): boolean {
    const gate = festivalBlock(this.state)
    if (!gate.ok) return false
    this.state.coins -= FESTIVAL_COST
    this.state.won = true
    this.events.push({ type: 'festival' })
    this.events.push({ type: 'win' })
    return true
  }

  doubleFarm(): boolean {
    const gate = doubleFarmBlock(this.state)
    if (!gate.ok) return false
    applyDoubleFarm(this.state)
    this.events.push({ type: 'expand' })
    return true
  }

  checkWin(): boolean {
    maybeOpenAct3(this.state, this.events)
    return this.state.won
  }
}

export function doubleFarmBlock(state: FarmState): { ok: boolean; reason: string } {
  if (state.farmDoubled) return { ok: false, reason: 'Farm already doubled' }
  if (!basePlotsOpen(state.plots)) return { ok: false, reason: 'Open every plot and pen' }
  if (!upgradesMaxed(state.upgrades)) return { ok: false, reason: 'Max every upgrade' }
  if (state.coins < DOUBLE_FARM_COST) return { ok: false, reason: 'Need 10,000 coins' }
  return { ok: true, reason: 'Double the Farm' }
}

export function applyDoubleFarm(state: FarmState): void {
  const muted = state.muted === true
  const fresh = freshState()
  state.seed = fresh.seed
  state.coins = 0
  state.muted = muted
  state.payAcc = 0
  state.customerTimer = fresh.customerTimer
  state.nextId = fresh.nextId
  state.farmDoubled = true
  state.won = false
  state.act3Open = false
  state.act3Announced = false
  state.bakery = freshBakery()
  state.dock = freshDock()
  state.truck = freshTruck()
  state.bakers = []
  state.player = {
    x: PLAYER_SPAWN.x,
    z: PLAYER_SPAWN.z,
    yaw: 0,
    walk: 0,
    carry: [],
    cooldown: 0,
    moving: false,
    movedOnce: false,
  }
  state.plots = fresh.plots
  state.crops = CROPS.map((crop) => ({ ...crop }))
  state.animals = ANIMALS.map((animal) => ({ ...animal, feed: 0, timer: 0, ready: false }))
  state.helpers = []
  state.customers = []
  state.coinsWorld = fresh.coinsWorld
  state.stand = emptyStand()
  state.upgrades = freshUpgrades()
  state.stats = { harvested: 0, stocked: 0, sold: 0, earned: 0, fed: 0 }
  ensureFarmLayout(state)
}

export function ensureFarmLayout(state: FarmState): void {
  if (!state.farmDoubled) {
    state.crops = state.crops.filter((crop) => CROPS.some((spot) => spot.id === crop.id))
    state.animals = state.animals.filter((animal) => ANIMALS.some((spot) => spot.id === animal.id))
    for (const id of EXPAND_PLOT_IDS) {
      state.plots[id].unlocked = false
      state.plots[id].paid = 0
    }
    state.act3Open = false
    return
  }
  for (const spot of CROPS_NORTH) {
    if (!state.crops.some((crop) => crop.id === spot.id)) state.crops.push({ ...spot })
  }
  for (const spot of ANIMALS_NORTH) {
    if (!state.animals.some((animal) => animal.id === spot.id)) {
      state.animals.push({ ...spot, feed: 0, timer: 0, ready: false })
    }
  }
}

export function act3Ready(state: FarmState): boolean {
  return state.farmDoubled && allPlotsOpen(state.plots)
}

export function maybeOpenAct3(state: FarmState, events: SimEvent[]): boolean {
  if (!act3Ready(state)) return false
  state.act3Open = true
  if (state.act3Announced) return false
  state.act3Announced = true
  events.push({ type: 'act3' })
  return true
}

export function canWin(state: FarmState): boolean {
  return festivalBlock(state).ok
}

export function festivalBlock(state: FarmState): { ok: boolean; reason: string } {
  if (state.won) return { ok: false, reason: 'Festival already held' }
  if (!state.farmDoubled) return { ok: false, reason: 'Double the farm first' }
  if (!allPlotsOpen(state.plots)) return { ok: false, reason: 'Open every plot and pen' }
  if (!upgradesMaxed(state.upgrades)) return { ok: false, reason: 'Max every farm upgrade' }
  if (!state.bakery.unlocked) return { ok: false, reason: 'Open the Bakery' }
  if (!recipesMaxed(state.bakery.recipes)) return { ok: false, reason: 'Unlock every recipe' }
  if (!bakeryUpgradesMaxed(state.bakery.upgrades)) return { ok: false, reason: 'Max every bakery upgrade' }
  if (!state.dock.unlocked) return { ok: false, reason: 'Open the Loading Dock' }
  if (!truckUpgradesMaxed(state.dock.upgrades)) return { ok: false, reason: 'Max every truck upgrade' }
  if (state.coins < FESTIVAL_COST) return { ok: false, reason: 'Need 25,000 coins' }
  return { ok: true, reason: 'Grand Harvest Festival' }
}

export function unlockBakery(state: FarmState, events: SimEvent[]): void {
  state.bakery.unlocked = true
  state.bakery.paid = BAKERY_COST
  state.bakery.recipes.cornbread = true
  syncBakers(state)
  unstickFarmActors(state)
  events.push({ type: 'bakery' })
}

export function unlockDock(state: FarmState, events: SimEvent[]): void {
  state.dock.unlocked = true
  state.dock.paid = DOCK_COST
  state.truck = freshTruck()
  unstickFarmActors(state)
  events.push({ type: 'dock' })
}

export function farmBounds(state: FarmState): FarmBounds {
  return boundsOf(state.farmDoubled)
}

export function syncHelpers(state: FarmState): void {
  const want = state.upgrades.farmhands
  while (state.helpers.length < want) {
    const index = state.helpers.length
    const home = HELPER_HOMES[index] ?? HELPER_HOMES[0]
    state.helpers.push({
      id: `hand-${index}`,
      x: home.x,
      z: home.z,
      yaw: 0,
      carry: [],
      cooldown: 0,
      walk: 0,
      moving: false,
      stall: 0,
      bestDist: 0,
      aimX: home.x,
      aimZ: home.z,
      bypass: 0,
      bypassX: home.x,
      bypassZ: home.z,
      stuck: 0,
      job: idleJob(),
    })
  }
  while (state.helpers.length > want) {
    const extra = state.helpers.pop()
    if (!extra) break
    for (const item of extra.carry) giveToStandOrDrop(state, item)
    extra.carry.length = 0
  }
}

function grow(state: FarmState, dt: number): void {
  for (const crop of state.crops) {
    if (!state.plots[crop.plot].unlocked) continue
    if (crop.growth >= 1) continue
    crop.growth = Math.min(1, crop.growth + dt / GROW_SECONDS[crop.kind])
  }
}

function animals(state: FarmState, events: SimEvent[], dt: number): void {
  for (const animal of state.animals) {
    if (!state.plots[animal.plot].unlocked) continue
    if (animal.ready) continue
    if (animal.feed < FEED_NEED[animal.kind]) continue
    animal.timer += dt
    if (animal.timer >= PRODUCE_SECONDS[animal.kind]) {
      animal.timer = PRODUCE_SECONDS[animal.kind]
      animal.ready = true
      animal.feed = 0
      events.push({ type: 'ready', x: animal.x, z: animal.z, item: productOf(animal.kind) })
    }
  }
}

function movePlayer(state: FarmState, intentX: number, intentZ: number, dt: number): void {
  const player = state.player
  let ix = intentX
  let iz = intentZ
  const mag = Math.hypot(ix, iz)
  if (mag < 0.12) {
    ix = 0
    iz = 0
  } else if (mag > 1) {
    ix /= mag
    iz /= mag
  }
  const beforeX = player.x
  const beforeZ = player.z
  if (ix !== 0 || iz !== 0) {
    const step = moveSpeed(state.upgrades) * Math.min(1, Math.hypot(ix, iz)) * dt
    const moved = slide(player.x, player.z, ix * step, iz * step, TUNE.playerRadius, blocks(state), farmBounds(state))
    player.x = moved.x
    player.z = moved.z
    player.yaw = lerpAngle(player.yaw, Math.atan2(ix, iz), 1 - Math.exp(-14 * dt))
  }
  const traveled = Math.hypot(player.x - beforeX, player.z - beforeZ)
  player.moving = traveled > 0.002
  if (player.moving) {
    player.walk += dt * 9
    player.movedOnce = true
  }
  player.cooldown = Math.max(0, player.cooldown - dt)
}

function playerActions(state: FarmState, events: SimEvent[], dt: number): void {
  const player = state.player
  payPads(state, events, dt)
  if (player.cooldown > 0) return
  if (tryStock(state, player, TUNE.stockRadius, PLAYER_STOCK_INTERVAL, events)) return
  if (tryFeed(state, player, TUNE.feederRadius, harvestInterval(state.upgrades), events)) return
  if (tryPickup(state, player, TUNE.pickupRadius, harvestInterval(state.upgrades), events)) return
  tryHarvest(state, player, harvestRadius(state.upgrades), carryCap(state.upgrades), harvestInterval(state.upgrades), events)
}

function helpers(state: FarmState, events: SimEvent[], dt: number): void {
  const speed = helperMoveSpeed(state.upgrades)
  const action = helperActionInterval(state.upgrades)
  state.helpers.forEach((helper, index) => {
    helper.cooldown = Math.max(0, helper.cooldown - dt)
    refreshHelperJob(state, helper, index)
    const target = helperTarget(state, helper)
    if (!target) {
      helper.bypass = 0
      const home = HELPER_HOMES[index] ?? HELPER_HOMES[0]
      idleOrHome(state, helper, home.x, home.z, speed, dt)
      return
    }
    const dist = Math.hypot(target.x - helper.x, target.z - helper.z)
    if (dist > target.arrive) {
      moveHelper(state, helper, target.x, target.z, speed, dt)
      return
    }
    helper.stall = 0
    helper.bypass = 0
    helper.moving = false
    if (helper.cooldown > 0) return
    if (target.act === 'stock') {
      tryStock(state, helper, TUNE.stockRadius + 0.3, action * 0.55, events)
    } else if (target.act === 'feed') {
      tryFeed(state, helper, TUNE.feederRadius + 0.2, action, events, helper.job.plot)
    } else if (target.act === 'pickup') {
      tryPickup(state, helper, TUNE.helperPickupRadius, action, events, helper.job.plot)
    } else {
      tryHarvest(state, helper, TUNE.helperHarvestRadius, HELPER_CARRY, action, events, helper.job.plot)
    }
  })
}

interface ActTarget {
  x: number
  z: number
  arrive: number
  act: 'harvest' | 'pickup' | 'feed' | 'stock'
}

function refreshHelperJob(state: FarmState, helper: HelperState, index: number): void {
  if (jobStillValid(state, helper)) return
  helper.job = pickHelperJob(state, helper, index)
}

function jobStillValid(state: FarmState, helper: HelperState): boolean {
  const job = helper.job
  if (job.kind === 'unloadStand') {
    if (helper.carry.length === 0) return false
    return standCount(state.stand) < standCap(state.upgrades)
  }
  if (job.kind === 'harvestPlot' && job.plot) {
    if (helper.carry.length >= HELPER_CARRY) return false
    if (plotClaimedByOther(state, helper, job.plot)) return false
    return plotHasHarvestWork(state, job.plot)
  }
  if (job.kind === 'feedPen' && job.plot && isAnimalPlot(job.plot)) {
    return penNeedsFeed(state, job.plot, helper.carry)
  }
  if (job.kind === 'collectPen' && job.plot) {
    if (helper.carry.length >= HELPER_CARRY) return false
    return penHasReady(state, job.plot)
  }
  return false
}

function pickHelperJob(state: FarmState, helper: HelperState, index: number): HelperJob {
  if (helper.carry.length >= HELPER_CARRY && standCount(state.stand) < standCap(state.upgrades)) {
    return { kind: 'unloadStand', plot: null }
  }
  if (
    helper.job.kind === 'harvestPlot' &&
    helper.job.plot &&
    helper.carry.length < HELPER_CARRY &&
    plotHasHarvestWork(state, helper.job.plot) &&
    !plotClaimedByOther(state, helper, helper.job.plot)
  ) {
    return helper.job
  }
  const feedPlot = nextFeedPen(state, helper, index)
  if (feedPlot) return { kind: 'feedPen', plot: feedPlot }
  if (helper.carry.length > 0 && standCount(state.stand) < standCap(state.upgrades)) {
    return { kind: 'unloadStand', plot: null }
  }
  const collectPlot = nextCollectPen(state, helper, index)
  if (collectPlot && helper.carry.length < HELPER_CARRY) return { kind: 'collectPen', plot: collectPlot }
  const harvestPlot = nextHarvestPlot(state, helper, index)
  if (harvestPlot && helper.carry.length < HELPER_CARRY) return { kind: 'harvestPlot', plot: harvestPlot }
  return idleJob()
}

function helperTarget(state: FarmState, helper: HelperState): ActTarget | null {
  const job = helper.job
  if (job.kind === 'unloadStand') {
    return { x: STAND_POINT.x, z: STAND_POINT.z, arrive: 0.55, act: 'stock' }
  }
  if (job.kind === 'feedPen' && job.plot && isAnimalPlot(job.plot)) {
    const spot = FEEDERS[job.plot]
    return { x: spot.x, z: spot.z, arrive: 0.45, act: 'feed' }
  }
  if (job.kind === 'collectPen' && job.plot) {
    const ready = nearestReadyOnPlot(state, helper.x, helper.z, job.plot)
    if (ready) return { x: ready.x, z: ready.z, arrive: 0.45, act: 'pickup' }
  }
  if (job.kind === 'harvestPlot' && job.plot) {
    const ripe = nearestRipeOnPlot(state, helper.x, helper.z, job.plot)
    if (ripe) return { x: ripe.x, z: ripe.z, arrive: TUNE.helperArrive, act: 'harvest' }
    const wait = plotWaitPoint(state, job.plot)
    if (wait) return { x: wait.x, z: wait.z, arrive: 0.55, act: 'harvest' }
  }
  return null
}

function plotHasHarvestWork(state: FarmState, plot: PlotId): boolean {
  if (!state.plots[plot]?.unlocked) return false
  return state.crops.some((crop) => crop.plot === plot && cropRipensSoon(crop))
}

function cropRipensSoon(crop: CropState): boolean {
  if (crop.growth >= 1) return true
  if (crop.growth <= 0) return false
  return (1 - crop.growth) * GROW_SECONDS[crop.kind] <= 3.6
}

function plotClaimedByOther(state: FarmState, helper: HelperState, plot: PlotId): boolean {
  return state.helpers.some((other) => other !== helper && other.job.kind === 'harvestPlot' && other.job.plot === plot)
}

function plotWaitPoint(state: FarmState, plot: PlotId): { x: number; z: number } | null {
  let x = 0
  let z = 0
  let n = 0
  for (const crop of state.crops) {
    if (crop.plot !== plot) continue
    x += crop.x
    z += crop.z
    n += 1
  }
  if (n === 0) return null
  return { x: x / n, z: z / n }
}

function plotHasRipe(state: FarmState, plot: PlotId): boolean {
  if (!state.plots[plot]?.unlocked) return false
  return state.crops.some((crop) => crop.plot === plot && crop.growth >= 1)
}

function penHasReady(state: FarmState, plot: PlotId): boolean {
  if (!state.plots[plot]?.unlocked) return false
  return state.animals.some((animal) => animal.plot === plot && animal.ready)
}

function penNeedsFeed(state: FarmState, plot: PlotId, carry: readonly ItemId[]): boolean {
  if (!state.plots[plot]?.unlocked) return false
  return state.animals.some((animal) => {
    if (animal.plot !== plot || animal.ready) return false
    if (animal.feed >= FEED_NEED[animal.kind]) return false
    return carryHasFeed(carry, animal.kind)
  })
}

function cropPlots(state: FarmState): PlotId[] {
  return PLOT_IDS.filter((id) => isCropPlot(id) && state.plots[id].unlocked)
}

function animalPlots(state: FarmState): PlotId[] {
  return PLOT_IDS.filter((id) => isAnimalPlot(id) && state.plots[id].unlocked)
}

function nextHarvestPlot(state: FarmState, helper: HelperState, index: number): PlotId | null {
  const open = cropPlots(state).filter((plot) => plotHasHarvestWork(state, plot) && !plotClaimedByOther(state, helper, plot))
  const ripePlots = open.filter((plot) => plotHasRipe(state, plot))
  const plots = ripePlots.length > 0 ? ripePlots : open
  if (plots.length === 0) return null
  const start = index % plots.length
  const ordered = [...plots.slice(start), ...plots.slice(0, start)]
  let best = ordered[0]
  let bestD = Infinity
  for (const plot of ordered) {
    const ripe = nearestRipeOnPlot(state, helper.x, helper.z, plot)
    const spot = ripe ?? plotWaitPoint(state, plot)
    if (!spot) continue
    const dist = Math.hypot(spot.x - helper.x, spot.z - helper.z)
    if (dist < bestD) {
      bestD = dist
      best = plot
    }
  }
  return best
}

function nextFeedPen(state: FarmState, helper: HelperState, index: number): PlotId | null {
  const pens = animalPlots(state).filter((plot) => penNeedsFeed(state, plot, helper.carry))
  if (pens.length === 0) return null
  const start = index % pens.length
  return [...pens.slice(start), ...pens.slice(0, start)][0] ?? pens[0]
}

function nextCollectPen(state: FarmState, helper: HelperState, index: number): PlotId | null {
  const pens = animalPlots(state).filter((plot) => penHasReady(state, plot))
  if (pens.length === 0) return null
  let best = pens[index % pens.length]
  let bestD = Infinity
  for (const plot of pens) {
    const ready = nearestReadyOnPlot(state, helper.x, helper.z, plot)
    if (!ready) continue
    const dist = Math.hypot(ready.x - helper.x, ready.z - helper.z)
    if (dist < bestD) {
      bestD = dist
      best = plot
    }
  }
  return best
}

const HELPER_RADIUS = TUNE.playerRadius * 0.9

/**
 * Walk toward a job. A blocked step commits to one side of that obstacle and
 * keeps it until the straight line is clear, or until a second of travel
 * still isn't getting closer.
 */
function moveHelper(state: FarmState, helper: HelperState, tx: number, tz: number, speed: number, dt: number): void {
  const obstacles = blocks(state)
  const bounds = farmBounds(state)
  const dx = tx - helper.x
  const dz = tz - helper.z
  const dist = Math.hypot(dx, dz)
  if (dist < 0.04) {
    helper.moving = false
    helper.bypass = 0
    return
  }
  if (Math.hypot(helper.aimX - tx, helper.aimZ - tz) > 0.4) {
    helper.aimX = tx
    helper.aimZ = tz
    helper.bestDist = dist
    helper.stall = 0
    helper.stuck = 0
    helper.bypass = 0
  }
  const beforeX = helper.x
  const beforeZ = helper.z
  const step = Math.min(dist, speed * dt)
  const direct = slide(helper.x, helper.z, (dx / dist) * step, (dz / dist) * step, HELPER_RADIUS, obstacles, bounds)
  const gained = dist - Math.hypot(tx - direct.x, tz - direct.z)
  const directMoved = Math.hypot(direct.x - helper.x, direct.z - helper.z)
  const blocker = obstacleOnPath(helper.x, helper.z, tx, tz, HELPER_RADIUS, obstacles)
  const blockerNear = Boolean(blocker && Math.hypot(helper.x - blocker.x, helper.z - blocker.z) < blocker.r + HELPER_RADIUS + 1.15)
  if ((!blocker || !blockerNear) && directMoved > step * 0.45 && gained >= step * 0.45) {
    helper.moving = directMoved > 0.002
    helper.x = direct.x
    helper.z = direct.z
    helper.bypass = 0
    noteHelperProgress(helper, Math.hypot(tx - helper.x, tz - helper.z), dt)
    noteHelperStuck(state, helper, beforeX, beforeZ, tx, tz, speed, dt)
    turnHelper(helper, dx, dz, dt)
    return
  }
  const orbit = localOrbit(helper, blocker, obstacles)
  if (!orbit) {
    helper.moving = directMoved > 0.002
    helper.x = direct.x
    helper.z = direct.z
    noteHelperProgress(helper, Math.hypot(tx - helper.x, tz - helper.z), dt)
    noteHelperStuck(state, helper, beforeX, beforeZ, tx, tz, speed, dt)
    turnHelper(helper, dx, dz, dt)
    return
  }
  const same = helper.bypass !== 0 && Math.hypot(helper.bypassX - orbit.x, helper.bypassZ - orbit.z) < 0.25
  if (!same) {
    helper.bypass = pickOrbitSide(helper.x, helper.z, orbit, tx, tz, HELPER_RADIUS)
    helper.bypassX = orbit.x
    helper.bypassZ = orbit.z
    helper.stall = 0
    helper.bestDist = dist
  }
  const next = orbitStep(helper.x, helper.z, orbit, helper.bypass, step, HELPER_RADIUS)
  const moved = slide(helper.x, helper.z, next.x - helper.x, next.z - helper.z, HELPER_RADIUS, obstacles, bounds)
  helper.moving = Math.hypot(moved.x - helper.x, moved.z - helper.z) > 0.002
  helper.x = moved.x
  helper.z = moved.z
  const after = Math.hypot(tx - helper.x, tz - helper.z)
  if (noteHelperProgress(helper, after, dt)) {
    helper.bypass = helper.bypass === 0 ? 1 : -helper.bypass
    helper.stall = 0
    helper.bestDist = after
  }
  noteHelperStuck(state, helper, beforeX, beforeZ, tx, tz, speed, dt)
  turnHelper(helper, tx - helper.x, tz - helper.z, dt)
}

function localOrbit(helper: HelperState, blocker: Obstacle | null, obstacles: readonly Obstacle[]): Obstacle | null {
  const nearby = nearestObstacle(helper.x, helper.z, HELPER_RADIUS, obstacles)
  if (nearby && Math.hypot(helper.x - nearby.x, helper.z - nearby.z) < nearby.r + HELPER_RADIUS + 0.85) return nearby
  return blocker ?? nearby
}

function noteHelperStuck(
  state: FarmState,
  helper: HelperState,
  beforeX: number,
  beforeZ: number,
  tx: number,
  tz: number,
  speed: number,
  dt: number,
): void {
  const traveled = Math.hypot(helper.x - beforeX, helper.z - beforeZ)
  if (traveled >= 0.004) {
    helper.stuck = 0
    return
  }
  helper.stuck += dt
  if (helper.stuck < 1.15) return
  unstickHelper(state, helper, tx, tz, speed, dt)
  helper.stuck = 0
  helper.stall = 0
}

function unstickHelper(state: FarmState, helper: HelperState, tx: number, tz: number, speed: number, dt: number): void {
  const obstacles = blocks(state)
  const bounds = farmBounds(state)
  const step = Math.max(0.08, speed * dt * 1.8)
  helper.bypass = helper.bypass === 0 ? 1 : ((-helper.bypass) as 1 | -1)
  const orbit = nearestObstacle(helper.x, helper.z, HELPER_RADIUS, obstacles)
  const tries: { x: number; z: number }[] = []
  if (orbit) {
    tries.push(orbitStep(helper.x, helper.z, orbit, helper.bypass, step, HELPER_RADIUS))
    tries.push(orbitStep(helper.x, helper.z, orbit, -helper.bypass, step, HELPER_RADIUS))
    const ox = helper.x - orbit.x
    const oz = helper.z - orbit.z
    const olen = Math.hypot(ox, oz) || 1
    tries.push({ x: helper.x + (ox / olen) * step, z: helper.z + (oz / olen) * step })
  }
  const dx = tx - helper.x
  const dz = tz - helper.z
  const dist = Math.hypot(dx, dz) || 1
  tries.push({ x: helper.x + (dx / dist) * step, z: helper.z + (dz / dist) * step })
  tries.push({ x: helper.x + (-dz / dist) * step, z: helper.z + (dx / dist) * step })
  tries.push({ x: helper.x + (dz / dist) * step, z: helper.z + (-dx / dist) * step })
  for (const dest of tries) {
    const moved = slide(helper.x, helper.z, dest.x - helper.x, dest.z - helper.z, HELPER_RADIUS, obstacles, bounds)
    if (Math.hypot(moved.x - helper.x, moved.z - helper.z) > 0.01) {
      helper.x = moved.x
      helper.z = moved.z
      helper.moving = true
      helper.bestDist = Math.hypot(tx - helper.x, tz - helper.z)
      if (orbit) {
        helper.bypassX = orbit.x
        helper.bypassZ = orbit.z
      }
      return
    }
  }
}

function noteHelperProgress(helper: HelperState, dist: number, dt: number): boolean {
  if (dist < helper.bestDist - 0.05) {
    helper.bestDist = dist
    helper.stall = 0
    return false
  }
  if (dist > helper.bestDist + 0.12) helper.stall += dt
  else helper.stall = Math.max(0, helper.stall - dt * 0.35)
  return helper.stall > 1.05
}

function turnHelper(helper: HelperState, dx: number, dz: number, dt: number): void {
  if (dx * dx + dz * dz < 1e-6) return
  helper.yaw = lerpAngle(helper.yaw, Math.atan2(dx, dz), 1 - Math.exp(-10 * dt))
  if (helper.moving) helper.walk += dt * 9
}

function pickOrbitSide(x: number, z: number, orbit: Obstacle, tx: number, tz: number, radius: number): 1 | -1 {
  const score = (side: 1 | -1) => {
    let px = x
    let pz = z
    for (let i = 0; i < 10; i++) {
      const next = orbitStep(px, pz, orbit, side, 0.32, radius)
      px = next.x
      pz = next.z
      if (!obstacleOnPath(px, pz, tx, tz, radius, [orbit])) return Math.hypot(tx - px, tz - pz) - 20
    }
    return Math.hypot(tx - px, tz - pz)
  }
  return score(1) <= score(-1) ? 1 : -1
}

function orbitStep(x: number, z: number, orbit: Obstacle, side: number, step: number, radius: number): { x: number; z: number } {
  const min = radius + orbit.r + 0.06
  let rx = x - orbit.x
  let rz = z - orbit.z
  let len = Math.hypot(rx, rz)
  if (len < 1e-5) {
    rx = 1
    rz = 0
    len = 1
  }
  const ang = ((side < 0 ? -1 : 1) * step) / Math.max(len, min)
  const cos = Math.cos(ang)
  const sin = Math.sin(ang)
  const qx = rx * cos - rz * sin
  const qz = rx * sin + rz * cos
  const qlen = Math.hypot(qx, qz) || 1
  const nextLen = len > min ? Math.max(min, len - step) : min
  return { x: orbit.x + (qx / qlen) * nextLen, z: orbit.z + (qz / qlen) * nextLen }
}

function obstacleOnPath(
  x: number,
  z: number,
  tx: number,
  tz: number,
  radius: number,
  obstacles: readonly Obstacle[],
): Obstacle | null {
  const dx = tx - x
  const dz = tz - z
  const len2 = dx * dx + dz * dz
  if (len2 < 1e-6) return null
  let best: Obstacle | null = null
  let bestT = Infinity
  for (const obstacle of obstacles) {
    const reach = radius + obstacle.r
    const t = clamp(((obstacle.x - x) * dx + (obstacle.z - z) * dz) / len2, 0, 1)
    if (t < 0.04) continue
    const px = x + dx * t
    const pz = z + dz * t
    if (Math.hypot(px - obstacle.x, pz - obstacle.z) >= reach) continue
    if (t < bestT) {
      best = obstacle
      bestT = t
    }
  }
  return best
}

function nearestObstacle(x: number, z: number, radius: number, obstacles: readonly Obstacle[]): Obstacle | null {
  let best: Obstacle | null = null
  let bestD = Infinity
  for (const obstacle of obstacles) {
    const dist = Math.hypot(x - obstacle.x, z - obstacle.z) - obstacle.r - radius
    if (dist < bestD) {
      best = obstacle
      bestD = dist
    }
  }
  return bestD < 0.8 ? best : null
}

function idleOrHome(
  state: FarmState,
  helper: HelperState,
  x: number,
  z: number,
  speed: number,
  dt: number,
): void {
  if (Math.hypot(helper.x - x, helper.z - z) > 0.55) {
    stepAgent(state, helper, x, z, speed * 0.55, dt, true)
    return
  }
  helper.moving = false
}

function customers(state: FarmState, events: SimEvent[], dt: number): void {
  const stocked = standCount(state.stand) > 0 || displayCount(state.bakery.display) > 0
  if (stocked) state.customerTimer -= dt
  if (stocked && state.customerTimer <= 0 && state.customers.length < customerCap(state.upgrades)) {
    state.customerTimer = spawnInterval(state.upgrades)
    const truckBusy = truckParked(state)
    const side = truckBusy ? 1 : nextRand(state) < 0.5 ? -1 : 1
    let x = side * (4.7 + nextRand(state) * 0.8)
    for (let guard = 0; guard < 4; guard++) {
      const crowded = state.customers.some((other) => Math.hypot(other.x - x, other.z - CUSTOMER_SPAWN_Z) < 0.7)
      if (!crowded) break
      x = side * (4.1 + nextRand(state) * 1.4)
    }
    state.customers.push({
      id: state.nextId++,
      x,
      z: CUSTOMER_SPAWN_Z,
      yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2,
      phase: 'approach',
      wait: 0,
      moving: true,
      lane: side,
    })
  }

  const lineup = state.customers.filter((customer) => customer.phase !== 'leave')
  lineup.sort((a, b) => a.id - b.id)
  const slotOf = new Map<number, number>()
  lineup.forEach((customer, index) => slotOf.set(customer.id, index))

  for (let i = state.customers.length - 1; i >= 0; i--) {
    const customer = state.customers[i]
    if (customer.phase === 'leave') {
      const exitX = customer.lane < 0 ? CUSTOMER_ROAD.minX + 0.2 : CUSTOMER_ROAD.maxX - 0.2
      const exitZ = CUSTOMER_SPAWN_Z
      stepCustomer(state, customer, exitX, exitZ, dt)
      if (Math.hypot(customer.x - exitX, customer.z - exitZ) < 0.34) state.customers.splice(i, 1)
      continue
    }

    const slot = customerSlot(slotOf.get(customer.id) ?? 0)
    const slotIndex = slotOf.get(customer.id) ?? 0
    const dist = Math.hypot(customer.x - slot.x, customer.z - slot.z)
    if (customer.phase === 'buy') {
      customer.wait -= dt
      if (dist > 0.08) stepCustomer(state, customer, slot.x, slot.z, dt)
      else {
        customer.moving = false
        customer.yaw = lerpAngle(customer.yaw, 0, 1 - Math.exp(-10 * dt))
      }
      if (customer.wait <= 0) {
        const basket = pickCustomerBasket(state.stand)
        let value = 0
        let soldItem: GoodId | null = basket[0] ?? null
        if (basket.length > 0) {
          for (const item of basket) {
            state.stand[item] -= 1
            value += SELL[item]
          }
          state.stats.sold += basket.length
        }
        const bakedPay = sellBakedToCustomer(state, events, customer.x, customer.z)
        if (bakedPay) {
          value += bakedPay.value
          if (!soldItem) soldItem = bakedPay.recipe
        }
        if (value > 0 && soldItem) {
          events.push({
            type: 'buy',
            x: customer.x,
            z: customer.z,
            item: soldItem,
            value,
          })
          payoutSale(state, events, value)
        }
        customer.phase = 'leave'
        customer.moving = true
      }
      continue
    }

    const hold = customer.phase === 'queue' ? 0.42 : 0.22
    if (dist <= hold) {
      customer.yaw = lerpAngle(customer.yaw, 0, 1 - Math.exp(-10 * dt))
      if (slotIndex === 0) {
        customer.phase = 'buy'
        customer.wait = checkoutWait(state.upgrades)
        customer.moving = false
      } else {
        customer.phase = 'queue'
        if (dist > 0.06) stepCustomer(state, customer, slot.x, slot.z, dt)
        else customer.moving = false
      }
    } else {
      customer.phase = 'approach'
      stepCustomer(state, customer, slot.x, slot.z, dt)
    }
  }

  separateCustomers(state)
}

function payoutSale(state: FarmState, events: SimEvent[], value: number): void {
  if (autoBankOn(state.upgrades)) {
    state.coins += value
    state.stats.earned += value
    events.push({ type: 'bank', x: STAND_POINT.x, z: STAND_POINT.z, value })
    return
  }
  spill(state, events, COIN_SPILL.x + (nextRand(state) - 0.5) * 0.3, COIN_SPILL.z, value)
}

function stepCustomer(state: FarmState, customer: CustomerState, tx: number, tz: number, dt: number): void {
  let dx = tx - customer.x
  let dz = tz - customer.z
  const dist = Math.hypot(dx, dz)
  if (dist < 0.04) {
    customer.moving = false
    return
  }
  let ax = 0
  let az = 0
  const bump = (ox: number, oz: number, min: number) => {
    const oxd = customer.x - ox
    const ozd = customer.z - oz
    const od = Math.hypot(oxd, ozd)
    if (od < 1e-4 || od >= min) return
    const weight = (min - od) / min
    ax += (oxd / od) * weight
    az += (ozd / od) * weight
  }
  bump(state.player.x, state.player.z, TUNE.playerRadius + TUNE.customerRadius + 0.5)
  for (const other of state.customers) {
    if (other.id === customer.id) continue
    bump(other.x, other.z, TUNE.customerRadius * 2 + 0.3)
  }
  dx += ax * dist
  dz += az * dist
  const mag = Math.hypot(dx, dz) || 1
  const step = Math.min(dist, TUNE.customerSpeed * dt)
  customer.x += (dx / mag) * step
  customer.z += (dz / mag) * step
  customer.moving = true
  customer.yaw = lerpAngle(customer.yaw, Math.atan2(dx, dz), 1 - Math.exp(-10 * dt))
}

/** Keep shoppers off the stand, off the farmer, and off each other. */
function separateCustomers(state: FarmState): void {
  const radius = TUNE.customerRadius
  const minStand = STAND_BODY.r + radius + 0.02
  const minPlayer = TUNE.playerRadius + radius + 0.02
  const minPair = radius * 2 + 0.02
  const passes = state.customers.length > 6 ? 12 : 6
  for (let pass = 0; pass < passes; pass++) {
    for (const customer of state.customers) {
      shoveCircle(customer, STAND_BODY.x, STAND_BODY.z, minStand, true)
      if (truckParked(state)) shoveCircle(customer, state.truck.x, state.truck.z, TRUCK_BODY.r + radius + 0.04, true)
      clearPlayer(customer, state.player.x, state.player.z, minPlayer)
      clampCustomer(customer)
    }
    for (let i = 0; i < state.customers.length; i++) {
      for (let j = i + 1; j < state.customers.length; j++) {
        splitPair(state.customers[i], state.customers[j], minPair)
      }
    }
  }
  for (const customer of state.customers) clampCustomer(customer)
}

function splitPair(a: CustomerState, b: CustomerState, minDist: number): void {
  let dx = b.x - a.x
  let dz = b.z - a.z
  let dist = Math.hypot(dx, dz)
  if (dist >= minDist) return
  if (dist < 1e-5) {
    dx = 1
    dz = 0
    dist = 1
  }
  const push = (minDist - dist) / 2
  const nx = dx / dist
  const nz = dz / dist
  a.x -= nx * push
  a.z -= nz * push
  b.x += nx * push
  b.z += nz * push
}

function shoveCircle(body: { x: number; z: number }, ox: number, oz: number, minDist: number, preferSouth: boolean): void {
  let dx = body.x - ox
  let dz = body.z - oz
  let dist = Math.hypot(dx, dz)
  if (dist >= minDist) return
  if (dist < 1e-5) {
    dx = 0
    dz = preferSouth ? -1 : 1
    dist = 1
  }
  body.x = ox + (dx / dist) * minDist
  body.z = oz + (dz / dist) * minDist
}

/** Push one shopper off the farmer. A farther shopper is never pulled back in. */
function clearPlayer(customer: CustomerState, px: number, pz: number, minDist: number): void {
  let dx = customer.x - px
  let dz = customer.z - pz
  const dist = Math.hypot(dx, dz)
  if (dist >= minDist) return
  if (dist < 1e-4) {
    dx = customer.lane < 0 ? -1 : 1
    dz = -0.2
  }
  const norm = Math.hypot(dx, dz) || 1
  let x = px + (dx / norm) * minDist
  let z = pz + (dz / norm) * minDist
  z = clamp(z, CUSTOMER_ROAD.minZ, CUSTOMER_ROAD.maxZ)
  const gapZ = z - pz
  const reach = Math.sqrt(Math.max(0, minDist * minDist - gapZ * gapZ))
  const sign = dx < 0 ? -1 : 1
  const outward = px + sign * reach
  x = sign > 0 ? Math.max(x, outward) : Math.min(x, outward)
  if (sign > 0) x = Math.max(customer.x, x)
  else x = Math.min(customer.x, x)
  customer.x = x
  customer.z = z
}

function clampCustomer(customer: CustomerState): void {
  customer.x = clamp(customer.x, CUSTOMER_ROAD.minX, CUSTOMER_ROAD.maxX)
  customer.z = clamp(customer.z, CUSTOMER_ROAD.minZ, CUSTOMER_ROAD.maxZ)
}

function coins(state: FarmState, events: SimEvent[], dt: number): void {
  const player = state.player
  for (let i = state.coinsWorld.length - 1; i >= 0; i--) {
    const coin = state.coinsWorld[i]
    const dx = player.x - coin.x
    const dz = player.z - coin.z
    const dist = Math.hypot(dx, dz) || 0.0001
    if (coin.phase === 'arc') {
      coin.vy -= TUNE.gravity * dt
      coin.x += coin.vx * dt
      coin.y += coin.vy * dt
      coin.z += coin.vz * dt
      if (coin.y <= 0.14 && coin.vy < 0) {
        coin.y = 0.14
        if (Math.abs(coin.vy) > 1.35) {
          coin.vy = -coin.vy * 0.32
          coin.vx *= 0.62
          coin.vz *= 0.62
        } else {
          coin.phase = 'sit'
          coin.vy = 0
          coin.vx = 0
          coin.vz = 0
        }
      }
      if (dist < 0.42 && coin.y < 0.55) collectCoin(state, events, i, coin)
      continue
    }
    const touched = dist < 0.55
    const pulled = state.player.movedOnce && dist < TUNE.magnetRadius
    if (coin.phase === 'sit' && (touched || pulled)) coin.phase = 'magnet'
    if (coin.phase === 'magnet') {
      const pull = 9 + 24 * (1 - Math.min(1, dist / TUNE.magnetRadius))
      const step = Math.min(dist, pull * dt)
      coin.x += (dx / dist) * step
      coin.z += (dz / dist) * step
      coin.y += (0.7 - coin.y) * Math.min(1, dt * 8)
      const left = Math.hypot(player.x - coin.x, player.z - coin.z)
      if (left < TUNE.magnetCollect) collectCoin(state, events, i, coin)
    }
  }
}

function sweepStandCoins(state: FarmState, events: SimEvent[]): void {
  for (let i = state.coinsWorld.length - 1; i >= 0; i--) {
    const coin = state.coinsWorld[i]
    const nearStand = Math.hypot(coin.x - STAND_POINT.x, coin.z - STAND_POINT.z) <= TUNE.autoBankRadius
    const nearSpill = Math.hypot(coin.x - COIN_SPILL.x, coin.z - COIN_SPILL.z) <= TUNE.autoBankRadius
    if (!nearStand && !nearSpill) continue
    state.coins += coin.value
    state.stats.earned += coin.value
    events.push({ type: 'bank', x: coin.x, z: coin.z, value: coin.value })
    state.coinsWorld.splice(i, 1)
  }
}

function collectCoin(state: FarmState, events: SimEvent[], index: number, coin: CoinState): void {
  state.coins += coin.value
  state.stats.earned += coin.value
  events.push({ type: 'coin', x: coin.x, z: coin.z, value: coin.value })
  state.coinsWorld.splice(index, 1)
}

function padPlots(state: FarmState): Exclude<PlotId, 'home'>[] {
  const ids: Exclude<PlotId, 'home'>[] = []
  for (const id of BASE_PLOT_IDS) {
    if (id !== 'home') ids.push(id)
  }
  if (state.farmDoubled) {
    for (const id of EXPAND_PLOT_IDS) ids.push(id)
  }
  return ids
}

function payPads(state: FarmState, events: SimEvent[], dt: number): void {
  let best: Exclude<PlotId, 'home'> | null = null
  let bestD: number = TUNE.padRadius
  for (const id of padPlots(state)) {
    if (state.plots[id].unlocked) continue
    const pad = PADS[id]
    const dist = Math.hypot(state.player.x - pad.x, state.player.z - pad.z)
    if (dist <= bestD) {
      bestD = dist
      best = id
    }
  }
  const bakeryPad = state.act3Open && !state.bakery.unlocked && Math.hypot(state.player.x - BAKERY_PAD.x, state.player.z - BAKERY_PAD.z) <= TUNE.padRadius
  const dockPad = state.act3Open && !state.dock.unlocked && Math.hypot(state.player.x - DOCK_PAD.x, state.player.z - DOCK_PAD.z) <= TUNE.padRadius
  if (!best && !bakeryPad && !dockPad) {
    if (state.truck.phase !== 'parked') state.payAcc = 0
    return
  }
  if (!best && bakeryPad) {
    payBuildPad(state, events, dt, 'bakery')
    return
  }
  if (!best && dockPad) {
    payBuildPad(state, events, dt, 'dock')
    return
  }
  if (!best) return
  const plot = state.plots[best]
  const cost = PLOTS[best].cost
  state.payAcc += TUNE.payPerSecond * dt
  let paidAny = false
  while (state.payAcc >= 1 && state.coins > 0 && plot.paid < cost) {
    state.payAcc -= 1
    state.coins -= 1
    plot.paid += 1
    paidAny = true
  }
  if (paidAny) events.push({ type: 'pay', x: PADS[best].x, z: PADS[best].z })
  if (plot.paid >= cost && !plot.unlocked) {
    plot.unlocked = true
    plot.paid = cost
    unstickFarmActors(state)
    events.push({ type: 'unlock', plot: best, x: PADS[best].x, z: PADS[best].z })
    maybeOpenAct3(state, events)
  }
}

function payBuildPad(state: FarmState, events: SimEvent[], dt: number, kind: 'bakery' | 'dock'): void {
  const building = kind === 'bakery' ? state.bakery : state.dock
  const cost = kind === 'bakery' ? BAKERY_COST : DOCK_COST
  const pad = kind === 'bakery' ? BAKERY_PAD : DOCK_PAD
  state.payAcc += TUNE.payPerSecond * dt
  let paidAny = false
  while (state.payAcc >= 1 && state.coins > 0 && building.paid < cost) {
    state.payAcc -= 1
    state.coins -= 1
    building.paid += 1
    paidAny = true
  }
  if (paidAny) events.push({ type: 'pay', x: pad.x, z: pad.z })
  if (building.paid >= cost && !building.unlocked) {
    if (kind === 'bakery') unlockBakery(state, events)
    else unlockDock(state, events)
  }
}

interface Mover {
  x: number
  z: number
  yaw: number
  moving: boolean
  walk?: number
}

function stepAgent(
  state: FarmState,
  agent: Mover,
  tx: number,
  tz: number,
  speed: number,
  dt: number,
  blocked: boolean,
): void {
  const dx = tx - agent.x
  const dz = tz - agent.z
  const dist = Math.hypot(dx, dz)
  if (dist < 0.04) {
    agent.moving = false
    return
  }
  const step = Math.min(dist, speed * dt)
  const ix = (dx / dist) * step
  const iz = (dz / dist) * step
  if (blocked) {
    const moved = slide(agent.x, agent.z, ix, iz, TUNE.playerRadius * 0.9, blocks(state), farmBounds(state))
    agent.moving = Math.hypot(moved.x - agent.x, moved.z - agent.z) > 0.002
    agent.x = moved.x
    agent.z = moved.z
  } else {
    agent.x += ix
    agent.z += iz
    agent.moving = true
  }
  agent.yaw = lerpAngle(agent.yaw, Math.atan2(dx, dz), 1 - Math.exp(-10 * dt))
  if (agent.walk !== undefined && agent.moving) agent.walk += dt * 9
}

interface Carrier {
  x: number
  z: number
  carry: ItemId[]
  cooldown: number
}

function tryHarvest(
  state: FarmState,
  agent: Carrier,
  radius: number,
  cap: number,
  interval: number,
  events: SimEvent[],
  plot: PlotId | null = null,
): boolean {
  if (agent.carry.length >= cap || agent.cooldown > 0) return false
  let best: CropState | null = null
  let bestD = radius
  for (const crop of state.crops) {
    if (!state.plots[crop.plot].unlocked || crop.growth < 1) continue
    if (plot && crop.plot !== plot) continue
    const dist = Math.hypot(crop.x - agent.x, crop.z - agent.z)
    if (dist <= bestD) {
      best = crop
      bestD = dist
    }
  }
  if (!best) return false
  best.growth = 0
  agent.carry.push(best.kind)
  agent.cooldown = interval
  state.stats.harvested += 1
  events.push({ type: 'harvest', x: best.x, z: best.z, item: best.kind, cropId: best.id })
  return true
}

function tryStock(
  state: FarmState,
  agent: Carrier,
  radius: number,
  interval: number,
  events: SimEvent[],
): boolean {
  if (agent.carry.length === 0 || agent.cooldown > 0) return false
  if (Math.hypot(agent.x - STAND_POINT.x, agent.z - STAND_POINT.z) > radius) return false
  if (standCount(state.stand) >= standCap(state.upgrades)) return false
  const item = agent.carry.pop()
  if (!item) return false
  state.stand[item] += 1
  agent.cooldown = interval
  state.stats.stocked += 1
  events.push({ type: 'stock', x: agent.x, z: agent.z, item })
  return true
}

function tryFeed(
  state: FarmState,
  agent: Carrier,
  radius: number,
  interval: number,
  events: SimEvent[],
  plot: PlotId | null = null,
): boolean {
  if (agent.cooldown > 0 || agent.carry.length === 0) return false
  const feeder = nearestFeeder(state, agent.x, agent.z, radius, plot)
  if (!feeder) return false
  const animal = needyOnPlot(state, feeder.plot, agent.carry)
  if (!animal) return false
  const item = takeFeed(agent.carry, animal.kind)
  if (!item) return false
  animal.feed += 1
  agent.cooldown = interval
  state.stats.fed += 1
  events.push({ type: 'feed', x: feeder.x, z: feeder.z, item })
  return true
}

function tryPickup(
  state: FarmState,
  agent: Carrier,
  radius: number,
  interval: number,
  events: SimEvent[],
  plot: PlotId | null = null,
): boolean {
  if (agent.cooldown > 0 || agent.carry.length >= carryCapFor(state, agent)) return false
  let best: AnimalState | null = null
  let bestD = radius
  for (const animal of state.animals) {
    if (!animal.ready || !state.plots[animal.plot].unlocked) continue
    if (plot && animal.plot !== plot) continue
    const dist = Math.hypot(animal.x - agent.x, animal.z - agent.z)
    if (dist <= bestD) {
      best = animal
      bestD = dist
    }
  }
  if (!best) return false
  const item = productOf(best.kind)
  best.ready = false
  best.timer = 0
  best.feed = 0
  agent.carry.push(item)
  agent.cooldown = interval
  events.push({ type: 'pickup', x: best.x, z: best.z, item, animalId: best.id })
  return true
}

function carryCapFor(state: FarmState, agent: Carrier): number {
  return agent === state.player ? carryCap(state.upgrades) : HELPER_CARRY
}

function nearestFeeder(
  state: FarmState,
  x: number,
  z: number,
  radius: number,
  plot: PlotId | null = null,
): { plot: 'coop' | 'pasture' | 'coop2' | 'pasture2'; x: number; z: number } | null {
  let best: { plot: 'coop' | 'pasture' | 'coop2' | 'pasture2'; x: number; z: number } | null = null
  let bestD = radius
  const plots = ['coop', 'pasture', 'coop2', 'pasture2'] as const
  for (const id of plots) {
    if (plot && id !== plot) continue
    if (!state.plots[id].unlocked) continue
    const spot = FEEDERS[id]
    const dist = Math.hypot(spot.x - x, spot.z - z)
    if (dist <= bestD) {
      best = { plot: id, x: spot.x, z: spot.z }
      bestD = dist
    }
  }
  return best
}

function needyOnPlot(state: FarmState, plot: PlotId, carry: readonly ItemId[]): AnimalState | null {
  let best: AnimalState | null = null
  let least = Infinity
  for (const animal of state.animals) {
    if (animal.plot !== plot || animal.ready) continue
    if (animal.feed >= FEED_NEED[animal.kind]) continue
    if (!carry.some((item) => acceptsFeed(animal.kind, item))) continue
    if (animal.feed < least) {
      least = animal.feed
      best = animal
    }
  }
  return best
}

function nearestReadyOnPlot(state: FarmState, x: number, z: number, plot: PlotId): AnimalState | null {
  let best: AnimalState | null = null
  let bestD = Infinity
  for (const animal of state.animals) {
    if (animal.plot !== plot || !animal.ready || !state.plots[animal.plot].unlocked) continue
    const dist = Math.hypot(animal.x - x, animal.z - z)
    if (dist < bestD) {
      best = animal
      bestD = dist
    }
  }
  return best
}

function nearestRipeOnPlot(state: FarmState, x: number, z: number, plot: PlotId): CropState | null {
  let best: CropState | null = null
  let bestD = Infinity
  for (const crop of state.crops) {
    if (crop.plot !== plot || !state.plots[crop.plot].unlocked || crop.growth < 1) continue
    const dist = Math.hypot(crop.x - x, crop.z - z)
    if (dist < bestD) {
      best = crop
      bestD = dist
    }
  }
  return best
}

function carryHasFeed(carry: readonly ItemId[], kind: AnimalKind): boolean {
  return carry.some((item) => acceptsFeed(kind, item))
}

function takeFeed(carry: ItemId[], kind: AnimalKind): ItemId | null {
  for (let i = carry.length - 1; i >= 0; i--) {
    if (acceptsFeed(kind, carry[i])) {
      const [item] = carry.splice(i, 1)
      return item ?? null
    }
  }
  return null
}

function giveToStandOrDrop(state: FarmState, item: ItemId): void {
  if (standCount(state.stand) < standCap(state.upgrades)) state.stand[item] += 1
}

function spill(state: FarmState, events: SimEvent[], x: number, z: number, value: number): void {
  if (value <= 0) return
  if (state.coinsWorld.length >= TUNE.coinCap) {
    state.coins += value
    state.stats.earned += value
    events.push({ type: 'coin', x, z, value })
    return
  }
  const room = TUNE.coinCap - state.coinsWorld.length
  const n = Math.min(8, value, room)
  let left = value
  for (let i = 0; i < n; i++) {
    const slots = n - i
    const piece = Math.ceil(left / slots)
    left -= piece
    const angle = Math.PI / 2 + (nextRand(state) - 0.5) * 1.35
    const speed = 1.35 + nextRand(state) * 1.25
    state.coinsWorld.push({
      id: state.nextId++,
      x,
      y: 0.72,
      z,
      vx: Math.cos(angle) * speed,
      vy: 3.35 + nextRand(state),
      vz: Math.sin(angle) * speed,
      value: piece,
      phase: 'arc',
    })
  }
  if (left > 0) {
    const last = state.coinsWorld[state.coinsWorld.length - 1]
    if (last) last.value += left
  }
}

export function nextRand(state: FarmState): number {
  state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0
  return state.seed / 4294967296
}

function blocks(state: FarmState): Obstacle[] {
  return bakeryBlocks(state)
}

const PUSH_CLEARANCE = 0.05
const PUSH_PASSES = 8
const REACH_STEP = 0.18
const OPEN_YARD = { x: PLAYER_SPAWN.x, z: 0.45 }

/** Push an overlapping body radially clear of every obstacle, then clamp to the yard. */
export function pushOutOfObstacles(
  x: number,
  z: number,
  radius: number,
  obstacles: readonly Obstacle[],
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
): { x: number; z: number } {
  const startX = clamp(x, bounds.minX, bounds.maxX)
  const startZ = clamp(z, bounds.minZ, bounds.maxZ)
  let px = startX
  let pz = startZ
  for (let pass = 0; pass < PUSH_PASSES; pass++) {
    let pushed = false
    for (const obstacle of obstacles) {
      let dx = px - obstacle.x
      let dz = pz - obstacle.z
      let dist = Math.hypot(dx, dz)
      const minDist = radius + obstacle.r + PUSH_CLEARANCE
      if (dist >= minDist) continue
      if (dist < 1e-8) {
        dx = -obstacle.x
        dz = -obstacle.z
        dist = Math.hypot(dx, dz)
        if (dist < 1e-8) {
          dx = 1
          dz = 0
          dist = 1
        }
      }
      px = obstacle.x + (dx / dist) * minDist
      pz = obstacle.z + (dz / dist) * minDist
      pushed = true
    }
    px = clamp(px, bounds.minX, bounds.maxX)
    pz = clamp(pz, bounds.minZ, bounds.maxZ)
    if (!pushed) break
  }
  if (isSafePlacement(px, pz, radius, obstacles, bounds)) return { x: px, z: pz }
  return findSafePlacement(startX, startZ, px, pz, radius, obstacles, bounds)
}

function inYard(
  x: number,
  z: number,
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
): boolean {
  return x >= bounds.minX - 1e-9 && x <= bounds.maxX + 1e-9 && z >= bounds.minZ - 1e-9 && z <= bounds.maxZ + 1e-9
}

function isSafePlacement(
  x: number,
  z: number,
  radius: number,
  obstacles: readonly Obstacle[],
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
): boolean {
  return inYard(x, z, bounds) && !hits(x, z, radius, obstacles) && canReachOpenYard(x, z, radius, obstacles, bounds)
}

function openYardPoint(bounds: { minX: number; maxX: number; minZ: number; maxZ: number }): { x: number; z: number } {
  return {
    x: clamp(OPEN_YARD.x, bounds.minX, bounds.maxX),
    z: clamp(OPEN_YARD.z, bounds.minZ, bounds.maxZ),
  }
}

/** True when a body at (x, z) can walk to the open middle of the yard. */
function canReachOpenYard(
  x: number,
  z: number,
  radius: number,
  obstacles: readonly Obstacle[],
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
): boolean {
  if (!inYard(x, z, bounds) || hits(x, z, radius, obstacles)) return false
  const goal = openYardPoint(bounds)
  if (Math.hypot(x - goal.x, z - goal.z) <= 0.7) return true
  const cols = Math.max(1, Math.round((bounds.maxX - bounds.minX) / REACH_STEP))
  const rows = Math.max(1, Math.round((bounds.maxZ - bounds.minZ) / REACH_STEP))
  const cellX = (col: number) => bounds.minX + (col / cols) * (bounds.maxX - bounds.minX)
  const cellZ = (row: number) => bounds.minZ + (row / rows) * (bounds.maxZ - bounds.minZ)
  const walkable = (col: number, row: number) => {
    if (col < 0 || row < 0 || col > cols || row > rows) return false
    return !hits(cellX(col), cellZ(row), radius, obstacles)
  }
  const nearestWalkable = (sx: number, sz: number): { col: number; row: number } | null => {
    const guessCol = Math.round(((sx - bounds.minX) / Math.max(1e-6, bounds.maxX - bounds.minX)) * cols)
    const guessRow = Math.round(((sz - bounds.minZ) / Math.max(1e-6, bounds.maxZ - bounds.minZ)) * rows)
    let best: { col: number; row: number } | null = null
    let bestD = Infinity
    for (let dc = -2; dc <= 2; dc++) {
      for (let dr = -2; dr <= 2; dr++) {
        const col = guessCol + dc
        const row = guessRow + dr
        if (!walkable(col, row)) continue
        const dist = Math.hypot(cellX(col) - sx, cellZ(row) - sz)
        if (dist < bestD) {
          best = { col, row }
          bestD = dist
        }
      }
    }
    return bestD <= REACH_STEP * 2.2 ? best : null
  }
  const start = nearestWalkable(x, z)
  const finish = nearestWalkable(goal.x, goal.z)
  if (!start || !finish) return false
  if (start.col === finish.col && start.row === finish.row) return true
  const seen = new Uint8Array((cols + 1) * (rows + 1))
  const queue: number[] = [start.col * (rows + 1) + start.row]
  seen[queue[0]] = 1
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const
  for (let i = 0; i < queue.length; i++) {
    const key = queue[i]
    const col = Math.floor(key / (rows + 1))
    const row = key - col * (rows + 1)
    if (col === finish.col && row === finish.row) return true
    for (const [dc, dr] of dirs) {
      const nc = col + dc
      const nr = row + dr
      if (!walkable(nc, nr)) continue
      const next = nc * (rows + 1) + nr
      if (seen[next]) continue
      seen[next] = 1
      queue.push(next)
    }
  }
  return false
}

function findSafePlacement(
  originX: number,
  originZ: number,
  pushedX: number,
  pushedZ: number,
  radius: number,
  obstacles: readonly Obstacle[],
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
): { x: number; z: number } {
  const candidates: { x: number; z: number }[] = []
  const consider = (cx: number, cz: number) => {
    candidates.push({ x: clamp(cx, bounds.minX, bounds.maxX), z: clamp(cz, bounds.minZ, bounds.maxZ) })
  }
  consider(pushedX, pushedZ)
  const nearby = nearestOverlap(pushedX, pushedZ, radius, obstacles) ?? nearestObstacleBody(originX, originZ, obstacles)
  if (nearby) {
    const minDist = radius + nearby.r + PUSH_CLEARANCE
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2
      consider(nearby.x + Math.cos(angle) * minDist, nearby.z + Math.sin(angle) * minDist)
    }
  }
  const goal = openYardPoint(bounds)
  for (let step = 1; step <= 16; step++) {
    const t = step / 16
    consider(pushedX + (goal.x - pushedX) * t, pushedZ + (goal.z - pushedZ) * t)
    consider(originX + (goal.x - originX) * t, originZ + (goal.z - originZ) * t)
    consider(STAND_POINT.x, STAND_POINT.z + step * 0.2)
  }
  consider(goal.x, goal.z)
  consider(PLAYER_SPAWN.x, PLAYER_SPAWN.z)
  let best: { x: number; z: number } | null = null
  let bestD = Infinity
  for (const candidate of candidates) {
    if (!isSafePlacement(candidate.x, candidate.z, radius, obstacles, bounds)) continue
    const dist = Math.hypot(candidate.x - originX, candidate.z - originZ)
    if (dist < bestD) {
      best = candidate
      bestD = dist
    }
  }
  if (best) return best
  const cols = Math.max(1, Math.round((bounds.maxX - bounds.minX) / REACH_STEP))
  const rows = Math.max(1, Math.round((bounds.maxZ - bounds.minZ) / REACH_STEP))
  for (let col = 0; col <= cols; col++) {
    for (let row = 0; row <= rows; row++) {
      const cx = bounds.minX + (col / cols) * (bounds.maxX - bounds.minX)
      const cz = bounds.minZ + (row / rows) * (bounds.maxZ - bounds.minZ)
      if (!isSafePlacement(cx, cz, radius, obstacles, bounds)) continue
      const dist = Math.hypot(cx - originX, cz - originZ)
      if (dist < bestD) {
        best = { x: cx, z: cz }
        bestD = dist
      }
    }
  }
  return best ?? { x: goal.x, z: goal.z }
}

function nearestObstacleBody(x: number, z: number, obstacles: readonly Obstacle[]): Obstacle | null {
  let best: Obstacle | null = null
  let bestD = Infinity
  for (const obstacle of obstacles) {
    const dist = Math.hypot(x - obstacle.x, z - obstacle.z)
    if (dist < bestD) {
      best = obstacle
      bestD = dist
    }
  }
  return best
}

/** Free the farmer, farmhands, and bakers if a spawned building covers them. */
export function unstickFarmActors(state: FarmState): void {
  const obstacles = blocks(state)
  const bounds = farmBounds(state)
  const player = pushOutOfObstacles(state.player.x, state.player.z, TUNE.playerRadius, obstacles, bounds)
  state.player.x = player.x
  state.player.z = player.z
  const helperRadius = TUNE.playerRadius * 0.9
  for (const helper of state.helpers) {
    const next = pushOutOfObstacles(helper.x, helper.z, helperRadius, obstacles, bounds)
    helper.x = next.x
    helper.z = next.z
  }
  for (const baker of state.bakers) {
    const next = pushOutOfObstacles(baker.x, baker.z, helperRadius, obstacles, bounds)
    baker.x = next.x
    baker.z = next.z
  }
}

/** Axis slide. A step straight into a circle stops, so the farmer does not wobble. */
export function slide(
  x: number,
  z: number,
  dx: number,
  dz: number,
  radius: number,
  obstacles: readonly Obstacle[],
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
): { x: number; z: number } {
  let sx = x
  let sz = z
  if (hits(sx, sz, radius, obstacles)) {
    const freed = pushOutOfObstacles(sx, sz, radius, obstacles, bounds)
    sx = freed.x
    sz = freed.z
  }
  const nx = clamp(sx + dx, bounds.minX, bounds.maxX)
  const nz = clamp(sz + dz, bounds.minZ, bounds.maxZ)
  if (!hits(nx, nz, radius, obstacles)) return { x: nx, z: nz }
  const xOnly = clamp(sx + dx, bounds.minX, bounds.maxX)
  if (!hits(xOnly, sz, radius, obstacles)) return { x: xOnly, z: sz }
  const zOnly = clamp(sz + dz, bounds.minZ, bounds.maxZ)
  if (!hits(sx, zOnly, radius, obstacles)) return { x: sx, z: zOnly }
  if (hits(sx, sz, radius, obstacles)) {
    const escaped = escapeOverlap(sx, sz, dx, dz, radius, obstacles, bounds)
    if (escaped) return escaped
  }
  return { x: sx, z: sz }
}

function hits(x: number, z: number, radius: number, obstacles: readonly Obstacle[]): boolean {
  for (const obstacle of obstacles) {
    if (Math.hypot(x - obstacle.x, z - obstacle.z) < radius + obstacle.r) return true
  }
  return false
}

function nearestOverlap(
  x: number,
  z: number,
  radius: number,
  obstacles: readonly Obstacle[],
): Obstacle | null {
  let best: Obstacle | null = null
  let bestDepth = 0
  for (const obstacle of obstacles) {
    const depth = radius + obstacle.r - Math.hypot(x - obstacle.x, z - obstacle.z)
    if (depth > bestDepth) {
      best = obstacle
      bestDepth = depth
    }
  }
  return best
}

function escapeOverlap(
  x: number,
  z: number,
  dx: number,
  dz: number,
  radius: number,
  obstacles: readonly Obstacle[],
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
): { x: number; z: number } | null {
  const nearest = nearestOverlap(x, z, radius, obstacles)
  if (!nearest) return null
  const before = Math.hypot(x - nearest.x, z - nearest.z)
  let ox = x - nearest.x
  let oz = z - nearest.z
  let olen = Math.hypot(ox, oz)
  if (olen < 1e-8) {
    ox = -nearest.x || 1
    oz = -nearest.z
    olen = Math.hypot(ox, oz) || 1
  }
  const step = Math.max(Math.hypot(dx, dz), 0.08)
  const candidates = [
    { x: clamp(x + dx, bounds.minX, bounds.maxX), z: clamp(z + dz, bounds.minZ, bounds.maxZ) },
    { x: clamp(x + dx, bounds.minX, bounds.maxX), z },
    { x, z: clamp(z + dz, bounds.minZ, bounds.maxZ) },
    {
      x: clamp(x + (ox / olen) * step, bounds.minX, bounds.maxX),
      z: clamp(z + (oz / olen) * step, bounds.minZ, bounds.maxZ),
    },
  ]
  let best: { x: number; z: number } | null = null
  let bestDist = before
  for (const candidate of candidates) {
    const dist = Math.hypot(candidate.x - nearest.x, candidate.z - nearest.z)
    if (dist <= before + 1e-6) continue
    let worse = false
    for (const obstacle of obstacles) {
      if (obstacle === nearest) continue
      const prev = Math.hypot(x - obstacle.x, z - obstacle.z)
      const next = Math.hypot(candidate.x - obstacle.x, candidate.z - obstacle.z)
      const minDist = radius + obstacle.r
      if (prev < minDist && next < prev - 1e-6) {
        worse = true
        break
      }
      if (prev >= minDist && next < minDist) {
        worse = true
        break
      }
    }
    if (worse) continue
    if (dist > bestDist) {
      best = candidate
      bestDist = dist
    }
  }
  return best
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

function lerpAngle(from: number, to: number, t: number): number {
  let delta = to - from
  while (delta > Math.PI) delta -= Math.PI * 2
  while (delta < -Math.PI) delta += Math.PI * 2
  return from + delta * clamp(t, 0, 1)
}

export function coinValueSum(state: FarmState): number {
  let n = 0
  for (const coin of state.coinsWorld) n += coin.value
  return n
}

export function wealth(state: FarmState): number {
  let carryValue = 0
  for (const item of state.player.carry) carryValue += SELL[item]
  for (const helper of state.helpers) {
    for (const item of helper.carry) carryValue += SELL[item]
  }
  let stockValue = 0
  for (const id of ITEM_IDS) stockValue += state.stand[id] * SELL[id]
  for (const id of RECIPE_IDS) stockValue += (state.bakery.display[id] ?? 0) * RECIPES[id].sell
  return state.coins + coinValueSum(state) + carryValue + stockValue
}

/** The pad the farmer is standing on, if it still needs coins. */
export function activePad(
  state: FarmState,
): { id: Exclude<PlotId, 'home'> | 'bakery' | 'dock'; paid: number; cost: number; near: boolean; name: string } | null {
  let best: Exclude<PlotId, 'home'> | null = null
  let bestD = 1.35
  for (const id of padPlots(state)) {
    if (state.plots[id].unlocked) continue
    const pad = PADS[id]
    const dist = Math.hypot(state.player.x - pad.x, state.player.z - pad.z)
    if (dist < bestD) {
      bestD = dist
      best = id
    }
  }
  if (state.act3Open && !state.bakery.unlocked) {
    const dist = Math.hypot(state.player.x - BAKERY_PAD.x, state.player.z - BAKERY_PAD.z)
    if (dist < bestD) {
      return { id: 'bakery', paid: state.bakery.paid, cost: BAKERY_COST, near: dist <= TUNE.padRadius, name: 'Bakery' }
    }
  }
  if (state.act3Open && !state.dock.unlocked) {
    const dist = Math.hypot(state.player.x - DOCK_PAD.x, state.player.z - DOCK_PAD.z)
    if (dist < bestD) {
      return { id: 'dock', paid: state.dock.paid, cost: DOCK_COST, near: dist <= TUNE.padRadius, name: 'Loading Dock' }
    }
  }
  if (!best) return null
  const cost = PLOTS[best].cost
  return { id: best, paid: state.plots[best].paid, cost, near: bestD <= TUNE.padRadius, name: PLOTS[best].name }
}

export { carryCap, harvestRadius, moveSpeed, standCap, standCount }
