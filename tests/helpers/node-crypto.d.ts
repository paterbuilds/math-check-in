// The test tsconfig loads no node types; this declares the one node:crypto call the speak snapshot helper uses.
declare module 'node:crypto' {
  interface Hash { update(data: string): Hash; digest(encoding: 'hex'): string }
  export function createHash(algorithm: 'sha256'): Hash
}
