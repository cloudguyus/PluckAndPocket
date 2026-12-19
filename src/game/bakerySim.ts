import {
  BAKER_CARRY,
  BAKER_SPEED,
  RECIPES,
  TRUCK_BULK_MULT,
  TRUCK_EXPRESS_SECONDS,
  TRUCK_ORDER_SECONDS,
  bakerCount,
  batchSize,
  displayCap,
  displayCount,
  emptyDisplay,
  emptyRecipes,
  expressMult,
  freshBakeryUpgrades,
  freshTruckUpgrades,
  ingredientList,
  ovenSeconds,
  pickBakeRecipe,
  rawUnlocked,
  takeIngredients,
  truckCooldown,
  truckOrderSlots,
  type BakeryUpgradeLevels,
  type TruckUpgradeLevels,
} from './bakery'
import { SELL, autoBankOn, standCount } from './economy'
import {
  BAKERY_POINT,
  BAKER_HOMES,
  DISPLAY_POINT,
  DOCK_POINT,
  STAND_POINT,
  TRUCK_ENTER,
  TRUCK_EXIT,
  TRUCK_PARK,
  obstaclesFor,
  type Obstacle,
} from './layout'
import {
  ITEM_IDS,
  RECIPE_IDS,
  isItemId,
  isRecipeId,
  type ItemId,
  type RecipeId,
} from './types'
import {
  farmBounds,
  nextRand,
  slide,
  type FarmState,
  type SimEvent,
} from './sim'

export type BakerJobKind = 'idle' | 'fetchBake' | 'waitOven' | 'stockDisplay' | 'loadTruck'

export interface BakerJob {
  kind: BakerJobKind
  recipe: RecipeId | null
}

export interface BakerState {
  id: string
  x: number
  z: number
  yaw: number
  carry: ItemId[]
  baked: RecipeId[]
  cooldown: number
  walk: number
  moving: boolean
  stall: number
  bestDist: number
  aimX: number
  aimZ: number
  bypass: number
  bypassX: number
  bypassZ: number
  stuck: number
  job: BakerJob
}

export interface OvenState {
  recipe: RecipeId | null
  remaining: number
  duration: number
  ready: number
}

export interface TruckLine {
  kind: 'raw' | 'baked'
  id: ItemId | RecipeId
  need: number
  got: number
}

export interface TruckState {
  phase: 'away' | 'arriving' | 'parked' | 'leaving'
  x: number
  z: number
  cooldown: number
  timer: number
  expressLeft: number
  order: TruckLine[]
  loadedValue: number
}

export interface BakeryState {
  unlocked: boolean
  paid: number
  recipes: Record<RecipeId, boolean>
  display: Record<RecipeId, number>
  oven: OvenState
  upgrades: BakeryUpgradeLevels
}

export interface DockState {
  unlocked: boolean
  paid: number
  upgrades: TruckUpgradeLevels
}

const PLAYER_RADIUS = 0.32
const COIN_CAP = 56
const BAKER_RADIUS = PLAYER_RADIUS * 0.9
const LOAD_INTERVAL = 0.12

export function freshBakery(): BakeryState {
  return {
    unlocked: false,
    paid: 0,
    recipes: emptyRecipes(),
    display: emptyDisplay(),
    oven: { recipe: null, remaining: 0, duration: 0, ready: 0 },
    upgrades: freshBakeryUpgrades(),
  }
}

export function freshDock(): DockState {
  return { unlocked: false, paid: 0, upgrades: freshTruckUpgrades() }
}

export function freshTruck(): TruckState {
  return {
    phase: 'away',
    x: TRUCK_ENTER.x,
    z: TRUCK_ENTER.z,
    cooldown: 8,
    timer: 0,
    expressLeft: 0,
    order: [],
    loadedValue: 0,
  }
}

export function idleBakerJob(): BakerJob {
  return { kind: 'idle', recipe: null }
}

export function syncBakers(state: FarmState): void {
  const want = state.bakery.unlocked ? bakerCount(state.bakery.upgrades) : 0
  while (state.bakers.length < want) {
    const index = state.bakers.length
    const home = BAKER_HOMES[index] ?? BAKER_HOMES[0]
    state.bakers.push({
      id: `baker-${index}`,
      x: home.x,
      z: home.z,
      yaw: 0,
      carry: [],
      baked: [],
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
      job: idleBakerJob(),
    })
  }
  while (state.bakers.length > want) {
    const extra = state.bakers.pop()
    if (!extra) break
    dumpBaker(state, extra)
  }
}

export function tickBakery(state: FarmState, events: SimEvent[], dt: number): void {
  if (!state.bakery.unlocked) return
  tickOven(state, events, dt)
  playerBakery(state, events)
  bakers(state, events, dt)
}

export function tickTruck(state: FarmState, events: SimEvent[], dt: number): void {
  if (!state.dock.unlocked) {
    state.truck.phase = 'away'
    return
  }
  const truck = state.truck
  if (truck.phase === 'away') {
    truck.cooldown -= dt
    if (truck.cooldown <= 0) startTruckArrival(state, events)
    return
  }
  if (truck.phase === 'arriving') {
    stepTruck(truck, TRUCK_PARK.x, TRUCK_PARK.z, dt, 4.4)
    if (Math.hypot(truck.x - TRUCK_PARK.x, truck.z - TRUCK_PARK.z) < 0.08) {
      truck.phase = 'parked'
      truck.x = TRUCK_PARK.x
      truck.z = TRUCK_PARK.z
      events.push({ type: 'truckPark' })
    }
    return
  }
  if (truck.phase === 'parked') {
    truck.timer -= dt
    truck.expressLeft = Math.max(0, truck.expressLeft - dt)
    playerLoadTruck(state, events, dt)
    if (orderFilled(truck)) {
      finishTruck(state, events, true)
      return
    }
    if (truck.timer <= 0) finishTruck(state, events, false)
    return
  }
  stepTruck(truck, TRUCK_EXIT.x, TRUCK_EXIT.z, dt, 4.8)
  if (Math.hypot(truck.x - TRUCK_EXIT.x, truck.z - TRUCK_EXIT.z) < 0.12) {
    truck.phase = 'away'
    truck.order = []
    truck.loadedValue = 0
    truck.cooldown = truckCooldown(state.dock.upgrades)
    events.push({ type: 'truckLeave' })
  }
}

export function bakeryBlocks(state: FarmState): Obstacle[] {
  return obstaclesFor({
    coop: state.plots.coop.unlocked,
    coop2: state.plots.coop2.unlocked,
    bakery: state.bakery.unlocked,
    dock: state.dock.unlocked,
  })
}

export function truckParked(state: FarmState): boolean {
  return state.truck.phase === 'arriving' || state.truck.phase === 'parked' || state.truck.phase === 'leaving'
}

export function orderFilled(truck: TruckState): boolean {
  return truck.order.length > 0 && truck.order.every((line) => line.got >= line.need)
}

export function orderProgressText(truck: TruckState): string {
  if (truck.phase !== 'parked' && truck.phase !== 'arriving') return ''
  const parts = truck.order.map((line) => `${lineName(line)} ${line.got}/${line.need}`)
  const clock = truck.phase === 'parked' ? ` · ${Math.ceil(Math.max(0, truck.timer))}s` : ''
  const express = truck.phase === 'parked' && truck.expressLeft > 0 ? ` · Express ${Math.ceil(truck.expressLeft)}s` : ''
  return `Truck · ${parts.join(' · ')}${clock}${express}`
}

export function startBake(state: FarmState, recipe: RecipeId, events: SimEvent[]): boolean {
  if (!state.bakery.unlocked || !state.bakery.recipes[recipe]) return false
  if (state.bakery.oven.recipe || state.bakery.oven.ready > 0) return false
  const batch = batchSize(state.bakery.upgrades)
  const truckWants = (truckBakeNeed(state)[recipe] ?? 0) > 0
  if (!truckWants && displayCount(state.bakery.display) + batch > displayCap(state.bakery.upgrades)) return false
  if (!takeIngredients(state.stand, recipe)) return false
  const duration = ovenSeconds(state.bakery.upgrades)
  state.bakery.oven = { recipe, remaining: duration, duration, ready: 0 }
  events.push({ type: 'bakeStart', recipe })
  return true
}

export function tryStartBakeFromStand(state: FarmState, events: SimEvent[]): boolean {
  const recipe = pickBakeRecipe(
    state.bakery.recipes,
    state.stand,
    state.bakery.display,
    displayCap(state.bakery.upgrades),
    batchSize(state.bakery.upgrades),
    truckBakeNeed(state),
  )
  if (!recipe) return false
  return startBake(state, recipe, events)
}

/** Baked goods the active truck still needs, before subtracting case or oven stock. */
export function truckRemainingNeed(state: FarmState): Partial<Record<RecipeId, number>> {
  const need: Partial<Record<RecipeId, number>> = {}
  if (state.truck.phase !== 'parked' && state.truck.phase !== 'arriving') return need
  for (const line of state.truck.order) {
    if (line.kind !== 'baked' || !isRecipeId(line.id)) continue
    need[line.id] = (need[line.id] ?? 0) + Math.max(0, line.need - line.got)
  }
  return need
}

/** Remaining baked goods the active truck still needs after case, oven, and baker stock. */
export function truckBakeNeed(state: FarmState): Partial<Record<RecipeId, number>> {
  const need: Partial<Record<RecipeId, number>> = {}
  if (state.truck.phase !== 'parked' && state.truck.phase !== 'arriving') return need
  for (const line of state.truck.order) {
    if (line.kind !== 'baked' || !isRecipeId(line.id)) continue
    need[line.id] = (need[line.id] ?? 0) + Math.max(0, line.need - line.got)
  }
  for (const id of RECIPE_IDS) {
    if ((need[id] ?? 0) <= 0) continue
    need[id] = Math.max(0, (need[id] ?? 0) - (state.bakery.display[id] ?? 0))
  }
  const oven = state.bakery.oven
  if (oven.recipe && (need[oven.recipe] ?? 0) > 0) {
    const coming = oven.ready > 0 ? oven.ready : batchSize(state.bakery.upgrades)
    need[oven.recipe] = Math.max(0, (need[oven.recipe] ?? 0) - coming)
  }
  for (const baker of state.bakers) {
    for (const recipe of baker.baked) {
      if ((need[recipe] ?? 0) > 0) need[recipe] = Math.max(0, (need[recipe] ?? 0) - 1)
    }
  }
  return need
}

export function sellBakedToCustomer(state: FarmState, events: SimEvent[], x: number, z: number): { recipe: RecipeId; value: number } | null {
  void events
  void x
  void z
  if (!state.bakery.unlocked) return null
  const reserved = truckRemainingNeed(state)
  let baked: RecipeId | null = null
  for (let i = RECIPE_IDS.length - 1; i >= 0; i--) {
    const id = RECIPE_IDS[i]
    const stock = state.bakery.display[id] ?? 0
    if (stock <= (reserved[id] ?? 0)) continue
    baked = id
    break
  }
  if (!baked) return null
  state.bakery.display[baked] -= 1
  const value = RECIPES[baked].sell
  state.stats.sold += 1
  return { recipe: baked, value }
}

function tickOven(state: FarmState, events: SimEvent[], dt: number): void {
  const oven = state.bakery.oven
  if (!oven.recipe) {
    stockReadyGoods(state, events)
    return
  }
  oven.remaining = Math.max(0, oven.remaining - dt)
  if (oven.remaining > 0) return
  oven.ready = batchSize(state.bakery.upgrades)
  events.push({ type: 'bakeDone', recipe: oven.recipe })
  stockReadyGoods(state, events)
}

function stockReadyGoods(state: FarmState, events: SimEvent[]): void {
  const oven = state.bakery.oven
  if (!oven.recipe || oven.ready <= 0) return
  const bakerNear = state.bakers.some((baker) => Math.hypot(baker.x - BAKERY_POINT.x, baker.z - BAKERY_POINT.z) < 1.4)
  if (state.bakers.length > 0 && bakerNear) return
  if (state.bakers.length > 0 && oven.remaining <= 0 && oven.ready > 0) {
    const waiting = state.bakers.some((baker) => baker.job.kind === 'waitOven' || baker.job.kind === 'stockDisplay')
    if (waiting) return
  }
  while (oven.ready > 0 && canStockDisplay(state, oven.recipe)) {
    state.bakery.display[oven.recipe] += 1
    oven.ready -= 1
    events.push({ type: 'stockBake', recipe: oven.recipe })
  }
  if (oven.ready <= 0) {
    oven.recipe = null
    oven.remaining = 0
    oven.duration = 0
  }
}

function playerBakery(state: FarmState, events: SimEvent[]): void {
  const dist = Math.hypot(state.player.x - BAKERY_POINT.x, state.player.z - BAKERY_POINT.z)
  if (dist > 1.35) return
  tryStartBakeFromStand(state, events)
}

function playerLoadTruck(state: FarmState, events: SimEvent[], dt: number): void {
  const dist = Math.hypot(state.player.x - DOCK_POINT.x, state.player.z - DOCK_POINT.z)
  if (dist > 1.4) return
  state.payAcc += dt
  while (state.payAcc >= LOAD_INTERVAL) {
    state.payAcc -= LOAD_INTERVAL
    if (!loadOneTruckItem(state, events)) break
  }
}

function bakers(state: FarmState, events: SimEvent[], dt: number): void {
  state.bakers.forEach((baker, index) => {
    baker.cooldown = Math.max(0, baker.cooldown - dt)
    refreshBakerJob(state, baker)
    const target = bakerTarget(state, baker)
    if (!target) {
      const home = BAKER_HOMES[index] ?? BAKER_HOMES[0]
      moveBaker(state, baker, home.x, home.z, BAKER_SPEED * 0.55, dt, 0.5)
      if (Math.hypot(baker.x - home.x, baker.z - home.z) <= 0.5) baker.moving = false
      return
    }
    const dist = Math.hypot(target.x - baker.x, target.z - baker.z)
    if (dist > target.arrive) {
      moveBaker(state, baker, target.x, target.z, BAKER_SPEED, dt, target.arrive)
      return
    }
    baker.moving = false
    baker.stall = 0
    baker.bypass = 0
    if (baker.cooldown > 0) return
    actBaker(state, baker, events)
  })
}

function refreshBakerJob(state: FarmState, baker: BakerState): void {
  if (bakerJobValid(state, baker)) return
  baker.job = pickBakerJob(state, baker)
}

function bakerJobValid(state: FarmState, baker: BakerState): boolean {
  const job = baker.job
  if (job.kind === 'stockDisplay') {
    const recipe = baker.baked[0]
    return Boolean(recipe) && canStockDisplay(state, recipe)
  }
  if (job.kind === 'loadTruck') return state.truck.phase === 'parked' && truckNeedsLoad(state)
  if (job.kind === 'waitOven') return Boolean(state.bakery.oven.recipe) || state.bakery.oven.ready > 0
  if (job.kind === 'fetchBake' && job.recipe) {
    if (state.bakery.oven.ready > 0) return false
    if (baker.carry.length > 0) return ovenFree(state) || bakerHasIngredients(baker, job.recipe)
    if (!ovenFree(state) || ovenClaimedByOther(state, baker)) return false
    return canBakerFetch(state, job.recipe)
  }
  return false
}

function pickBakerJob(state: FarmState, baker: BakerState): BakerJob {
  if (baker.baked.length > 0) return { kind: 'stockDisplay', recipe: baker.baked[0] ?? null }
  if (state.truck.phase === 'parked' && truckNeedsLoad(state)) return { kind: 'loadTruck', recipe: null }
  if (state.bakery.oven.ready > 0) {
    if (baker.carry.length > 0) returnBakerCarry(state, baker)
    return { kind: 'waitOven', recipe: state.bakery.oven.recipe }
  }
  if (baker.carry.length > 0 && baker.job.recipe && bakerHasIngredients(baker, baker.job.recipe)) {
    return { kind: 'fetchBake', recipe: baker.job.recipe }
  }
  if (baker.carry.length > 0) returnBakerCarry(state, baker)
  if (!ovenFree(state) || ovenClaimedByOther(state, baker)) return idleBakerJob()
  const recipe = pickBakeRecipe(
    state.bakery.recipes,
    standAfterCarry(state, baker),
    state.bakery.display,
    displayCap(state.bakery.upgrades),
    batchSize(state.bakery.upgrades),
    truckBakeNeed(state),
  )
  if (recipe) return { kind: 'fetchBake', recipe }
  if (state.bakery.oven.recipe) return { kind: 'waitOven', recipe: state.bakery.oven.recipe }
  return idleBakerJob()
}

function ovenFree(state: FarmState): boolean {
  return !state.bakery.oven.recipe && state.bakery.oven.ready <= 0
}

function ovenClaimedByOther(state: FarmState, baker: BakerState): boolean {
  return state.bakers.some((other) => other !== baker && other.job.kind === 'fetchBake')
}

function returnBakerCarry(state: FarmState, baker: BakerState): void {
  for (const item of baker.carry) state.stand[item] += 1
  baker.carry.length = 0
}

function bakerTarget(_state: FarmState, baker: BakerState): { x: number; z: number; arrive: number } | null {
  const job = baker.job
  if (job.kind === 'stockDisplay') return { x: DISPLAY_POINT.x, z: DISPLAY_POINT.z, arrive: 0.55 }
  if (job.kind === 'loadTruck') return { x: DOCK_POINT.x, z: DOCK_POINT.z, arrive: 0.6 }
  if (job.kind === 'waitOven') return { x: BAKERY_POINT.x, z: BAKERY_POINT.z, arrive: 0.55 }
  if (job.kind === 'fetchBake' && job.recipe) {
    if (bakerHasIngredients(baker, job.recipe)) return { x: BAKERY_POINT.x, z: BAKERY_POINT.z, arrive: 0.55 }
    return { x: STAND_POINT.x, z: STAND_POINT.z, arrive: 0.55 }
  }
  return null
}

function actBaker(state: FarmState, baker: BakerState, events: SimEvent[]): void {
  const job = baker.job
  if (job.kind === 'stockDisplay') {
    stockBakerDisplay(state, baker, events)
    return
  }
  if (job.kind === 'loadTruck') {
    if (loadOneTruckItem(state, events)) baker.cooldown = LOAD_INTERVAL
    return
  }
  if (job.kind === 'waitOven') {
    collectOvenGoods(state, baker, events)
    return
  }
  if (job.kind === 'fetchBake' && job.recipe) {
    if (!bakerHasIngredients(baker, job.recipe)) {
      pullIngredient(state, baker, job.recipe, events)
      return
    }
    if (startBakeFromBaker(state, baker, job.recipe, events)) baker.cooldown = 0.2
  }
}

function pullIngredient(state: FarmState, baker: BakerState, recipe: RecipeId, events: SimEvent[]): void {
  if (baker.carry.length >= BAKER_CARRY) return
  const need = ingredientList(recipe)
  for (const item of need) {
    const have = baker.carry.filter((entry) => entry === item).length
    const want = need.filter((entry) => entry === item).length
    if (have >= want) continue
    if ((state.stand[item] ?? 0) <= 0) return
    state.stand[item] -= 1
    baker.carry.push(item)
    baker.cooldown = 0.1
    events.push({ type: 'stock', x: baker.x, z: baker.z, item })
    return
  }
}

function startBakeFromBaker(state: FarmState, baker: BakerState, recipe: RecipeId, events: SimEvent[]): boolean {
  if (!bakerHasIngredients(baker, recipe)) return false
  if (state.bakery.oven.recipe || state.bakery.oven.ready > 0) return false
  const batch = batchSize(state.bakery.upgrades)
  const truckWants = (truckBakeNeed(state)[recipe] ?? 0) > 0
  if (!truckWants && displayCount(state.bakery.display) + baker.baked.length + batch > displayCap(state.bakery.upgrades)) return false
  for (const item of ingredientList(recipe)) {
    const index = baker.carry.lastIndexOf(item)
    if (index < 0) return false
    baker.carry.splice(index, 1)
  }
  const duration = ovenSeconds(state.bakery.upgrades)
  state.bakery.oven = { recipe, remaining: duration, duration, ready: 0 }
  events.push({ type: 'bakeStart', recipe })
  baker.job = { kind: 'waitOven', recipe }
  return true
}

function collectOvenGoods(state: FarmState, baker: BakerState, events: SimEvent[]): void {
  const oven = state.bakery.oven
  if (!oven.recipe || oven.ready <= 0) return
  while (oven.ready > 0 && baker.baked.length < BAKER_CARRY) {
    baker.baked.push(oven.recipe)
    oven.ready -= 1
  }
  if (oven.ready <= 0) {
    oven.recipe = null
    oven.remaining = 0
    oven.duration = 0
  }
  if (baker.baked.length > 0) baker.job = { kind: 'stockDisplay', recipe: baker.baked[0] ?? null }
  events.push({ type: 'stockBake', recipe: baker.baked[0] ?? 'cornbread' })
}

function stockBakerDisplay(state: FarmState, baker: BakerState, events: SimEvent[]): void {
  while (baker.baked.length > 0) {
    const recipe = baker.baked[baker.baked.length - 1]
    if (!recipe || !canStockDisplay(state, recipe)) break
    baker.baked.pop()
    state.bakery.display[recipe] += 1
    events.push({ type: 'stockBake', recipe })
  }
  baker.cooldown = 0.1
}

function canStockDisplay(state: FarmState, recipe: RecipeId): boolean {
  if (displayCount(state.bakery.display) < displayCap(state.bakery.upgrades)) return true
  return (state.bakery.display[recipe] ?? 0) < (truckRemainingNeed(state)[recipe] ?? 0)
}

function loadOneTruckItem(state: FarmState, events: SimEvent[]): boolean {
  const truck = state.truck
  if (truck.phase !== 'parked') return false
  for (const line of truck.order) {
    if (line.got >= line.need) continue
    if (line.kind === 'raw' && isItemId(line.id) && (state.stand[line.id] ?? 0) > 0) {
      state.stand[line.id] -= 1
      line.got += 1
      truck.loadedValue += SELL[line.id]
      events.push({ type: 'truckLoad', id: line.id })
      return true
    }
    if (line.kind === 'baked' && isRecipeId(line.id) && (state.bakery.display[line.id] ?? 0) > 0) {
      state.bakery.display[line.id] -= 1
      line.got += 1
      truck.loadedValue += RECIPES[line.id].sell
      events.push({ type: 'truckLoad', id: line.id })
      return true
    }
    if (line.kind === 'baked' && isRecipeId(line.id) && state.bakery.oven.recipe === line.id && state.bakery.oven.ready > 0) {
      state.bakery.oven.ready -= 1
      if (state.bakery.oven.ready <= 0) {
        state.bakery.oven.recipe = null
        state.bakery.oven.remaining = 0
        state.bakery.oven.duration = 0
      }
      line.got += 1
      truck.loadedValue += RECIPES[line.id].sell
      events.push({ type: 'truckLoad', id: line.id })
      return true
    }
  }
  return false
}

function truckNeedsLoad(state: FarmState): boolean {
  return state.truck.order.some((line) => {
    if (line.got >= line.need) return false
    if (line.kind === 'raw' && isItemId(line.id)) return (state.stand[line.id] ?? 0) > 0
    if (line.kind === 'baked' && isRecipeId(line.id)) {
      if ((state.bakery.display[line.id] ?? 0) > 0) return true
      return state.bakery.oven.recipe === line.id && state.bakery.oven.ready > 0
    }
    return false
  })
}

function startTruckArrival(state: FarmState, events: SimEvent[]): void {
  const truck = state.truck
  truck.phase = 'arriving'
  truck.x = TRUCK_ENTER.x
  truck.z = TRUCK_ENTER.z
  truck.order = buildOrder(state)
  truck.timer = TRUCK_ORDER_SECONDS
  truck.expressLeft = TRUCK_EXPRESS_SECONDS
  truck.loadedValue = 0
  events.push({ type: 'truckArrive' })
}

function finishTruck(state: FarmState, events: SimEvent[], complete: boolean): void {
  const truck = state.truck
  const express = complete && truck.expressLeft > 0
  let payout = Math.round(truck.loadedValue * TRUCK_BULK_MULT)
  if (express) payout = Math.round(payout * expressMult(state.dock.upgrades))
  if (!complete && truck.loadedValue > 0) payout = Math.round(truck.loadedValue * 1.1)
  if (payout > 0) payoutTruck(state, events, payout)
  events.push({ type: complete ? 'truckDone' : 'truckTimeout', value: payout, express })
  truck.phase = 'leaving'
  truck.timer = 0
  truck.expressLeft = 0
}

function payoutTruck(state: FarmState, events: SimEvent[], value: number): void {
  if (autoBankOn(state.upgrades)) {
    state.coins += value
    state.stats.earned += value
    events.push({ type: 'bank', x: DOCK_POINT.x, z: DOCK_POINT.z, value })
    return
  }
  spillDock(state, events, value)
}

function spillDock(state: FarmState, events: SimEvent[], value: number): void {
  if (value <= 0) return
  if (state.coinsWorld.length >= COIN_CAP) {
    state.coins += value
    state.stats.earned += value
    events.push({ type: 'coin', x: DOCK_POINT.x, z: DOCK_POINT.z, value })
    return
  }
  const room = COIN_CAP - state.coinsWorld.length
  const n = Math.min(8, value, room)
  let left = value
  for (let i = 0; i < n; i++) {
    const slots = n - i
    const piece = Math.ceil(left / slots)
    left -= piece
    state.coinsWorld.push({
      id: state.nextId++,
      x: DOCK_POINT.x + (nextRand(state) - 0.5) * 0.4,
      y: 0.72,
      z: DOCK_POINT.z,
      vx: (nextRand(state) - 0.5) * 1.4,
      vy: 3.2 + nextRand(state),
      vz: 0.4 + nextRand(state) * 0.6,
      value: piece,
      phase: 'arc',
    })
  }
  if (left > 0) {
    const last = state.coinsWorld[state.coinsWorld.length - 1]
    if (last) last.value += left
  }
}

function buildOrder(state: FarmState): TruckLine[] {
  const pool: { kind: 'raw' | 'baked'; id: ItemId | RecipeId; value: number }[] = []
  for (const id of ITEM_IDS) {
    if (rawUnlocked(state.plots, id)) pool.push({ kind: 'raw', id, value: SELL[id] })
  }
  for (const id of RECIPE_IDS) {
    if (state.bakery.recipes[id]) pool.push({ kind: 'baked', id, value: RECIPES[id].sell })
  }
  if (pool.length === 0) pool.push({ kind: 'raw', id: 'hay', value: SELL.hay })
  const slots = Math.min(truckOrderSlots(state.dock.upgrades), pool.length)
  const picked: typeof pool = []
  const bag = pool.slice()
  while (picked.length < slots && bag.length > 0) {
    const index = Math.floor(nextRand(state) * bag.length)
    const [choice] = bag.splice(index, 1)
    if (choice) picked.push(choice)
  }
  const size = state.dock.upgrades.truckSize
  return picked.map((entry) => {
    const base = entry.kind === 'baked' ? 2 : 4
    const need = base + size + Math.floor(nextRand(state) * (2 + size))
    return { kind: entry.kind, id: entry.id, need, got: 0 }
  })
}

function stepTruck(truck: TruckState, tx: number, tz: number, dt: number, speed: number): void {
  const dx = tx - truck.x
  const dz = tz - truck.z
  const dist = Math.hypot(dx, dz)
  if (dist < 0.04) return
  const step = Math.min(dist, speed * dt)
  truck.x += (dx / dist) * step
  truck.z += (dz / dist) * step
}

function bakerHasIngredients(baker: BakerState, recipe: RecipeId): boolean {
  const need = ingredientList(recipe)
  const bag = baker.carry.slice()
  for (const item of need) {
    const index = bag.indexOf(item)
    if (index < 0) return false
    bag.splice(index, 1)
  }
  return true
}

function canBakerFetch(state: FarmState, recipe: RecipeId): boolean {
  if (state.bakery.oven.recipe) return false
  const stand = { ...state.stand }
  return ingredientList(recipe).every((item) => {
    if ((stand[item] ?? 0) <= 0) return false
    stand[item] -= 1
    return true
  })
}

function standAfterCarry(state: FarmState, baker: BakerState): Record<ItemId, number> {
  const stand = { ...state.stand }
  for (const item of baker.carry) stand[item] = (stand[item] ?? 0) + 1
  return stand
}

function dumpBaker(state: FarmState, baker: BakerState): void {
  for (const item of baker.carry) {
    if (standCount(state.stand) < 1000) state.stand[item] += 1
  }
  baker.carry.length = 0
  const cap = displayCap(state.bakery.upgrades)
  for (const recipe of baker.baked) {
    if (displayCount(state.bakery.display) < cap) state.bakery.display[recipe] += 1
  }
  baker.baked.length = 0
}

function lineName(line: TruckLine): string {
  if (line.kind === 'baked' && isRecipeId(line.id)) return RECIPES[line.id].name
  if (isItemId(line.id)) return line.id
  return String(line.id)
}

function moveBaker(
  state: FarmState,
  baker: BakerState,
  tx: number,
  tz: number,
  speed: number,
  dt: number,
  arrive: number,
): void {
  const obstacles = bakeryBlocks(state)
  const bounds = farmBounds(state)
  const dx = tx - baker.x
  const dz = tz - baker.z
  const dist = Math.hypot(dx, dz)
  if (dist <= arrive * 0.35) {
    baker.moving = false
    return
  }
  if (Math.hypot(baker.aimX - tx, baker.aimZ - tz) > 0.4) {
    baker.aimX = tx
    baker.aimZ = tz
    baker.bestDist = dist
    baker.stall = 0
    baker.stuck = 0
    baker.bypass = 0
  }
  const beforeX = baker.x
  const beforeZ = baker.z
  const step = Math.min(dist, speed * dt)
  const direct = slide(baker.x, baker.z, (dx / dist) * step, (dz / dist) * step, BAKER_RADIUS, obstacles, bounds)
  const gained = dist - Math.hypot(tx - direct.x, tz - direct.z)
  const movedDirect = Math.hypot(direct.x - baker.x, direct.z - baker.z)
  const blocker = nearestBlocker(baker.x, baker.z, tx, tz, obstacles)
  if ((!blocker || Math.hypot(baker.x - blocker.x, baker.z - blocker.z) > blocker.r + BAKER_RADIUS + 1.1) && movedDirect > step * 0.4 && gained >= step * 0.35) {
    baker.x = direct.x
    baker.z = direct.z
    baker.moving = movedDirect > 0.002
    baker.bypass = 0
  } else if (blocker) {
    const side = baker.bypass !== 0 ? baker.bypass : pickSide(baker.x, baker.z, blocker, tx, tz)
    baker.bypass = side
    baker.bypassX = blocker.x
    baker.bypassZ = blocker.z
    const orbit = orbitPoint(baker.x, baker.z, blocker, side, step)
    const moved = slide(baker.x, baker.z, orbit.x - baker.x, orbit.z - baker.z, BAKER_RADIUS, obstacles, bounds)
    baker.x = moved.x
    baker.z = moved.z
    baker.moving = Math.hypot(moved.x - beforeX, moved.z - beforeZ) > 0.002
  } else {
    baker.x = direct.x
    baker.z = direct.z
    baker.moving = movedDirect > 0.002
  }
  const after = Math.hypot(tx - baker.x, tz - baker.z)
  if (after < baker.bestDist - 0.04) {
    baker.bestDist = after
    baker.stall = 0
  } else {
    baker.stall += dt
    if (baker.stall > 1.05) {
      baker.bypass = baker.bypass === 0 ? 1 : -baker.bypass
      baker.stall = 0
    }
  }
  const traveled = Math.hypot(baker.x - beforeX, baker.z - beforeZ)
  if (traveled < 0.003) {
    baker.stuck += dt
    if (baker.stuck > 1.1) {
      unstickBaker(state, baker, tx, tz, speed, dt)
      baker.stuck = 0
    }
  } else {
    baker.stuck = 0
  }
  if (dx * dx + dz * dz > 1e-6) baker.yaw = Math.atan2(baker.x - beforeX || dx, baker.z - beforeZ || dz)
  if (baker.moving) baker.walk += dt * 9
}

function unstickBaker(state: FarmState, baker: BakerState, tx: number, tz: number, speed: number, dt: number): void {
  const obstacles = bakeryBlocks(state)
  const bounds = farmBounds(state)
  const step = Math.max(0.1, speed * dt * 2)
  const tries = [
    { x: baker.x + step, z: baker.z },
    { x: baker.x - step, z: baker.z },
    { x: baker.x, z: baker.z + step },
    { x: baker.x, z: baker.z - step },
    { x: baker.x + (tx - baker.x) * 0.2, z: baker.z + (tz - baker.z) * 0.2 },
  ]
  for (const dest of tries) {
    const moved = slide(baker.x, baker.z, dest.x - baker.x, dest.z - baker.z, BAKER_RADIUS, obstacles, bounds)
    if (Math.hypot(moved.x - baker.x, moved.z - baker.z) > 0.02) {
      baker.x = moved.x
      baker.z = moved.z
      baker.moving = true
      return
    }
  }
}

function nearestBlocker(x: number, z: number, tx: number, tz: number, obstacles: readonly Obstacle[]): Obstacle | null {
  const dx = tx - x
  const dz = tz - z
  const len2 = dx * dx + dz * dz
  if (len2 < 1e-6) return null
  let best: Obstacle | null = null
  let bestT = Infinity
  for (const obstacle of obstacles) {
    const t = Math.max(0, Math.min(1, ((obstacle.x - x) * dx + (obstacle.z - z) * dz) / len2))
    if (t < 0.04) continue
    const px = x + dx * t
    const pz = z + dz * t
    if (Math.hypot(px - obstacle.x, pz - obstacle.z) >= obstacle.r + BAKER_RADIUS) continue
    if (t < bestT) {
      best = obstacle
      bestT = t
    }
  }
  return best
}

function pickSide(x: number, z: number, orbit: Obstacle, tx: number, tz: number): 1 | -1 {
  const left = orbitPoint(x, z, orbit, 1, 0.4)
  const right = orbitPoint(x, z, orbit, -1, 0.4)
  return Math.hypot(tx - left.x, tz - left.z) <= Math.hypot(tx - right.x, tz - right.z) ? 1 : -1
}

function orbitPoint(x: number, z: number, orbit: Obstacle, side: number, step: number): { x: number; z: number } {
  const min = BAKER_RADIUS + orbit.r + 0.08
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
