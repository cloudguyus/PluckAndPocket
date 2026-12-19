export type ItemId = 'hay' | 'corn' | 'flower' | 'berry' | 'egg' | 'milk'

export type CropKind = 'hay' | 'corn' | 'flower' | 'berry'

export type PlotId =
  | 'home'
  | 'corn'
  | 'coop'
  | 'flowers'
  | 'berries'
  | 'pasture'
  | 'home2'
  | 'corn2'
  | 'coop2'
  | 'flowers2'
  | 'berries2'
  | 'pasture2'

export type BasePlotId = 'home' | 'corn' | 'coop' | 'flowers' | 'berries' | 'pasture'

export type ExpandPlotId = 'home2' | 'corn2' | 'coop2' | 'flowers2' | 'berries2' | 'pasture2'

export type UpgradeId =
  | 'pockets'
  | 'boots'
  | 'hands'
  | 'reach'
  | 'farmhands'
  | 'hustle'
  | 'cashier'
  | 'standStorage'
  | 'autoBank'
  | 'advertise'

export type AnimalKind = 'chicken' | 'cow'

export const ITEM_IDS: readonly ItemId[] = ['hay', 'corn', 'flower', 'berry', 'egg', 'milk']

export const CROP_KINDS: readonly CropKind[] = ['hay', 'corn', 'flower', 'berry']

export const BASE_PLOT_IDS: readonly BasePlotId[] = ['home', 'corn', 'coop', 'flowers', 'berries', 'pasture']

export const EXPAND_PLOT_IDS: readonly ExpandPlotId[] = ['home2', 'corn2', 'coop2', 'flowers2', 'berries2', 'pasture2']

export const PLOT_IDS: readonly PlotId[] = [...BASE_PLOT_IDS, ...EXPAND_PLOT_IDS]

export const UPGRADE_IDS: readonly UpgradeId[] = [
  'pockets',
  'boots',
  'hands',
  'reach',
  'farmhands',
  'hustle',
  'cashier',
  'standStorage',
  'autoBank',
  'advertise',
]

export const ANIMAL_KINDS: readonly AnimalKind[] = ['chicken', 'cow']

export const EXPAND_OF: Record<BasePlotId, ExpandPlotId> = {
  home: 'home2',
  corn: 'corn2',
  coop: 'coop2',
  flowers: 'flowers2',
  berries: 'berries2',
  pasture: 'pasture2',
}

export const BASE_OF: Record<ExpandPlotId, BasePlotId> = {
  home2: 'home',
  corn2: 'corn',
  coop2: 'coop',
  flowers2: 'flowers',
  berries2: 'berries',
  pasture2: 'pasture',
}

export function isItemId(value: unknown): value is ItemId {
  return typeof value === 'string' && (ITEM_IDS as readonly string[]).includes(value)
}

export function isPlotId(value: unknown): value is PlotId {
  return typeof value === 'string' && (PLOT_IDS as readonly string[]).includes(value)
}

export function isBasePlotId(value: unknown): value is BasePlotId {
  return typeof value === 'string' && (BASE_PLOT_IDS as readonly string[]).includes(value)
}

export function isExpandPlotId(value: PlotId): value is ExpandPlotId {
  return (EXPAND_PLOT_IDS as readonly string[]).includes(value)
}

export function isUpgradeId(value: unknown): value is UpgradeId {
  return typeof value === 'string' && (UPGRADE_IDS as readonly string[]).includes(value)
}

export function isAnimalPlot(plot: PlotId): plot is 'coop' | 'pasture' | 'coop2' | 'pasture2' {
  return plot === 'coop' || plot === 'pasture' || plot === 'coop2' || plot === 'pasture2'
}

export function isCropPlot(plot: PlotId): boolean {
  return !isAnimalPlot(plot)
}
