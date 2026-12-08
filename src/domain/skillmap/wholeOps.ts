import type { LadderRung, Skill } from '../types'

const rung = (a: number, b: number, label: string): LadderRung => ({ id: `${a}x${b}`, label, digitsA: a, digitsB: b })

export const WHOLE_OPS_SKILLS: Skill[] = [
  { id: 'add-facts', strand: 'wholeOps', name: 'Addition facts', prereqs: [], formats: ['symbolic', 'word', 'visual'], calculator: false, factOp: '+' },
  { id: 'sub-facts', strand: 'wholeOps', name: 'Subtraction facts', prereqs: ['add-facts'], formats: ['symbolic', 'word', 'visual'], calculator: false, factOp: '-' },
  {
    id: 'add-multidigit', strand: 'wholeOps', name: 'Multi-digit addition', prereqs: ['add-facts', 'place-value'],
    formats: ['symbolic', 'word', 'spotMistake'], calculator: false,
    ladder: [rung(2, 2, '2-digit + 2-digit'), rung(3, 3, '3-digit + 3-digit'), rung(4, 4, '4-digit + 4-digit'), rung(5, 5, '5-digit + 5-digit')],
  },
  {
    id: 'sub-multidigit', strand: 'wholeOps', name: 'Multi-digit subtraction', prereqs: ['sub-facts', 'add-multidigit', 'place-value'],
    formats: ['symbolic', 'word', 'spotMistake'], calculator: false,
    ladder: [rung(2, 2, '2-digit − 2-digit'), rung(3, 3, '3-digit − 3-digit'), rung(4, 4, '4-digit − 4-digit'), rung(5, 5, '5-digit − 5-digit')],
  },
  { id: 'sub-across-zeros', strand: 'wholeOps', name: 'Subtracting across zeros', prereqs: ['sub-multidigit'], formats: ['symbolic', 'word', 'spotMistake'], calculator: false },
  { id: 'mul-facts', strand: 'wholeOps', name: 'Multiplication facts', prereqs: ['add-facts'], formats: ['symbolic', 'word', 'visual'], calculator: false, factOp: '×' },
  {
    id: 'mul-multidigit', strand: 'wholeOps', name: 'Multi-digit multiplication', prereqs: ['mul-facts', 'add-multidigit', 'place-value'],
    formats: ['symbolic', 'word', 'spotMistake'], calculator: false,
    ladder: [
      rung(2, 1, '2-digit × 1-digit'), rung(2, 2, '2-digit × 2-digit'), rung(3, 2, '3-digit × 2-digit'),
      rung(3, 3, '3-digit × 3-digit'), rung(4, 3, '4-digit × 3-digit'), rung(5, 4, '5-digit × 4-digit'),
    ],
  },
  { id: 'div-facts', strand: 'wholeOps', name: 'Division facts', prereqs: ['mul-facts', 'sub-facts'], formats: ['symbolic', 'word', 'visual'], calculator: false, factOp: '÷' },
  {
    id: 'div-long', strand: 'wholeOps', name: 'Long division', prereqs: ['div-facts', 'mul-multidigit', 'sub-multidigit', 'place-value'],
    formats: ['symbolic', 'word', 'spotMistake'], calculator: false,
    ladder: [
      rung(2, 1, '2-digit ÷ 1-digit'), rung(3, 1, '3-digit ÷ 1-digit'), rung(4, 1, '4-digit ÷ 1-digit'),
      rung(3, 2, '3-digit ÷ 2-digit'), rung(4, 2, '4-digit ÷ 2-digit'),
    ],
  },
  { id: 'order-of-ops', strand: 'wholeOps', name: 'Order of operations', prereqs: ['add-multidigit', 'sub-multidigit', 'mul-facts', 'div-facts'], formats: ['symbolic', 'word', 'spotMistake'], calculator: false },
]
