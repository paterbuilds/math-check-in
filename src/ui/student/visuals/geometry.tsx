import type { JSX } from 'preact'
import type { GeometryVisual, Shape2d } from '../../../domain/types'
import './geometry.css'

const SHAPE: Record<Shape2d, string> = {
  rectangle: 'Rectangle',
  square: 'Square',
  triangle: 'Triangle',
  rightTriangle: 'Right triangle',
  parallelogram: 'Parallelogram',
  trapezoid: 'Trapezoid',
  lShape: 'L-shaped figure',
  houseShape: 'Rectangle with a triangle on top',
  rectangleWithHole: 'Rectangle with a smaller rectangle cut out',
}

const SOLID: Record<Extract<GeometryVisual, { kind: 'solid' }>['solid'], string> = {
  box: 'Box',
  cylinder: 'Cylinder',
  cone: 'Cone',
  pyramid: 'Pyramid',
  sphere: 'Sphere',
}

/** What each geometry picture is, for its aria-label: never a number or a measurement. */
function label(v: GeometryVisual): string {
  switch (v.kind) {
    case 'shape2d':
      return `${SHAPE[v.shape]} with labelled sides`
    case 'circle':
      return `${v.part ? 'Part of a circle' : 'Circle'} with its ${v.show} labelled`
    case 'solid':
      return `${SOLID[v.solid]} with labelled sizes`
    case 'unitGrid':
      return v.layers ? 'Stack of unit cubes' : 'Grid of unit squares'
  }
}

/**
 * Geometry pictures (Stage 5 §8.6). F3 placeholder: a figure with the picture's generic label; the Geometry part draws them.
 */
export function renderGeometryVisual(v: GeometryVisual): JSX.Element {
  return <figure class={`visual geometry-visual ${v.kind}`} role="img" aria-label={label(v)} />
}
