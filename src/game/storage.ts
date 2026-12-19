import {
  BAKERY_COST,
  DOCK_COST,
  bakeryMaxLevel,
  displayCap,
  displayCount,
  emptyDisplay,
  emptyRecipes,
  freshBakeryUpgrades,
  freshTruckUpgrades,
  truckMaxLevel,
  type BakeryUpgradeLevels,
  type TruckUpgradeLevels,
} from './bakery'
import { freshBakery, freshDock, freshTruck, syncBakers, truckRemainingNeed, type BakerState, type TruckLine } from './bakerySim'
import {
  HELPER_CARRY,
  PLOTS,
  carryCap,
  emptyStand,
  freshUpgrades,
  maxLevel,
  standCap,
  standCount,
  type UpgradeLevels,
} from './economy'
import {
  ITEM_IDS,
  PLOT_IDS,
  RECIPE_IDS,
  isBakeryUpgradeId,
  isItemId,
  isRecipeId,
  isTruckUpgradeId,
  isUpgradeId,
  type ItemId,
  type PlotId,
  type RecipeId,
} from './types'
import {
  ensureFarmLayout,
  freshState,
  syncHelpers,
  unstickFarmActors,
  type AnimalState,
  type CoinState,
  type CropState,
  type FarmState,
  type HelperState,
} from './sim'

export const SAVE_KEY = 'pluckandpocket.save.v1'

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

interface SaveFile {
  v: 1
  seed: number
  coins: number
  muted: boolean
  customerTimer: number
  nextId: number
  farmDoubled: boolean
  won: boolean
  act3Open: boolean
  act3Announced: boolean
  bakery: FarmState['bakery']
  dock: FarmState['dock']
  truck: FarmState['truck']
  bakers: { id: string; x: number; z: number; yaw: number; carry: ItemId[]; baked: RecipeId[]; cooldown: number }[]
  player: { x: number; z: number; yaw: number; carry: ItemId[]; cooldown: number; movedOnce: boolean }
  plots: Record<PlotId, { paid: number; unlocked: boolean }>
  crops: { id: string; growth: number }[]
  animals: { id: string; feed: number; timer: number; ready: boolean }[]
  helpers: { id: string; x: number; z: number; yaw: number; carry: ItemId[]; cooldown: number }[]
  stand: Record<ItemId, number>
  upgrades: UpgradeLevels
  coinsWorld: { id: number; x: number; z: number; value: number }[]
  stats: FarmState['stats']
}

export function toSave(state: FarmState): SaveFile {
  const plots = {} as SaveFile['plots']
  for (const id of PLOT_IDS) plots[id] = { ...state.plots[id] }
  return {
    v: 1,
    seed: state.seed >>> 0,
    coins: Math.max(0, Math.floor(state.coins)),
    muted: state.muted === true,
    customerTimer: state.customerTimer,
    nextId: state.nextId,
    farmDoubled: state.farmDoubled === true,
    won: state.won === true,
    act3Open: state.act3Open === true,
    act3Announced: state.act3Announced === true,
    bakery: {
      unlocked: state.bakery.unlocked === true,
      paid: state.bakery.paid,
      recipes: { ...state.bakery.recipes },
      display: { ...state.bakery.display },
      oven: { ...state.bakery.oven },
      upgrades: { ...state.bakery.upgrades },
    },
    dock: {
      unlocked: state.dock.unlocked === true,
      paid: state.dock.paid,
      upgrades: { ...state.dock.upgrades },
    },
    truck: {
      phase: state.truck.phase,
      x: state.truck.x,
      z: state.truck.z,
      cooldown: state.truck.cooldown,
      timer: state.truck.timer,
      expressLeft: state.truck.expressLeft,
      order: state.truck.order.map((line) => ({ ...line })),
      loadedValue: state.truck.loadedValue,
    },
    bakers: state.bakers.map((baker) => ({
      id: baker.id,
      x: baker.x,
      z: baker.z,
      yaw: baker.yaw,
      carry: baker.carry.slice(),
      baked: baker.baked.slice(),
      cooldown: baker.cooldown,
    })),
    player: {
      x: state.player.x,
      z: state.player.z,
      yaw: state.player.yaw,
      carry: state.player.carry.slice(),
      cooldown: state.player.cooldown,
      movedOnce: state.player.movedOnce === true,
    },
    plots,
    crops: state.crops.map((crop) => ({ id: crop.id, growth: crop.growth })),
    animals: state.animals.map((animal) => ({
      id: animal.id,
      feed: animal.feed,
      timer: animal.timer,
      ready: animal.ready,
    })),
    helpers: state.helpers.map((helper) => ({
      id: helper.id,
      x: helper.x,
      z: helper.z,
      yaw: helper.yaw,
      carry: helper.carry.slice(),
      cooldown: helper.cooldown,
    })),
    stand: { ...state.stand },
    upgrades: { ...state.upgrades },
    coinsWorld: state.coinsWorld.map((coin) => ({
      id: coin.id,
      x: coin.x,
      z: coin.z,
      value: coin.value,
    })),
    stats: { ...state.stats },
  }
}

export function fromSave(raw: unknown): FarmState {
  const state = freshState()
  if (!raw || typeof raw !== 'object') return state
  const data = raw as Partial<SaveFile>
  if (data.v !== 1) return freshState()

  state.seed = uint(data.seed, state.seed)
  state.coins = int(data.coins, 0, 1_000_000_000, 0)
  state.muted = data.muted === true
  state.customerTimer = num(data.customerTimer, 0, 30, state.customerTimer)
  state.nextId = int(data.nextId, 1, 1_000_000_000, state.nextId)
  state.farmDoubled = data.farmDoubled === true
  const legacyAct2Win = data.won === true && data.bakery == null && data.act3Open == null
  state.won = data.won === true && !legacyAct2Win
  state.act3Open = data.act3Open === true
  state.act3Announced = data.act3Announced === true
  state.bakery = readBakery(data.bakery)
  state.dock = readDock(data.dock)
  state.truck = readTruck(data.truck)
  state.bakers = readBakers(data.bakers)

  if (data.player && typeof data.player === 'object') {
    state.player.x = num(data.player.x, -30, 30, state.player.x)
    state.player.z = num(data.player.z, -30, 30, state.player.z)
    state.player.yaw = num(data.player.yaw, -20, 20, state.player.yaw)
    state.player.cooldown = num(data.player.cooldown, 0, 5, 0)
    state.player.carry = itemList(data.player.carry)
    state.player.movedOnce = data.player.movedOnce === true
  }

  if (data.plots && typeof data.plots === 'object') {
    for (const id of PLOT_IDS) {
      const plot = (data.plots as Partial<Record<PlotId, { paid?: unknown; unlocked?: unknown }>>)[id]
      if (!plot || typeof plot !== 'object') continue
      const cost = PLOTS[id].cost
      state.plots[id].paid = int(plot.paid, 0, Math.max(0, cost), 0)
      state.plots[id].unlocked = plot.unlocked === true || (cost > 0 && state.plots[id].paid >= cost)
    }
  }
  state.plots.home.unlocked = true
  state.plots.home.paid = 0

  ensureFarmLayout(state)

  if (Array.isArray(data.crops)) {
    const growthById = new Map<string, number>()
    for (const entry of data.crops) {
      if (!entry || typeof entry !== 'object') continue
      const crop = entry as Partial<CropState>
      if (typeof crop.id !== 'string') continue
      growthById.set(crop.id, num(crop.growth, 0, 1, 0))
    }
    for (const crop of state.crops) {
      const growth = growthById.get(crop.id)
      if (growth !== undefined) crop.growth = growth
    }
  }

  if (Array.isArray(data.animals)) {
    const byId = new Map<string, Partial<AnimalState>>()
    for (const entry of data.animals) {
      if (!entry || typeof entry !== 'object') continue
      const animal = entry as Partial<AnimalState>
      if (typeof animal.id !== 'string') continue
      byId.set(animal.id, animal)
    }
    for (const animal of state.animals) {
      const saved = byId.get(animal.id)
      if (!saved) continue
      animal.feed = int(saved.feed, 0, 4, 0)
      animal.timer = num(saved.timer, 0, 60, 0)
      animal.ready = saved.ready === true
      if (animal.ready) animal.feed = 0
    }
  }

  state.upgrades = readUpgrades(data.upgrades)
  state.stand = readStand(data.stand)
  clampStand(state)

  state.helpers = []
  if (Array.isArray(data.helpers)) {
    for (const entry of data.helpers) {
      if (!entry || typeof entry !== 'object') continue
      const helper = entry as Partial<HelperState>
      state.helpers.push({
        id: typeof helper.id === 'string' ? helper.id : `hand-${state.helpers.length}`,
        x: num(helper.x, -30, 30, 0),
        z: num(helper.z, -30, 30, 0),
        yaw: num(helper.yaw, -20, 20, 0),
        carry: itemList(helper.carry).slice(0, HELPER_CARRY),
        cooldown: num(helper.cooldown, 0, 5, 0),
        walk: 0,
        moving: false,
        stall: 0,
        bestDist: 0,
        aimX: num(helper.x, -30, 30, 0),
        aimZ: num(helper.z, -30, 30, 0),
        bypass: 0,
        bypassX: 0,
        bypassZ: 0,
        stuck: 0,
        job: { kind: 'idle', plot: null },
      })
    }
  }

  state.coinsWorld = []
  if (Array.isArray(data.coinsWorld)) {
    for (const entry of data.coinsWorld) {
      if (!entry || typeof entry !== 'object') continue
      const coin = entry as Partial<CoinState>
      const value = int(coin.value, 1, 500, 0)
      if (value <= 0) continue
      state.coinsWorld.push({
        id: int(coin.id, 1, 1_000_000_000, state.nextId++),
        x: num(coin.x, -40, 40, 0),
        y: 0.14,
        z: num(coin.z, -40, 40, 0),
        vx: 0,
        vy: 0,
        vz: 0,
        value,
        phase: 'sit',
      })
      if (state.coinsWorld.length >= 56) break
    }
  }

  if (data.stats && typeof data.stats === 'object') {
    state.stats.harvested = int(data.stats.harvested, 0, 1_000_000_000, 0)
    state.stats.stocked = int(data.stats.stocked, 0, 1_000_000_000, 0)
    state.stats.sold = int(data.stats.sold, 0, 1_000_000_000, 0)
    state.stats.earned = int(data.stats.earned, 0, 1_000_000_000, 0)
    state.stats.fed = int(data.stats.fed, 0, 1_000_000_000, 0)
  }

  const cap = carryCap(state.upgrades)
  state.player.carry = state.player.carry.slice(0, cap)
  syncHelpers(state)
  syncBakers(state)
  clampDisplay(state)
  if (state.farmDoubled && PLOT_IDS.every((id) => state.plots[id].unlocked)) state.act3Open = true
  if (!state.bakery.unlocked) {
    state.bakery.recipes = emptyRecipes()
    state.bakers = []
  } else {
    state.bakery.recipes.cornbread = true
  }
  if (!state.dock.unlocked) state.truck = freshTruck()
  unstickFarmActors(state)
  return state
}

export function loadState(storage: StorageLike): FarmState {
  try {
    const raw = storage.getItem(SAVE_KEY)
    if (!raw) return freshState()
    return fromSave(JSON.parse(raw) as unknown)
  } catch {
    return freshState()
  }
}

export function writeState(state: FarmState, storage: StorageLike): void {
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(toSave(state)))
  } catch {
    // Private mode and full storage still let the farm run; progress stays in memory.
  }
}

export function clearState(storage: StorageLike): void {
  try {
    storage.removeItem(SAVE_KEY)
  } catch {
    // Ignore a storage that refuses deletes.
  }
}

function readUpgrades(value: unknown): UpgradeLevels {
  const upgrades = freshUpgrades()
  if (!value || typeof value !== 'object') return upgrades
  for (const [key, entry] of Object.entries(value)) {
    if (!isUpgradeId(key)) continue
    upgrades[key] = int(entry, 0, maxLevel(key), 0)
  }
  if (upgrades.farmhands < 1) upgrades.hustle = 0
  return upgrades
}

function readStand(value: unknown): Record<ItemId, number> {
  const stand = emptyStand()
  if (!value || typeof value !== 'object') return stand
  for (const [key, entry] of Object.entries(value)) {
    if (!isItemId(key)) continue
    stand[key] = int(entry, 0, 1000, 0)
  }
  return stand
}

function clampStand(state: FarmState): void {
  let sum = standCount(state.stand)
  const cap = standCap(state.upgrades)
  for (const id of [...ITEM_IDS].reverse()) {
    while (sum > cap && state.stand[id] > 0) {
      state.stand[id] -= 1
      sum -= 1
    }
  }
}

function readBakery(value: unknown): FarmState['bakery'] {
  const bakery = freshBakery()
  if (!value || typeof value !== 'object') return bakery
  const data = value as Partial<FarmState['bakery']>
  bakery.unlocked = data.unlocked === true
  bakery.paid = int(data.paid, 0, BAKERY_COST, bakery.unlocked ? BAKERY_COST : 0)
  if (data.recipes && typeof data.recipes === 'object') {
    for (const id of RECIPE_IDS) bakery.recipes[id] = (data.recipes as Record<string, unknown>)[id] === true
  }
  if (bakery.unlocked) bakery.recipes.cornbread = true
  bakery.display = readDisplay(data.display)
  bakery.upgrades = readBakeryUpgrades(data.upgrades)
  if (data.oven && typeof data.oven === 'object') {
    const oven = data.oven as Partial<FarmState['bakery']['oven']>
    bakery.oven.recipe = isRecipeId(oven.recipe) ? oven.recipe : null
    bakery.oven.remaining = num(oven.remaining, 0, 30, 0)
    bakery.oven.duration = num(oven.duration, 0, 30, 0)
    bakery.oven.ready = int(oven.ready, 0, 8, 0)
    if (!bakery.oven.recipe) {
      bakery.oven.remaining = 0
      bakery.oven.ready = 0
    }
  }
  if (!bakery.unlocked) {
    bakery.paid = Math.min(bakery.paid, BAKERY_COST)
    bakery.display = emptyDisplay()
    bakery.oven = { recipe: null, remaining: 0, duration: 0, ready: 0 }
    bakery.upgrades = freshBakeryUpgrades()
  }
  return bakery
}

function readDock(value: unknown): FarmState['dock'] {
  const dock = freshDock()
  if (!value || typeof value !== 'object') return dock
  const data = value as Partial<FarmState['dock']>
  dock.unlocked = data.unlocked === true
  dock.paid = int(data.paid, 0, DOCK_COST, dock.unlocked ? DOCK_COST : 0)
  dock.upgrades = readTruckUpgrades(data.upgrades)
  if (!dock.unlocked) dock.upgrades = freshTruckUpgrades()
  return dock
}

function readTruck(value: unknown): FarmState['truck'] {
  const truck = freshTruck()
  if (!value || typeof value !== 'object') return truck
  const data = value as Partial<FarmState['truck']>
  if (data.phase === 'away' || data.phase === 'arriving' || data.phase === 'parked' || data.phase === 'leaving') {
    truck.phase = data.phase
  }
  truck.x = num(data.x, -12, 12, truck.x)
  truck.z = num(data.z, -12, 12, truck.z)
  truck.cooldown = num(data.cooldown, 0, 80, truck.cooldown)
  truck.timer = num(data.timer, 0, 80, 0)
  truck.expressLeft = num(data.expressLeft, 0, 80, 0)
  truck.loadedValue = int(data.loadedValue, 0, 1_000_000, 0)
  if (Array.isArray(data.order)) {
    for (const entry of data.order) {
      if (!entry || typeof entry !== 'object') continue
      const line = entry as Partial<TruckLine>
      if (line.kind !== 'raw' && line.kind !== 'baked') continue
      if (line.kind === 'raw' && !isItemId(line.id)) continue
      if (line.kind === 'baked' && !isRecipeId(line.id)) continue
      if (!line.id) continue
      truck.order.push({
        kind: line.kind,
        id: line.id,
        need: int(line.need, 1, 40, 1),
        got: int(line.got, 0, 40, 0),
      })
    }
  }
  return truck
}

function readBakers(value: unknown): BakerState[] {
  const bakers: BakerState[] = []
  if (!Array.isArray(value)) return bakers
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue
    const baker = entry as Partial<BakerState>
    bakers.push({
      id: typeof baker.id === 'string' ? baker.id : `baker-${bakers.length}`,
      x: num(baker.x, -30, 30, 0),
      z: num(baker.z, -30, 30, 0),
      yaw: num(baker.yaw, -20, 20, 0),
      carry: itemList(baker.carry).slice(0, 8),
      baked: recipeList(baker.baked).slice(0, 8),
      cooldown: num(baker.cooldown, 0, 5, 0),
      walk: 0,
      moving: false,
      stall: 0,
      bestDist: 0,
      aimX: num(baker.x, -30, 30, 0),
      aimZ: num(baker.z, -30, 30, 0),
      bypass: 0,
      bypassX: 0,
      bypassZ: 0,
      stuck: 0,
      job: { kind: 'idle', recipe: null },
    })
  }
  return bakers
}

function readDisplay(value: unknown): Record<RecipeId, number> {
  const display = emptyDisplay()
  if (!value || typeof value !== 'object') return display
  for (const [key, entry] of Object.entries(value)) {
    if (!isRecipeId(key)) continue
    display[key] = int(entry, 0, 80, 0)
  }
  return display
}

function readBakeryUpgrades(value: unknown): BakeryUpgradeLevels {
  const upgrades = freshBakeryUpgrades()
  if (!value || typeof value !== 'object') return upgrades
  for (const [key, entry] of Object.entries(value)) {
    if (!isBakeryUpgradeId(key)) continue
    upgrades[key] = int(entry, 0, bakeryMaxLevel(key), 0)
  }
  return upgrades
}

function readTruckUpgrades(value: unknown): TruckUpgradeLevels {
  const upgrades = freshTruckUpgrades()
  if (!value || typeof value !== 'object') return upgrades
  for (const [key, entry] of Object.entries(value)) {
    if (!isTruckUpgradeId(key)) continue
    upgrades[key] = int(entry, 0, truckMaxLevel(key), 0)
  }
  return upgrades
}

function clampDisplay(state: FarmState): void {
  let sum = displayCount(state.bakery.display)
  const cap = displayCap(state.bakery.upgrades)
  const reserved = truckRemainingNeed(state)
  for (const id of [...RECIPE_IDS].reverse()) {
    while (sum > cap && state.bakery.display[id] > (reserved[id] ?? 0)) {
      state.bakery.display[id] -= 1
      sum -= 1
    }
  }
}

function recipeList(value: unknown): RecipeId[] {
  if (!Array.isArray(value)) return []
  const items: RecipeId[] = []
  for (const entry of value) {
    if (isRecipeId(entry)) items.push(entry)
  }
  return items
}

function itemList(value: unknown): ItemId[] {
  if (!Array.isArray(value)) return []
  const items: ItemId[] = []
  for (const entry of value) {
    if (isItemId(entry)) items.push(entry)
  }
  return items
}

function int(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.max(min, Math.min(max, Math.floor(value)))
}

function num(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.max(min, Math.min(max, value))
}

function uint(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback >>> 0
  return value >>> 0
}
