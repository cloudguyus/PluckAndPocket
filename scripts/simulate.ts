import {
  BAKERY_COST,
  BATCH_SIZES,
  DISPLAY_CAPS,
  DOCK_COST,
  EXPRESS_MULTS,
  FESTIVAL_COST,
  OVEN_SECONDS,
  RECIPES,
  TRUCK_COOLDOWNS,
  bakeryMaxLevel,
  batchSize,
  displayCap,
  ovenSeconds,
  recipeRawValue,
  truckMaxLevel,
} from '../src/game/bakery'
import { orderFilled, truckBakeNeed, truckRemainingNeed } from '../src/game/bakerySim'
import {
  ADVERTISE_SPAWN,
  BOOT_SPEEDS,
  CASHIER_WAIT,
  CUSTOMER_CAPS,
  DOUBLE_FARM_COST,
  FEED_NEED,
  GROW_SECONDS,
  HAND_INTERVALS,
  HELPER_CARRY,
  HUSTLE_MULT,
  PLOTS,
  POCKET_CAPS,
  PRODUCE_SECONDS,
  REACH_RADII,
  SELL,
  SELL_PRIORITY,
  STAND_CAPS,
  acceptsFeed,
  basketValue,
  buyBlock,
  carryCap,
  customerCap,
  harvestInterval,
  harvestRadius,
  maxLevel,
  moveSpeed,
  pickCustomerBasket,
  spawnInterval,
  standBadgeText,
  standCap,
  upgradeCosts,
} from '../src/game/economy'
import { BAKERY_BODY, BAKERY_PAD, BAKERY_POINT, BOARD, BOUNDS, BOUNDS_DOUBLED, COOP_BODY, COOP_BODY_NORTH, CUSTOMER_ROAD, DOCK_BODY, DOCK_PAD, DOCK_POINT, FEEDERS, PADS, PLAYER_SPAWN, SCARECROW, STAND_BODY, STAND_POINT, STARTER_COINS, customerSlot, obstaclesFor } from '../src/game/layout'
import {
  FarmSim,
  TUNE,
  act3Ready,
  applyDoubleFarm,
  canWin,
  coinValueSum,
  doubleFarmBlock,
  farmBounds,
  festivalBlock,
  pushOutOfObstacles,
  slide,
  syncHelpers,
  wealth,
  type CustomerState,
  type FarmState,
  type SimEvent,
} from '../src/game/sim'
import { SAVE_KEY, type StorageLike, clearState, fromSave, loadState, toSave, writeState } from '../src/game/storage'
import { BAKERY_UPGRADE_IDS, BASE_PLOT_IDS, EXPAND_PLOT_IDS, RECIPE_IDS, TRUCK_UPGRADE_IDS, UPGRADE_IDS, type ItemId, type UpgradeId } from '../src/game/types'

let failures = 0
let passed = 0

function check(cond: boolean, message: string): void {
  if (cond) {
    passed += 1
    return
  }
  failures += 1
  console.error(`FAIL ${message}`)
}

function memory(): StorageLike {
  const box = new Map<string, string>()
  return {
    getItem: (key) => box.get(key) ?? null,
    setItem: (key, value) => {
      box.set(key, value)
    },
    removeItem: (key) => {
      box.delete(key)
    },
  }
}

function steps(sim: FarmSim, seconds: number, ix = 0, iz = 0, dt = 0.05): void {
  const n = Math.round(seconds / dt)
  for (let i = 0; i < n; i++) sim.tick(dt, ix, iz)
}

function ripeHay(sim: FarmSim): FarmState['crops'][number] {
  const crop = sim.state.crops.find((entry) => entry.kind === 'hay')
  if (!crop) throw new Error('missing hay')
  return crop
}

function economyLocks(): void {
  check(SELL.hay === 3 && SELL.corn === 5 && SELL.flower === 8, 'crop prices')
  check(SELL.berry === 6 && SELL.egg === 10 && SELL.milk === 16, 'goods prices')
  check(GROW_SECONDS.hay === 4 && GROW_SECONDS.corn === 6.5, 'grow times')
  check(GROW_SECONDS.flower === 8 && GROW_SECONDS.berry === 5.5, 'flower and berry times')
  check(PRODUCE_SECONDS.chicken === 6 && PRODUCE_SECONDS.cow === 9, 'animal times')
  check(FEED_NEED.chicken === 1 && FEED_NEED.cow === 2, 'feed needs')
  check(PLOTS.corn.cost === 36 && PLOTS.coop.cost === 80 && PLOTS.flowers.cost === 140, 'early plot costs')
  check(PLOTS.berries.cost === 240 && PLOTS.pasture.cost === 420 && PLOTS.home.cost === 0, 'later plot costs')
  check(PLOTS.home2.cost > PLOTS.pasture.cost, 'north hay costs more than the south pasture')
  check(PLOTS.home2.cost > PLOTS.home.cost, 'north hay costs more than the south hay field')
  check(PLOTS.corn2.cost > PLOTS.corn.cost && PLOTS.corn2.cost > PLOTS.home2.cost, 'north corn is a second-tier step')
  check(PLOTS.coop2.cost > PLOTS.coop.cost && PLOTS.coop2.cost > PLOTS.corn2.cost, 'north coop is a second-tier step')
  check(PLOTS.flowers2.cost > PLOTS.flowers.cost && PLOTS.flowers2.cost > PLOTS.coop2.cost, 'north flowers are a second-tier step')
  check(PLOTS.berries2.cost > PLOTS.berries.cost && PLOTS.berries2.cost > PLOTS.flowers2.cost, 'north berries are a second-tier step')
  check(PLOTS.pasture2.cost > PLOTS.pasture.cost && PLOTS.pasture2.cost > PLOTS.berries2.cost, 'north pasture is the last second-tier step')
  check(POCKET_CAPS[0] === 5 && POCKET_CAPS[POCKET_CAPS.length - 1] === 30, 'pocket caps')
  check(BOOT_SPEEDS[0] === 3.5 && HAND_INTERVALS[0] === 0.22 && REACH_RADII[0] === 0.95, 'base skills')
  check(STAND_CAPS[0] === 200 && STAND_CAPS[STAND_CAPS.length - 1] === 1000, 'stand storage caps')
  check(STAND_CAPS.join(',') === '200,400,600,800,1000', 'stand storage steps by 200')
  check(ADVERTISE_SPAWN[0] === 2.05 && ADVERTISE_SPAWN.length === 11, 'advertise spawn curve')
  check(CUSTOMER_CAPS[0] === 2 && CUSTOMER_CAPS[CUSTOMER_CAPS.length - 1] === 12, 'advertise customer caps')
  check(CASHIER_WAIT[0] === 0.3 && CASHIER_WAIT[CASHIER_WAIT.length - 1] === 0.12, 'cashier checkout curve')
  check(HELPER_CARRY >= 6, 'farmhands can carry a full plot')
  check(DOUBLE_FARM_COST === 10000, 'double farm costs 10k')
  check(HUSTLE_MULT[0] === 1, 'base hustle')
  let priced = Infinity
  for (const id of SELL_PRIORITY) {
    check(SELL[id] <= priced, `${id} stays in price order`)
    priced = SELL[id]
  }
  for (const id of UPGRADE_IDS) {
    check(upgradeCosts(id).length === maxLevel(id), `${id} cost steps match max level`)
  }
  check(acceptsFeed('chicken', 'hay') && acceptsFeed('chicken', 'corn'), 'chickens eat hay and corn')
  check(!acceptsFeed('chicken', 'flower') && !acceptsFeed('chicken', 'egg'), 'chickens ignore goods')
  check(acceptsFeed('cow', 'hay') && !acceptsFeed('cow', 'corn'), 'cows eat hay only')
}

function freshFarm(): void {
  const sim = new FarmSim()
  check(sim.state.plots.home.unlocked, 'home starts open')
  check(!sim.state.plots.corn.unlocked && sim.state.plots.corn.paid === 0, 'corn starts locked')
  check(sim.state.coins === 0, 'bank starts empty')
  check(coinValueSum(sim.state) === 4, 'four loose coins in the yard')
  check(carryCap(sim.state.upgrades) === 5, 'starting pockets')
  check(sim.state.crops.filter((crop) => crop.kind === 'hay').length === 4, 'four hay')
  check(sim.state.animals.filter((animal) => animal.kind === 'chicken').length === 3, 'three chickens')
  check(sim.state.animals.filter((animal) => animal.kind === 'cow').length === 2, 'two cows')
  check(sim.state.muted === false && sim.state.helpers.length === 0, 'sound on, no helpers yet')
  const ripe = sim.state.crops.find((crop) => crop.kind === 'hay' && crop.growth >= 1)
  check(Boolean(ripe), 'one hay patch is ready to pluck')
}

function growth(): void {
  const sim = new FarmSim()
  const corn = sim.state.crops.find((crop) => crop.kind === 'corn')
  if (!corn) throw new Error('missing corn')
  const before = corn.growth
  sim.tick(3, 0, 0)
  check(corn.growth === before, 'locked corn does not grow')

  const hay = ripeHay(sim)
  hay.growth = 0
  sim.placePlayer(20, 20)
  sim.tick(3.99, 0, 0)
  check(hay.growth < 1, 'hay is not ripe a tick early')
  sim.tick(0.01, 0, 0)
  check(hay.growth === 1, 'hay ripens at 4 seconds')
}

function harvesting(): void {
  const sim = new FarmSim()
  const crop = ripeHay(sim)
  crop.growth = 1
  sim.placePlayer(crop.x + 2.4, crop.z)
  sim.tick(0.05, 0, 0)
  check(sim.state.player.carry.length === 0 && crop.growth === 1, 'reach does not cross the radius')

  sim.placePlayer(crop.x, crop.z)
  sim.tick(0.05, 0, 0)
  check(sim.state.player.carry[0] === 'hay' && crop.growth === 0, 'standing on hay plucks it')
  check(sim.state.stats.harvested === 1, 'harvest stat')

  const other = sim.state.crops.find((entry) => entry.kind === 'hay' && entry.id !== crop.id)
  if (!other) throw new Error('missing second hay')
  other.growth = 1
  sim.state.player.carry = ['hay', 'hay', 'hay', 'hay', 'hay']
  sim.placePlayer(other.x, other.z)
  sim.state.player.cooldown = 0
  sim.tick(0.05, 0, 0)
  check(other.growth === 1 && sim.state.player.carry.length === 5, 'full pockets leave the crop')

  const pair = sim.state.crops.filter((entry) => entry.kind === 'hay').slice(0, 2)
  pair[0].growth = 1
  pair[1].growth = 1
  sim.state.player.carry = []
  sim.state.player.cooldown = 0
  sim.placePlayer((pair[0].x + pair[1].x) / 2, pair[0].z)
  sim.tick(0.05, 0, 0)
  const taken = pair.filter((entry) => entry.growth < 1).length
  check(taken === 1, 'one pluck per cooldown')
  sim.tick(0.05, 0, 0)
  check(pair.filter((entry) => entry.growth < 1).length === 1, 'cooldown holds the second pluck')
  sim.tick(harvestInterval(sim.state.upgrades), 0, 0)
  check(pair.filter((entry) => entry.growth < 1).length === 2, 'the next pluck lands after the interval')
}

function stockingAndSales(): void {
  const sim = new FarmSim()
  sim.placePlayer(STAND_POINT.x, STAND_POINT.z)
  sim.state.player.carry = ['hay', 'egg']
  sim.tick(0.05, 0, 0)
  check(sim.state.player.carry.length === 1 && sim.state.stand.egg === 1, 'the top of the stack stocks first')
  sim.state.player.cooldown = 0
  sim.tick(0.05, 0, 0)
  check(sim.state.stand.hay === 1 && sim.state.player.carry.length === 0, 'the rest of the stack follows')

  sim.state.stand = { hay: 0, corn: 0, flower: 0, berry: 0, egg: 0, milk: 0 }
  sim.state.upgrades.cashier = 0
  for (let i = 0; i < standCap(sim.state.upgrades); i++) sim.state.stand.hay += 1
  sim.state.player.carry = ['corn']
  sim.state.player.cooldown = 0
  sim.tick(0.05, 0, 0)
  check(sim.state.player.carry[0] === 'corn' && sim.state.stand.hay === 200, 'a full stand refuses more goods')

  sim.state.stand = { hay: 4, corn: 0, flower: 0, berry: 0, egg: 1, milk: 0 }
  sim.state.customers = []
  sim.state.customerTimer = 0
  sim.placePlayer(0, 6)
  let soldEgg = false
  for (let i = 0; i < 240 && !soldEgg; i++) {
    const hay = sim.state.stand.hay
    const eggs = sim.state.stand.egg
    const purse = coinValueSum(sim.state)
    sim.tick(0.05, 0, 0)
    if (sim.state.stand.egg < eggs) {
      check(hay === 4 && sim.state.stand.hay === 0, 'a mixed stand sells a full basket of hay and the egg')
      check(coinValueSum(sim.state) - purse === SELL.egg + 4 * SELL.hay, 'spilled coins sum to the basket')
      soldEgg = true
    }
  }
  check(soldEgg, 'a customer reached the stand')
  check(sim.state.stats.sold === 5, 'sale counted')

  sim.state.stand = { hay: 0, corn: 0, flower: 0, berry: 0, egg: 0, milk: 0 }
  sim.state.customers = []
  sim.state.customerTimer = 30
  const pile = coinValueSum(sim.state)
  const bank = sim.state.coins
  const target = sim.state.coinsWorld[0]
  sim.placePlayer(target?.x ?? 0, target?.z ?? 0)
  sim.tick(0.12, 1, 0)
  steps(sim, 4)
  check(sim.state.coins >= bank + pile, 'coins magnetize into the pocket')
  check(coinValueSum(sim.state) === 0, 'the yard is clear after the vacuum')
}

function animals(): void {
  const sim = new FarmSim()
  sim.state.plots.coop.unlocked = true
  const hen = sim.state.animals.find((animal) => animal.kind === 'chicken')
  if (!hen) throw new Error('missing hen')
  sim.placePlayer(FEEDERS.coop.x, FEEDERS.coop.z)
  sim.state.player.carry = ['flower']
  sim.tick(0.2, 0, 0)
  check(hen.feed === 0 && sim.state.player.carry[0] === 'flower', 'flowers do not feed chickens')

  sim.state.player.carry = ['corn']
  sim.state.player.cooldown = 0
  sim.tick(0.2, 0, 0)
  check(hen.feed === 1 && sim.state.player.carry.length === 0, 'corn feeds a chicken')
  steps(sim, PRODUCE_SECONDS.chicken + 0.2)
  check(hen.ready && hen.feed === 0, 'the chicken lays after it is fed')

  sim.placePlayer(hen.x, hen.z)
  sim.state.player.cooldown = 0
  sim.tick(0.05, 0, 0)
  check(sim.state.player.carry[0] === 'egg' && !hen.ready, 'the egg is picked up')

  sim.state.plots.pasture.unlocked = true
  const cows = sim.state.animals.filter((animal) => animal.kind === 'cow')
  const cow = cows[0]
  if (!cow || !cows[1]) throw new Error('missing cow')
  cows[1].ready = true
  sim.placePlayer(FEEDERS.pasture.x, FEEDERS.pasture.z)
  sim.state.player.carry = ['corn']
  sim.state.player.cooldown = 0
  sim.tick(0.2, 0, 0)
  check(cow.feed === 0, 'corn does not feed cows')
  sim.state.player.carry = ['hay']
  sim.state.player.cooldown = 0
  sim.tick(0.2, 0, 0)
  check(cow.feed === 1 && cow.timer === 0, 'one hay is not a meal')
  steps(sim, 2)
  check(cow.timer === 0 && !cow.ready, 'the cow waits for a second hay')
  sim.state.player.carry = ['hay']
  sim.state.player.cooldown = 0
  sim.tick(0.2, 0, 0)
  check(cow.feed === 2, 'two hay start the milk')
  steps(sim, PRODUCE_SECONDS.cow + 0.2)
  check(cow.ready, 'milk is ready')
  sim.placePlayer(cow.x, cow.z)
  sim.state.player.cooldown = 0
  sim.tick(0.05, 0, 0)
  check(sim.state.player.carry.includes('milk'), 'milk is collected')
}

function padsAndUpgrades(): void {
  const sim = new FarmSim()
  sim.state.coins = 10
  sim.placePlayer(PADS.corn.x, PADS.corn.z)
  sim.tick(1, 0, 0)
  check(sim.state.coins === 0 && sim.state.plots.corn.paid === 10, 'a pad takes only the coins you have')
  check(!sim.state.plots.corn.unlocked, 'a partial pad stays locked')
  sim.state.coins = 100
  sim.tick(2, 0, 0)
  check(sim.state.plots.corn.unlocked, 'the pad opens when it is paid')
  check(sim.state.plots.corn.paid === PLOTS.corn.cost, 'paid clamps to the cost')
  check(sim.state.coins === 100 - (PLOTS.corn.cost - 10), 'the pad does not overspend')
  const corn = sim.state.crops.find((crop) => crop.kind === 'corn')
  if (!corn) throw new Error('missing corn')
  check(corn.growth === 0, 'corn stays put on the tick the pad opens')
  sim.tick(1, 0, 0)
  check(corn.growth > 0, 'corn grows once the patch is open')

  sim.state.coins = 10
  check(sim.buy('pockets') === false && sim.state.upgrades.pockets === 0, 'a short purse cannot buy pockets')
  sim.state.coins = 5000
  check(buyBlock(sim.state.upgrades, sim.state.coins, 'hustle').ok === false, 'hustle waits for a farmhand')
  check(sim.buy('pockets'), 'pockets buy')
  check(carryCap(sim.state.upgrades) === 8, 'pockets grow the stack')
  check(sim.buy('farmhands') && sim.state.helpers.length === 1, 'the first farmhand appears')
  check(sim.buy('hustle'), 'hustle buys after a hire')
  check(moveSpeed(sim.state.upgrades) === BOOT_SPEEDS[0], 'unbought boots stay at base speed')
  sim.buy('boots')
  check(moveSpeed(sim.state.upgrades) === BOOT_SPEEDS[1], 'boots raise speed')
  sim.buy('hands')
  check(harvestInterval(sim.state.upgrades) === HAND_INTERVALS[1], 'hands shorten the pluck')
  sim.buy('reach')
  check(harvestRadius(sim.state.upgrades) === REACH_RADII[1], 'reach grows')
  sim.buy('cashier')
  check(standCap(sim.state.upgrades) === STAND_CAPS[0], 'cashier no longer expands the stand')
  check(sim.buy('standStorage'), 'stand storage buys')
  check(standCap(sim.state.upgrades) === STAND_CAPS[1], 'stand storage expands the stand')
  for (let i = 0; i < 8; i++) sim.buy('pockets')
  check(sim.state.upgrades.pockets === maxLevel('pockets'), 'pockets stop at max')
  check(carryCap(sim.state.upgrades) === 30, 'max pockets hold 30')
}

function helpersWork(): void {
  const sim = new FarmSim()
  sim.state.coins = 1000
  check(sim.buy('farmhands'), 'hire')
  const hand = sim.state.helpers[0]
  if (!hand) throw new Error('missing hand')
  sim.state.plots.corn.unlocked = true
  for (const crop of sim.state.crops) crop.growth = 0
  const corn = sim.state.crops.find((crop) => crop.kind === 'corn')
  if (!corn) throw new Error('missing corn')
  corn.growth = 1
  hand.x = corn.x
  hand.z = corn.z
  hand.carry = []
  hand.cooldown = 0
  steps(sim, 1.2)
  check(corn.growth < 1, 'the farmhand harvests a ripe crop')
  check(hand.carry.includes('corn') || sim.state.stand.corn > 0, 'the corn leaves with the farmhand')

  hand.carry = ['hay', 'hay']
  hand.x = STAND_POINT.x
  hand.z = STAND_POINT.z
  hand.cooldown = 0
  sim.state.customerTimer = 30
  for (const crop of sim.state.crops) crop.growth = 0
  steps(sim, 2)
  check(sim.state.stand.hay >= 2, 'the farmhand stocks the stand')

  sim.state.plots.coop.unlocked = true
  const hen = sim.state.animals.find((animal) => animal.kind === 'chicken')
  if (!hen) throw new Error('missing hen')
  hen.feed = 0
  hen.ready = false
  hen.timer = 0
  hand.carry = ['corn']
  hand.x = FEEDERS.coop.x
  hand.z = FEEDERS.coop.z
  hand.cooldown = 0
  hand.job = { kind: 'idle', plot: null }
  for (let i = 0; i < 20; i++) {
    for (const crop of sim.state.crops) crop.growth = 0
    sim.tick(0.05, 0, 0)
  }
  check(hen.feed >= 1 || hen.timer > 0 || hen.ready, 'the farmhand feeds the coop')
}

function openTheYard(sim: FarmSim, hands: number, hustle: number): void {
  for (const id of ['corn', 'coop', 'flowers', 'berries', 'pasture'] as const) {
    sim.state.plots[id].unlocked = true
    sim.state.plots[id].paid = PLOTS[id].cost
  }
  sim.state.upgrades.farmhands = hands
  sim.state.upgrades.hustle = hustle
  syncHelpers(sim.state)
  for (const animal of sim.state.animals) {
    if (animal.kind === 'cow') animal.ready = true
  }
}

function helpersWalkAroundTheCoop(): void {
  const sim = new FarmSim()
  openTheYard(sim, 1, 3)
  const hand = sim.state.helpers[0]
  const cow = sim.state.animals.find((animal) => animal.id === 'cow-0')
  if (!hand || !cow) throw new Error('missing farmhand or cow')
  for (const crop of sim.state.crops) crop.growth = 0
  for (const animal of sim.state.animals) animal.ready = animal.id === 'cow-0'
  hand.x = 3.59
  hand.z = 4.75
  hand.carry = []
  hand.cooldown = 0
  const step = 1 / 60
  for (let i = 0; i < 15 * 60; i++) sim.tick(step, 0, 0)
  check(!cow.ready, 'a farmhand pinned on the coop still collects the milk')

  crewKeepsWorking(3, 3)
  crewKeepsWorking(3, 0)
  crewKeepsWorking(2, 3)
}

/** Several minutes at the game's fixed step. Harvests and sales must still be moving after two minutes. */
function crewKeepsWorking(hands: number, hustle: number): void {
  const yard = new FarmSim()
  openTheYard(yard, hands, hustle)
  const step = 1 / 60
  const frames = 320 * 60
  let harvestedAt120 = 0
  let soldAt120 = 0
  let harvestedAt220 = 0
  let soldAt220 = 0
  let sawMilk = false
  for (let i = 0; i < frames; i++) {
    yard.tick(step, 0, 0)
    const frame = i + 1
    if (frame === 120 * 60) {
      harvestedAt120 = yard.state.stats.harvested
      soldAt120 = yard.state.stats.sold
    }
    if (frame === 220 * 60) {
      harvestedAt220 = yard.state.stats.harvested
      soldAt220 = yard.state.stats.sold
    }
    if (yard.state.stand.milk > 0 || yard.state.helpers.some((helper) => helper.carry.includes('milk'))) sawMilk = true
  }
  const label = `${hands} farmhands at hustle ${hustle}`
  check(yard.state.stats.harvested > harvestedAt120 + 4, `${label} still harvest after 120s`)
  check(yard.state.stats.sold > soldAt120 + 4, `${label} still stock and sell after 120s`)
  check(yard.state.stats.harvested > harvestedAt220 + 2, `${label} still harvest near the end`)
  check(yard.state.stats.sold > soldAt220 + 2, `${label} still sell near the end`)
  check(sawMilk, `${label} reach the cows`)
}

function customersStayOffTheStandAndFarmer(): void {
  const empty = standBadgeText({ hay: 0, corn: 0, flower: 0, berry: 0, egg: 0, milk: 0 })
  check(empty === '', 'an empty stand has no badge text')
  check(
    standBadgeText({ hay: 3, corn: 2, flower: 0, berry: 0, egg: 0, milk: 0 }) === '5/200 · Hay 3 · Corn 2',
    'the stand badge lists what is stocked',
  )
  check(
    standBadgeText({ hay: 180, corn: 160, flower: 140, berry: 120, egg: 200, milk: 200 }, 1000).includes('1000/1000'),
    'the stand badge stays readable with four-digit stock',
  )

  const step = 1 / 60
  const rush = new FarmSim()
  rush.state.upgrades.advertise = 3
  rush.state.upgrades.cashier = 3
  rush.state.stand = { hay: 24, corn: 4, flower: 0, berry: 0, egg: 2, milk: 0 }
  rush.state.customerTimer = 0
  rush.placePlayer(STAND_POINT.x, STAND_POINT.z)
  const seen = new Set<CustomerState['phase']>()
  let clip = ''
  const frames = 28 * 60
  for (let frame = 0; frame < frames; frame++) {
    const intent = paceFarmer(frame)
    rush.tick(step, intent.x, intent.z)
    clip = noteCustomerClip(rush, clip)
    for (const customer of rush.state.customers) seen.add(customer.phase)
  }
  check(clip === '', clip || 'customers stay clear while the farmer works the stand')
  check(seen.has('approach') && seen.has('buy') && seen.has('leave'), 'customers approach, buy, and leave along the road')
  check(rush.state.stats.sold > 2, 'shoppers still buy from the road side of the stand')

  const line = new FarmSim()
  line.state.stand = { hay: 8, corn: 0, flower: 0, berry: 0, egg: 0, milk: 0 }
  line.state.customerTimer = 30
  line.placePlayer(0.15, -0.55)
  line.state.customers = [
    { id: 1, x: 0, z: -4.9, yaw: 0, phase: 'buy', wait: 2.4, moving: false, lane: 1 },
    { id: 2, x: -4.6, z: -5.35, yaw: 0, phase: 'approach', wait: 0, moving: true, lane: -1 },
    { id: 3, x: 4.8, z: -5.35, yaw: 0, phase: 'approach', wait: 0, moving: true, lane: 1 },
  ]
  let queued = false
  let lineClip = ''
  for (let frame = 0; frame < 8 * 60; frame++) {
    line.tick(step, 0, -1)
    lineClip = noteCustomerClip(line, lineClip)
    for (const customer of line.state.customers) {
      if (customer.phase === 'queue') queued = true
      seen.add(customer.phase)
    }
  }
  check(lineClip === '', lineClip || 'a queue stays clear of the stand and the farmer')
  check(queued, 'a customer waits in the queue while another is buying')
  check(line.state.stats.sold > 0, 'the customer at the counter still completes the sale')
  check(line.state.customers.some((customer) => customer.phase === 'leave') || line.state.stats.sold > 0, 'buying ends in leaving')

  const blocked = new FarmSim()
  blocked.state.upgrades.advertise = 3
  blocked.state.upgrades.cashier = 3
  blocked.state.stand = { hay: 12, corn: 2, flower: 0, berry: 0, egg: 0, milk: 0 }
  blocked.state.customerTimer = 0
  let blockedClip = ''
  const blockedSeen = new Set<CustomerState['phase']>()
  for (let frame = 0; frame < 10 * 60; frame++) {
    const angle = frame / 18
    blocked.placePlayer(Math.cos(angle) * 0.85, -4.95 + Math.sin(angle) * 0.25)
    blocked.tick(step, 0, 0)
    blockedClip = noteCustomerClip(blocked, blockedClip)
    for (const customer of blocked.state.customers) blockedSeen.add(customer.phase)
  }
  check(blockedClip === '', blockedClip || 'customers step around a farmer standing on the road')
  check(blockedSeen.has('approach'), 'customers still approach while the farmer blocks the counter')
  check(blockedSeen.has('queue') || blockedSeen.has('buy') || blockedSeen.has('leave'), 'customers keep a phase on the road')
}

function paceFarmer(frame: number): { x: number; z: number } {
  const t = frame / 60
  if (t < 5) return { x: 0, z: -1 }
  if (t < 10) return { x: Math.sin(t * 1.4) > 0 ? 1 : -1, z: -0.45 }
  if (t < 14) return { x: 0.2, z: 1 }
  const angle = t * 0.8
  return { x: Math.cos(angle), z: Math.sin(angle) * 0.35 - 0.4 }
}

function noteCustomerClip(sim: FarmSim, prior: string): string {
  if (prior) return prior
  const radius = TUNE.customerRadius
  const customers = sim.state.customers
  for (let i = 0; i < customers.length; i++) {
    const customer = customers[i]
    if (customer.z > CUSTOMER_ROAD.maxZ + 0.02 || customer.z < CUSTOMER_ROAD.minZ - 0.02) {
      return `customer ${customer.id} left the road during ${customer.phase} at ${customer.x.toFixed(2)},${customer.z.toFixed(2)}`
    }
    const standD = Math.hypot(customer.x - STAND_BODY.x, customer.z - STAND_BODY.z)
    if (standD < STAND_BODY.r + radius - 1e-3) {
      return `customer ${customer.id} overlaps the stand during ${customer.phase}`
    }
    const playerD = Math.hypot(customer.x - sim.state.player.x, customer.z - sim.state.player.z)
    if (playerD < TUNE.playerRadius + radius - 1e-3) {
      return `customer ${customer.id} overlaps the farmer during ${customer.phase}`
    }
    for (let j = i + 1; j < customers.length; j++) {
      const other = customers[j]
      const pair = Math.hypot(customer.x - other.x, customer.z - other.z)
      if (pair < radius * 2 - 1e-3) {
        return `customers ${customer.id} and ${other.id} overlap during ${customer.phase}/${other.phase} dist=${pair.toFixed(3)} at ${customer.x.toFixed(2)},${customer.z.toFixed(2)} and ${other.x.toFixed(2)},${other.z.toFixed(2)} player ${sim.state.player.x.toFixed(2)},${sim.state.player.z.toFixed(2)}`
      }
    }
  }
  return ''
}

function collision(): void {
  const sim = new FarmSim()
  sim.placePlayer(0, -2.2)
  sim.tick(1.2, 0, -1)
  const bodyZ = -3.5
  const bodyR = 0.78
  const dist = Math.hypot(sim.state.player.x, sim.state.player.z - bodyZ)
  check(dist + 0.02 >= bodyR + TUNE.playerRadius, 'the farmer walks around the stand')
  sim.placePlayer(0, 0)
  sim.tick(3, -1, 0)
  check(sim.state.player.x >= BOUNDS.minX - 0.001 && sim.state.player.x <= BOUNDS.maxX + 0.001, 'the fence holds')

  const shove = new FarmSim()
  shove.placePlayer(0, -2.15)
  const step = 1 / 60
  let minX = shove.state.player.x
  let maxX = shove.state.player.x
  for (let i = 0; i < 120; i++) {
    shove.tick(step, 0, -1)
    minX = Math.min(minX, shove.state.player.x)
    maxX = Math.max(maxX, shove.state.player.x)
  }
  check(maxX - minX < 0.02, 'pushing into the stand does not wobble')
  check(shove.state.player.z > -2.7, 'the farmer stops against the stand')

  shove.state.plots.coop.unlocked = true
  shove.placePlayer(4.25, 4.2)
  let minCX = shove.state.player.x
  let maxCX = minCX
  for (let i = 0; i < 180; i++) {
    shove.tick(step, 0, 1)
    minCX = Math.min(minCX, shove.state.player.x)
    maxCX = Math.max(maxCX, shove.state.player.x)
  }
  check(maxCX - minCX < 0.02, 'pushing into the coop does not wobble')
}

function saving(): void {
  const sim = new FarmSim()
  sim.state.coins = 42
  sim.state.muted = true
  sim.state.player.carry = ['egg', 'nope' as ItemId]
  sim.state.plots.corn.paid = 11
  const hay = ripeHay(sim)
  hay.growth = 0.33
  sim.state.animals[0].feed = 1
  sim.buy('pockets')
  const dumped = toSave(sim.state)
  const restored = fromSave(dumped)
  check(restored.coins === sim.state.coins, 'coins round-trip')
  check(restored.muted === true, 'mute round-trips')
  check(restored.player.carry[0] === 'egg' && restored.player.carry.length === 1, 'bad items are dropped on the way out of a fresh carry')
  const again = fromSave(toSave(sim.state))
  check(again.player.carry.includes('egg'), 'a real egg survives')
  check(again.plots.corn.paid === 11 && !again.plots.corn.unlocked, 'partial pad progress survives')
  check(again.crops.find((crop) => crop.id === hay.id)?.growth === 0.33, 'growth survives')
  check(again.upgrades.pockets === 1, 'upgrades survive')
  check(again.animals[0]?.feed === 1, 'feed survives')

  const store = memory()
  writeState(sim.state, store)
  const loaded = loadState(store)
  check(loaded.coins === sim.state.coins && loaded.muted, 'storage load matches')
  clearState(store)
  check(loadState(store).coins === 0, 'reset farm clears the save')

  store.setItem(SAVE_KEY, '{')
  check(loadState(store).coins === 0 && !loadState(store).plots.corn.unlocked, 'broken JSON starts a new farm')
  store.setItem(SAVE_KEY, JSON.stringify({ v: 2, coins: 99 }))
  check(loadState(store).coins === 0, 'a different save version starts over')
  store.setItem(SAVE_KEY, JSON.stringify({ v: 1, coins: 12, player: { carry: ['hay', 'bogus', 'milk'] } }))
  const partial = loadState(store)
  check(partial.coins === 12, 'a partial save keeps its coins')
  check(partial.player.carry.join(',') === 'hay,milk', 'a partial save keeps real goods only')
  store.setItem(SAVE_KEY, JSON.stringify({ v: 1, coins: -8, upgrades: { pockets: 99, hustle: 3 } }))
  const clamped = loadState(store)
  check(clamped.coins === 0, 'negative coins clamp to zero')
  check(clamped.upgrades.pockets === maxLevel('pockets'), 'upgrade levels clamp')
  check(clamped.upgrades.hustle === 0, 'hustle without a farmhand does not load')
  check(fromSave(null).plots.home.unlocked, 'null loads a fresh farm')
  check(fromSave([1, 2, 3]).coins === 0, 'an array is not a save')

  const walked = new FarmSim()
  walked.state.player.movedOnce = true
  const pile = coinValueSum(walked.state)
  check(pile > 0, 'loose coins are waiting on a walked farm')
  const resumed = new FarmSim(fromSave(toSave(walked.state)))
  check(resumed.state.player.movedOnce === true, 'movedOnce round-trips')
  const bank = resumed.state.coins
  steps(resumed, 4)
  check(resumed.state.player.x === walked.state.player.x && resumed.state.player.z === walked.state.player.z, 'the farmer can stand still')
  check(coinValueSum(resumed.state) === 0, 'a reloaded farm still pulls coins in')
  check(resumed.state.coins >= bank + pile, 'those coins land in the pocket')

  const unwalked = fromSave(toSave(new FarmSim().state))
  check(unwalked.player.movedOnce === false, 'a new farm has not walked')
  const waiting = new FarmSim(unwalked)
  const waitingPile = coinValueSum(waiting.state)
  steps(waiting, 2)
  check(coinValueSum(waiting.state) === waitingPile, 'coins wait until the first walk')

  const legacy = toSave(new FarmSim().state)
  const player = { ...legacy.player }
  delete (player as { movedOnce?: boolean }).movedOnce
  const oldSave = fromSave({ ...legacy, player })
  check(oldSave.player.movedOnce === false, 'a save from before the flag does not invent a walk')
}

function dayOnTheFarm(): void {
  const sim = new FarmSim()
  let t = 0
  const dt = 0.05
  while (t < 150) {
    const intent = botIntent(sim)
    sim.tick(dt, intent.x, intent.z)
    if (Math.floor(t * 2) !== Math.floor((t - dt) * 2)) considerBuy(sim)
    assertSane(sim, t)
    t += dt
  }
  check(sim.state.stats.harvested > 8, 'the farmer harvested through the day')
  check(sim.state.plots.corn.unlocked, 'corn is open after a few minutes')
  check(wealth(sim.state) > 70, 'the day earns a purse')
  console.log(
    `day wealth=${wealth(sim.state)} coins=${sim.state.coins} harvested=${sim.state.stats.harvested} sold=${sim.state.stats.sold} helpers=${sim.state.helpers.length} cashier=${sim.state.upgrades.cashier}`,
  )
}

function botIntent(sim: FarmSim): { x: number; z: number } {
  const state = sim.state
  const player = state.player
  const next = (['corn', 'coop', 'flowers', 'berries', 'pasture'] as const).find((id) => !state.plots[id].unlocked)
  if (next && state.coins > 0 && (state.player.carry.length === 0 || state.coins >= PLOTS[next].cost - state.plots[next].paid)) {
    const ripe = nearestRipe(state)
    if (state.player.carry.length === 0 && ripe) return steer(player.x, player.z, ripe.x, ripe.z)
    if (state.coins >= PLOTS[next].cost - state.plots[next].paid || state.player.carry.length === 0) {
      return steer(player.x, player.z, PADS[next].x, PADS[next].z)
    }
  }
  if (player.carry.length > 0) return steer(player.x, player.z, STAND_POINT.x, STAND_POINT.z)
  const ripe = nearestRipe(state)
  if (ripe) return steer(player.x, player.z, ripe.x, ripe.z)
  return { x: 0, z: 0 }
}

function nearestRipe(state: FarmState): { x: number; z: number } | null {
  let best: { x: number; z: number } | null = null
  let dist = Infinity
  for (const crop of state.crops) {
    if (!state.plots[crop.plot].unlocked || crop.growth < 1) continue
    const d = Math.hypot(crop.x - state.player.x, crop.z - state.player.z)
    if (d < dist) {
      dist = d
      best = crop
    }
  }
  return best
}

function steer(x: number, z: number, tx: number, tz: number): { x: number; z: number } {
  const aim = clearAim(x, z, tx, tz)
  const dx = aim.x - x
  const dz = aim.z - z
  const mag = Math.hypot(dx, dz)
  if (mag < 0.2) return { x: 0, z: 0 }
  return { x: dx / mag, z: dz / mag }
}

function clearAim(x: number, z: number, tx: number, tz: number): { x: number; z: number } {
  const radius = BOARD.r + 0.4
  const cx = BOARD.x
  const cz = BOARD.z
  let px = x
  let pz = z
  const here = Math.hypot(px - cx, pz - cz)
  if (here < radius + 0.02) {
    const nx = here < 1e-5 ? 1 : (px - cx) / here
    const nz = here < 1e-5 ? 0 : (pz - cz) / here
    px = cx + nx * (radius + 0.04)
    pz = cz + nz * (radius + 0.04)
  }
  if (!hitsCircle(px, pz, tx, tz, cx, cz, radius)) return { x: tx, z: tz }
  const left = tangentPoint(px, pz, cx, cz, radius, 1)
  const right = tangentPoint(px, pz, cx, cz, radius, -1)
  const leftScore = Math.hypot(left.x - px, left.z - pz) + Math.hypot(tx - left.x, tz - left.z)
  const rightScore = Math.hypot(right.x - px, right.z - pz) + Math.hypot(tx - right.x, tz - right.z)
  return leftScore <= rightScore ? left : right
}

function tangentPoint(
  x: number,
  z: number,
  cx: number,
  cz: number,
  radius: number,
  side: 1 | -1,
): { x: number; z: number } {
  const dx = x - cx
  const dz = z - cz
  const dist = Math.hypot(dx, dz) || radius + 0.05
  const base = Math.atan2(dz, dx)
  const offset = Math.acos(Math.min(1, radius / dist))
  const angle = base + side * offset
  return { x: cx + Math.cos(angle) * radius, z: cz + Math.sin(angle) * radius }
}

function hitsCircle(x: number, z: number, tx: number, tz: number, cx: number, cz: number, radius: number): boolean {
  const dx = tx - x
  const dz = tz - z
  const len2 = dx * dx + dz * dz
  if (len2 < 1e-6) return Math.hypot(x - cx, z - cz) < radius
  const t = Math.max(0, Math.min(1, ((cx - x) * dx + (cz - z) * dz) / len2))
  return Math.hypot(x + dx * t - cx, z + dz * t - cz) < radius
}

function considerBuy(sim: FarmSim): void {
  const order: UpgradeId[] = ['farmhands', 'pockets', 'standStorage', 'advertise', 'cashier', 'boots', 'hands', 'reach', 'hustle', 'autoBank', 'farmhands', 'farmhands']
  const next = (['corn', 'coop', 'flowers', 'berries', 'pasture'] as const).find((id) => !sim.state.plots[id].unlocked)
  const reserve = next ? Math.max(0, PLOTS[next].cost - sim.state.plots[next].paid) : 0
  for (const id of order) {
    const gate = buyBlock(sim.state.upgrades, sim.state.coins - reserve, id)
    if (gate.ok) {
      sim.buy(id)
      return
    }
  }
}

function assertSane(sim: FarmSim, t: number): void {
  const state = sim.state
  if (!Number.isFinite(state.coins) || state.coins < 0) failNow(`coins at ${t.toFixed(1)}`)
  if (state.player.carry.length > carryCap(state.upgrades)) failNow(`carry at ${t.toFixed(1)}`)
  let stock = 0
  for (const value of Object.values(state.stand)) stock += value
  if (stock > standCap(state.upgrades)) failNow(`stand at ${t.toFixed(1)}`)
  if (!Number.isFinite(state.player.x) || !Number.isFinite(state.player.z)) failNow(`position at ${t.toFixed(1)}`)
  for (const helper of state.helpers) {
    if (helper.carry.length > HELPER_CARRY) failNow(`helper carry at ${t.toFixed(1)}`)
  }
}

function helpersCommitAndUnload(): void {
  const sim = new FarmSim()
  sim.state.coins = 1000
  check(sim.buy('farmhands'), 'commit test hires a farmhand')
  sim.state.plots.corn.unlocked = true
  sim.state.plots.coop.unlocked = true
  for (const crop of sim.state.crops) crop.growth = crop.plot === 'home' || crop.plot === 'corn' ? 1 : 0
  for (const animal of sim.state.animals) {
    animal.ready = false
    animal.feed = animal.kind === 'chicken' ? 0 : animal.feed
  }
  const hand = sim.state.helpers[0]
  if (!hand) throw new Error('missing hand')
  hand.x = -1.55
  hand.z = 0.85
  hand.carry = []
  hand.cooldown = 0
  sim.state.customerTimer = 30
  sim.state.customers = []
  const step = 1 / 60
  let hayTaken = 0
  let cornTaken = 0
  let leftStandWithCarry = false
  let sawUnload = false
  let harvestedWhileUnloading = false
  let switchedEarly = false
  let unloadedFully = false
  const hayIds = new Set(sim.state.crops.filter((crop) => crop.plot === 'home').map((crop) => crop.id))
  for (let i = 0; i < 40 * 60; i++) {
    const beforeHay = sim.state.crops.filter((crop) => hayIds.has(crop.id) && crop.growth >= 1).length
    const beforeCorn = sim.state.crops.filter((crop) => crop.kind === 'corn' && crop.growth >= 1).length
    sim.state.customerTimer = 30
    sim.tick(step, 0, 0)
    for (const crop of sim.state.crops) {
      if (crop.plot === 'home' || crop.plot === 'corn') crop.growth = crop.growth >= 1 ? 1 : 0
    }
    const afterHay = sim.state.crops.filter((crop) => hayIds.has(crop.id) && crop.growth >= 1).length
    const afterCorn = sim.state.crops.filter((crop) => crop.kind === 'corn' && crop.growth >= 1).length
    if (afterHay < beforeHay) hayTaken += beforeHay - afterHay
    if (afterCorn < beforeCorn) cornTaken += beforeCorn - afterCorn
    if (hayTaken > 0 && hayTaken < 4 && cornTaken > 0) switchedEarly = true
    if (hand.job.kind === 'unloadStand') {
      sawUnload = true
      if (afterHay < beforeHay || afterCorn < beforeCorn) harvestedWhileUnloading = true
      const dist = Math.hypot(hand.x - STAND_POINT.x, hand.z - STAND_POINT.z)
      if (hand.carry.length > 0 && dist > 1.6 && i > 8 * 60) leftStandWithCarry = true
    }
    if (sawUnload && hand.carry.length === 0) unloadedFully = true
    if (hayTaken >= 4 && cornTaken >= 1 && unloadedFully) break
  }
  check(hayTaken >= 4, 'the farmhand sweeps the whole hay plot')
  check(!switchedEarly, 'the farmhand stays on the hay plot until it is clear')
  check(sawUnload, 'the farmhand enters an unloading job at the stand')
  check(unloadedFully, 'the farmhand drops every carried item at the stand')
  check(!leftStandWithCarry, 'the farmhand does not leave the stand with leftover goods')
  check(!harvestedWhileUnloading, 'the farmhand does not bounce back after dropping one item')
  check(cornTaken >= 1, 'the farmhand cycles to the next crop plot after unloading')

  const stuck = new FarmSim()
  openTheYard(stuck, 1, 3)
  const walker = stuck.state.helpers[0]
  const cow = stuck.state.animals.find((animal) => animal.id === 'cow-0')
  if (!walker || !cow) throw new Error('missing walker or cow')
  for (const crop of stuck.state.crops) crop.growth = 0
  for (const animal of stuck.state.animals) animal.ready = animal.id === 'cow-0'
  walker.x = 3.59
  walker.z = 4.75
  walker.carry = []
  walker.cooldown = 0
  for (let i = 0; i < 15 * 60; i++) stuck.tick(1 / 60, 0, 0)
  check(!cow.ready, 'committed farmhands still walk around the coop at 60 fps')

  const row = new FarmSim()
  row.state.coins = 1000
  check(row.buy('farmhands'), 'row wait test hires a farmhand')
  row.state.plots.coop.unlocked = true
  const hay = row.state.crops.filter((crop) => crop.plot === 'home')
  hay[0].growth = 1
  hay[1].growth = 0.79
  hay[2].growth = 0.47
  hay[3].growth = 0.21
  for (const crop of row.state.crops) {
    if (crop.plot !== 'home') crop.growth = 0
  }
  for (const animal of row.state.animals) {
    animal.feed = 0
    animal.ready = false
  }
  const waiter = row.state.helpers[0]
  if (!waiter) throw new Error('missing waiter')
  waiter.x = hay[0].x
  waiter.z = hay[0].z
  waiter.carry = []
  waiter.cooldown = 0
  let leftForFeed = false
  let harvested = 0
  for (let i = 0; i < 8 * 60; i++) {
    const before = hay.filter((crop) => crop.growth >= 1).length
    row.tick(1 / 60, 0, 0)
    const after = hay.filter((crop) => crop.growth >= 1).length
    if (after < before) harvested += before - after
    if (harvested > 0 && harvested < 4 && waiter.job.kind === 'feedPen') leftForFeed = true
    if (harvested >= 4) break
  }
  check(harvested >= 4, 'a farmhand waits on the hay row until every patch is picked')
  check(!leftForFeed, 'a farmhand does not abandon a growing hay row to feed')

  const crew = new FarmSim()
  openTheYard(crew, 3, 0)
  for (const crop of crew.state.crops) crop.growth = crop.plot === 'home' || crop.plot === 'corn' || crop.plot === 'flowers' ? 1 : 0
  crew.state.customerTimer = 30
  let shared = 0
  let frames = 0
  let homeSweeps = 0
  let homeFull = 0
  let lastHomeClaim = ''
  for (let i = 0; i < 16 * 60; i++) {
    const homeRipeBefore = crew.state.crops.filter((crop) => crop.plot === 'home' && crop.growth >= 1).length
    crew.tick(1 / 60, 0, 0)
    for (const crop of crew.state.crops) {
      if (crop.plot === 'home' || crop.plot === 'corn' || crop.plot === 'flowers') crop.growth = crop.growth >= 1 ? 1 : 0
    }
    const claims = crew.state.helpers.filter((helper) => helper.job.kind === 'harvestPlot' && helper.job.plot)
    const plots = claims.map((helper) => helper.job.plot)
    if (new Set(plots).size < plots.length) shared += 1
    frames += 1
    const homeClaim = claims.find((helper) => helper.job.plot === 'home')
    if (homeClaim) lastHomeClaim = homeClaim.id
    if (lastHomeClaim && !homeClaim && homeRipeBefore === 0) {
      homeSweeps += 1
      homeFull += 1
      lastHomeClaim = ''
    } else if (lastHomeClaim && !homeClaim) {
      homeSweeps += 1
      lastHomeClaim = ''
    }
  }
  check(shared / frames < 0.05, 'three farmhands rarely share the same crop plot')
  check(homeSweeps === 0 || homeFull === homeSweeps, 'a claimed hay row is finished before the farmhand leaves')

  unstickPinnedHelpers()
  doubledCrewNeverStaysStuck()
}

function doubledReady(hustle: number, standStorage: number): FarmSim {
  const sim = new FarmSim()
  maxEverything(sim)
  applyDoubleFarm(sim.state)
  maxEverything(sim)
  unlockNorth(sim)
  sim.state.upgrades.farmhands = 3
  sim.state.upgrades.hustle = hustle
  sim.state.upgrades.standStorage = standStorage
  syncHelpers(sim.state)
  sim.state.coins = 2500
  return sim
}

function unlockNorth(sim: FarmSim): void {
  for (const id of EXPAND_PLOT_IDS) {
    sim.state.plots[id].unlocked = true
    sim.state.plots[id].paid = PLOTS[id].cost
  }
}

function unstickPinnedHelpers(): void {
  const coop = doubledReady(3, 4)
  const hand = coop.state.helpers[2]
  if (!hand) throw new Error('missing pinned hand')
  for (const crop of coop.state.crops) crop.growth = crop.plot === 'berries' ? 1 : 0
  hand.x = 4.6
  hand.z = 4.55
  hand.carry = []
  hand.cooldown = 0
  hand.job = { kind: 'harvestPlot', plot: 'berries' }
  let leftCoop = false
  for (let i = 0; i < 3 * 60; i++) {
    for (const crop of coop.state.crops) {
      if (crop.plot === 'berries') crop.growth = 1
    }
    coop.tick(1 / 60, 0, 0)
    if (Math.hypot(hand.x - 4.6, hand.z - 4.55) > 0.35) leftCoop = true
  }
  check(leftCoop, 'a farmhand wedged south of the coop unsticks and leaves')

  const scare = doubledReady(3, 0)
  const walker = scare.state.helpers[2]
  if (!walker) throw new Error('missing scarecrow hand')
  for (const crop of scare.state.crops) crop.growth = 0
  walker.x = -2.33
  walker.z = 2.35
  walker.carry = ['hay', 'hay']
  walker.cooldown = 0
  walker.job = { kind: 'feedPen', plot: 'pasture2' }
  let leftScare = false
  for (let i = 0; i < 3 * 60; i++) {
    scare.tick(1 / 60, 0, 0)
    if (Math.hypot(walker.x + 2.33, walker.z - 2.35) > 0.35) leftScare = true
  }
  check(leftScare, 'a farmhand wedged beside the scarecrow unsticks and leaves')
}

function helperTravelTarget(sim: FarmSim, helper: FarmState['helpers'][number]): { x: number; z: number } | null {
  const job = helper.job
  if (job.kind === 'unloadStand') return STAND_POINT
  if (job.kind === 'feedPen' && (job.plot === 'coop' || job.plot === 'pasture' || job.plot === 'coop2' || job.plot === 'pasture2')) {
    return FEEDERS[job.plot]
  }
  if (job.kind === 'collectPen' && job.plot) {
    const ready = sim.state.animals.find((animal) => animal.plot === job.plot && animal.ready)
    return ready ? { x: ready.x, z: ready.z } : null
  }
  if (job.kind === 'harvestPlot' && job.plot) {
    const ripe = sim.state.crops.find((crop) => crop.plot === job.plot && crop.growth >= 1)
    if (ripe) return { x: ripe.x, z: ripe.z }
    const row = sim.state.crops.filter((crop) => crop.plot === job.plot)
    if (row.length === 0) return null
    return {
      x: row.reduce((sum, crop) => sum + crop.x, 0) / row.length,
      z: row.reduce((sum, crop) => sum + crop.z, 0) / row.length,
    }
  }
  return null
}

function doubledCrewNeverStaysStuck(): void {
  const configs = [
    { hustle: 0, standStorage: 0, label: 'hustle 0 stand 200' },
    { hustle: 0, standStorage: 4, label: 'hustle 0 stand 1000' },
    { hustle: 3, standStorage: 0, label: 'hustle 3 stand 200' },
    { hustle: 3, standStorage: 4, label: 'hustle 3 stand 1000' },
  ] as const
  for (const config of configs) {
    const sim = doubledReady(config.hustle, config.standStorage)
    check(sim.state.farmDoubled, `${config.label} starts on the doubled farm`)
    const last = sim.state.helpers.map((helper) => ({ x: helper.x, z: helper.z }))
    const still = sim.state.helpers.map(() => 0)
    let worst = 0
    let worstNote = ''
    const step = 1 / 60
    for (let i = 0; i < 180 * 60; i++) {
      const t = i / 60
      sim.placePlayer(Math.sin(t * 0.37) * 3.2, 2.2 + Math.cos(t * 0.23) * 7)
      if (config.standStorage === 4 && sim.state.stand.hay < 40) sim.state.stand.hay = 200
      sim.tick(step, 0, 0)
      sim.state.helpers.forEach((helper, index) => {
        const moved = Math.hypot(helper.x - last[index].x, helper.z - last[index].z)
        last[index] = { x: helper.x, z: helper.z }
        const target = helperTravelTarget(sim, helper)
        const traveling = Boolean(target && helper.job.kind !== 'idle' && Math.hypot(target.x - helper.x, target.z - helper.z) > 0.7)
        if (traveling && moved < 0.003) still[index] += step
        else still[index] = 0
        if (still[index] > worst) {
          worst = still[index]
          worstNote = `${helper.id} ${helper.job.kind}:${helper.job.plot} at ${helper.x.toFixed(2)},${helper.z.toFixed(2)}`
        }
      })
    }
    check(worst <= 5, `${config.label} keeps every traveling farmhand moving (${worst.toFixed(2)}s ${worstNote})`)
  }
}

function standStorageScales(): void {
  const sim = new FarmSim()
  check(standCap(sim.state.upgrades) === 200, 'base stand holds 200')
  sim.state.coins = 5000
  const expected = [400, 600, 800, 1000]
  for (const cap of expected) {
    check(sim.buy('standStorage'), `stand storage buys toward ${cap}`)
    check(standCap(sim.state.upgrades) === cap, `stand holds ${cap}`)
  }
  check(!sim.buy('standStorage'), 'stand storage stops at 1000')
  sim.state.stand.hay = 1000
  sim.placePlayer(STAND_POINT.x, STAND_POINT.z)
  sim.state.player.carry = ['corn']
  sim.tick(0.05, 0, 0)
  check(sim.state.player.carry[0] === 'corn' && sim.state.stand.hay === 1000, 'a 1000 stand refuses more goods')
}

function standOf(partial: Partial<Record<ItemId, number>>): Record<ItemId, number> {
  return { hay: 0, corn: 0, flower: 0, berry: 0, egg: 0, milk: 0, ...partial }
}

function countBasket(basket: readonly ItemId[]): Record<ItemId, number> {
  const counts = standOf({})
  for (const item of basket) counts[item] += 1
  return counts
}

function remainingAfter(stand: Record<ItemId, number>, basket: readonly ItemId[]): Record<ItemId, number> {
  const left = standOf(stand)
  for (const item of basket) left[item] -= 1
  return left
}

function sameStand(a: Record<ItemId, number>, b: Record<ItemId, number>): boolean {
  return (['hay', 'corn', 'flower', 'berry', 'egg', 'milk'] as const).every((id) => a[id] === b[id])
}

function checkoutAtCounter(sim: FarmSim): SimEvent[] {
  sim.state.customers = [
    { id: sim.state.nextId++, x: 0, z: -4.9, yaw: 0, phase: 'buy', wait: 0.01, moving: false, lane: 1 },
  ]
  sim.state.customerTimer = 30
  sim.placePlayer(0, 6)
  sim.drainEvents()
  sim.tick(0.05, 0, 0)
  return sim.drainEvents()
}

function customerBaskets(): void {
  const hayOnly = standOf({ hay: 10 })
  const hayBasket = pickCustomerBasket(hayOnly)
  check(hayBasket.length === 5 && hayBasket.every((item) => item === 'hay'), 'a hay-only stand sells 5 hay')
  check(sameStand(remainingAfter(hayOnly, hayBasket), standOf({ hay: 5 })), '5 hay stay after a full hay basket')

  const shortHay = standOf({ hay: 3 })
  const shortBasket = pickCustomerBasket(shortHay)
  check(shortBasket.length === 3 && shortBasket.every((item) => item === 'hay'), 'short hay stock sells every remaining hay')
  check(sameStand(remainingAfter(shortHay, shortBasket), standOf({})), 'short hay stock leaves the stand empty')

  const two = standOf({ hay: 4, corn: 4 })
  const twoBasket = pickCustomerBasket(two)
  const twoCounts = countBasket(twoBasket)
  check(twoBasket.length === 5, 'two stocked products fill a basket of 5')
  check(twoCounts.hay >= 1 && twoCounts.corn >= 1, 'two stocked products each sell at least one')
  check(twoCounts.hay + twoCounts.corn === 5, 'the two-product basket is only hay and corn')

  const twoShort = standOf({ hay: 2, corn: 1 })
  const twoShortBasket = pickCustomerBasket(twoShort)
  check(twoShortBasket.length === 3, 'two thin stocks sell every remaining item')
  check(sameStand(remainingAfter(twoShort, twoShortBasket), standOf({})), 'two thin stocks empty the stand')

  const three = standOf({ hay: 3, corn: 3, flower: 3 })
  const threeBasket = pickCustomerBasket(three)
  const threeCounts = countBasket(threeBasket)
  check(threeBasket.length === 5, 'three stocked products fill a basket of 5')
  check(threeCounts.hay >= 1 && threeCounts.corn >= 1 && threeCounts.flower >= 1, 'three stocked products each sell at least one')

  const threeShort = standOf({ hay: 1, corn: 1, flower: 2 })
  const threeShortBasket = pickCustomerBasket(threeShort)
  check(threeShortBasket.length === 4, 'three thin stocks sell every remaining item')
  check(sameStand(remainingAfter(threeShort, threeShortBasket), standOf({})), 'three thin stocks empty the stand')

  const four = standOf({ hay: 2, corn: 2, flower: 2, berry: 2 })
  const fourBasket = pickCustomerBasket(four)
  const fourCounts = countBasket(fourBasket)
  check(fourBasket.length === 5, 'four stocked products fill a basket of 5')
  check(
    fourCounts.hay >= 1 && fourCounts.corn >= 1 && fourCounts.flower >= 1 && fourCounts.berry >= 1,
    'four stocked products each sell at least one',
  )

  const fourShort = standOf({ hay: 1, corn: 1, flower: 1, berry: 1 })
  const fourShortBasket = pickCustomerBasket(fourShort)
  check(fourShortBasket.length === 4, 'four single items sell as a basket of 4')
  check(sameStand(remainingAfter(fourShort, fourShortBasket), standOf({})), 'four single items empty the stand')

  const five = standOf({ hay: 2, corn: 2, flower: 2, berry: 2, egg: 2 })
  const fiveBasket = pickCustomerBasket(five)
  const fiveCounts = countBasket(fiveBasket)
  check(fiveBasket.length === 5, 'five stocked products sell 1 of each')
  check(
    fiveCounts.hay === 1 && fiveCounts.corn === 1 && fiveCounts.flower === 1 && fiveCounts.berry === 1 && fiveCounts.egg === 1,
    'five stocked products do not fill past one of each',
  )
  check(sameStand(remainingAfter(five, fiveBasket), standOf({ hay: 1, corn: 1, flower: 1, berry: 1, egg: 1 })), 'five stocked products leave the extras')

  const six = standOf({ hay: 2, corn: 2, flower: 2, berry: 2, egg: 2, milk: 2 })
  const sixBasket = pickCustomerBasket(six)
  const sixCounts = countBasket(sixBasket)
  check(sixBasket.length === 6, 'all 6 products sell 1 of each')
  check(
    sixCounts.hay === 1 &&
      sixCounts.corn === 1 &&
      sixCounts.flower === 1 &&
      sixCounts.berry === 1 &&
      sixCounts.egg === 1 &&
      sixCounts.milk === 1,
    'a six-product basket is one of every good',
  )

  const spillCases: { stand: Record<ItemId, number>; sold: number; label: string }[] = [
    { stand: standOf({ hay: 10 }), sold: 5, label: 'hay-only spill checkout' },
    { stand: standOf({ hay: 3 }), sold: 3, label: 'short hay spill checkout' },
    { stand: standOf({ hay: 4, corn: 4 }), sold: 5, label: 'two-product spill checkout' },
    { stand: standOf({ hay: 2, corn: 1 }), sold: 3, label: 'thin two-product spill checkout' },
    { stand: standOf({ hay: 3, corn: 3, flower: 3 }), sold: 5, label: 'three-product spill checkout' },
    { stand: standOf({ hay: 1, corn: 1, flower: 2 }), sold: 4, label: 'thin three-product spill checkout' },
    { stand: standOf({ hay: 2, corn: 2, flower: 2, berry: 2 }), sold: 5, label: 'four-product spill checkout' },
    { stand: standOf({ hay: 1, corn: 1, flower: 1, berry: 1 }), sold: 4, label: 'thin four-product spill checkout' },
    { stand: standOf({ hay: 2, corn: 2, flower: 2, berry: 2, egg: 2 }), sold: 5, label: 'five-product spill checkout' },
    { stand: standOf({ hay: 2, corn: 2, flower: 2, berry: 2, egg: 2, milk: 2 }), sold: 6, label: 'six-product spill checkout' },
  ]
  for (const entry of spillCases) {
    const sim = new FarmSim()
    sim.state.stand = standOf(entry.stand)
    const basket = pickCustomerBasket(entry.stand)
    const value = basketValue(basket)
    const coinsBefore = sim.state.coinsWorld.length
    const pileBefore = coinValueSum(sim.state)
    const soldBefore = sim.state.stats.sold
    const events = checkoutAtCounter(sim)
    const buys = events.filter((event) => event.type === 'buy')
    const banks = events.filter((event) => event.type === 'bank')
    check(sim.state.stats.sold === soldBefore + entry.sold, `${entry.label} counts every basket item`)
    check(sameStand(sim.state.stand, remainingAfter(entry.stand, basket)), `${entry.label} removes the basket from the stand`)
    check(buys.length === 1, `${entry.label} emits one buy event`)
    check(buys[0]?.type === 'buy' && buys[0].value === value, `${entry.label} buy event carries the basket total`)
    check(banks.length === 0, `${entry.label} does not auto-bank`)
    check(coinValueSum(sim.state) - pileBefore === value, `${entry.label} spills the exact basket sum`)
    check(sim.state.coinsWorld.length - coinsBefore <= 8, `${entry.label} keeps the coin drop compact`)
    check(sim.state.coinsWorld.length - coinsBefore >= 1, `${entry.label} still drops coins`)
  }

  const bankSim = new FarmSim()
  bankSim.state.coins = 400
  check(bankSim.buy('autoBank'), 'basket auto-bank buys')
  bankSim.state.coinsWorld = []
  const bankStand = standOf({ hay: 2, corn: 2, flower: 2, berry: 2, egg: 2, milk: 2 })
  bankSim.state.stand = standOf(bankStand)
  const bankBasket = pickCustomerBasket(bankStand)
  const bankValue = basketValue(bankBasket)
  const purse = bankSim.state.coins
  const soldBeforeBank = bankSim.state.stats.sold
  const bankEvents = checkoutAtCounter(bankSim)
  const bankBuys = bankEvents.filter((event) => event.type === 'buy')
  const bankPays = bankEvents.filter((event) => event.type === 'bank')
  check(bankSim.state.stats.sold === soldBeforeBank + 6, 'auto-bank counts all 6 basket items')
  check(bankBuys.length === 1, 'auto-bank checkout emits one buy event')
  check(bankPays.length === 1, 'auto-bank checkout emits one bank event')
  check(bankPays[0]?.type === 'bank' && bankPays[0].value === bankValue, 'auto-bank credits the exact basket sum')
  check(bankSim.state.coins === purse + bankValue, 'auto-bank purse rises by the basket total')
  check(coinValueSum(bankSim.state) === 0, 'auto-bank basket checkout spills no coins')
  check(sameStand(bankSim.state.stand, remainingAfter(bankStand, bankBasket)), 'auto-bank checkout removes the six-item basket')

  const bankFill = new FarmSim()
  bankFill.state.coins = 400
  check(bankFill.buy('autoBank'), 'fill auto-bank buys')
  bankFill.state.coinsWorld = []
  const fillStand = standOf({ hay: 10 })
  bankFill.state.stand = standOf(fillStand)
  const fillValue = 5 * SELL.hay
  const fillPurse = bankFill.state.coins
  const fillEvents = checkoutAtCounter(bankFill)
  check(bankFill.state.stats.sold === 5, 'auto-bank hay basket counts 5 sales')
  check(bankFill.state.stand.hay === 5, 'auto-bank hay basket leaves 5 hay')
  check(bankFill.state.coins === fillPurse + fillValue, 'auto-bank hay basket credits 5 hay')
  check(fillEvents.filter((event) => event.type === 'buy').length === 1, 'auto-bank hay basket is one buy event')
  check(fillEvents.filter((event) => event.type === 'bank').length === 1, 'auto-bank hay basket is one bank event')
}

function autoBankCreditsSales(): void {
  const sim = new FarmSim()
  sim.state.coins = 400
  check(sim.buy('autoBank'), 'auto-bank buys')
  sim.state.stand = { hay: 0, corn: 0, flower: 0, berry: 0, egg: 1, milk: 0 }
  sim.state.customers = []
  sim.state.customerTimer = 0
  sim.placePlayer(0, 6)
  const bank = sim.state.coins
  let sold = false
  for (let i = 0; i < 240 && !sold; i++) {
    sim.tick(0.05, 0, 0)
    if (sim.state.stand.egg === 0) sold = true
  }
  check(sold, 'auto-bank still lets a customer buy')
  check(sim.state.coins >= bank + SELL.egg, 'auto-bank credits the sale to the purse')
  check(sim.state.stats.sold === 1, 'auto-bank single leftover egg counts as 1 sale')
  check(coinValueSum(sim.state) === 0, 'auto-bank does not spill sale coins on the ground')

  sim.state.coinsWorld.push({
    id: 99,
    x: STAND_POINT.x,
    y: 0.14,
    z: STAND_POINT.z,
    vx: 0,
    vy: 0,
    vz: 0,
    value: 7,
    phase: 'sit',
  })
  const beforeSweep = sim.state.coins
  sim.tick(0.05, 0, 0)
  check(sim.state.coins === beforeSweep + 7, 'auto-bank sweeps coins already sitting at the stand')
  check(!sim.state.coinsWorld.some((coin) => coin.id === 99), 'swept stand coins leave the ground')
}

function advertiseThroughputAndClearance(): void {
  const slow = new FarmSim()
  const fast = new FarmSim()
  slow.state.stand.hay = 40
  fast.state.stand.hay = 40
  fast.state.upgrades.advertise = 10
  check(spawnInterval(fast.state.upgrades) < spawnInterval(slow.state.upgrades), 'advertise 10 spawns faster')
  check(customerCap(fast.state.upgrades) > customerCap(slow.state.upgrades), 'advertise 10 raises the customer cap')
  slow.state.customerTimer = 0
  fast.state.customerTimer = 0
  let slowSeen = 0
  let fastSeen = 0
  const step = 1 / 60
  for (let i = 0; i < 12 * 60; i++) {
    slow.tick(step, 0, 0)
    fast.tick(step, 0, 0)
    slowSeen = Math.max(slowSeen, slow.state.customers.length)
    fastSeen = Math.max(fastSeen, fast.state.customers.length)
  }
  check(fast.state.stats.sold > slow.state.stats.sold, 'advertise 10 sells more in the same window')
  check(fastSeen > slowSeen, 'advertise 10 keeps more shoppers on the road')
  check(fastSeen <= customerCap(fast.state.upgrades), 'advertise 10 respects the customer cap')

  const rush = new FarmSim()
  rush.state.upgrades.advertise = 10
  rush.state.upgrades.cashier = 3
  rush.state.stand = { hay: 80, corn: 20, flower: 10, berry: 10, egg: 8, milk: 4 }
  rush.state.customerTimer = 0
  rush.placePlayer(STAND_POINT.x, STAND_POINT.z)
  let clip = ''
  let peak = 0
  for (let frame = 0; frame < 36 * 60; frame++) {
    const intent = paceFarmer(frame)
    rush.tick(step, intent.x, intent.z)
    clip = noteCustomerClip(rush, clip)
    peak = Math.max(peak, rush.state.customers.length)
    if (rush.state.stand.hay < 10) rush.state.stand.hay = 40
  }
  check(clip === '', clip || 'advertise 10 customers stay clear of the stand, farmer, and each other')
  check(peak >= 8, 'advertise 10 actually fills a longer road queue')
  check(rush.state.stats.sold > 8, 'advertise 10 still completes sales from the road')

  for (let i = 0; i < CUSTOMER_CAPS[CUSTOMER_CAPS.length - 1]; i++) {
    const slot = customerSlot(i)
    check(slot.z <= CUSTOMER_ROAD.maxZ && slot.z >= CUSTOMER_ROAD.minZ, `queue slot ${i} stays on the road`)
    const standD = Math.hypot(slot.x - STAND_BODY.x, slot.z - STAND_BODY.z)
    check(standD >= STAND_BODY.r + TUNE.customerRadius, `queue slot ${i} clears the stand`)
  }
}

function maxEverything(sim: FarmSim): void {
  for (const id of BASE_PLOT_IDS) {
    sim.state.plots[id].unlocked = true
    sim.state.plots[id].paid = PLOTS[id].cost
  }
  for (const id of UPGRADE_IDS) sim.state.upgrades[id] = maxLevel(id)
  syncHelpers(sim.state)
}

function doubleTheFarmGate(): void {
  const sim = new FarmSim()
  check(!doubleFarmBlock(sim.state).ok, 'double farm starts locked')
  check(!sim.doubleFarm(), 'a fresh farm cannot double')
  maxEverything(sim)
  sim.state.coins = 9999
  check(!doubleFarmBlock(sim.state).ok && doubleFarmBlock(sim.state).reason.includes('10,000'), 'double farm still needs 10k')
  sim.state.coins = 10000
  check(doubleFarmBlock(sim.state).ok, 'double farm unlocks at max progress and 10k')
  const cropsBefore = sim.state.crops.length
  const animalsBefore = sim.state.animals.length
  sim.state.stand.hay = 12
  sim.state.player.carry = ['corn', 'egg']
  sim.state.payAcc = 7
  sim.state.customers = [
    { id: 99, x: 0, z: -5, yaw: 0, phase: 'queue', wait: 0, moving: false, lane: 1 },
  ]
  sim.state.helpers[0]!.carry = ['hay']
  sim.placePlayer(3.2, 6.1)
  sim.state.player.movedOnce = true
  sim.state.coinsWorld.push({
    id: 77,
    x: 2,
    y: 0.4,
    z: 2,
    vx: 0.2,
    vy: 1,
    vz: 0.1,
    value: 9,
    phase: 'arc',
  })
  check(sim.doubleFarm(), 'double farm activates')
  check(sim.state.farmDoubled, 'farmDoubled is set')
  check(sim.state.coins === 0, 'double farm resets the purse')
  check(coinValueSum(sim.state) === STARTER_COINS.length, 'fresh starter coins sit on the ground')
  check(sim.state.coinsWorld.length === STARTER_COINS.length, 'old ground coins are cleared')
  check(sim.state.coinsWorld.every((coin) => coin.phase === 'sit' && coin.value === 1), 'starter coins sit still')
  check(sim.state.stand.hay === 0 && sim.state.stand.egg === 0, 'the stand is empty')
  check(sim.state.player.carry.length === 0, 'pockets start empty')
  check(sim.state.payAcc === 0, 'pad payments start over')
  check(sim.state.customers.length === 0, 'customers leave with the prestige reset')
  check(sim.state.helpers.length === 0, 'farmhands leave with the prestige reset')
  check(sim.state.player.x === PLAYER_SPAWN.x && sim.state.player.z === PLAYER_SPAWN.z, 'the farmer returns to spawn')
  check(sim.state.player.movedOnce === false, 'the farmer has not walked the new run')
  check(UPGRADE_IDS.every((id) => sim.state.upgrades[id] === 0), 'every upgrade resets to level 0')
  check(sim.state.plots.home.unlocked, 'south hay stays open')
  check(
    BASE_PLOT_IDS.filter((id) => id !== 'home').every((id) => !sim.state.plots[id].unlocked && sim.state.plots[id].paid === 0),
    'the other south plots lock again',
  )
  check(
    EXPAND_PLOT_IDS.every((id) => !sim.state.plots[id].unlocked && sim.state.plots[id].paid === 0),
    'all six north plots start locked',
  )
  check(sim.state.crops.length === cropsBefore * 2, 'a second set of crops appears')
  check(sim.state.animals.length === animalsBefore * 2, 'a second set of animals appears')
  const hay = sim.state.crops.find((crop) => crop.id === 'hay-0')
  check(hay?.growth === 1, 'starter hay is ripe again')
  check(sim.state.crops.filter((crop) => crop.plot === 'home2').every((crop) => crop.growth === 0), 'north hay starts unripe')
  check(sim.state.animals.every((animal) => animal.feed === 0 && animal.timer === 0 && !animal.ready), 'animal timers start fresh')
  check(!sim.doubleFarm(), 'double farm cannot trigger twice')
  check(farmBounds(sim.state).maxZ === BOUNDS_DOUBLED.maxZ, 'bounds grow north')
  check(BOUNDS_DOUBLED.maxZ > BOUNDS.maxZ, 'the doubled yard is larger')
  sim.placePlayer(0, 18.4)
  sim.tick(0.2, 0, 1)
  check(sim.state.player.z <= BOUNDS_DOUBLED.maxZ + 0.001, 'the farmer can walk the north yard')
  check(sim.state.player.z > BOUNDS.maxZ, 'the old fence no longer stops the doubled farm')

  const saved = fromSave(toSave(sim.state))
  check(saved.farmDoubled, 'doubled farm persists')
  check(saved.crops.some((crop) => crop.id.endsWith('-n')), 'north crops persist')
  check(saved.animals.some((animal) => animal.id.endsWith('-n')), 'north animals persist')
  check(EXPAND_PLOT_IDS.every((id) => !saved.plots[id].unlocked && saved.plots[id].paid === 0), 'locked north plots persist')

  const legacy = toSave(new FarmSim().state) as { farmDoubled?: boolean; won?: boolean; upgrades: Record<string, number> }
  delete legacy.farmDoubled
  delete legacy.won
  delete legacy.upgrades.standStorage
  delete legacy.upgrades.autoBank
  delete legacy.upgrades.advertise
  const migrated = fromSave(legacy)
  check(!migrated.farmDoubled, 'old saves default farmDoubled to false')
  check(!migrated.won, 'old saves default won to false')
  check(migrated.upgrades.standStorage === 0 && migrated.upgrades.autoBank === 0 && migrated.upgrades.advertise === 0, 'old saves default the new upgrades')
  check(standCap(migrated.upgrades) === 200, 'migrated stands use the new base capacity')

  const oldDouble = toSave(sim.state) as {
    farmDoubled: boolean
    plots: Record<string, { paid: number; unlocked: boolean }>
    coins: number
    upgrades: Record<string, number>
  }
  oldDouble.coins = 2400
  for (const id of BASE_PLOT_IDS) oldDouble.plots[id] = { paid: PLOTS[id].cost, unlocked: true }
  for (const id of EXPAND_PLOT_IDS) oldDouble.plots[id] = { paid: 0, unlocked: true }
  for (const id of UPGRADE_IDS) oldDouble.upgrades[id] = 0
  oldDouble.upgrades.pockets = 5
  oldDouble.upgrades.boots = 4
  oldDouble.upgrades.hands = 4
  oldDouble.upgrades.reach = 3
  oldDouble.upgrades.farmhands = 3
  oldDouble.upgrades.hustle = 3
  oldDouble.upgrades.cashier = 3
  oldDouble.upgrades.standStorage = 4
  oldDouble.upgrades.autoBank = 1
  oldDouble.upgrades.advertise = 10
  const restoredOld = fromSave(oldDouble)
  check(restoredOld.farmDoubled, 'an older doubled save still loads')
  check(restoredOld.coins === 2400, 'an older doubled save keeps its purse')
  check(EXPAND_PLOT_IDS.every((id) => restoredOld.plots[id].unlocked), 'an older doubled save keeps north plots open')
  check(restoredOld.upgrades.advertise === 10, 'an older doubled save keeps maxed upgrades')

  northPadsAndFarmhands()
  northSaveAndReset(cropsBefore)
}

function northPadsAndFarmhands(): void {
  const sim = new FarmSim()
  maxEverything(sim)
  sim.state.coins = 10000
  check(sim.doubleFarm(), 'pad test doubles the farm')
  for (const id of EXPAND_PLOT_IDS) {
    check(PLOTS[id].cost > PLOTS[id === 'home2' ? 'home' : id === 'corn2' ? 'corn' : id === 'coop2' ? 'coop' : id === 'flowers2' ? 'flowers' : id === 'berries2' ? 'berries' : 'pasture'].cost, `${id} costs more than its south plot`)
    sim.state.coins = PLOTS[id].cost
    sim.placePlayer(PADS[id].x, PADS[id].z)
    sim.state.player.movedOnce = true
    const seconds = PLOTS[id].cost / TUNE.payPerSecond + 0.2
    steps(sim, seconds)
    check(sim.state.plots[id].unlocked, `${id} opens from its own pad`)
    check(sim.state.plots[id].paid === PLOTS[id].cost, `${id} paid clamps to its cost`)
    sim.state.plots[id].unlocked = false
    sim.state.plots[id].paid = 0
  }

  sim.state.plots.home2.unlocked = false
  sim.state.plots.corn2.unlocked = true
  sim.state.plots.corn2.paid = PLOTS.corn2.cost
  sim.state.coins = 40
  sim.placePlayer(PADS.home2.x, PADS.home2.z)
  steps(sim, 1)
  check(sim.state.plots.home2.paid === 20 && !sim.state.plots.home2.unlocked, 'a north pad keeps partial payment')
  check(sim.state.plots.corn2.unlocked, 'unlocking one north plot leaves the others independent')

  const crew = new FarmSim()
  maxEverything(crew)
  crew.state.coins = 10000
  crew.doubleFarm()
  crew.state.upgrades.farmhands = 1
  syncHelpers(crew.state)
  const hand = crew.state.helpers[0]
  if (!hand) throw new Error('missing north hand')
  for (const crop of crew.state.crops) crop.growth = crop.plot === 'home2' || crop.plot === 'corn2' ? 1 : 0
  const northHay = crew.state.crops.find((crop) => crop.plot === 'home2')
  const northCorn = crew.state.crops.find((crop) => crop.plot === 'corn2')
  if (!northHay || !northCorn) throw new Error('missing north crops')
  hand.x = northHay.x
  hand.z = northHay.z
  hand.carry = []
  hand.cooldown = 0
  steps(crew, 1.4)
  check(northHay.growth === 1, 'a farmhand ignores a locked north hay field')
  check(hand.job.plot !== 'home2', 'a farmhand does not claim a locked north plot')

  crew.state.plots.home2.unlocked = true
  crew.state.plots.home2.paid = PLOTS.home2.cost
  hand.x = northHay.x
  hand.z = northHay.z
  hand.carry = []
  hand.cooldown = 0
  hand.job = { kind: 'idle', plot: null }
  steps(crew, 1.4)
  check(northHay.growth < 1, 'a farmhand harvests north hay once it is unlocked')

  crew.state.plots.coop2.unlocked = false
  const northHen = crew.state.animals.find((animal) => animal.plot === 'coop2')
  if (!northHen) throw new Error('missing north hen')
  northHen.feed = 0
  northHen.ready = false
  northHen.timer = 0
  hand.carry = ['hay']
  hand.x = FEEDERS.coop2.x
  hand.z = FEEDERS.coop2.z
  hand.cooldown = 0
  hand.job = { kind: 'idle', plot: null }
  for (const crop of crew.state.crops) crop.growth = 0
  steps(crew, 1.2)
  check(northHen.feed === 0, 'a farmhand does not feed a locked north coop')
  crew.state.plots.coop2.unlocked = true
  crew.state.plots.coop2.paid = PLOTS.coop2.cost
  hand.carry = ['hay']
  hand.x = FEEDERS.coop2.x
  hand.z = FEEDERS.coop2.z
  hand.cooldown = 0
  hand.job = { kind: 'idle', plot: null }
  steps(crew, 1.2)
  check(northHen.feed >= 1 || northHen.timer > 0 || northHen.ready, 'a farmhand feeds the north coop once it opens')

  northHen.ready = true
  crew.state.plots.coop2.unlocked = false
  hand.carry = []
  hand.x = northHen.x
  hand.z = northHen.z
  hand.cooldown = 0
  hand.job = { kind: 'idle', plot: null }
  steps(crew, 0.8)
  check(northHen.ready, 'a farmhand does not collect from a locked north coop')
}

function northSaveAndReset(cropsBefore: number): void {
  const sim = new FarmSim()
  maxEverything(sim)
  sim.state.coins = 10000
  sim.doubleFarm()
  sim.state.plots.corn2.paid = 120
  sim.state.plots.flowers2.unlocked = true
  sim.state.plots.flowers2.paid = PLOTS.flowers2.cost
  const saved = fromSave(toSave(sim.state))
  check(saved.plots.corn2.paid === 120 && !saved.plots.corn2.unlocked, 'partial north pad progress survives')
  check(saved.plots.flowers2.unlocked && saved.plots.flowers2.paid === PLOTS.flowers2.cost, 'an unlocked north plot survives')
  check(!saved.plots.home2.unlocked && saved.plots.home2.paid === 0, 'untouched north plots stay locked after load')

  const store = memory()
  writeState(sim.state, store)
  const loaded = loadState(store)
  check(loaded.plots.corn2.paid === 120 && loaded.plots.flowers2.unlocked, 'storage keeps individual north plot state')
  clearState(store)
  const fresh = loadState(store)
  check(!fresh.farmDoubled && fresh.crops.length === cropsBefore, 'reset farm returns to the original yard')
  check(!fresh.plots.corn.unlocked && fresh.plots.home.unlocked, 'reset farm restores the original south locks')
  check(EXPAND_PLOT_IDS.every((id) => !fresh.plots[id].unlocked), 'reset farm drops the north plots')
}

function winCondition(): void {
  const sim = new FarmSim()
  check(!sim.state.won && !canWin(sim.state), 'a fresh farm has not won')
  maxEverything(sim)
  sim.state.coins = 10000
  check(!canWin(sim.state), 'maxing the south farm is not a win')
  sim.doubleFarm()
  check(!sim.state.won && !canWin(sim.state), 'doubling the farm is not a win')
  maxEverything(sim)
  check(!canWin(sim.state), 'maxing upgrades on the doubled farm still needs the north plots')
  unlockNorth(sim)
  sim.tick(0.05, 0, 0)
  const opened = sim.drainEvents().filter((event) => event.type === 'act3')
  check(sim.state.act3Open, 'Act 3 opens once all 12 plots are unlocked')
  check(opened.length === 1, 'the Act 3 milestone fires once')
  check(!sim.state.won && !canWin(sim.state), 'opening Act 3 is not the Grand Harvest Festival win')
  sim.state.upgrades.advertise = 0
  check(!canWin(sim.state), 'opening every plot still needs maxed farm upgrades')
  sim.state.upgrades.advertise = 10
  check(!canWin(sim.state), 'maxed Act 2 progress still needs the bakery, dock, and Act 3 upgrades')
  maxAct3(sim)
  sim.state.coins = FESTIVAL_COST - 1
  check(!festivalBlock(sim.state).ok && !sim.buyFestival(), 'the festival still needs 25,000 coins')
  sim.state.coins = FESTIVAL_COST
  check(canWin(sim.state) && festivalBlock(sim.state).ok, 'the festival unlocks when Act 3 is fully maxed')
  check(sim.buyFestival(), 'buying the Grand Harvest Festival succeeds')
  const first = sim.drainEvents().filter((event) => event.type === 'win')
  check(sim.state.won, 'the win flag sets when the festival is purchased')
  check(first.length === 1, 'the win event fires once')
  sim.tick(0.05, 0, 0)
  check(sim.drainEvents().every((event) => event.type !== 'win'), 'the win event does not fire again')

  const saved = fromSave(toSave(sim.state))
  check(saved.won, 'won persists across reload')
  const resumed = new FarmSim(saved)
  check(resumed.state.won, 'a reloaded winner stays won')
  check(resumed.checkWin(), 'a reloaded winner stays marked won')
  resumed.tick(0.05, 0, 0)
  check(resumed.drainEvents().every((event) => event.type !== 'win'), 'a reloaded winner does not emit win again')

  const store = memory()
  writeState(sim.state, store)
  clearState(store)
  const reset = loadState(store)
  check(!reset.won && !reset.farmDoubled && !reset.act3Open, 'reset farm clears the win')
}

function maxAct3(sim: FarmSim): void {
  sim.state.bakery.unlocked = true
  sim.state.bakery.paid = BAKERY_COST
  for (const id of RECIPE_IDS) sim.state.bakery.recipes[id] = true
  for (const id of BAKERY_UPGRADE_IDS) sim.state.bakery.upgrades[id] = bakeryMaxLevel(id)
  sim.state.dock.unlocked = true
  sim.state.dock.paid = DOCK_COST
  for (const id of TRUCK_UPGRADE_IDS) sim.state.dock.upgrades[id] = truckMaxLevel(id)
}

function act3ReadyFarm(): FarmSim {
  const sim = new FarmSim()
  maxEverything(sim)
  sim.state.coins = 10000
  sim.doubleFarm()
  maxEverything(sim)
  unlockNorth(sim)
  sim.tick(0.05, 0, 0)
  sim.drainEvents()
  sim.state.coins = 80_000
  return sim
}

function bakeryEconomyAndUnlocks(): void {
  check(BAKERY_COST === 2500 && DOCK_COST === 3000 && FESTIVAL_COST === 25000, 'Act 3 unlock prices')
  check(RECIPES.cornbread.ingredients.corn === 2 && RECIPES.cornbread.ingredients.egg === 1, 'cornbread recipe')
  check(RECIPES.berryTart.ingredients.berry === 2 && RECIPES.sweetCustard.ingredients.milk === 1, 'tart and custard recipes')
  check(RECIPES.countryPie.ingredients.berry === 2 && RECIPES.harvestFeast.ingredients.flower === 1, 'pie and feast recipes')
  for (const id of RECIPE_IDS) {
    const raw = recipeRawValue(id)
    check(RECIPES[id].sell >= raw * 2.5 && RECIPES[id].sell <= raw * 3, `${id} sells for about 2.5-3x raw value`)
  }
  check(OVEN_SECONDS[0] === 8 && BATCH_SIZES.join(',') === '1,2,3', 'oven and batch curves')
  check(DISPLAY_CAPS[0] === 10 && DISPLAY_CAPS[DISPLAY_CAPS.length - 1] === 40, 'display case caps')
  check(TRUCK_COOLDOWNS[0] > TRUCK_COOLDOWNS[TRUCK_COOLDOWNS.length - 1], 'arrival speed shortens cooldown')
  check(EXPRESS_MULTS[0] === 1.25, 'base express bonus')

  const locked = new FarmSim()
  locked.state.coins = 20_000
  check(!locked.buyBakery() && !locked.state.bakery.unlocked, 'bakery stays locked before Act 3')
  check(!locked.buyDock() && !locked.state.dock.unlocked, 'dock stays locked before Act 3')

  const sim = act3ReadyFarm()
  check(act3Ready(sim.state) && sim.state.act3Open, 'Act 3 is ready on a finished doubled farm')
  check(sim.buyBakery() && sim.state.bakery.unlocked && sim.state.bakery.recipes.cornbread, 'buying the bakery unlocks cornbread')
  check(!sim.state.bakery.recipes.berryTart, 'later recipes stay locked')
  check(sim.buyRecipe('berryTart') && sim.state.bakery.recipes.berryTart, 'berry tart unlocks from the shop')
  check(sim.buyDock() && sim.state.dock.unlocked, 'the loading dock unlocks from the shop')

  const pad = act3ReadyFarm()
  pad.placePlayer(BAKERY_PAD.x, BAKERY_PAD.z)
  pad.state.player.movedOnce = true
  steps(pad, BAKERY_COST / TUNE.payPerSecond + 0.3)
  check(pad.state.bakery.unlocked, 'the bakery pad opens the bakery')
  pad.placePlayer(DOCK_PAD.x, DOCK_PAD.z)
  steps(pad, DOCK_COST / TUNE.payPerSecond + 0.3)
  check(pad.state.dock.unlocked, 'the dock pad opens the loading dock')
}

function padEdgeToward(pad: { x: number; z: number }, body: { x: number; z: number }): { x: number; z: number } {
  const dx = body.x - pad.x
  const dz = body.z - pad.z
  const dist = Math.hypot(dx, dz) || 1
  const reach = TUNE.padRadius - 0.02
  return { x: pad.x + (dx / dist) * reach, z: pad.z + (dz / dist) * reach }
}

function clearOfObstacles(sim: FarmSim, x: number, z: number, radius: number): boolean {
  const obstacles = obstaclesFor({
    coop: sim.state.plots.coop.unlocked,
    coop2: sim.state.plots.coop2.unlocked,
    bakery: sim.state.bakery.unlocked,
    dock: sim.state.dock.unlocked,
  })
  return obstacles.every((obstacle) => Math.hypot(x - obstacle.x, z - obstacle.z) + 1e-6 >= obstacle.r + radius)
}

function canWalkAway(sim: FarmSim, everyDirection: boolean): boolean {
  const startX = sim.state.player.x
  const startZ = sim.state.player.z
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const
  let movedDirs = 0
  for (const [ix, iz] of dirs) {
    sim.placePlayer(startX, startZ)
    steps(sim, 0.45, ix, iz, 1 / 60)
    const traveled = Math.hypot(sim.state.player.x - startX, sim.state.player.z - startZ)
    if (!clearOfObstacles(sim, sim.state.player.x, sim.state.player.z, TUNE.playerRadius)) return false
    if (traveled >= 0.2) movedDirs += 1
    else if (everyDirection) return false
  }
  sim.placePlayer(startX, startZ)
  return everyDirection ? movedDirs === dirs.length : movedDirs > 0
}

function buildingUnlockDoesNotTrap(): void {
  const bakery = act3ReadyFarm()
  const bakeryEdge = padEdgeToward(BAKERY_PAD, BAKERY_BODY)
  bakery.placePlayer(bakeryEdge.x, bakeryEdge.z)
  bakery.state.player.movedOnce = true
  bakery.state.coins = BAKERY_COST
  steps(bakery, BAKERY_COST / TUNE.payPerSecond + 0.3)
  check(bakery.state.bakery.unlocked, 'standing on the bakery pad still buys the bakery')
  check(clearOfObstacles(bakery, bakery.state.player.x, bakery.state.player.z, TUNE.playerRadius), 'buying the bakery leaves the farmer clear of every obstacle')
  check(canWalkAway(bakery, true), 'the farmer can walk away after buying the bakery from the building-facing pad edge')

  const dock = act3ReadyFarm()
  const dockEdge = padEdgeToward(DOCK_PAD, DOCK_BODY)
  dock.placePlayer(dockEdge.x, dockEdge.z)
  dock.state.player.movedOnce = true
  dock.state.coins = DOCK_COST
  steps(dock, DOCK_COST / TUNE.payPerSecond + 0.3)
  check(dock.state.dock.unlocked, 'standing on the dock pad still buys the loading dock')
  check(clearOfObstacles(dock, dock.state.player.x, dock.state.player.z, TUNE.playerRadius), 'buying the dock leaves the farmer clear of every obstacle')
  check(canWalkAway(dock, true), 'the farmer can walk away after buying the dock from the building-facing pad edge')
}

function stuckSaveFreesOnLoad(): void {
  const sim = act3ReadyFarm()
  check(sim.buyBakery() && sim.buyDock(), 'stuck-save setup opens the bakery and dock')
  sim.state.coins = 4321
  sim.state.bakery.display.cornbread = 4
  sim.state.stats.harvested = 77
  sim.state.player.x = BAKERY_BODY.x - 0.2
  sim.state.player.z = BAKERY_BODY.z + 0.15
  sim.state.player.movedOnce = true
  const store = memory()
  writeState(sim.state, store)
  const loaded = loadState(store)
  check(loaded.bakery.unlocked && loaded.dock.unlocked, 'the stuck save keeps the bakery and dock open')
  check(loaded.coins === 4321 && loaded.bakery.display.cornbread === 4 && loaded.stats.harvested === 77, 'the stuck save keeps coins, display stock, and harvest progress')
  check(clearOfObstacles(new FarmSim(loaded), loaded.player.x, loaded.player.z, TUNE.playerRadius), 'loading a save trapped in the bakery pushes the farmer clear')
  const play = new FarmSim(loaded)
  check(canWalkAway(play, false), 'a farmer freed from a stuck bakery save can walk away')
}

function insideYard(x: number, z: number, bounds: { minX: number; maxX: number; minZ: number; maxZ: number }): boolean {
  return x >= bounds.minX - 1e-6 && x <= bounds.maxX + 1e-6 && z >= bounds.minZ - 1e-6 && z <= bounds.maxZ + 1e-6
}

function walkBackToYardCenter(sim: FarmSim): boolean {
  const obstacles = obstaclesFor({
    coop: sim.state.plots.coop.unlocked,
    coop2: sim.state.plots.coop2.unlocked,
    bakery: sim.state.bakery.unlocked,
    dock: sim.state.dock.unlocked,
  })
  const bounds = farmBounds(sim.state)
  const radius = TUNE.playerRadius
  const goalX = PLAYER_SPAWN.x
  const goalZ = 0.45
  const startX = sim.state.player.x
  const startZ = sim.state.player.z
  if (Math.hypot(startX - goalX, startZ - goalZ) <= 0.7) return true
  const step = 0.16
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
  const keyOf = (x: number, z: number) => `${Math.round(x / 0.12)},${Math.round(z / 0.12)}`
  const queue: { x: number; z: number }[] = [{ x: startX, z: startZ }]
  const seen = new Set<string>([keyOf(startX, startZ)])
  for (let i = 0; i < queue.length && i < 40000; i++) {
    const cur = queue[i]
    if (Math.hypot(cur.x - goalX, cur.z - goalZ) <= 0.7) {
      sim.placePlayer(cur.x, cur.z)
      return true
    }
    for (const [dx, dz] of dirs) {
      const mag = Math.hypot(dx, dz) || 1
      const next = slide(cur.x, cur.z, (dx / mag) * step, (dz / mag) * step, radius, obstacles, bounds)
      if (Math.hypot(next.x - cur.x, next.z - cur.z) < 0.01) continue
      const key = keyOf(next.x, next.z)
      if (seen.has(key)) continue
      seen.add(key)
      queue.push(next)
    }
  }
  return false
}

function assertFreedFarmer(sim: FarmSim, label: string): void {
  const bounds = farmBounds(sim.state)
  check(insideYard(sim.state.player.x, sim.state.player.z, bounds), `${label} stays inside the yard`)
  check(clearOfObstacles(sim, sim.state.player.x, sim.state.player.z, TUNE.playerRadius), `${label} ends clear of every obstacle`)
  check(walkBackToYardCenter(sim), `${label} can walk back to the stand / yard center`)
}

function dockCornerSweep(): void {
  const samples: { x: number; z: number }[] = [
    { x: -5.12, z: -3.32 },
    { x: -5.2, z: -3.5 },
    { x: -5.0, z: -4.0 },
  ]
  for (let ix = 0; ix <= 20; ix++) {
    for (let iz = 0; iz <= 20; iz++) {
      samples.push({
        x: -5.45 + ix * 0.07,
        z: -4.05 + iz * 0.07,
      })
    }
  }
  let saveTrapped = 0
  let shopTrapped = 0
  for (const spot of samples) {
    const saved = act3ReadyFarm()
    check(saved.buyBakery() && saved.buyDock(), 'dock-corner save setup opens the bakery and dock')
    saved.state.player.x = spot.x
    saved.state.player.z = spot.z
    saved.state.player.movedOnce = true
    const store = memory()
    writeState(saved.state, store)
    const loaded = loadState(store)
    const play = new FarmSim(loaded)
    const saveLabel = `save at (${spot.x.toFixed(2)}, ${spot.z.toFixed(2)})`
    const bounds = farmBounds(play.state)
    const clear = insideYard(play.state.player.x, play.state.player.z, bounds) && clearOfObstacles(play, play.state.player.x, play.state.player.z, TUNE.playerRadius)
    const walked = clear && walkBackToYardCenter(play)
    if (!clear || !walked) saveTrapped += 1
    check(clear, `${saveLabel} loads clear of obstacles and inside the yard`)
    check(walked, `${saveLabel} can walk back to the stand / yard center`)

    const shop = act3ReadyFarm()
    check(shop.buyBakery(), 'dock-corner shop setup opens the bakery')
    shop.placePlayer(spot.x, spot.z)
    shop.state.player.movedOnce = true
    shop.state.coins = DOCK_COST
    check(shop.buyDock() && shop.state.dock.unlocked, `${saveLabel} can still buy the loading dock from the shop`)
    const shopClear =
      insideYard(shop.state.player.x, shop.state.player.z, farmBounds(shop.state)) &&
      clearOfObstacles(shop, shop.state.player.x, shop.state.player.z, TUNE.playerRadius)
    const shopWalked = shopClear && walkBackToYardCenter(shop)
    if (!shopClear || !shopWalked) shopTrapped += 1
    check(shopClear, `buying the dock from (${spot.x.toFixed(2)}, ${spot.z.toFixed(2)}) leaves the farmer clear`)
    check(shopWalked, `buying the dock from (${spot.x.toFixed(2)}, ${spot.z.toFixed(2)}) still lets the farmer walk out`)
  }
  check(saveTrapped === 0, `no dock-west save stays trapped (${saveTrapped} of ${samples.length})`)
  check(shopTrapped === 0, `no dock-west shop unlock stays trapped (${shopTrapped} of ${samples.length})`)
}

function obstacleWallPinSweep(): void {
  const configs: { name: string; coop: boolean; coop2: boolean; bakery: boolean; dock: boolean; doubled: boolean }[] = [
    { name: 'starter', coop: false, coop2: false, bakery: false, dock: false, doubled: false },
    { name: 'coop', coop: true, coop2: false, bakery: false, dock: false, doubled: false },
    { name: 'act3', coop: true, coop2: true, bakery: true, dock: true, doubled: true },
  ]
  for (const config of configs) {
    const obstacles = obstaclesFor({
      coop: config.coop,
      coop2: config.coop2,
      bakery: config.bakery,
      dock: config.dock,
    })
    const bounds = config.doubled ? BOUNDS_DOUBLED : BOUNDS
    const named: { name: string; x: number; z: number; r: number }[] = [
      { name: 'stand', ...STAND_BODY },
      { name: 'board', x: BOARD.x, z: BOARD.z, r: BOARD.r },
      { name: 'scarecrow', ...SCARECROW },
    ]
    if (config.coop) named.push({ name: 'coop', ...COOP_BODY })
    if (config.coop2) named.push({ name: 'north coop', ...COOP_BODY_NORTH })
    if (config.bakery) named.push({ name: 'bakery', ...BAKERY_BODY })
    if (config.dock) named.push({ name: 'dock', ...DOCK_BODY })
    const walker = config.doubled ? act3ReadyFarm() : new FarmSim()
    if (config.coop) walker.state.plots.coop.unlocked = true
    if (config.coop2) walker.state.plots.coop2.unlocked = true
    if (config.bakery) walker.state.bakery.unlocked = true
    if (config.dock) walker.state.dock.unlocked = true
    for (const obstacle of named) {
      const probes = [
        { x: obstacle.x, z: obstacle.z },
        { x: bounds.minX, z: obstacle.z },
        { x: bounds.maxX, z: obstacle.z },
        { x: obstacle.x, z: bounds.minZ },
        { x: obstacle.x, z: bounds.maxZ },
        { x: bounds.minX, z: bounds.minZ },
        { x: bounds.minX, z: bounds.maxZ },
        { x: bounds.maxX, z: bounds.minZ },
        { x: bounds.maxX, z: bounds.maxZ },
        { x: obstacle.x - obstacle.r - 0.05, z: obstacle.z },
        { x: obstacle.x + obstacle.r + 0.05, z: obstacle.z },
        { x: obstacle.x, z: obstacle.z - obstacle.r - 0.05 },
        { x: obstacle.x, z: obstacle.z + obstacle.r + 0.05 },
      ]
      for (const probe of probes) {
        const pushed = pushOutOfObstacles(probe.x, probe.z, TUNE.playerRadius, obstacles, bounds)
        const label = `${config.name} ${obstacle.name} push from (${probe.x.toFixed(2)}, ${probe.z.toFixed(2)})`
        check(insideYard(pushed.x, pushed.z, bounds), `${label} stays inside the yard`)
        check(
          obstacles.every((entry) => Math.hypot(pushed.x - entry.x, pushed.z - entry.z) + 1e-6 >= entry.r + TUNE.playerRadius),
          `${label} ends clear of every obstacle`,
        )
        walker.placePlayer(pushed.x, pushed.z)
        check(walkBackToYardCenter(walker), `${label} can walk back to the stand / yard center`)
      }
    }
  }
}

function slideEscapesOverlap(): void {
  const obstacles = obstaclesFor({ coop: true, bakery: true, dock: true })
  const bounds = BOUNDS_DOUBLED
  const trapped = { x: BAKERY_BODY.x, z: BAKERY_BODY.z }
  check(Math.hypot(trapped.x - BAKERY_BODY.x, trapped.z - BAKERY_BODY.z) < BAKERY_BODY.r + TUNE.playerRadius, 'the slide escape test starts inside the bakery')
  const pushed = pushOutOfObstacles(trapped.x, trapped.z, TUNE.playerRadius, obstacles, bounds)
  check(Math.hypot(pushed.x - BAKERY_BODY.x, pushed.z - BAKERY_BODY.z) + 1e-6 >= BAKERY_BODY.r + TUNE.playerRadius, 'pushOutOfObstacles clears an exact-center bakery overlap')
  const moved = slide(trapped.x, trapped.z, 0.12, 0, TUNE.playerRadius, obstacles, bounds)
  check(Math.hypot(moved.x - trapped.x, moved.z - trapped.z) > 0.05, 'slide moves a farmer who starts inside the bakery')
  check(obstacles.every((obstacle) => Math.hypot(moved.x - obstacle.x, moved.z - obstacle.z) + 1e-6 >= obstacle.r + TUNE.playerRadius), 'slide leaves the farmer clear of obstacles after starting inside one')
}

function layoutClearance(): void {
  const pads: { name: string; x: number; z: number }[] = [
    { name: 'bakery', ...BAKERY_PAD },
    { name: 'dock', ...DOCK_PAD },
    ...Object.entries(PADS).map(([name, pad]) => ({ name, ...pad })),
  ]
  const obstacles = [
    { name: 'stand', ...STAND_BODY },
    { name: 'board', x: BOARD.x, z: BOARD.z, r: BOARD.r },
    { name: 'scarecrow', ...SCARECROW },
    { name: 'coop', ...COOP_BODY },
    { name: 'north coop', ...COOP_BODY_NORTH },
    { name: 'bakery', ...BAKERY_BODY },
    { name: 'dock', ...DOCK_BODY },
  ]
  for (const pad of pads) {
    for (const obstacle of obstacles) {
      const dist = Math.hypot(pad.x - obstacle.x, pad.z - obstacle.z)
      const need = obstacle.r + TUNE.playerRadius + TUNE.padRadius
      check(dist + 1e-6 >= need, `${pad.name} pad stays clear of the ${obstacle.name} (${dist.toFixed(3)} >= ${need.toFixed(3)})`)
    }
    check(pad.x >= BOUNDS.minX && pad.x <= BOUNDS.maxX, `${pad.name} pad stays inside the east-west yard`)
    const north = pad.name.endsWith('2')
    const maxZ = north ? BOUNDS_DOUBLED.maxZ : BOUNDS.maxZ
    check(pad.z >= BOUNDS.minZ && pad.z <= maxZ, `${pad.name} pad stays inside the north-south yard`)
  }
  for (let i = 0; i < pads.length; i++) {
    for (let j = i + 1; j < pads.length; j++) {
      const dist = Math.hypot(pads[i].x - pads[j].x, pads[i].z - pads[j].z)
      check(dist + 1e-6 >= TUNE.padRadius * 2, `${pads[i].name} pad does not overlap the ${pads[j].name} pad`)
    }
  }
  check(Math.hypot(BAKERY_POINT.x - BAKERY_BODY.x, BAKERY_POINT.z - BAKERY_BODY.z) >= BAKERY_BODY.r + TUNE.playerRadius, 'the bakery walk-up point sits outside the bakery body')
  check(Math.hypot(DOCK_POINT.x - DOCK_BODY.x, DOCK_POINT.z - DOCK_BODY.z) >= DOCK_BODY.r + TUNE.playerRadius, 'the dock walk-up point sits outside the dock body')
  check(Math.hypot(BAKERY_BODY.x - STAND_BODY.x, BAKERY_BODY.z - STAND_BODY.z) >= 4.2, 'the bakery sits farther from the stand')
  check(Math.hypot(DOCK_BODY.x - STAND_BODY.x, DOCK_BODY.z - STAND_BODY.z) >= 3.9, 'the dock keeps a clear aisle from the stand')
  const walkAround = TUNE.playerRadius * 2 + 0.16
  const westGap = DOCK_BODY.x - BOUNDS.minX - DOCK_BODY.r
  const southGap = DOCK_BODY.z - BOUNDS.minZ - DOCK_BODY.r
  check(westGap + 1e-6 >= walkAround, `the dock leaves a west walk-around (${westGap.toFixed(3)} >= ${walkAround.toFixed(3)})`)
  check(southGap + 1e-6 >= walkAround, `the dock leaves a south walk-around (${southGap.toFixed(3)} >= ${walkAround.toFixed(3)})`)
}

function bakeryBakingAndSales(): void {
  const sim = act3ReadyFarm()
  check(sim.buyBakery(), 'bake test buys the bakery')
  sim.state.stand.corn = 4
  sim.state.stand.egg = 2
  sim.placePlayer(BAKERY_POINT.x, BAKERY_POINT.z)
  sim.tick(0.05, 0, 0)
  check(sim.state.bakery.oven.recipe === 'cornbread', 'standing at the bakery starts cornbread')
  check(sim.state.stand.corn === 2 && sim.state.stand.egg === 1, 'baking deducts the recipe ingredients')
  sim.placePlayer(0, 6)
  const wait = ovenSeconds(sim.state.bakery.upgrades) + 0.1
  steps(sim, wait)
  check(sim.state.bakery.display.cornbread === batchSize(sim.state.bakery.upgrades), 'a finished bake stocks the display case')

  sim.state.coins = 20_000
  check(sim.buyBakeryUpgrade('ovenSpeed'), 'oven speed buys')
  check(ovenSeconds(sim.state.bakery.upgrades) < OVEN_SECONDS[0], 'oven speed shortens bake time')
  check(sim.buyBakeryUpgrade('batchSize'), 'batch size buys')
  check(batchSize(sim.state.bakery.upgrades) === 2, 'batch size rises to 2')
  check(sim.buyBakeryUpgrade('displayCase'), 'display case buys')
  check(displayCap(sim.state.bakery.upgrades) === DISPLAY_CAPS[1], 'display case capacity grows')

  sim.state.bakery.display.cornbread = displayCap(sim.state.bakery.upgrades)
  sim.state.stand.corn = 4
  sim.state.stand.egg = 2
  sim.placePlayer(BAKERY_POINT.x, BAKERY_POINT.z)
  sim.tick(0.05, 0, 0)
  check(sim.state.bakery.oven.recipe === null, 'a full display case refuses another bake')

  const sale = act3ReadyFarm()
  check(sale.buyBakery(), 'sale test buys the bakery')
  sale.state.bakery.display.cornbread = 2
  sale.state.stand = standOf({ hay: 4 })
  sale.state.customers = [{ id: 1, x: 0, z: -4.9, yaw: 0, phase: 'buy', wait: 0.01, moving: false, lane: 1 }]
  sale.state.customerTimer = 30
  sale.placePlayer(0, 6)
  const before = sale.state.bakery.display.cornbread
  sale.tick(0.05, 0, 0)
  check(sale.state.bakery.display.cornbread === before - 1, 'a walk-up customer buys a baked good from the case')
  check(sale.state.stats.sold >= 5, 'the customer still buys the raw basket too')

  const bank = act3ReadyFarm()
  check(bank.buyBakery() && bank.state.upgrades.autoBank > 0, 'baked auto-bank setup')
  bank.state.bakery.display.cornbread = 1
  bank.state.stand = standOf({})
  bank.state.customers = [{ id: 2, x: 0, z: -4.9, yaw: 0, phase: 'buy', wait: 0.01, moving: false, lane: 1 }]
  bank.state.customerTimer = 30
  bank.placePlayer(0, 6)
  const purse = bank.state.coins
  bank.tick(0.05, 0, 0)
  check(bank.state.coins === purse + RECIPES.cornbread.sell, 'auto-bank credits a baked-good sale')
}

function bakersWorkAndStayClear(): void {
  const sim = act3ReadyFarm()
  check(sim.buyBakery(), 'baker test buys the bakery')
  sim.state.coins = 20_000
  check(sim.buyBakeryUpgrade('bakers'), 'the first baker hires')
  check(sim.state.bakers.length === 1, 'one baker appears')
  sim.state.stand.corn = 6
  sim.state.stand.egg = 3
  sim.state.customerTimer = 30
  sim.state.customers = []
  const baker = sim.state.bakers[0]
  if (!baker) throw new Error('missing baker')
  baker.x = STAND_POINT.x
  baker.z = STAND_POINT.z
  let baked = false
  let stocked = false
  const step = 1 / 60
  for (let i = 0; i < 20 * 60; i++) {
    sim.tick(step, 0, 0)
    if (sim.state.bakery.oven.recipe || sim.state.bakery.display.cornbread > 0) baked = true
    if (sim.state.bakery.display.cornbread > 0) stocked = true
    if (stocked) break
  }
  check(baked, 'the baker pulls ingredients and runs the oven')
  check(stocked, 'the baker stocks the display case')

  const crew = act3ReadyFarm()
  check(crew.buyBakery(), 'baker collision buys the bakery')
  crew.state.coins = 40_000
  crew.buyBakeryUpgrade('bakers')
  crew.buyBakeryUpgrade('bakers')
  crew.buyBakeryUpgrade('bakers')
  check(crew.state.bakers.length === 3, 'three bakers hire')
  crew.state.stand.corn = 40
  crew.state.stand.egg = 20
  crew.state.stand.berry = 20
  crew.state.stand.milk = 10
  crew.state.bakery.recipes.berryTart = true
  const last = crew.state.bakers.map((entry) => ({ x: entry.x, z: entry.z }))
  const still = crew.state.bakers.map(() => 0)
  let worst = 0
  let overlap = ''
  for (let i = 0; i < 90 * 60; i++) {
    const t = i / 60
    crew.placePlayer(Math.sin(t * 0.4) * 2.4, -0.4 + Math.cos(t * 0.3) * 1.6)
    if (crew.state.stand.corn < 4) crew.state.stand.corn = 12
    if (crew.state.stand.egg < 2) crew.state.stand.egg = 8
    crew.tick(1 / 60, 0, 0)
    crew.state.bakers.forEach((entry, index) => {
      const moved = Math.hypot(entry.x - last[index].x, entry.z - last[index].z)
      last[index] = { x: entry.x, z: entry.z }
      const traveling = entry.job.kind !== 'idle' && entry.moving
      if (moved < 0.003 && traveling) still[index] += 1 / 60
      else still[index] = 0
      worst = Math.max(worst, still[index])
      const bakeryD = Math.hypot(entry.x - BAKERY_BODY.x, entry.z - BAKERY_BODY.z)
      if (bakeryD < BAKERY_BODY.r + TUNE.playerRadius * 0.9 - 0.02) overlap = `baker ${entry.id} overlaps the bakery`
      const standD = Math.hypot(entry.x - STAND_BODY.x, entry.z - STAND_BODY.z)
      if (standD < STAND_BODY.r + TUNE.playerRadius * 0.9 - 0.02) overlap = `baker ${entry.id} overlaps the stand`
    })
  }
  check(overlap === '', overlap || 'bakers stay clear of the bakery and stand')
  check(worst <= 5, `bakers keep moving over a 90s 60fps run (${worst.toFixed(2)}s)`)
}

function deliveryTruckLifecycle(): void {
  const sim = act3ReadyFarm()
  check(sim.buyBakery() && sim.buyDock(), 'truck test opens bakery and dock')
  sim.state.bakery.recipes.berryTart = true
  sim.state.truck.cooldown = 0
  sim.state.stand.hay = 40
  sim.state.stand.corn = 20
  sim.state.stand.flower = 12
  sim.state.stand.berry = 16
  sim.state.stand.egg = 12
  sim.state.stand.milk = 10
  sim.state.bakery.display.cornbread = 8
  sim.state.bakery.display.berryTart = 4
  sim.tick(0.05, 0, 0)
  check(sim.state.truck.phase === 'arriving' || sim.state.truck.phase === 'parked', 'the truck arrives after the dock opens')
  for (let i = 0; i < 8 * 60 && sim.state.truck.phase !== 'parked'; i++) sim.tick(1 / 60, 0, 0)
  check(sim.state.truck.phase === 'parked', 'the truck parks at the loading dock')
  check(sim.state.truck.order.length > 0, 'a parked truck presents an order')
  check(
    sim.state.truck.order.every((line) => line.kind !== 'baked' || sim.state.bakery.recipes[line.id as 'cornbread']),
    'orders never request locked recipes',
  )
  check(!sim.state.truck.order.some((line) => line.kind === 'baked' && line.id === 'harvestFeast'), 'locked feast is never ordered')

  sim.placePlayer(DOCK_POINT.x, DOCK_POINT.z)
  const purse = sim.state.coins
  let finished = false
  for (let i = 0; i < 20 * 60; i++) {
    sim.tick(1 / 60, 0, 0)
    if (sim.state.truck.phase === 'leaving' || sim.state.truck.phase === 'away') {
      finished = true
      break
    }
  }
  check(finished, 'standing at the dock loads and finishes the order')
  check(sim.state.coins > purse || coinValueSum(sim.state) > 0, 'a completed truck pays a bulk payout')

  const express = act3ReadyFarm()
  check(express.buyBakery() && express.buyDock() && express.state.upgrades.autoBank > 0, 'express test setup')
  express.state.truck.phase = 'parked'
  express.state.truck.timer = 40
  express.state.truck.expressLeft = 20
  express.state.truck.order = [{ kind: 'raw', id: 'hay', need: 2, got: 0 }]
  express.state.truck.loadedValue = 0
  express.state.stand.hay = 4
  express.placePlayer(DOCK_POINT.x, DOCK_POINT.z)
  const bank = express.state.coins
  for (let i = 0; i < 4 * 60 && express.state.truck.phase === 'parked'; i++) express.tick(1 / 60, 0, 0)
  check(express.state.truck.phase !== 'parked', 'an express fill sends the truck away')
  check(express.state.coins > bank, 'express completion credits the purse when auto-bank is on')

  const timeout = act3ReadyFarm()
  check(timeout.buyDock(), 'timeout test opens the dock')
  timeout.state.truck.phase = 'parked'
  timeout.state.truck.timer = 0.05
  timeout.state.truck.expressLeft = 0
  timeout.state.truck.order = [{ kind: 'raw', id: 'hay', need: 6, got: 2 }]
  timeout.state.truck.loadedValue = 6
  timeout.tick(0.1, 0, 0)
  check(timeout.state.truck.phase === 'leaving', 'an expired order sends the truck away')

  const upgraded = act3ReadyFarm()
  check(upgraded.buyDock(), 'upgrade test opens the dock')
  upgraded.state.coins = 40_000
  const cool = upgraded.state.dock.upgrades.arrivalSpeed
  check(upgraded.buyTruckUpgrade('arrivalSpeed'), 'arrival speed buys')
  check(upgraded.state.dock.upgrades.arrivalSpeed === cool + 1, 'arrival speed level rises')
  check(upgraded.buyTruckUpgrade('truckSize') && upgraded.buyTruckUpgrade('expressBonus'), 'truck size and express bonus buy')
}

function act3SaveMigration(): void {
  const fresh = fromSave(toSave(new FarmSim().state))
  check(!fresh.act3Open && !fresh.bakery.unlocked && !fresh.dock.unlocked, 'a fresh save keeps Act 3 locked')
  check(fresh.bakery.upgrades.bakers === 0 && fresh.dock.upgrades.truckSize === 0, 'new Act 3 upgrades default to 0')

  const legacy = toSave(new FarmSim().state) as Record<string, unknown>
  delete legacy.act3Open
  delete legacy.act3Announced
  delete legacy.bakery
  delete legacy.dock
  delete legacy.truck
  delete legacy.bakers
  const migrated = fromSave(legacy)
  check(!migrated.act3Open && !migrated.bakery.unlocked && migrated.bakery.display.cornbread === 0, 'old saves default Act 3 fields')

  const oldWin = act3ReadyFarm()
  const oldSave = toSave(oldWin.state) as Record<string, unknown>
  oldSave.won = true
  delete oldSave.act3Open
  delete oldSave.act3Announced
  delete oldSave.bakery
  delete oldSave.dock
  delete oldSave.truck
  delete oldSave.bakers
  const restored = fromSave(oldSave)
  check(!restored.won, 'an old Act 2 win does not skip the Grand Harvest Festival')
  check(restored.act3Open && restored.farmDoubled, 'an old 12-plot save opens Act 3')
  const playable = new FarmSim(restored)
  playable.state.coins = 20_000
  check(playable.buyBakery() && playable.buyDock(), 'a migrated Act 2 winner can play Act 3')

  const round = act3ReadyFarm()
  check(round.buyBakery() && round.buyRecipe('berryTart') && round.buyDock(), 'round-trip Act 3 purchases')
  round.state.bakery.display.cornbread = 3
  round.state.bakery.upgrades.ovenSpeed = 2
  round.state.dock.upgrades.truckSize = 1
  const again = fromSave(toSave(round.state))
  check(again.bakery.unlocked && again.bakery.recipes.berryTart && again.dock.unlocked, 'Act 3 unlocks round-trip')
  check(again.bakery.display.cornbread === 3 && again.bakery.upgrades.ovenSpeed === 2, 'display stock and oven speed persist')
  check(again.dock.upgrades.truckSize === 1, 'truck upgrades persist')
}

function truckPrioritizedBaking(): void {
  const sim = act3ReadyFarm()
  check(sim.buyBakery() && sim.buyDock(), 'priority bake opens bakery and dock')
  for (const id of RECIPE_IDS) sim.state.bakery.recipes[id] = true
  sim.state.stand = standOf({ hay: 20, corn: 20, flower: 12, berry: 16, egg: 12, milk: 10 })
  sim.state.bakery.display = { cornbread: 0, berryTart: 0, sweetCustard: 0, countryPie: 0, harvestFeast: 0 }
  sim.state.truck.phase = 'parked'
  sim.state.truck.timer = 40
  sim.state.truck.expressLeft = 20
  sim.state.truck.order = [
    { kind: 'baked', id: 'cornbread', need: 2, got: 0 },
    { kind: 'baked', id: 'countryPie', need: 2, got: 0 },
  ]
  sim.state.customerTimer = 30
  sim.state.customers = []
  const need = truckBakeNeed(sim.state)
  check((need.cornbread ?? 0) === 2 && (need.countryPie ?? 0) === 2, 'truck need counts unloaded baked lines')
  sim.placePlayer(BAKERY_POINT.x, BAKERY_POINT.z)
  sim.tick(0.05, 0, 0)
  check(sim.state.bakery.oven.recipe === 'countryPie' || sim.state.bakery.oven.recipe === 'cornbread', 'the bakery bakes a truck-needed recipe instead of only Harvest Feast')
  check(sim.state.bakery.oven.recipe !== 'harvestFeast', 'Harvest Feast waits while the truck still needs lower-tier goods')

  sim.state.bakery.oven = { recipe: null, remaining: 0, duration: 0, ready: 0 }
  sim.state.bakery.display.cornbread = 2
  sim.state.bakery.display.countryPie = 0
  const afterCase = truckBakeNeed(sim.state)
  check((afterCase.cornbread ?? 0) === 0 && (afterCase.countryPie ?? 0) === 2, 'display stock covers a truck line before the next bake')
  sim.placePlayer(BAKERY_POINT.x, BAKERY_POINT.z)
  sim.tick(0.05, 0, 0)
  check(sim.state.bakery.oven.recipe === 'countryPie', 'the next bake fills the remaining truck recipe')

  sim.state.bakery.oven = { recipe: 'countryPie', remaining: 4, duration: 8, ready: 0 }
  sim.state.bakery.display.countryPie = 1
  const afterOven = truckBakeNeed(sim.state)
  check((afterOven.countryPie ?? 0) === 0, 'an in-progress bake counts toward the truck order')

  sim.state.bakery.oven = { recipe: null, remaining: 0, duration: 0, ready: 0 }
  sim.state.bakery.display.cornbread = 0
  sim.state.bakery.display.countryPie = 0
  sim.state.truck.order = [{ kind: 'baked', id: 'cornbread', need: 2, got: 0 }]
  sim.state.stand = standOf({ hay: 20, corn: 20, flower: 12, berry: 16, egg: 12, milk: 10 })
  let bakedCornbread = false
  let loaded = false
  sim.state.truck.phase = 'parked'
  sim.state.truck.timer = 40
  sim.state.truck.expressLeft = 20
  for (let i = 0; i < 25 * 60; i++) {
    sim.state.customerTimer = 30
    sim.state.customers = []
    const line = sim.state.truck.order[0]
    const stillNeed = line ? Math.max(0, line.need - line.got) : 0
    if (sim.state.bakery.display.cornbread < stillNeed) sim.placePlayer(BAKERY_POINT.x, BAKERY_POINT.z)
    else sim.placePlayer(DOCK_POINT.x, DOCK_POINT.z)
    if (sim.state.stand.corn < 4) sim.state.stand.corn = 12
    if (sim.state.stand.egg < 2) sim.state.stand.egg = 8
    sim.tick(1 / 60, 0, 0)
    if (sim.state.bakery.oven.recipe === 'cornbread' || sim.state.bakery.display.cornbread > 0) bakedCornbread = true
    if (line && line.got >= line.need) loaded = true
    if (loaded) break
  }
  check(bakedCornbread, 'a parked cornbread order causes the bakery to bake cornbread')
  check(loaded, 'the truck loads the cornbread the bakery baked for it')
}

function truckOrdersSurviveCustomersAndFullCase(): void {
  const sim = act3ReadyFarm()
  check(sim.buyBakery() && sim.buyDock(), 'full-case truck test opens bakery and dock')
  check(sim.buyBakeryUpgrade('bakers'), 'full-case truck test hires a baker')
  for (const id of RECIPE_IDS) sim.state.bakery.recipes[id] = true
  sim.state.bakery.display = { cornbread: 0, berryTart: 0, sweetCustard: 0, countryPie: 0, harvestFeast: displayCap(sim.state.bakery.upgrades) }
  check(sim.state.bakery.display.harvestFeast === 10, 'the display case starts full of Harvest Feasts')
  sim.state.stand = standOf({ hay: 24, corn: 16, flower: 8, berry: 16, egg: 12, milk: 8 })
  sim.state.truck.phase = 'parked'
  sim.state.truck.timer = 40
  sim.state.truck.expressLeft = 24
  sim.state.truck.order = [{ kind: 'baked', id: 'berryTart', need: 2, got: 0 }]
  sim.state.truck.loadedValue = 0
  sim.state.customerTimer = 0
  sim.state.customers = []
  sim.placePlayer(0.2, 0.4)

  sim.state.bakery.display.berryTart = 2
  const reserved = truckRemainingNeed(sim.state)
  check((reserved.berryTart ?? 0) === 2, 'a parked truck reserves the Berry Tarts it still needs')
  sim.state.customers = [{ id: 77, x: 0, z: -4.9, yaw: 0, phase: 'buy', wait: 0.01, moving: false, lane: 1 }]
  sim.tick(0.05, 0, 0)
  check(sim.state.bakery.display.berryTart === 2, 'a walk-up customer does not buy Berry Tarts reserved for the truck')
  check(sim.state.bakery.display.harvestFeast === 9, 'the customer can still buy surplus Harvest Feast from the full case')

  sim.state.bakery.display.berryTart = 0
  sim.state.bakery.display.harvestFeast = displayCap(sim.state.bakery.upgrades)
  sim.state.customers = []
  sim.state.customerTimer = 0
  let bakedTart = false
  let loaded = false
  let sniped = false
  for (let i = 0; i < 40 * 60; i++) {
    if (sim.state.stand.berry < 4) sim.state.stand.berry = 12
    if (sim.state.stand.egg < 2) sim.state.stand.egg = 8
    if (sim.state.stand.hay < 4) sim.state.stand.hay = 16
    sim.state.truck.timer = Math.max(sim.state.truck.timer, 8)
    sim.tick(1 / 60, 0, 0)
    if (sim.state.bakery.oven.recipe === 'berryTart' || sim.state.bakery.display.berryTart > 0) bakedTart = true
    const line = sim.state.truck.order[0]
    if (line && line.got > 0 && sim.state.bakery.display.berryTart + line.got < 1) sniped = true
    if (line && line.got >= line.need) {
      loaded = true
      break
    }
    if (sim.state.truck.phase !== 'parked' && sim.state.truck.phase !== 'arriving') break
  }
  check(bakedTart, 'the bakery bakes Berry Tart for the truck even when the case is full of Harvest Feasts')
  check(!sniped, 'customers do not empty the reserved Berry Tart stock before the truck loads')
  check(loaded, 'the parked truck loads the reserved Berry Tarts cleanly')
}

function bakersDoNotHoardIngredients(): void {
  const sim = act3ReadyFarm()
  check(sim.buyBakery(), 'hoard test buys the bakery')
  sim.state.coins = 40_000
  sim.buyBakeryUpgrade('bakers')
  sim.buyBakeryUpgrade('bakers')
  sim.buyBakeryUpgrade('bakers')
  check(sim.state.bakers.length === 3, 'hoard test hires three bakers')
  for (const id of RECIPE_IDS) sim.state.bakery.recipes[id] = true
  sim.state.stand = standOf({ corn: 20, flower: 8, berry: 16, egg: 12, milk: 10 })
  sim.state.bakery.oven = { recipe: 'harvestFeast', remaining: 6, duration: 8, ready: 0 }
  sim.state.customerTimer = 30
  sim.state.customers = []
  const cornBefore = sim.state.stand.corn
  const eggBefore = sim.state.stand.egg
  for (let i = 0; i < 4 * 60; i++) sim.tick(1 / 60, 0, 0)
  const carrying = sim.state.bakers.filter((baker) => baker.carry.length > 0).length
  const fetching = sim.state.bakers.filter((baker) => baker.job.kind === 'fetchBake').length
  check(carrying === 0, 'idle bakers do not pull ingredients while the oven is busy')
  check(fetching === 0, 'no baker claims a fetch job while the oven is busy')
  check(sim.state.stand.corn === cornBefore && sim.state.stand.egg === eggBefore, 'the stand keeps its ingredients while the oven is busy')

  sim.state.bakery.oven = { recipe: null, remaining: 0, duration: 0, ready: 0 }
  sim.state.stand = standOf({ corn: 20, flower: 8, berry: 16, egg: 12, milk: 10 })
  let maxFetch = 0
  let maxCarry = 0
  for (let i = 0; i < 6 * 60; i++) {
    sim.tick(1 / 60, 0, 0)
    maxFetch = Math.max(maxFetch, sim.state.bakers.filter((baker) => baker.job.kind === 'fetchBake').length)
    maxCarry = Math.max(maxCarry, sim.state.bakers.filter((baker) => baker.carry.length > 0).length)
    if (sim.state.bakery.oven.recipe) break
  }
  check(maxFetch <= 1, 'only one baker fetches ingredients for the idle oven')
  check(maxCarry <= 1, 'only one baker carries a bake set at a time')
}

function act3PlaythroughHasNoDeadlock(): void {
  const sim = act3ReadyFarm()
  sim.state.coins = 120_000
  check(sim.buyBakery(), 'playthrough buys the bakery')
  for (const id of RECIPE_IDS) {
    if (id === 'cornbread') continue
    check(sim.buyRecipe(id), `playthrough unlocks ${id}`)
  }
  for (const id of BAKERY_UPGRADE_IDS) {
    while (sim.state.bakery.upgrades[id] < bakeryMaxLevel(id)) {
      check(sim.buyBakeryUpgrade(id), `playthrough buys ${id}`)
    }
  }
  check(sim.buyDock(), 'playthrough buys the dock')
  for (const id of TRUCK_UPGRADE_IDS) {
    while (sim.state.dock.upgrades[id] < truckMaxLevel(id)) {
      check(sim.buyTruckUpgrade(id), `playthrough buys ${id}`)
    }
  }
  sim.state.stand.corn = 20
  sim.state.stand.egg = 10
  sim.state.stand.berry = 10
  sim.state.stand.milk = 6
  sim.state.stand.flower = 4
  sim.state.stand.hay = 20
  sim.placePlayer(BAKERY_POINT.x, BAKERY_POINT.z)
  sim.state.truck.cooldown = 0
  let sawTruck = false
  let sawBake = false
  for (let i = 0; i < 80 * 60; i++) {
    if (i === 20 * 60) sim.placePlayer(DOCK_POINT.x, DOCK_POINT.z)
    if (sim.state.stand.corn < 4) sim.state.stand.corn = 10
    if (sim.state.stand.egg < 2) sim.state.stand.egg = 6
    sim.tick(1 / 60, 0, 0)
    if (sim.state.bakery.display.cornbread > 0 || sim.state.bakery.oven.recipe) sawBake = true
    if (sim.state.truck.phase !== 'away') sawTruck = true
  }
  check(sawBake, 'the playthrough bakery keeps baking')
  check(sawTruck, 'the playthrough truck arrives')
  sim.state.coins = FESTIVAL_COST
  check(sim.buyFestival() && sim.state.won, 'the playthrough reaches the Grand Harvest Festival')
  check(orderFilled({ phase: 'parked', x: 0, z: 0, cooldown: 0, timer: 1, expressLeft: 1, order: [{ kind: 'raw', id: 'hay', need: 1, got: 1 }], loadedValue: 3 }), 'a filled order reads complete')
}

function failNow(message: string): never {
  throw new Error(message)
}

economyLocks()
freshFarm()
growth()
harvesting()
stockingAndSales()
customerBaskets()
animals()
padsAndUpgrades()
helpersWork()
helpersWalkAroundTheCoop()
helpersCommitAndUnload()
collision()
customersStayOffTheStandAndFarmer()
standStorageScales()
autoBankCreditsSales()
advertiseThroughputAndClearance()
doubleTheFarmGate()
winCondition()
bakeryEconomyAndUnlocks()
buildingUnlockDoesNotTrap()
stuckSaveFreesOnLoad()
dockCornerSweep()
obstacleWallPinSweep()
slideEscapesOverlap()
layoutClearance()
bakeryBakingAndSales()
bakersWorkAndStayClear()
deliveryTruckLifecycle()
act3SaveMigration()
truckPrioritizedBaking()
truckOrdersSurviveCustomersAndFullCase()
bakersDoNotHoardIngredients()
act3PlaythroughHasNoDeadlock()
saving()
dayOnTheFarm()

if (failures > 0) {
  console.error(`${failures} failed, ${passed} passed`)
  process.exit(1)
}
console.log(`ok ${passed} checks`)
