// Tiny class-name combiner used by the shared UI primitives
export type ClassValue = string | false | null | undefined

// Joins truthy class names without pulling in extra dependencies
export function cn(...values: ClassValue[]): string {
  return values.filter(Boolean).join(' ')
}
