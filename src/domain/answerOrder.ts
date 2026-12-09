import type { Response } from './types'

const SEQ = /^r(\d{7})-/

/**
 * Ruling R25: answer order. Ids made by the student screens start with a sequence number (r0000012-…), which wins
 * when both ids have one, so a clock that moved backwards can't reorder answers. Otherwise by time, then id.
 */
export function answerOrder(a: Response, b: Response): number {
  const sa = SEQ.exec(a.id), sb = SEQ.exec(b.id)
  if (sa && sb && sa[1] !== sb[1]) return Number(sa[1]) - Number(sb[1])
  return a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}
