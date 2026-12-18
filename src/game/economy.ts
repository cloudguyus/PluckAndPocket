import {
  ITEM_IDS,
  UPGRADE_IDS,
  type AnimalKind,
  type CropKind,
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

/** Highest price first. Customers buy this order. */
export const SELL_PRIORITY: readonly ItemId[] = ['milk', 'egg', 'flower', 'berry', 'corn', 'hay']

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
}

/** The order expansion pads should be bought. Any pad can be paid early. */
export const PLOT_ORDER: readonly Exclude<PlotId, 'home'>[] = ['corn', 'coop', 'flowers', 'berries', 'pasture']

export const POCKET_CAPS = [5, 8, 12, 16, 22, 30] as const
export const BOOT_SPEEDS = [3.5, 4.2, 5.0, 5.9, 6.9] as const
export const HAND_INTERVALS = [0.22, 0.16, 0.12, 0.09, 0.06] as const
export const REACH_RADII = [0.95, 1.3, 1.7, 2.15] as const
export const HUSTLE_MULT = [1, 1.35, 1.7, 2.1] as const
export const CASHIER_SPAWN = [2.05, 1.45, 1.0, 0.72] as const
export const STAND_CAPS = [12, 18, 26, 36] as const
export const CUSTOMER_CAPS = [2, 3, 3, 4] as const

const COSTS: Record<UpgradeId, readonly number[]> = {
  pockets: [20, 50, 110, 200, 360],
  boots: [15, 40, 90, 180],
  hands: [25, 60, 130, 240],
  reach: [30, 80, 170],
  farmhands: [70, 180, 400],
  hustle: [50, 120, 250],
  cashier: [90, 160, 300],
}

export const UPGRADE_NAME: Record<UpgradeId, string> = {
  pockets: 'Pockets',
  boots: 'Boots',
  hands: 'Quick hands',
  reach: 'Long reach',
  farmhands: 'Farmhands',
  hustle: 'Hustle',
  cashier: 'Cashier',
}

export const UPGRADE_BLURB: Record<UpgradeId, string> = {
  pockets: 'Carry a taller stack on your back.',
  boots: 'Walk faster across the yard.',
  hands: 'Pluck ripe crops sooner, one after another.',
  reach: 'Harvest from farther away.',
  farmhands: 'Hire a helper who harvests, feeds, and stocks the stand.',
  hustle: 'Helpers move and work faster.',
  cashier: 'Customers show up faster and the stand holds more.',
}

export interface UpgradeLevels {
  pockets: number
  boots: number
  hands: number
  reach: number
  farmhands: number
  hustle: number
  cashier: number
}

export function freshUpgrades(): UpgradeLevels {
  return { pockets: 0, boots: 0, hands: 0, reach: 0, farmhands: 0, hustle: 0, cashier: 0 }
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

export const HELPER_CARRY = 4
export const PLAYER_STOCK_INTERVAL = 0.075

export function spawnInterval(upgrades: UpgradeLevels): number {
  return CASHIER_SPAWN[clampLevel(upgrades.cashier, CASHIER_SPAWN.length - 1)]
}

export function standCap(upgrades: UpgradeLevels): number {
  return STAND_CAPS[clampLevel(upgrades.cashier, STAND_CAPS.length - 1)]
}

export function customerCap(upgrades: UpgradeLevels): number {
  return CUSTOMER_CAPS[clampLevel(upgrades.cashier, CUSTOMER_CAPS.length - 1)]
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

export function standCount(stand: Record<ItemId, number>): number {
  let n = 0
  for (const id of ITEM_IDS) n += stand[id] ?? 0
  return n
}

/** World-label text for what is on the stand. Empty string when nothing is stocked. */
export function standBadgeText(stand: Record<ItemId, number>): string {
  const parts: string[] = []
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
        ? `Stand holds ${STAND_CAPS[level]}`
        : level === 0
          ? 'Hire a cashier'
          : `Stand ${STAND_CAPS[level]} → ${STAND_CAPS[next]}`
  }
}

export function clampLevel(level: number, max: number): number {
  if (!Number.isInteger(level) || level < 0) return 0
  return Math.min(max, level)
}

export function knownUpgradeId(id: string): id is UpgradeId {
  return (UPGRADE_IDS as readonly string[]).includes(id)
}
