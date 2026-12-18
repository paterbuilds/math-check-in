import { row } from './lines'
import type { FigureLesson, FigureStep } from './types'
import type { VisualSpec } from '../types'

type Kind = 'length' | 'weight' | 'liquid'

/** What each unit measures, a familiar thing about its size, and its size order within its kind (smallest first). */
export const UNIT_FACTS: Record<string, { kind: Kind; one: string; fact: string; size: number }> = {
  millimeters: { kind: 'length', one: 'A millimeter', fact: 'is about the thickness of a bank card', size: 1 },
  centimeters: { kind: 'length', one: 'A centimeter', fact: 'is about the width of a fingernail', size: 2 },
  inches: { kind: 'length', one: 'An inch', fact: 'is about the width of a thumb', size: 3 },
  feet: { kind: 'length', one: 'A foot', fact: 'is about the length of a sheet of paper', size: 4 },
  yards: { kind: 'length', one: 'A yard', fact: 'is about one big step', size: 5 },
  meters: { kind: 'length', one: 'A meter', fact: 'is a little more than one big step', size: 6 },
  kilometers: { kind: 'length', one: 'A kilometer', fact: 'is about a 12-minute walk', size: 7 },
  miles: { kind: 'length', one: 'A mile', fact: 'is about a 20-minute walk', size: 8 },
  grams: { kind: 'weight', one: 'A gram', fact: 'is about a raisin', size: 1 },
  ounces: { kind: 'weight', one: 'An ounce', fact: 'is about a slice of bread', size: 2 },
  pounds: { kind: 'weight', one: 'A pound', fact: 'is about a loaf of bread', size: 3 },
  kilograms: { kind: 'weight', one: 'A kilogram', fact: 'is about a bag of sugar', size: 4 },
  tons: { kind: 'weight', one: 'A small car', fact: 'weighs about 1 ton', size: 5 },
  milliliters: { kind: 'liquid', one: 'A milliliter', fact: 'is a few drops', size: 1 },
  teaspoons: { kind: 'liquid', one: 'A teaspoon', fact: 'is a small spoonful', size: 2 },
  cups: { kind: 'liquid', one: 'A cup', fact: 'is about a mug of coffee', size: 3 },
  liters: { kind: 'liquid', one: 'A liter', fact: 'is about a big bottle of water', size: 4 },
  gallons: { kind: 'liquid', one: 'A gallon', fact: 'is a big jug of milk', size: 5 },
}

const and = (xs: string[]): string => (xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
const cap = (s: string): string => s[0].toUpperCase() + s.slice(1)

export interface ChooseUnit {
  /** What is measured, as the question words it: "the length of a kitchen table". */
  thing: string
  /** The question, when it is not "Which unit makes the most sense for measuring <thing>?". */
  question?: string
  choices: string[]
  right: string
  /** Why the right unit's size fits: one or two sentences. */
  reason: string
  /** The question's dial, for a dial question. */
  figure?: VisualSpec
}

/**
 * Choosing a unit (`units-choose`): what is being measured (cross out the units of other kinds), then how big each
 * unit left is, using something familiar, then which size fits.
 */
export function chooseUnitLesson(q: ChooseUnit): FigureLesson {
  const fact = (u: string) => { const f = UNIT_FACTS[u]; if (!f) throw new Error(`no facts for ${u}`); return f }
  const kind = fact(q.right).kind
  const out = q.choices.filter(c => fact(c).kind !== kind)
  const kept = q.choices.filter(c => fact(c).kind === kind).sort((a, b) => fact(a).size - fact(b).size)
  const question = q.question ?? `Which unit makes the most sense for measuring ${q.thing}?`
  const steps: FigureStep[] = [{ say: `${question} The choices are ${and(q.choices)}.`, line: row(q.choices.join(', ')), ...(q.figure ? { figure: q.figure } : {}) }]
  const kinds = [...new Set(out.map(c => fact(c).kind))]
  const crossed = kinds.map(k => `${and(out.filter(c => fact(c).kind === k))} measure ${k}`)
  const what = kind === 'liquid' ? 'an amount of liquid' : `a ${kind}`
  steps.push(out.length > 0
    ? { say: `First, what is being measured? ${cap(what)}. ${cap(and(crossed))}, so cross them out.`, line: row(`${cap(kind)}: ${kept.join(', ')}`), note: true }
    : { say: `First, what is being measured? ${cap(what)}. Every choice measures ${kind}, so think about size.` })
  // Two size steps when there are many units, so each step stays short.
  const facts = kept.map(u => `${fact(u).one} ${fact(u).fact}.`)
  const half = facts.length > 3 ? Math.ceil(facts.length / 2) : facts.length
  steps.push({ say: `Now think about size. ${facts.slice(0, half).join(' ')}` })
  if (half < facts.length) steps.push({ say: facts.slice(half).join(' ') })
  steps.push({ say: q.reason, line: [{ text: q.right, fresh: true }], note: true })
  steps.push({ say: `${cap(q.right)} make the most sense for ${q.thing}.` })
  return { board: 'figure', skillId: 'units-choose', title: question, steps }
}
