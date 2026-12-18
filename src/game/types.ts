export type ItemId = 'hay' | 'corn' | 'flower' | 'berry' | 'egg' | 'milk'

export type CropKind = 'hay' | 'corn' | 'flower' | 'berry'

export type PlotId = 'home' | 'corn' | 'coop' | 'flowers' | 'berries' | 'pasture'

export type UpgradeId = 'pockets' | 'boots' | 'hands' | 'reach' | 'farmhands' | 'hustle' | 'cashier'

export type AnimalKind = 'chicken' | 'cow'

export const ITEM_IDS: readonly ItemId[] = ['hay', 'corn', 'flower', 'berry', 'egg', 'milk']

export const CROP_KINDS: readonly CropKind[] = ['hay', 'corn', 'flower', 'berry']

export const PLOT_IDS: readonly PlotId[] = ['home', 'corn', 'coop', 'flowers', 'berries', 'pasture']

export const UPGRADE_IDS: readonly UpgradeId[] = [
  'pockets',
  'boots',
  'hands',
  'reach',
  'farmhands',
  'hustle',
  'cashier',
]

export const ANIMAL_KINDS: readonly AnimalKind[] = ['chicken', 'cow']

export function isItemId(value: unknown): value is ItemId {
  return typeof value === 'string' && (ITEM_IDS as readonly string[]).includes(value)
}

export function isPlotId(value: unknown): value is PlotId {
  return typeof value === 'string' && (PLOT_IDS as readonly string[]).includes(value)
}

export function isUpgradeId(value: unknown): value is UpgradeId {
  return typeof value === 'string' && (UPGRADE_IDS as readonly string[]).includes(value)
}
