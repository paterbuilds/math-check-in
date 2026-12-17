/**
 * The knows-everything bound (design §7, Ruling F7): the measured combined max + 20, the Stage 4 rule.
 *
 * Stages 1–4 (Stage 5 Task F1): 5% slips, seeds 1–20, run seed 7: seed 17 228, mean 223.15, max 231, min 209; bound 245.
 * Stage 5 Task I1, with Data, Geometry and the perimeter and median spot-checks: seed 17 278, mean 275.95, max 292, min 263;
 * not yet 16 of 1433 tested units (1.12%). Bound 292 + 20 = 312.
 * Task U5a (U5-1 calculator-key cut, U5-2 same-strand not-yet step-down): seed 17 278, mean 275.85, max 292, min 264;
 * not yet 17 of 1432 (1.19%). Max unchanged, so the bound stays 312.
 * Task U5b (U5-3 perimeter rectangle, fence, baseboard and trim typed at n = 3, 4): unchanged, seed 17 278, mean 275.85,
 * max 292, min 264; not yet 17 of 1432 (1.19%). The bound stays 312.
 *
 * Final (Task I1 Step 4, after U5-1..U5-4): seed 17 278, mean 275.85, max 292, min 264; not yet 17 of 1432 (1.19%).
 * Bound max + 20 = 312.
 */
export const KNOWS_EVERYTHING_BOUND = 312
