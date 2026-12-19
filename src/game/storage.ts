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
import { ITEM_IDS, PLOT_IDS, isItemId, isUpgradeId, type ItemId, type PlotId } from './types'
import {
  ensureFarmLayout,
  freshState,
  syncHelpers,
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
  state.won = data.won === true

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
