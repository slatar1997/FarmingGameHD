import { project, type Cell } from '../core/grid'

export function animalOffset(slot: number, time: number, reduced: boolean): Cell {
  const column = slot % 2
  const row = slot < 2 ? 1 - column : column
  const phase = time / (690 + slot * 62) + slot * 1.83
  return project({
    x: -.84 + column * .69 + (reduced ? 0 : Math.cos(phase) * .19),
    y: -.87 + row * .68 + (reduced ? 0 : Math.sin(phase) * .20),
  })
}
