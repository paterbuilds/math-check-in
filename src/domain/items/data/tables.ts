import type { Rng } from '../../rng'
import type { Item, VisualSpec } from '../../types'
import type { ItemTemplate } from '../generator'
import { amountText, cellValue, gridOf, namedChoiceItem, numericDataItem, readingLabel, solveNamed, solveNumeric } from './dataCommon'
import type { DataBase } from './dataCommon'
import { spotMade, spotSolve } from './dataSpot'

/**
 * read-table (spec §7.1): find a value, compare rows, a total or difference of two cells. Visual: find a cell, or which
 * row is largest or smallest. Word: a short story over the same tables asking a total or a difference (candidate
 * ruling: the word format keeps the picture; the story is the question). Spot the mistake: the values are listed in the
 * prompt, and the worked lines copy two of them and add or subtract.
 */
const SKILL = 'read-table'

/** A grid table: rows × columns of numbers. Prompts name rows and columns, never a value. */
interface GridContext {
  title: string
  corner: string
  rows: string[]
  cols: string[]
  money: boolean
  value: (rng: Rng, row: string) => number
  /** Word-format lead-in sentence. */
  story: (rng: Rng) => string
  cell: (row: string, col: string) => string
  /** Same row, two columns / same column, two rows (the first is the larger for a difference). */
  rowDiff: (row: string, c1: string, c2: string) => string
  colDiff: (r1: string, r2: string, col: string) => string
  rowTotal: (row: string, c1: string, c2: string) => string
  colTotal: (r1: string, r2: string, col: string) => string
}

const PEOPLE = ['Rosa', 'Marcus', 'Dana', 'Luis', 'Keisha', 'Tom']
const step = (rng: Rng, lo: number, hi: number, by: number): number => by * rng.int(Math.ceil(lo / by), Math.floor(hi / by))

const billPhrase = (row: string): string => `the ${row.toLowerCase()} bill`
const billPair = (r1: string, r2: string): string => `the ${r1.toLowerCase()} and ${r2.toLowerCase()} bills`

/**
 * Task D6: utility bills only, all of one size. Rent ($600–$1,400) beside $20–$180 bills made its row a wrong choice a
 * student could rule out unread ("$975" for an internet bill), and its cells the key a student could find by size.
 */
const BILLS: GridContext = {
  title: 'Monthly bills', corner: 'Bill', rows: ['Electric', 'Gas', 'Phone', 'Internet', 'Water'],
  cols: ['January', 'February', 'March', 'April', 'May', 'June'], money: true,
  value: (rng, row) => (row === 'Electric' || row === 'Gas' ? rng.int(40, 180) : step(rng, 20, 95, 5)),
  story: rng => `${rng.pick(PEOPLE)} keeps a table of monthly bills.`,
  cell: (row, col) => `How many dollars was ${billPhrase(row)} in ${col}?`,
  rowDiff: (row, c1, c2) => `How many dollars more was ${billPhrase(row)} in ${c1} than in ${c2}?`,
  colDiff: (r1, r2, col) => `How many dollars more was ${billPhrase(r1)} than ${billPhrase(r2)} in ${col}?`,
  rowTotal: (row, c1, c2) => `How many dollars was ${billPhrase(row)} for ${c1} and ${c2} together?`,
  colTotal: (r1, r2, col) => `How many dollars were ${billPair(r1, r2)} in ${col} together?`,
}

const HOURS: GridContext = {
  title: 'Hours worked', corner: 'Name', rows: ['Ana', 'Ben', 'Carla', 'Dev', 'Eli', 'Fay'],
  cols: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], money: false,
  value: rng => rng.int(2, 10),
  story: () => 'A manager posts the hours her crew worked.',
  cell: (row, col) => `How many hours did ${row} work on ${col}?`,
  rowDiff: (row, c1, c2) => `How many more hours did ${row} work on ${c1} than on ${c2}?`,
  colDiff: (r1, r2, col) => `How many more hours did ${r1} work than ${r2} on ${col}?`,
  rowTotal: (row, c1, c2) => `How many hours did ${row} work on ${c1} and ${c2} together?`,
  colTotal: (r1, r2, col) => `How many hours did ${r1} and ${r2} work on ${col} together?`,
}

const STOCK: GridContext = {
  title: 'Items in stock', corner: 'Item', rows: ['Shirts', 'Jeans', 'Jackets', 'Hats', 'Socks', 'Belts'],
  cols: ['Downtown', 'Mall', 'Airport', 'Northside'], money: false,
  value: rng => rng.int(12, 240),
  story: () => 'A manager checks the stock at each store before a sale.',
  cell: (row, col) => `How many ${row.toLowerCase()} does the ${col} store have in stock?`,
  rowDiff: (row, c1, c2) => `How many more ${row.toLowerCase()} does the ${c1} store have than the ${c2} store?`,
  colDiff: (r1, r2, col) => `How many more ${r1.toLowerCase()} than ${r2.toLowerCase()} does the ${col} store have?`,
  rowTotal: (row, c1, c2) => `How many ${row.toLowerCase()} do the ${c1} and ${c2} stores have together?`,
  colTotal: (r1, r2, col) => `How many ${r1.toLowerCase()} and ${r2.toLowerCase()} does the ${col} store have together?`,
}

const GRIDS = [BILLS, HOURS, STOCK]

/** 3–5 rows (in the context's order) × 2–4 consecutive columns. */
function gridTable(rng: Rng, ctx: GridContext): Extract<VisualSpec, { kind: 'dataTable' }> {
  const rowCount = rng.int(3, 5)
  const rows = ctx.rows.filter(() => rng.next() < 0.5).slice(0, rowCount)
  while (rows.length < 3) { const r = rng.pick(ctx.rows.filter(x => !rows.includes(x))); rows.push(r) }
  rows.sort((a, b) => ctx.rows.indexOf(a) - ctx.rows.indexOf(b))
  const colCount = rng.int(2, Math.min(4, ctx.cols.length))
  const start = rng.int(0, ctx.cols.length - colCount)
  const cols = ctx.cols.slice(start, start + colCount)
  return {
    kind: 'dataTable', title: ctx.title, columns: [ctx.corner, ...cols],
    rows: rows.map(r => [r, ...cols.map(() => amountText(ctx.value(rng, r), ctx.money))]),
  }
}

/** Two different cells in one row or one column, the larger first for a difference (equal values are drawn again). */
function cellPair(rng: Rng, t: Extract<VisualSpec, { kind: 'dataTable' }>, ask: 'difference' | 'total'): { at: [number, number][]; inRow: boolean } | null {
  const g = gridOf(t)!
  const inRow = rng.next() < 0.5
  const [p, q] = inRow
    ? (() => { const r = rng.int(0, g.rows.length - 1); const [c1, c2] = rng.shuffle(g.cols.map((_, i) => i)); return [[r, c1], [r, c2]] as [number, number][] })()
    : (() => { const c = rng.int(0, g.cols.length - 1); const [r1, r2] = rng.shuffle(g.rows.map((_, i) => i)); return [[r1, c], [r2, c]] as [number, number][] })()
  const vp = g.cells[p[0]][p[1]], vq = g.cells[q[0]][q[1]]
  if (ask === 'difference' && vp === vq) return null
  return { at: ask === 'difference' && vp < vq ? [q, p] : [p, q], inRow }
}

/** A cell, difference or total item over a grid table; null when the draw must be repeated. */
function gridItem(rng: Rng, format: 'visual' | 'word', ask: 'cell' | 'difference' | 'total', n: 2 | 3 | 4): ReturnType<ItemTemplate['make']> | null {
  const ctx = rng.pick(GRIDS)
  const t = gridTable(rng, ctx)
  const g = gridOf(t)!
  let at: [number, number][]
  let question: string
  if (ask === 'cell') {
    at = [[rng.int(0, g.rows.length - 1), rng.int(0, g.cols.length - 1)]]
    question = ctx.cell(g.rows[at[0][0]], g.cols[at[0][1]])
  } else {
    const pair = cellPair(rng, t, ask)
    if (!pair) return null
    at = pair.at
    const [[r1, c1], [r2, c2]] = at
    question = pair.inRow
      ? (ask === 'difference' ? ctx.rowDiff : ctx.rowTotal)(g.rows[r1], g.cols[c1], g.cols[c2])
      : (ask === 'difference' ? ctx.colDiff : ctx.colTotal)(g.rows[r1], g.rows[r2], g.cols[c1])
  }
  const prompt = format === 'word' ? `${ctx.story(rng)} ${question}` : `The table shows ${ctx.title.toLowerCase()}. ${question}`
  const base: DataBase = {
    skillId: SKILL, format, prompt, visual: t,
    dataOperands: { ask, values: at.map(([r, c]) => g.cells[r][c]), labels: at.map(([r, c]) => readingLabel(g, r, c)) },
  }
  // Task D6 (D14/D15 pattern): a cell's fair 4-choice set exists for about 1 item in 1000 (7 in 8000 seeds measured once the
  // bills became one size), too few for the battery to judge apart from noise, so cell items show at most 3 choices.
  return numericDataItem(rng, base, ask === 'cell' ? (Math.min(n, 3) as 2 | 3) : n, ctx.money, 0.4)
}

/** A two-column table of distinct values for "which is largest/smallest". */
interface CompareContext { title: string; corner: string; header: string; rows: string[]; money: boolean; values: (rng: Rng) => number; most: string; least: string }

const COMPARES: CompareContext[] = [
  { title: 'Phone plans', corner: 'Plan', header: 'Cost per month', rows: ['Basic', 'Plus', 'Family', 'Unlimited', 'Prepaid', 'Senior'], money: true,
    values: rng => step(rng, 20, 95, 5), most: 'Which phone plan costs the most per month?', least: 'Which phone plan costs the least per month?' },
  { title: 'Apartments for rent', corner: 'Apartment', header: 'Monthly rent', rows: ['Elm Street', 'Oak Street', 'Pine Street', 'Lake Road', 'Hill Road', 'Park Avenue'], money: true,
    values: rng => step(rng, 650, 1500, 25), most: 'Which apartment has the highest rent?', least: 'Which apartment has the lowest rent?' },
  { title: 'Used cars for sale', corner: 'Car', header: 'Price', rows: ['Sedan', 'Truck', 'Van', 'Hatchback', 'Wagon', 'Coupe'], money: true,
    values: rng => step(rng, 3000, 15000, 250), most: 'Which car costs the most?', least: 'Which car costs the least?' },
  { title: 'Job openings', corner: 'Job', header: 'Pay per hour', rows: ['Cashier', 'Cook', 'Driver', 'Stocker', 'Server', 'Cleaner'], money: true,
    values: rng => rng.int(11, 26), most: 'Which job pays the most per hour?', least: 'Which job pays the least per hour?' },
  { title: 'Boxes shipped', corner: 'Driver', header: 'Boxes', rows: ['Ana', 'Ben', 'Carla', 'Dev', 'Eli', 'Fay'], money: false,
    values: rng => rng.int(40, 180), most: 'Which driver shipped the most boxes?', least: 'Which driver shipped the fewest boxes?' },
]

function compareItem(rng: Rng, ask: 'largest' | 'smallest', n: 2 | 3 | 4): ReturnType<ItemTemplate['make']> {
  const ctx = rng.pick(COMPARES)
  const rows = rng.shuffle(ctx.rows).slice(0, rng.int(4, 6))
  const values: number[] = []
  while (values.length < rows.length) { const v = ctx.values(rng); if (!values.includes(v)) values.push(v) }
  const t: VisualSpec = { kind: 'dataTable', title: ctx.title, columns: [ctx.corner, ctx.header], rows: rows.map((r, i) => [r, amountText(values[i], ctx.money)]) }
  const prompt = `The table shows ${ctx.title.toLowerCase()}. ${ask === 'largest' ? ctx.most : ctx.least}`
  return namedChoiceItem(rng, { skillId: SKILL, format: 'visual', prompt, visual: t, dataOperands: { ask, values, labels: rows } }, n)
}

const isMoneyTable = (item: Item): boolean => item.visual?.kind === 'dataTable' && item.visual.rows.some(r => r.slice(1).some(c => c.startsWith('$')))
const solveTable = (item: Item): string =>
  (['largest', 'smallest'].includes(item.dataOperands!.ask) ? solveNamed(item) : solveNumeric(item, isMoneyTable(item)))

const tableVisual: ItemTemplate = {
  id: `${SKILL}.visual`, skillId: SKILL, format: 'visual',
  make(rng, { choices }) {
    const ask = rng.pick(['cell', 'cell', 'largest', 'smallest'] as const)
    if (ask !== 'cell') return compareItem(rng, ask, choices)
    for (;;) { const made = gridItem(rng, 'visual', 'cell', choices); if (made) return made }
  },
  solve: solveTable,
}

const tableWord: ItemTemplate = {
  id: `${SKILL}.word`, skillId: SKILL, format: 'word',
  make(rng, { choices }) {
    for (;;) { const made = gridItem(rng, 'word', rng.pick(['difference', 'total'] as const), choices); if (made) return made }
  },
  solve: solveTable,
}

/** Three listed values for the spot-the-mistake item (the list stands in for the table, which the worked lines replace). */
interface ListContext { lead: (who: string) => string; labels: string[]; money: boolean; value: (rng: Rng) => number; diff: (who: string, a: string, b: string) => string; total: (who: string, a: string, b: string) => string }

const LISTS: ListContext[] = [
  { lead: who => `${who}'s table of bills shows`, labels: ['power', 'phone', 'water', 'internet', 'gas'], money: true, value: rng => rng.int(25, 190),
    diff: (who, a, b) => `${who} found how much more the ${a} bill was than the ${b} bill.`, total: (who, a, b) => `${who} added the ${a} and ${b} bills.` },
  { lead: who => `${who}'s time sheet shows hours worked`, labels: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], money: false, value: rng => rng.int(2, 10),
    diff: (who, a, b) => `${who} found how many more hours were worked on ${a} than on ${b}.`, total: (who, a, b) => `${who} added the hours for ${a} and ${b}.` },
  { lead: () => 'A stock table shows', labels: ['shirts', 'jeans', 'hats', 'socks', 'belts', 'jackets'], money: false, value: rng => rng.int(12, 150),
    diff: (who, a, b) => `${who} found how many more ${a} than ${b} there are.`, total: (who, a, b) => `${who} added the ${a} and the ${b}.` },
]

const tableSpot: ItemTemplate = {
  id: `${SKILL}.spotMistake`, skillId: SKILL, format: 'spotMistake',
  make(rng) {
    for (;;) {
      const ctx = rng.pick(LISTS)
      const who = rng.pick(PEOPLE)
      const labels = rng.shuffle(ctx.labels).slice(0, 3).sort((x, y) => ctx.labels.indexOf(x) - ctx.labels.indexOf(y))
      const values = labels.map(() => ctx.value(rng))
      if (new Set(values).size < 3) continue
      const ask = rng.pick(['difference', 'total'] as const)
      // a and b are two of the three; the third is the value a copied line takes by mistake (a neighbouring row).
      const [ia, ib] = rng.shuffle([0, 1, 2]).slice(0, 2)
      const [a, b] = ask === 'difference' && values[ia] < values[ib] ? [ib, ia] : [ia, ib]
      const list = labels.map((l, i) => `${l} ${amountText(values[i], ctx.money)}`).join(', ')
      const task = (ask === 'difference' ? ctx.diff : ctx.total)(who, labels[a], labels[b])
      const prompt = `${ctx.lead(who)}: ${list}. ${task} Which line has a mistake?`
      const made = spotMade(rng, SKILL, prompt, { labels: [labels[a], labels[b]], values: [values[a], values[b]], wrongs: [values[3 - a - b], values[3 - a - b]], ask, money: ctx.money })
      if (made) return made
    }
  },
  // The list in the prompt ("…: power $95, phone $60, water $45.") is the table the lines copy from.
  solve: item => {
    const list = /: ((?:[A-Za-z]+ \$?[\d,]+(?:, )?)+)\. /.exec(item.prompt)![1].split(', ').map(e => /^([A-Za-z]+) (.+)$/.exec(e)!)
    return spotSolve(item, label => cellValue(list.find(m => m[1].toLowerCase() === label)![2]))
  },
}

export const TABLE_TEMPLATES: ItemTemplate[] = [tableVisual, tableWord, tableSpot]
