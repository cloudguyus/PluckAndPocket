import {
  FEED_NEED,
  GROW_SECONDS,
  HELPER_CARRY,
  PLAYER_STOCK_INTERVAL,
  PLOTS,
  PRODUCE_SECONDS,
  SELL,
  acceptsFeed,
  applyUpgrade,
  carryCap,
  customerCap,
  emptyStand,
  freshUpgrades,
  harvestInterval,
  harvestRadius,
  helperActionInterval,
  helperMoveSpeed,
  moveSpeed,
  productOf,
  spawnInterval,
  standCap,
  standCount,
  topStock,
  type UpgradeLevels,
} from './economy'
import {
  ANIMALS,
  BOUNDS,
  COIN_SPILL,
  CROPS,
  CUSTOMER_EXIT_Z,
  CUSTOMER_GOAL,
  CUSTOMER_SPAWN_Z,
  FEEDERS,
  HELPER_HOMES,
  PADS,
  PLAYER_SPAWN,
  STAND_POINT,
  STARTER_COINS,
  obstaclesFor,
  type Obstacle,
} from './layout'
import {
  ITEM_IDS,
  PLOT_IDS,
  type AnimalKind,
  type ItemId,
  type PlotId,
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
  coinCap: 56,
  gravity: 14,
} as const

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
  /** Seconds spent failing to get closer to the current job. */
  stall: number
  /** Seconds left on a sidestep taken when a straight path stays blocked. */
  detour: number
  detourX: number
  detourZ: number
}

export interface CustomerState {
  id: number
  x: number
  z: number
  yaw: number
  phase: 'approach' | 'buy' | 'leave'
  wait: number
  moving: boolean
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
  | { type: 'buy'; x: number; z: number; item: ItemId; value: number }
  | { type: 'coin'; x: number; z: number; value: number }
  | { type: 'unlock'; plot: PlotId; x: number; z: number }
  | { type: 'upgrade'; id: UpgradeId }
  | { type: 'pay'; x: number; z: number }
  | { type: 'ready'; x: number; z: number; item: ItemId }

const EVENT_CAP = 80

export function freshState(): FarmState {
  const state: FarmState = {
    seed: 0x51f00d,
    coins: 0,
    muted: false,
    payAcc: 0,
    customerTimer: 0.4,
    nextId: 1,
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
    plots: {
      home: { paid: 0, unlocked: true },
      corn: { paid: 0, unlocked: false },
      coop: { paid: 0, unlocked: false },
      flowers: { paid: 0, unlocked: false },
      berries: { paid: 0, unlocked: false },
      pasture: { paid: 0, unlocked: false },
    },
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
  }

  placePlayer(x: number, z: number): void {
    this.state.player.x = x
    this.state.player.z = z
  }

  tick(dt: number, intentX = 0, intentZ = 0): void {
    if (!(dt > 0)) return
    const state = this.state
    syncHelpers(state)
    grow(state, dt)
    animals(state, this.events, dt)
    movePlayer(state, intentX, intentZ, dt)
    playerActions(state, this.events, dt)
    helpers(state, this.events, dt)
    customers(state, this.events, dt)
    coins(state, this.events, dt)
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
    return true
  }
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
      detour: 0,
      detourX: home.x,
      detourZ: home.z,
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
    const moved = slide(player.x, player.z, ix * step, iz * step, TUNE.playerRadius, blocks(state), BOUNDS)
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
    if (helper.detour > 0) {
      helper.detour = Math.max(0, helper.detour - dt)
      stepAgent(state, helper, helper.detourX, helper.detourZ, speed, dt, true)
      if (Math.hypot(helper.x - helper.detourX, helper.z - helper.detourZ) < 0.35) helper.detour = 0
      return
    }
    const target = helperTarget(state, helper)
    if (!target) {
      const home = HELPER_HOMES[index] ?? HELPER_HOMES[0]
      idleOrHome(state, helper, home.x, home.z, speed, dt)
      return
    }
    const dist = Math.hypot(target.x - helper.x, target.z - helper.z)
    if (dist > target.arrive) {
      const beforeX = helper.x
      const beforeZ = helper.z
      stepAgent(state, helper, target.x, target.z, speed, dt, true)
      const after = Math.hypot(target.x - helper.x, target.z - helper.z)
      const moved = Math.hypot(helper.x - beforeX, helper.z - beforeZ)
      if (after > dist - 0.012 && moved < 0.012) helper.stall += dt
      else helper.stall = 0
      if (helper.stall > 0.9) sidestep(helper, target.x, target.z, index)
      return
    }
    helper.stall = 0
    helper.moving = false
    if (helper.cooldown > 0) return
    if (target.act === 'stock') {
      tryStock(state, helper, TUNE.stockRadius + 0.3, action * 0.55, events)
    } else if (target.act === 'feed') {
      tryFeed(state, helper, TUNE.feederRadius + 0.2, action, events)
    } else if (target.act === 'pickup') {
      tryPickup(state, helper, TUNE.helperPickupRadius, action, events)
    } else {
      tryHarvest(state, helper, TUNE.helperHarvestRadius, HELPER_CARRY, action, events)
    }
  })
}

interface ActTarget {
  x: number
  z: number
  arrive: number
  act: 'harvest' | 'pickup' | 'feed' | 'stock'
}

function helperTarget(state: FarmState, helper: HelperState): ActTarget | null {
  const needy = nearestNeedy(state, helper.x, helper.z, helper.carry)
  if (needy && carryHasFeed(helper.carry, needy.kind)) {
    const spot = feederFor(needy.plot)
    if (spot) return { x: spot.x, z: spot.z, arrive: 0.45, act: 'feed' }
  }
  if (helper.carry.length >= HELPER_CARRY) {
    return { x: STAND_POINT.x, z: STAND_POINT.z, arrive: 0.55, act: 'stock' }
  }
  const ready = nearestReady(state, helper.x, helper.z)
  if (ready) return { x: ready.x, z: ready.z, arrive: 0.45, act: 'pickup' }
  const ripe = nearestRipe(state, helper.x, helper.z)
  if (ripe) return { x: ripe.x, z: ripe.z, arrive: TUNE.helperArrive, act: 'harvest' }
  if (helper.carry.length > 0) {
    return { x: STAND_POINT.x, z: STAND_POINT.z, arrive: 0.55, act: 'stock' }
  }
  return null
}

/** Step off a blocked line so the next job is not the same wall. */
function sidestep(helper: HelperState, tx: number, tz: number, index: number): void {
  const dx = tx - helper.x
  const dz = tz - helper.z
  const len = Math.hypot(dx, dz) || 1
  const side = index % 2 === 0 ? 1 : -1
  helper.detourX = helper.x + (-dz / len) * side * 1.7
  helper.detourZ = helper.z + (dx / len) * side * 1.7
  helper.detour = 0.85
  helper.stall = 0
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
  const stocked = standCount(state.stand) > 0
  if (stocked) state.customerTimer -= dt
  if (stocked && state.customerTimer <= 0 && state.customers.length < customerCap(state.upgrades)) {
    state.customerTimer = spawnInterval(state.upgrades)
    const spread = nextRand(state) * 2.4 - 1.2
    state.customers.push({
      id: state.nextId++,
      x: spread,
      z: CUSTOMER_SPAWN_Z,
      yaw: 0,
      phase: 'approach',
      wait: 0,
      moving: true,
    })
  }

  for (let i = state.customers.length - 1; i >= 0; i--) {
    const customer = state.customers[i]
    if (customer.phase === 'approach') {
      const goalX = CUSTOMER_GOAL.x + ((customer.id % 3) - 1) * 0.38
      stepAgent(state, customer, goalX, CUSTOMER_GOAL.z, TUNE.customerSpeed, dt, false)
      if (Math.hypot(customer.x - goalX, customer.z - CUSTOMER_GOAL.z) < 0.28) {
        customer.phase = 'buy'
        customer.wait = TUNE.customerWait
        customer.moving = false
        customer.yaw = Math.atan2(0, -1)
      }
    } else if (customer.phase === 'buy') {
      customer.moving = false
      customer.wait -= dt
      if (customer.wait <= 0) {
        const item = topStock(state.stand)
        if (item) {
          state.stand[item] -= 1
          state.stats.sold += 1
          const value = SELL[item]
          events.push({ type: 'buy', x: customer.x, z: customer.z, item, value })
          spill(state, events, COIN_SPILL.x + (nextRand(state) - 0.5) * 0.3, COIN_SPILL.z, value)
        }
        customer.phase = 'leave'
      }
    } else {
      const exitX = customer.x * 0.4 + (customer.x < 0 ? -1.4 : 1.4)
      stepAgent(state, customer, exitX, CUSTOMER_EXIT_Z, TUNE.customerSpeed, dt, false)
      if (customer.z <= CUSTOMER_EXIT_Z + 0.15) state.customers.splice(i, 1)
    }
  }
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

function collectCoin(state: FarmState, events: SimEvent[], index: number, coin: CoinState): void {
  state.coins += coin.value
  state.stats.earned += coin.value
  events.push({ type: 'coin', x: coin.x, z: coin.z, value: coin.value })
  state.coinsWorld.splice(index, 1)
}

function payPads(state: FarmState, events: SimEvent[], dt: number): void {
  let best: Exclude<PlotId, 'home'> | null = null
  let bestD: number = TUNE.padRadius
  for (const id of PLOT_IDS) {
    if (id === 'home') continue
    if (state.plots[id].unlocked) continue
    const pad = PADS[id]
    const dist = Math.hypot(state.player.x - pad.x, state.player.z - pad.z)
    if (dist <= bestD) {
      bestD = dist
      best = id
    }
  }
  if (!best) {
    state.payAcc = 0
    return
  }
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
    events.push({ type: 'unlock', plot: best, x: PADS[best].x, z: PADS[best].z })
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
    const moved = slide(agent.x, agent.z, ix, iz, TUNE.playerRadius * 0.9, blocks(state), BOUNDS)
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
): boolean {
  if (agent.carry.length >= cap || agent.cooldown > 0) return false
  let best: CropState | null = null
  let bestD = radius
  for (const crop of state.crops) {
    if (!state.plots[crop.plot].unlocked || crop.growth < 1) continue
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
): boolean {
  if (agent.cooldown > 0 || agent.carry.length === 0) return false
  const feeder = nearestFeeder(state, agent.x, agent.z, radius)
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
): boolean {
  if (agent.cooldown > 0 || agent.carry.length >= carryCapFor(state, agent)) return false
  let best: AnimalState | null = null
  let bestD = radius
  for (const animal of state.animals) {
    if (!animal.ready || !state.plots[animal.plot].unlocked) continue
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
): { plot: 'coop' | 'pasture'; x: number; z: number } | null {
  let best: { plot: 'coop' | 'pasture'; x: number; z: number } | null = null
  let bestD = radius
  const plots = ['coop', 'pasture'] as const
  for (const plot of plots) {
    if (!state.plots[plot].unlocked) continue
    const spot = FEEDERS[plot]
    const dist = Math.hypot(spot.x - x, spot.z - z)
    if (dist <= bestD) {
      best = { plot, x: spot.x, z: spot.z }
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

function nearestNeedy(state: FarmState, x: number, z: number, carry: readonly ItemId[]): AnimalState | null {
  let best: AnimalState | null = null
  let bestD = Infinity
  for (const animal of state.animals) {
    if (!state.plots[animal.plot].unlocked || animal.ready) continue
    if (animal.feed >= FEED_NEED[animal.kind]) continue
    if (!carry.some((item) => acceptsFeed(animal.kind, item))) continue
    const spot = feederFor(animal.plot)
    if (!spot) continue
    const dist = Math.hypot(spot.x - x, spot.z - z)
    if (dist < bestD) {
      best = animal
      bestD = dist
    }
  }
  return best
}

function nearestReady(state: FarmState, x: number, z: number): AnimalState | null {
  let best: AnimalState | null = null
  let bestD = Infinity
  for (const animal of state.animals) {
    if (!animal.ready || !state.plots[animal.plot].unlocked) continue
    const dist = Math.hypot(animal.x - x, animal.z - z)
    if (dist < bestD) {
      best = animal
      bestD = dist
    }
  }
  return best
}

function nearestRipe(state: FarmState, x: number, z: number): CropState | null {
  let best: CropState | null = null
  let bestD = Infinity
  for (const crop of state.crops) {
    if (!state.plots[crop.plot].unlocked || crop.growth < 1) continue
    const dist = Math.hypot(crop.x - x, crop.z - z)
    if (dist < bestD) {
      best = crop
      bestD = dist
    }
  }
  return best
}

function feederFor(plot: PlotId): { x: number; z: number } | null {
  if (plot === 'coop' || plot === 'pasture') return FEEDERS[plot]
  return null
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
  return obstaclesFor({ coop: state.plots.coop.unlocked })
}

export function slide(
  x: number,
  z: number,
  dx: number,
  dz: number,
  radius: number,
  obstacles: readonly Obstacle[],
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
): { x: number; z: number } {
  const freed = pushOut(x, z, radius, obstacles)
  const cx = clamp(freed.x, bounds.minX, bounds.maxX)
  const cz = clamp(freed.z, bounds.minZ, bounds.maxZ)
  const nx = clamp(cx + dx, bounds.minX, bounds.maxX)
  const nz = clamp(cz + dz, bounds.minZ, bounds.maxZ)
  if (!hits(nx, nz, radius, obstacles)) return { x: nx, z: nz }

  const blocker = blockingObstacle(cx, cz, nx, nz, radius, obstacles)
  if (blocker) {
    const rx = cx - blocker.x
    const rz = cz - blocker.z
    const len = Math.hypot(rx, rz) || 1
    const tx = -rz / len
    const tz = rx / len
    const speed = Math.hypot(dx, dz)
    let along = dx * tx + dz * tz
    // A step aimed at the middle of a circle has no tangent. Pick a side and walk it.
    if (Math.abs(along) < speed * 0.45) {
      const cross = dx * (rz / len) - dz * (rx / len)
      along = (Math.abs(cross) > 1e-4 ? Math.sign(cross) : -1) * speed
    }
    const sx = clamp(cx + tx * along, bounds.minX, bounds.maxX)
    const sz = clamp(cz + tz * along, bounds.minZ, bounds.maxZ)
    if (!hits(sx, sz, radius, obstacles)) return { x: sx, z: sz }
    const ox = clamp(cx - tx * along, bounds.minX, bounds.maxX)
    const oz = clamp(cz - tz * along, bounds.minZ, bounds.maxZ)
    if (!hits(ox, oz, radius, obstacles)) return { x: ox, z: oz }
  }

  const xOnly = clamp(cx + dx, bounds.minX, bounds.maxX)
  if (!hits(xOnly, cz, radius, obstacles)) return { x: xOnly, z: cz }
  const zOnly = clamp(cz + dz, bounds.minZ, bounds.maxZ)
  if (!hits(cx, zOnly, radius, obstacles)) return { x: cx, z: zOnly }
  return { x: cx, z: cz }
}

function pushOut(
  x: number,
  z: number,
  radius: number,
  obstacles: readonly Obstacle[],
): { x: number; z: number } {
  let px = x
  let pz = z
  for (let pass = 0; pass < 3; pass++) {
    let moved = false
    for (const obstacle of obstacles) {
      let ox = px - obstacle.x
      let oz = pz - obstacle.z
      let dist = Math.hypot(ox, oz)
      const min = radius + obstacle.r
      if (dist >= min) continue
      if (dist < 1e-5) {
        ox = 1
        oz = 0
        dist = 1
      }
      const scale = (min - dist) / dist + 0.004
      px += ox * scale
      pz += oz * scale
      moved = true
    }
    if (!moved) break
  }
  return { x: px, z: pz }
}

function blockingObstacle(
  x: number,
  z: number,
  nx: number,
  nz: number,
  radius: number,
  obstacles: readonly Obstacle[],
): Obstacle | null {
  let best: Obstacle | null = null
  let bestD = Infinity
  for (const obstacle of obstacles) {
    if (Math.hypot(nx - obstacle.x, nz - obstacle.z) >= radius + obstacle.r) continue
    const dist = Math.hypot(x - obstacle.x, z - obstacle.z)
    if (dist < bestD) {
      best = obstacle
      bestD = dist
    }
  }
  return best
}

function hits(x: number, z: number, radius: number, obstacles: readonly Obstacle[]): boolean {
  for (const obstacle of obstacles) {
    if (Math.hypot(x - obstacle.x, z - obstacle.z) < radius + obstacle.r) return true
  }
  return false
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
  return state.coins + coinValueSum(state) + carryValue + stockValue
}

/** The pad the farmer is standing on, if it still needs coins. */
export function activePad(state: FarmState): { id: Exclude<PlotId, 'home'>; paid: number; cost: number; near: boolean } | null {
  let best: Exclude<PlotId, 'home'> | null = null
  let bestD = 1.35
  for (const id of PLOT_IDS) {
    if (id === 'home' || state.plots[id].unlocked) continue
    const pad = PADS[id]
    const dist = Math.hypot(state.player.x - pad.x, state.player.z - pad.z)
    if (dist < bestD) {
      bestD = dist
      best = id
    }
  }
  if (!best) return null
  const cost = PLOTS[best].cost
  return { id: best, paid: state.plots[best].paid, cost, near: bestD <= TUNE.padRadius }
}

export { carryCap, harvestRadius, moveSpeed, standCap, standCount }
