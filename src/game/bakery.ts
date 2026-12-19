import { SELL, clampLevel } from './economy'
import {
  ITEM_IDS,
  RECIPE_IDS,
  type BakeryUpgradeId,
  type ItemId,
  type RecipeId,
  type TruckUpgradeId,
} from './types'

/** Act 3 prices, recipes, and upgrade curves. `scripts/simulate.ts` locks these numbers. */

export const BAKERY_COST = 2500
export const DOCK_COST = 3000
export const FESTIVAL_COST = 25_000

export const RECIPE_ORDER: readonly RecipeId[] = RECIPE_IDS

export interface RecipeInfo {
  name: string
  ingredients: Partial<Record<ItemId, number>>
  sell: number
  unlockCost: number
  blurb: string
}

export const RECIPES: Record<RecipeId, RecipeInfo> = {
  cornbread: {
    name: 'Cornbread',
    ingredients: { corn: 2, egg: 1 },
    sell: 55,
    unlockCost: 0,
    blurb: 'Two corn and an egg. Comes with the bakery.',
  },
  berryTart: {
    name: 'Berry Tart',
    ingredients: { berry: 2, egg: 1 },
    sell: 62,
    unlockCost: 900,
    blurb: 'Two berries and an egg, baked into a tart.',
  },
  sweetCustard: {
    name: 'Sweet Custard',
    ingredients: { egg: 1, milk: 1 },
    sell: 74,
    unlockCost: 1600,
    blurb: 'One egg and one milk, set into custard.',
  },
  countryPie: {
    name: 'Country Pie',
    ingredients: { berry: 2, egg: 1, milk: 1 },
    sell: 108,
    unlockCost: 2600,
    blurb: 'Berries, egg, and milk in a country pie.',
  },
  harvestFeast: {
    name: 'Harvest Feast',
    ingredients: { corn: 2, berry: 2, flower: 1, egg: 1, milk: 1 },
    sell: 158,
    unlockCost: 4200,
    blurb: 'Corn, berries, a flower, egg, and milk for the feast board.',
  },
}

export const OVEN_SECONDS = [8, 6.2, 4.6, 3.2, 2.2] as const
export const BATCH_SIZES = [1, 2, 3] as const
export const DISPLAY_CAPS = [10, 18, 28, 40] as const
export const BAKER_COUNTS = [0, 1, 2, 3] as const
export const TRUCK_ORDER_SLOTS = [2, 3, 4, 5] as const
export const TRUCK_COOLDOWNS = [42, 32, 24, 16, 10] as const
export const EXPRESS_MULTS = [1.25, 1.4, 1.6, 1.85, 2.15] as const
export const TRUCK_ORDER_SECONDS = 48
export const TRUCK_EXPRESS_SECONDS = 26
export const TRUCK_BULK_MULT = 1.45
export const BAKER_CARRY = 8
export const BAKER_SPEED = 2.55

const BAKERY_COSTS: Record<BakeryUpgradeId, readonly number[]> = {
  bakers: [700, 1500, 2800],
  ovenSpeed: [640, 1280, 2200, 3600],
  batchSize: [1100, 2400],
  displayCase: [800, 1600, 2800],
}

const TRUCK_COSTS: Record<TruckUpgradeId, readonly number[]> = {
  truckSize: [900, 1800, 3200],
  arrivalSpeed: [760, 1500, 2600, 4000],
  expressBonus: [820, 1640, 2800, 4400],
}

export const BAKERY_UPGRADE_NAME: Record<BakeryUpgradeId, string> = {
  bakers: 'Bakers',
  ovenSpeed: 'Oven Speed',
  batchSize: 'Batch Size',
  displayCase: 'Display Case',
}

export const BAKERY_UPGRADE_BLURB: Record<BakeryUpgradeId, string> = {
  bakers: 'Hire a baker who pulls ingredients, runs the oven, stocks the case, and loads the truck.',
  ovenSpeed: 'The oven finishes each bake sooner.',
  batchSize: 'Each bake turns out more goods at once.',
  displayCase: 'The bakery case holds more baked goods.',
}

export const TRUCK_UPGRADE_NAME: Record<TruckUpgradeId, string> = {
  truckSize: 'Truck Size',
  arrivalSpeed: 'Arrival Speed',
  expressBonus: 'Express Bonus',
}

export const TRUCK_UPGRADE_BLURB: Record<TruckUpgradeId, string> = {
  truckSize: 'Larger wholesale orders with more item lines and higher pay.',
  arrivalSpeed: 'The delivery truck comes back sooner.',
  expressBonus: 'A bigger payout for filling the order before the express timer.',
}

export interface BakeryUpgradeLevels {
  bakers: number
  ovenSpeed: number
  batchSize: number
  displayCase: number
}

export interface TruckUpgradeLevels {
  truckSize: number
  arrivalSpeed: number
  expressBonus: number
}

export function freshBakeryUpgrades(): BakeryUpgradeLevels {
  return { bakers: 0, ovenSpeed: 0, batchSize: 0, displayCase: 0 }
}

export function freshTruckUpgrades(): TruckUpgradeLevels {
  return { truckSize: 0, arrivalSpeed: 0, expressBonus: 0 }
}

export function emptyDisplay(): Record<RecipeId, number> {
  return { cornbread: 0, berryTart: 0, sweetCustard: 0, countryPie: 0, harvestFeast: 0 }
}

export function emptyRecipes(): Record<RecipeId, boolean> {
  return { cornbread: false, berryTart: false, sweetCustard: false, countryPie: false, harvestFeast: false }
}

export function bakeryMaxLevel(id: BakeryUpgradeId): number {
  return BAKERY_COSTS[id].length
}

export function truckMaxLevel(id: TruckUpgradeId): number {
  return TRUCK_COSTS[id].length
}

export function bakeryUpgradeCosts(id: BakeryUpgradeId): readonly number[] {
  return BAKERY_COSTS[id]
}

export function truckUpgradeCosts(id: TruckUpgradeId): readonly number[] {
  return TRUCK_COSTS[id]
}

export function ovenSeconds(upgrades: BakeryUpgradeLevels): number {
  return OVEN_SECONDS[clampLevel(upgrades.ovenSpeed, OVEN_SECONDS.length - 1)]
}

export function batchSize(upgrades: BakeryUpgradeLevels): number {
  return BATCH_SIZES[clampLevel(upgrades.batchSize, BATCH_SIZES.length - 1)]
}

export function displayCap(upgrades: BakeryUpgradeLevels): number {
  return DISPLAY_CAPS[clampLevel(upgrades.displayCase, DISPLAY_CAPS.length - 1)]
}

export function bakerCount(upgrades: BakeryUpgradeLevels): number {
  return BAKER_COUNTS[clampLevel(upgrades.bakers, BAKER_COUNTS.length - 1)]
}

export function truckOrderSlots(upgrades: TruckUpgradeLevels): number {
  return TRUCK_ORDER_SLOTS[clampLevel(upgrades.truckSize, TRUCK_ORDER_SLOTS.length - 1)]
}

export function truckCooldown(upgrades: TruckUpgradeLevels): number {
  return TRUCK_COOLDOWNS[clampLevel(upgrades.arrivalSpeed, TRUCK_COOLDOWNS.length - 1)]
}

export function expressMult(upgrades: TruckUpgradeLevels): number {
  return EXPRESS_MULTS[clampLevel(upgrades.expressBonus, EXPRESS_MULTS.length - 1)]
}

export function nextBakeryCost(upgrades: BakeryUpgradeLevels, id: BakeryUpgradeId): number | null {
  const level = upgrades[id]
  if (level >= bakeryMaxLevel(id)) return null
  return BAKERY_COSTS[id][level] ?? null
}

export function nextTruckCost(upgrades: TruckUpgradeLevels, id: TruckUpgradeId): number | null {
  const level = upgrades[id]
  if (level >= truckMaxLevel(id)) return null
  return TRUCK_COSTS[id][level] ?? null
}

export function bakeryBuyBlock(
  unlocked: boolean,
  upgrades: BakeryUpgradeLevels,
  coins: number,
  id: BakeryUpgradeId,
): { ok: boolean; reason: string; cost: number | null } {
  if (!unlocked) return { ok: false, reason: 'Buy the Bakery first', cost: nextBakeryCost(upgrades, id) }
  const cost = nextBakeryCost(upgrades, id)
  if (cost === null) return { ok: false, reason: 'Maxed', cost: null }
  if (coins < cost) return { ok: false, reason: 'Need more coins', cost }
  return { ok: true, reason: 'Buy', cost }
}

export function truckBuyBlock(
  unlocked: boolean,
  upgrades: TruckUpgradeLevels,
  coins: number,
  id: TruckUpgradeId,
): { ok: boolean; reason: string; cost: number | null } {
  if (!unlocked) return { ok: false, reason: 'Buy the Loading Dock first', cost: nextTruckCost(upgrades, id) }
  const cost = nextTruckCost(upgrades, id)
  if (cost === null) return { ok: false, reason: 'Maxed', cost: null }
  if (coins < cost) return { ok: false, reason: 'Need more coins', cost }
  return { ok: true, reason: 'Buy', cost }
}

export function applyBakeryUpgrade(
  unlocked: boolean,
  upgrades: BakeryUpgradeLevels,
  coins: number,
  id: BakeryUpgradeId,
): number | null {
  const gate = bakeryBuyBlock(unlocked, upgrades, coins, id)
  if (!gate.ok || gate.cost === null) return null
  upgrades[id] += 1
  return coins - gate.cost
}

export function applyTruckUpgrade(
  unlocked: boolean,
  upgrades: TruckUpgradeLevels,
  coins: number,
  id: TruckUpgradeId,
): number | null {
  const gate = truckBuyBlock(unlocked, upgrades, coins, id)
  if (!gate.ok || gate.cost === null) return null
  upgrades[id] += 1
  return coins - gate.cost
}

export function bakeryUpgradesMaxed(upgrades: BakeryUpgradeLevels): boolean {
  return (Object.keys(BAKERY_COSTS) as BakeryUpgradeId[]).every((id) => upgrades[id] >= bakeryMaxLevel(id))
}

export function truckUpgradesMaxed(upgrades: TruckUpgradeLevels): boolean {
  return (Object.keys(TRUCK_COSTS) as TruckUpgradeId[]).every((id) => upgrades[id] >= truckMaxLevel(id))
}

export function recipesMaxed(recipes: Record<RecipeId, boolean>): boolean {
  return RECIPE_IDS.every((id) => recipes[id])
}

export function recipeRawValue(id: RecipeId): number {
  let value = 0
  for (const item of ITEM_IDS) value += (RECIPES[id].ingredients[item] ?? 0) * SELL[item]
  return value
}

export function displayCount(display: Record<RecipeId, number>): number {
  let n = 0
  for (const id of RECIPE_IDS) n += display[id] ?? 0
  return n
}

export function displayBadgeText(display: Record<RecipeId, number>, cap: number, ovenLabel = ''): string {
  const total = displayCount(display)
  const parts: string[] = []
  if (ovenLabel) parts.push(ovenLabel)
  if (total > 0) {
    parts.push(`${total}/${cap}`)
    for (const id of RECIPE_IDS) {
      const count = display[id] ?? 0
      if (count > 0) parts.push(`${RECIPES[id].name} ${count}`)
    }
  } else if (!ovenLabel) {
    return ''
  } else {
    parts.push(`Case 0/${cap}`)
  }
  return parts.join(' · ')
}

export function hasIngredients(stand: Record<ItemId, number>, recipe: RecipeId): boolean {
  for (const item of ITEM_IDS) {
    const need = RECIPES[recipe].ingredients[item] ?? 0
    if ((stand[item] ?? 0) < need) return false
  }
  return true
}

export function takeIngredients(stand: Record<ItemId, number>, recipe: RecipeId): boolean {
  if (!hasIngredients(stand, recipe)) return false
  for (const item of ITEM_IDS) stand[item] -= RECIPES[recipe].ingredients[item] ?? 0
  return true
}

export function ingredientList(recipe: RecipeId): ItemId[] {
  const list: ItemId[] = []
  for (const item of ITEM_IDS) {
    const need = RECIPES[recipe].ingredients[item] ?? 0
    for (let i = 0; i < need; i++) list.push(item)
  }
  return list
}

export function pickBakeRecipe(
  recipes: Record<RecipeId, boolean>,
  stand: Record<ItemId, number>,
  display: Record<RecipeId, number>,
  cap: number,
  batch: number,
  needed: Partial<Record<RecipeId, number>> = {},
): RecipeId | null {
  if (displayCount(display) + batch > cap) return null
  for (let i = RECIPE_IDS.length - 1; i >= 0; i--) {
    const id = RECIPE_IDS[i]
    if (!recipes[id] || (needed[id] ?? 0) <= 0) continue
    if (!hasIngredients(stand, id)) continue
    return id
  }
  for (let i = RECIPE_IDS.length - 1; i >= 0; i--) {
    const id = RECIPE_IDS[i]
    if (!recipes[id]) continue
    if (!hasIngredients(stand, id)) continue
    return id
  }
  return null
}

export function topBaked(display: Record<RecipeId, number>): RecipeId | null {
  for (let i = RECIPE_IDS.length - 1; i >= 0; i--) {
    const id = RECIPE_IDS[i]
    if ((display[id] ?? 0) > 0) return id
  }
  return null
}

export function bakeryUpgradeValueText(id: BakeryUpgradeId, level: number): string {
  const next = Math.min(level + 1, bakeryMaxLevel(id))
  switch (id) {
    case 'bakers':
      return level >= bakeryMaxLevel(id) ? 'Three bakers' : `Hire baker ${level + 1}`
    case 'ovenSpeed':
      return level >= bakeryMaxLevel(id)
        ? `Bake in ${OVEN_SECONDS[level]}s`
        : `${OVEN_SECONDS[level]}s → ${OVEN_SECONDS[next]}s`
    case 'batchSize':
      return level >= bakeryMaxLevel(id) ? `Batch of ${BATCH_SIZES[level]}` : `${BATCH_SIZES[level]} → ${BATCH_SIZES[next]} goods`
    case 'displayCase':
      return level >= bakeryMaxLevel(id)
        ? `Case holds ${DISPLAY_CAPS[level]}`
        : `Case ${DISPLAY_CAPS[level]} → ${DISPLAY_CAPS[next]}`
  }
}

export function truckUpgradeValueText(id: TruckUpgradeId, level: number): string {
  const next = Math.min(level + 1, truckMaxLevel(id))
  switch (id) {
    case 'truckSize':
      return level >= truckMaxLevel(id)
        ? `${TRUCK_ORDER_SLOTS[level]} item lines`
        : `${TRUCK_ORDER_SLOTS[level]} → ${TRUCK_ORDER_SLOTS[next]} item lines`
    case 'arrivalSpeed':
      return level >= truckMaxLevel(id)
        ? `Every ${TRUCK_COOLDOWNS[level]}s`
        : `${TRUCK_COOLDOWNS[level]}s → ${TRUCK_COOLDOWNS[next]}s`
    case 'expressBonus':
      return level >= truckMaxLevel(id)
        ? `Express ×${EXPRESS_MULTS[level].toFixed(2)}`
        : `×${EXPRESS_MULTS[level].toFixed(2)} → ×${EXPRESS_MULTS[next].toFixed(2)}`
  }
}

export function rawUnlocked(plots: Record<string, { unlocked: boolean }>, item: ItemId): boolean {
  if (item === 'hay') return plots.home?.unlocked === true || plots.home2?.unlocked === true
  if (item === 'corn') return plots.corn?.unlocked === true || plots.corn2?.unlocked === true
  if (item === 'flower') return plots.flowers?.unlocked === true || plots.flowers2?.unlocked === true
  if (item === 'berry') return plots.berries?.unlocked === true || plots.berries2?.unlocked === true
  if (item === 'egg') return plots.coop?.unlocked === true || plots.coop2?.unlocked === true
  return plots.pasture?.unlocked === true || plots.pasture2?.unlocked === true
}

