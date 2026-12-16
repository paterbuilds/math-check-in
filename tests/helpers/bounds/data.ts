/**
 * Owned by the Data part (design §13.1). Questions the Data strand adds to the knows-everything run. After each template
 * task, measure engine.data.test.ts and raise this to the measured max − BASE_BOUND + 20 if needed (never lower it).
 * Task D2 (Ruling D5): 5% slips, seeds 1–20: seed 17 228, mean 230.00, max 242, min 219; max(0, 242 − 245 + 20) = 17.
 * Task D3: seed 17 236, mean 237.10, max 245, min 223; max(17, 245 − 245 + 20) = 20.
 * Task D4: seed 17 245, mean 246.75, max 260, min 233; max(20, 260 − 245 + 20) = 35.
 * Task D5: seed 17 249, mean 251.70, max 265, min 237; max(35, 265 − 245 + 20) = 40.
 */
export const DATA_ALLOWANCE = 40
