import { DATA_ALLOWANCE } from './data'
import { GEOMETRY_ALLOWANCE } from './geometry'

/**
 * Knows-everything bound for Stages 1–4 (5% slips, seeds 1–20, run seed 7): measured max 231 (mean 223.15, min 209,
 * Stage 5 Task F1), bound 245 since Stage 4 Task 5 (measured max + 20 then). Shared file: neither part edits it.
 */
export const BASE_BOUND = 245

/** The knows-everything bound: the base plus each Stage 5 part's own allowance. Integration sets the final figure. */
export const KNOWS_EVERYTHING_BOUND = BASE_BOUND + DATA_ALLOWANCE + GEOMETRY_ALLOWANCE
