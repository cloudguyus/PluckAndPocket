import type { AnimalKind, CropKind, PlotId } from './types'

/** World plan shared by the simulation and the scene. Y is up, the farm runs toward +Z. */

export const BOUNDS = { minX: -5.45, maxX: 5.45, minZ: -4.05, maxZ: 7.5 }

export const PLAYER_SPAWN = { x: 0.15, z: -0.55 }

export const STAND_POINT = { x: 0, z: -2.25 }
export const STAND_BODY = { x: 0, z: -3.5, r: 0.78 }
export const BOARD = { x: -2.6, z: -1.45, r: 0.42 }
export const CASHIER_POINT = { x: 0.2, z: -3.72 }
export const COIN_SPILL = { x: 0.15, z: -2.0 }

/** Customers stay on the road, on the stand's front face. The yard is +Z of this band. */
export const CUSTOMER_SPAWN_Z = -5.35
export const CUSTOMER_ROAD = { minX: -5.9, maxX: 5.9, minZ: -6.2, maxZ: -4.78 }

const CUSTOMER_SLOTS = [
  { x: 0, z: -4.9 },
  { x: -0.78, z: -5.22 },
  { x: 0.78, z: -5.22 },
  { x: 0, z: -5.72 },
] as const

/** Queue slot on the road-facing side of the stand. Index 0 is the counter. */
export function customerSlot(index: number): { x: number; z: number } {
  const slot = CUSTOMER_SLOTS[Math.max(0, Math.min(CUSTOMER_SLOTS.length - 1, index))]
  return slot
}

export const HELPER_HOMES = [
  { x: -0.85, z: -0.15 },
  { x: 1.1, z: 0.1 },
  { x: 0.2, z: 0.6 },
] as const

export const STARTER_COINS = [
  { x: 0.9, z: -1.05 },
  { x: 1.25, z: -0.5 },
  { x: -0.55, z: -1.15 },
  { x: 0.3, z: -1.45 },
] as const

export interface CropSpot {
  id: string
  kind: CropKind
  plot: PlotId
  x: number
  z: number
  growth: number
}

export const CROPS: readonly CropSpot[] = [
  { id: 'hay-0', kind: 'hay', plot: 'home', x: -1.55, z: 0.85, growth: 1 },
  { id: 'hay-1', kind: 'hay', plot: 'home', x: -0.35, z: 0.85, growth: 0.72 },
  { id: 'hay-2', kind: 'hay', plot: 'home', x: -1.55, z: 2.05, growth: 0.4 },
  { id: 'hay-3', kind: 'hay', plot: 'home', x: -0.35, z: 2.05, growth: 0.14 },
  { id: 'corn-0', kind: 'corn', plot: 'corn', x: 2.2, z: 0.65, growth: 0 },
  { id: 'corn-1', kind: 'corn', plot: 'corn', x: 3.4, z: 0.65, growth: 0 },
  { id: 'corn-2', kind: 'corn', plot: 'corn', x: 4.6, z: 0.65, growth: 0 },
  { id: 'corn-3', kind: 'corn', plot: 'corn', x: 2.2, z: 1.9, growth: 0 },
  { id: 'corn-4', kind: 'corn', plot: 'corn', x: 3.4, z: 1.9, growth: 0 },
  { id: 'corn-5', kind: 'corn', plot: 'corn', x: 4.6, z: 1.9, growth: 0 },
  { id: 'flower-0', kind: 'flower', plot: 'flowers', x: -4.85, z: -1.15, growth: 0 },
  { id: 'flower-1', kind: 'flower', plot: 'flowers', x: -3.55, z: -1.0, growth: 0 },
  { id: 'flower-2', kind: 'flower', plot: 'flowers', x: -4.9, z: 0.15, growth: 0 },
  { id: 'flower-3', kind: 'flower', plot: 'flowers', x: -3.5, z: 0.35, growth: 0 },
  { id: 'berry-0', kind: 'berry', plot: 'berries', x: -4.9, z: 1.7, growth: 0 },
  { id: 'berry-1', kind: 'berry', plot: 'berries', x: -3.6, z: 1.75, growth: 0 },
  { id: 'berry-2', kind: 'berry', plot: 'berries', x: -4.85, z: 3.0, growth: 0 },
  { id: 'berry-3', kind: 'berry', plot: 'berries', x: -3.55, z: 3.1, growth: 0 },
]

export interface AnimalSpot {
  id: string
  kind: AnimalKind
  plot: PlotId
  x: number
  z: number
}

export const ANIMALS: readonly AnimalSpot[] = [
  { id: 'hen-0', kind: 'chicken', plot: 'coop', x: 3.45, z: 4.45 },
  { id: 'hen-1', kind: 'chicken', plot: 'coop', x: 4.4, z: 4.2 },
  { id: 'hen-2', kind: 'chicken', plot: 'coop', x: 5.1, z: 4.85 },
  { id: 'cow-0', kind: 'cow', plot: 'pasture', x: 3.15, z: 7.05 },
  { id: 'cow-1', kind: 'cow', plot: 'pasture', x: 4.55, z: 6.75 },
]

export const PADS: Record<Exclude<PlotId, 'home'>, { x: number; z: number }> = {
  corn: { x: 3.4, z: 1.28 },
  coop: { x: 1.2, z: 3.35 },
  flowers: { x: -4.15, z: -0.45 },
  berries: { x: -4.2, z: 2.4 },
  pasture: { x: 1.85, z: 5.85 },
}

export const FEEDERS: Record<'coop' | 'pasture', { x: number; z: number }> = {
  coop: { x: 2.5, z: 3.75 },
  pasture: { x: 3.5, z: 5.65 },
}

export const COOP_BODY = { x: 4.25, z: 5.55, r: 0.75 }
export const SCARECROW = { x: -2.85, z: 2.7, r: 0.34 }

export interface Obstacle {
  x: number
  z: number
  r: number
}

export function obstaclesFor(unlocked: { coop: boolean }): Obstacle[] {
  const list: Obstacle[] = [STAND_BODY, { x: BOARD.x, z: BOARD.z, r: BOARD.r }, SCARECROW]
  if (unlocked.coop) list.push(COOP_BODY)
  return list
}
