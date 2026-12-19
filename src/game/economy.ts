import {
  BASE_PLOT_IDS,
  ITEM_IDS,
  PLOT_IDS,
  UPGRADE_IDS,
  type AnimalKind,
  type CropKind,
  type ExpandPlotId,
  type ItemId,
  type PlotId,
  type UpgradeId,
} from './types'

/**
 * All prices, timings, and upgrade curves live here.
 * `scripts/simulate.ts` locks these numbers, and the README table mirrors them.
 */

export const SELL: Record<ItemId, number> = {
  hay: 3,
  corn: 5,
  flower: 8,
  berry: 6,
  egg: 10,
  milk: 16,
}

export const ITEM_NAME: Record<ItemId, string> = {
  hay: 'Hay',
  corn: 'Corn',
  flower: 'Flowers',
  berry: 'Berries',
  egg: 'Eggs',
  milk: 'Milk',
}

/** Seconds from empty soil to ripe. */
export const GROW_SECONDS: Record<CropKind, number> = {
  hay: 4,
  corn: 6.5,
  flower: 8,
  berry: 5.5,
}

export const PRODUCE_SECONDS: Record<AnimalKind, number> = {
  chicken: 6,
  cow: 9,
}

export const FEED_NEED: Record<AnimalKind, number> = {
  chicken: 1,
  cow: 2,
}

/** Highest price first. */
export const SELL_PRIORITY: readonly ItemId[] = ['milk', 'egg', 'flower', 'berry', 'corn', 'hay']

/** When fewer than 5 product types are stocked, a customer fills the basket to this many items. */
export const MIN_CUSTOMER_BASKET = 5

export interface PlotInfo {
  name: string
  cost: number
  blurb: string
}

export const PLOTS: Record<PlotId, PlotInfo> = {
  home: { name: 'Hay field', cost: 0, blurb: 'Four hay patches, already yours.' },
  corn: { name: 'Corn patch', cost: 36, blurb: 'Six corn stalks. Corn feeds chickens and sells well.' },
  coop: { name: 'Chicken coop', cost: 80, blurb: 'Three chickens. Feed each one hay or corn.' },
  flowers: { name: 'Flower garden', cost: 140, blurb: 'Four flower beds.' },
  berries: { name: 'Berry row', cost: 240, blurb: 'Four berry bushes.' },
  pasture: { name: 'Cow pasture', cost: 420, blurb: 'Two cows. Each needs two hay to give milk.' },
  home2: { name: 'North hay field', cost: 520, blurb: 'A second hay field on the doubled farm.' },
  corn2: { name: 'North corn patch', cost: 680, blurb: 'A second corn patch on the doubled farm.' },
  coop2: { name: 'North chicken coop', cost: 840, blurb: 'A second coop on the doubled farm.' },
  flowers2: { name: 'North flower garden', cost: 1020, blurb: 'A second flower garden on the doubled farm.' },
  berries2: { name: 'North berry row', cost: 1240, blurb: 'A second berry row on the doubled farm.' },
  pasture2: { name: 'North cow pasture', cost: 1500, blurb: 'A second pasture on the doubled farm.' },
}

/** Short world-space pad titles that stay readable on a phone. */
export const PAD_LABEL: Record<PlotId, string> = {
  home: 'Hay field',
  corn: 'Corn patch',
  coop: 'Chicken coop',
  flowers: 'Flower garden',
  berries: 'Berry row',
  pasture: 'Cow pasture',
  home2: 'North hay',
  corn2: 'North corn',
  coop2: 'North coop',
  flowers2: 'North flowers',
  berries2: 'North berries',
  pasture2: 'North pasture',
}

/** The order expansion pads should be bought. Any pad can be paid early. */
export const PLOT_ORDER: readonly Exclude<PlotId, 'home' | 'home2' | 'corn2' | 'coop2' | 'flowers2' | 'berries2' | 'pasture2'>[] = [
  'corn',
  'coop',
  'flowers',
  'berries',
  'pasture',
]

export const NORTH_PLOT_ORDER: readonly ExpandPlotId[] = ['home2', 'corn2', 'coop2', 'flowers2', 'berries2', 'pasture2']

export const POCKET_CAPS = [5, 8, 12, 16, 22, 30] as const
export const BOOT_SPEEDS = [3.5, 4.2, 5.0, 5.9, 6.9] as const
export const HAND_INTERVALS = [0.22, 0.16, 0.12, 0.09, 0.06] as const
export const REACH_RADII = [0.95, 1.3, 1.7, 2.15] as const
export const HUSTLE_MULT = [1, 1.35, 1.7, 2.1] as const
export const CASHIER_WAIT = [0.3, 0.22, 0.16, 0.12] as const
export const STAND_CAPS = [200, 400, 600, 800, 1000] as const
export const ADVERTISE_SPAWN = [2.05, 1.82, 1.6, 1.4, 1.22, 1.06, 0.92, 0.8, 0.7, 0.62, 0.54] as const
export const CUSTOMER_CAPS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const
export const DOUBLE_FARM_COST = 10_000

const COSTS: Record<UpgradeId, readonly number[]> = {
  pockets: [20, 50, 110, 200, 360],
  boots: [15, 40, 90, 180],
  hands: [25, 60, 130, 240],
  reach: [30, 80, 170],
  farmhands: [70, 180, 400],
  hustle: [50, 120, 250],
  cashier: [90, 160, 300],
  standStorage: [120, 260, 480, 820],
  autoBank: [280],
  advertise: [45, 80, 130, 190, 270, 370, 500, 680, 900, 1200],
}

export const UPGRADE_NAME: Record<UpgradeId, string> = {
  pockets: 'Pockets',
  boots: 'Boots',
  hands: 'Quick hands',
  reach: 'Long reach',
  farmhands: 'Farmhands',
  hustle: 'Hustle',
  cashier: 'Cashier',
  standStorage: 'Stand Storage',
  autoBank: 'Auto-Bank',
  advertise: 'Advertise',
}

export const UPGRADE_BLURB: Record<UpgradeId, string> = {
  pockets: 'Carry a taller stack on your back.',
  boots: 'Walk faster across the yard.',
  hands: 'Pluck ripe crops sooner, one after another.',
  reach: 'Harvest from farther away.',
  farmhands: 'Hire a helper who harvests, feeds, and stocks the stand.',
  hustle: 'Helpers move and work faster.',
  cashier: 'A clerk behind the counter checks customers out faster.',
  standStorage: 'The farm stand holds more goods before it fills up.',
  autoBank: 'Stand sales bank themselves. The cashier scoops leftover coins.',
  advertise: 'More shoppers walk up the road, and more can wait in line.',
}

export interface UpgradeLevels {
  pockets: number
  boots: number
  hands: number
  reach: number
  farmhands: number
  hustle: number
  cashier: number
  standStorage: number
  autoBank: number
  advertise: number
}

export function freshUpgrades(): UpgradeLevels {
  return {
    pockets: 0,
    boots: 0,
    hands: 0,
    reach: 0,
    farmhands: 0,
    hustle: 0,
    cashier: 0,
    standStorage: 0,
    autoBank: 0,
    advertise: 0,
  }
}

export function maxLevel(id: UpgradeId): number {
  return COSTS[id].length
}

export function upgradeCosts(id: UpgradeId): readonly number[] {
  return COSTS[id]
}

export function carryCap(upgrades: UpgradeLevels): number {
  return POCKET_CAPS[clampLevel(upgrades.pockets, POCKET_CAPS.length - 1)]
}

export function moveSpeed(upgrades: UpgradeLevels): number {
  return BOOT_SPEEDS[clampLevel(upgrades.boots, BOOT_SPEEDS.length - 1)]
}

export function harvestInterval(upgrades: UpgradeLevels): number {
  return HAND_INTERVALS[clampLevel(upgrades.hands, HAND_INTERVALS.length - 1)]
}

export function harvestRadius(upgrades: UpgradeLevels): number {
  return REACH_RADII[clampLevel(upgrades.reach, REACH_RADII.length - 1)]
}

export function hustleMult(upgrades: UpgradeLevels): number {
  return HUSTLE_MULT[clampLevel(upgrades.hustle, HUSTLE_MULT.length - 1)]
}

export function helperMoveSpeed(upgrades: UpgradeLevels): number {
  return 2.45 * hustleMult(upgrades)
}

export function helperActionInterval(upgrades: UpgradeLevels): number {
  return 0.36 / hustleMult(upgrades)
}

/** A farmhand can sweep the largest plot (six corn) in one pass. */
export const HELPER_CARRY = 8
export const PLAYER_STOCK_INTERVAL = 0.075

export function spawnInterval(upgrades: UpgradeLevels): number {
  return ADVERTISE_SPAWN[clampLevel(upgrades.advertise, ADVERTISE_SPAWN.length - 1)]
}

export function standCap(upgrades: UpgradeLevels): number {
  return STAND_CAPS[clampLevel(upgrades.standStorage, STAND_CAPS.length - 1)]
}

export function customerCap(upgrades: UpgradeLevels): number {
  return CUSTOMER_CAPS[clampLevel(upgrades.advertise, CUSTOMER_CAPS.length - 1)]
}

export function checkoutWait(upgrades: UpgradeLevels): number {
  return CASHIER_WAIT[clampLevel(upgrades.cashier, CASHIER_WAIT.length - 1)]
}

export function autoBankOn(upgrades: UpgradeLevels): boolean {
  return upgrades.autoBank > 0
}

export function nextCost(upgrades: UpgradeLevels, id: UpgradeId): number | null {
  const level = upgrades[id]
  if (level >= maxLevel(id)) return null
  return COSTS[id][level] ?? null
}

export interface BuyResult {
  ok: boolean
  reason: string
  cost: number | null
}

export function buyBlock(upgrades: UpgradeLevels, coins: number, id: UpgradeId): BuyResult {
  const cost = nextCost(upgrades, id)
  if (cost === null) return { ok: false, reason: 'Maxed', cost: null }
  if (id === 'hustle' && upgrades.farmhands < 1) {
    return { ok: false, reason: 'Hire a farmhand first', cost }
  }
  if (coins < cost) return { ok: false, reason: 'Need more coins', cost }
  return { ok: true, reason: 'Buy', cost }
}

/** Mutates upgrades and returns the new coin balance, or null when the buy is refused. */
export function applyUpgrade(upgrades: UpgradeLevels, coins: number, id: UpgradeId): number | null {
  const gate = buyBlock(upgrades, coins, id)
  if (!gate.ok || gate.cost === null) return null
  upgrades[id] += 1
  return coins - gate.cost
}

export function acceptsFeed(kind: AnimalKind, item: ItemId): boolean {
  if (kind === 'chicken') return item === 'hay' || item === 'corn'
  return item === 'hay'
}

export function productOf(kind: AnimalKind): ItemId {
  return kind === 'chicken' ? 'egg' : 'milk'
}

export function topStock(stand: Record<ItemId, number>): ItemId | null {
  for (const id of SELL_PRIORITY) {
    if ((stand[id] ?? 0) > 0) return id
  }
  return null
}

/**
 * One checkout basket from the stand.
 * Takes 1 of every product type in stock. If fewer than 5 types are available,
 * keeps taking the highest remaining stock (ITEM_IDS order on ties) until the
 * basket holds 5 items or the stand is empty.
 */
export function pickCustomerBasket(stand: Record<ItemId, number>): ItemId[] {
  const left = emptyStand()
  for (const id of ITEM_IDS) left[id] = stand[id] ?? 0
  const basket: ItemId[] = []
  let types = 0
  for (const id of ITEM_IDS) {
    if (left[id] <= 0) continue
    types += 1
    left[id] -= 1
    basket.push(id)
  }
  if (types >= MIN_CUSTOMER_BASKET) return basket
  while (basket.length < MIN_CUSTOMER_BASKET) {
    const next = fullestStock(left)
    if (!next) break
    left[next] -= 1
    basket.push(next)
  }
  return basket
}

export function basketValue(basket: readonly ItemId[]): number {
  let value = 0
  for (const item of basket) value += SELL[item]
  return value
}

function fullestStock(stand: Record<ItemId, number>): ItemId | null {
  let best: ItemId | null = null
  let bestCount = 0
  for (const id of ITEM_IDS) {
    const count = stand[id] ?? 0
    if (count > bestCount) {
      best = id
      bestCount = count
    }
  }
  return best
}

export function standCount(stand: Record<ItemId, number>): number {
  let n = 0
  for (const id of ITEM_IDS) n += stand[id] ?? 0
  return n
}

/** World-label text for what is on the stand. Empty string when nothing is stocked. */
export function standBadgeText(stand: Record<ItemId, number>, cap = standCap(freshUpgrades())): string {
  const total = standCount(stand)
  if (total <= 0) return ''
  const parts: string[] = [`${total}/${cap}`]
  for (const id of ITEM_IDS) {
    const count = stand[id] ?? 0
    if (count > 0) parts.push(`${ITEM_NAME[id]} ${count}`)
  }
  return parts.join(' · ')
}

export function emptyStand(): Record<ItemId, number> {
  return { hay: 0, corn: 0, flower: 0, berry: 0, egg: 0, milk: 0 }
}

export function upgradeValueText(id: UpgradeId, level: number): string {
  const next = Math.min(level + 1, maxLevel(id))
  switch (id) {
    case 'pockets':
      return level >= maxLevel(id) ? `Carry ${POCKET_CAPS[level]}` : `${POCKET_CAPS[level]} → ${POCKET_CAPS[next]}`
    case 'boots':
      return level >= maxLevel(id) ? 'Fastest boots' : 'Faster steps'
    case 'hands':
      return level >= maxLevel(id) ? 'Fastest hands' : 'Shorter pluck time'
    case 'reach':
      return level >= maxLevel(id)
        ? 'Longest reach'
        : `${REACH_RADII[level].toFixed(2)} → ${REACH_RADII[next].toFixed(2)}`
    case 'farmhands':
      return level >= maxLevel(id) ? 'Three farmhands' : `Hire farmhand ${level + 1}`
    case 'hustle':
      return level >= maxLevel(id) ? 'Helpers at full hustle' : 'Quicker helpers'
    case 'cashier':
      return level >= maxLevel(id)
        ? 'Fastest checkout'
        : level === 0
          ? 'Hire a cashier'
          : 'Faster checkout'
    case 'standStorage':
      return level >= maxLevel(id)
        ? `Stand holds ${STAND_CAPS[level]}`
        : `Stand ${STAND_CAPS[level]} → ${STAND_CAPS[next]}`
    case 'autoBank':
      return level >= maxLevel(id) ? 'Sales bank themselves' : 'Bank stand sales automatically'
    case 'advertise':
      return level >= maxLevel(id)
        ? `Advertise ${level} · ${CUSTOMER_CAPS[level]} shoppers`
        : `Level ${level} → ${next} · ${CUSTOMER_CAPS[level]} → ${CUSTOMER_CAPS[next]} shoppers`
  }
}

export function upgradesMaxed(upgrades: UpgradeLevels): boolean {
  return UPGRADE_IDS.every((id) => upgrades[id] >= maxLevel(id))
}

export function basePlotsOpen(plots: Record<PlotId, { unlocked: boolean }>): boolean {
  return BASE_PLOT_IDS.every((id) => plots[id]?.unlocked)
}

export function allPlotsOpen(plots: Record<PlotId, { unlocked: boolean }>): boolean {
  return PLOT_IDS.every((id) => plots[id]?.unlocked)
}

export function clampLevel(level: number, max: number): number {
  if (!Number.isInteger(level) || level < 0) return 0
  return Math.min(max, level)
}

export function knownUpgradeId(id: string): id is UpgradeId {
  return (UPGRADE_IDS as readonly string[]).includes(id)
}
