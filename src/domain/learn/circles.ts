import { roundAsk, sideLabel } from '../items/geometry/geoCommon'
import type { Unit } from '../items/geometry/geoCommon'
import { num } from './areaRect'
import { row } from './lines'
import type { FigureLesson, FigureStep } from './types'

const clean = (x: number): number => Math.round(x * 1e6) / 1e6
const cut3 = (x: number): string => num(Math.floor(x * 1000) / 1000)

/** Rounding to the nearest tenth or whole number, half up, said with the digit that decides it. */
export function roundStep(exact: number, places: 0 | 1, shown: string): { say: string; to: number } {
  const f = 10 ** places
  const to = Math.round(clean(exact * f)) / f
  const next = Math.floor(clean(exact * f * 10)) % 10
  const place = places === 1 ? 'the nearest tenth' : 'the nearest whole number'
  return { say: `Round to ${place}. The next digit is ${next}, ${next >= 5 ? '5 or more' : 'less than 5'}, so ${shown} is about ${num(to)}.`, to }
}

/**
 * Circumference (π × diameter) and circle area (π × r × r), each rounded as the question asks (`circumference`,
 * `circle-area`). `'3.14'` multiplies by 3.14; `'key'` uses the calculator's π key and checks 3.14 rounds the same.
 */
export function circleLesson(ask: 'circumference' | 'area', question: string, shown: 'radius' | 'diameter', x: number, u: Unit, places: 0 | 1, pi: '3.14' | 'key'): FigureLesson {
  const skillId = ask === 'circumference' ? 'circumference' : 'circle-area'
  const q = `${question} ${roundAsk(places)}`
  const steps: FigureStep[] = [{ say: q, figure: { kind: 'circle', show: shown, label: sideLabel(x, u) } }]
  let m: number
  if (ask === 'circumference') {
    m = shown === 'radius' ? clean(2 * x) : x
    if (shown === 'radius') steps.push({ say: `The picture shows the radius, ${num(x)} ${u.many}, from the middle to the edge. The diameter goes all the way across: 2 × ${num(x)} = ${num(m)}.`, line: row('Diameter:', '2', '×', num(x), '=', num(m)), note: true })
    steps.push({ say: `Circumference is the distance around a circle. The formula sheet says it is π times the diameter.${pi === '3.14' ? ' Use 3.14 for π.' : ''}`, line: row(pi === '3.14' ? '3.14' : 'π', '×', num(m)) })
  } else {
    const rad = shown === 'radius' ? x : clean(x / 2)
    if (shown === 'diameter') steps.push({ say: `The picture shows the diameter, ${num(x)} ${u.many}, all the way across. The radius is half of it: ${num(x)} ÷ 2 = ${num(rad)}.`, line: row('Radius:', num(x), '÷', '2', '=', num(rad)), note: true })
    m = clean(rad * rad)
    steps.push({ say: `The area of a circle is π times the radius times the radius.${pi === '3.14' ? ' Use 3.14 for π.' : ''}`, line: row(pi === '3.14' ? '3.14' : 'π', '×', num(rad), '×', num(rad)) })
    steps.push({ say: `Radius times radius first: ${num(rad)} × ${num(rad)} = ${num(m)}. That is not ${num(rad)} × 2.`, line: row(pi === '3.14' ? '3.14' : 'π', '×', num(m)) })
  }
  const by314 = clean(3.14 * m)
  const r314 = roundStep(by314, places, num(by314))
  let to: number
  if (pi === '3.14') {
    const exactly = Math.round(by314 * 10 ** places) === clean(by314 * 10 ** places)
    if (exactly) {
      const has = places === 1 ? ' It already has one place after the point.' : ' It is already a whole number.'
      steps.push({ say: `${ask === 'area' ? 'Then multiply by 3.14' : 'Multiply'}: 3.14 × ${num(m)} = ${num(by314)}.${has}`, line: [{ text: num(by314), fresh: true }] })
    } else {
      steps.push({ say: `${ask === 'area' ? 'Then multiply by 3.14' : 'Multiply'}: 3.14 × ${num(m)} = ${num(by314)}.`, line: [{ text: num(by314) }] })
      steps.push({ say: r314.say, line: [...row(num(by314), 'is about'), { text: ' ' }, { text: num(r314.to), fresh: true }], note: true })
    }
    to = r314.to
  } else {
    const exact = Math.PI * m
    const rk = roundStep(exact, places, cut3(exact))
    if (rk.to !== r314.to) throw new Error(`π and 3.14 round apart for ${m}`)
    steps.push({ say: `On the calculator, press π, then × ${num(m)}, then =. It shows ${cut3(exact)} and more digits.`, line: [{ text: `${cut3(exact)}…` }] })
    steps.push({ say: rk.say, line: [...row(cut3(exact), 'is about'), { text: ' ' }, { text: num(rk.to), fresh: true }], note: true })
    steps.push({ say: `Using 3.14 for π gives ${num(by314)}, which also rounds to ${num(r314.to)}.` })
    to = rk.to
  }
  steps.push({ say: ask === 'circumference' ? `The circumference is about ${num(to)} ${u.many}.` : `The area is about ${num(to)} square ${u.many}.` })
  return { board: 'figure', skillId, title: q, steps }
}
