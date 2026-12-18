import { sideLabel, solidVisual } from '../items/geometry/geoCommon'
import type { Unit } from '../items/geometry/geoCommon'
import { num } from './areaRect'
import { row } from './lines'
import type { FigureLesson, FigureStep, Span } from './types'

const r = (x: number): number => Math.round(x * 10_000) / 10_000
const count = (n: number): string => Array.from({ length: n }, (_, i) => i + 1).join(', ')
const done = (v: number, u: Unit): FigureStep => ({ say: `The volume is ${num(v)} cubic ${v === 1 ? u.one : u.many}.` })
const eq = (head: string[], z: number, fresh = false): Span[] => [...row(...head, '='), { text: ' ' }, { text: num(z), ...(fresh ? { fresh: true as const } : {}) }]

/** A stack of unit cubes (`volume-box`): one layer (across × back), the layers counted, then layers × one layer. */
export function cubesLesson(cols: number, rows: number, layers: number, u: Unit): FigureLesson {
  const question = `Each small cube is 1 cubic ${u.one}. What is the volume of the whole stack, in cubic ${u.many}?`
  const one = cols * rows
  const steps: FigureStep[] = [
    { say: question, figure: { kind: 'unitGrid', cols, rows, layers } },
    { say: `Volume is how many cubes fill the space. Look at the top layer: ${cols} cubes across and ${rows} going back.` },
    { say: `One layer: ${cols} × ${rows} = ${one} cubes.`, line: eq(['1 layer:', String(cols), '×', String(rows)], one), note: true },
    { say: `Count the layers going down: ${count(layers)}.`, line: row(`${layers} ${layers === 1 ? 'layer' : 'layers'}`), note: true },
    { say: `${layers} ${layers === 1 ? 'layer' : 'layers'} of ${one} cubes: ${layers} × ${one} = ${num(layers * one)}.`, line: eq([String(layers), '×', String(one)], layers * one, true), note: true },
    done(layers * one, u),
  ]
  return { board: 'figure', skillId: 'volume-box', title: question, steps }
}

/** A box: `'base'` finds the bottom's area, then that many cubes in each layer of the height; `'lwh'` multiplies l × w × h two at a time. */
export function boxVolumeLesson(question: string, l: number, w: number, h: number, u: Unit, method: 'base' | 'lwh'): FigureLesson {
  const B = r(l * w), V = r(B * h)
  const steps: FigureStep[] = [{ say: question, figure: solidVisual('box', { length: sideLabel(l, u), width: sideLabel(w, u), height: sideLabel(h, u) }) }]
  if (method === 'base') {
    steps.push({ say: `Find the area of the bottom first: length × width, ${num(l)} × ${num(w)} = ${num(B)}. That many cubes cover the bottom.`, line: eq(['Bottom:', num(l), '×', num(w)], B), note: true })
    steps.push({ say: `The box is ${num(h)} ${u.many} tall, so it holds ${num(h)} layers like that: ${num(B)} × ${num(h)} = ${num(V)}.`, line: eq([num(B), '×', num(h)], V, true), note: true })
  } else {
    steps.push({ say: 'The formula sheet says the volume of a box is length × width × height.', line: row(num(l), '×', num(w), '×', num(h)) })
    steps.push({ say: `Multiply two at a time: ${num(l)} × ${num(w)} = ${num(B)}.`, line: row(num(B), '×', num(h)) })
    steps.push({ say: `Then ${num(B)} × ${num(h)} = ${num(V)}.`, line: [{ text: num(V), fresh: true }] })
  }
  steps.push(done(V, u))
  return { board: 'figure', skillId: 'volume-box', title: question, steps }
}
