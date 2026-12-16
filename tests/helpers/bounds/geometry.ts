/**
 * Owned by the Geometry part (design §13.1). Questions the Geometry strand adds to the knows-everything run. After each
 * template task, measure engine.geometry.test.ts and raise this to the measured max − BASE_BOUND + 20 if needed (never lower it).
 *
 * Task G4 (perimeter, area-rect, area-triangle): seed 17 228, mean 230.65, max 242, min 218, so 242 − 245 + 20 = 17.
 * Task G5 (+ area-composite, volume-box): seed 17 237, mean 237.75, max 248, min 223, so 248 − 245 + 20 = 23.
 * Task G6 (+ circumference, circle-area; entry circle-area): seed 17 241, mean 243.3, max 254, min 230, so 254 − 245 + 20 = 29.
 * Task G7 (+ formula-sheet): seed 17 245, mean 246.35, max 255, min 233, so 255 − 245 + 20 = 30.
 */
export const GEOMETRY_ALLOWANCE = 30
