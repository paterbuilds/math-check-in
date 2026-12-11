export const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))
export const lcm = (a: number, b: number): number => (a / gcd(a, b)) * b
export const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0)
