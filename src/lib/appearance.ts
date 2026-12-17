// How the page looks. Kept in this browser (localStorage), not in the project file:
// it is a preference of the person, not part of the plan.
export const DEFAULT_APPEARANCE = {
  /** Ids of the list columns the user turned off. */
  hiddenColumns: [] as string[],
  dayWidth: 'normal' as 'compact' | 'normal' | 'wide',
  compactRows: false,
  dependencyLines: true,
  nowIndicator: true,
  barLabel: 'auto' as 'auto' | 'inside' | 'outside',
}
export type Appearance = typeof DEFAULT_APPEARANCE

export type Theme = 'system' | 'light' | 'dark'

const KEY = 'kp:appearance'

export function loadAppearance(): Appearance {
  try {
    return { ...DEFAULT_APPEARANCE, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return DEFAULT_APPEARANCE
  }
}

export const saveAppearance = (a: Appearance) => localStorage.setItem(KEY, JSON.stringify(a))
