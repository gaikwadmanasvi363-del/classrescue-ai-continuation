export const DAY_START = 9
export const DAY_END = 17

export function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number) {
  return aStart < bEnd && bStart < aEnd
}

export function covers(outerStart: number, outerEnd: number, innerStart: number, innerEnd: number) {
  return outerStart <= innerStart && outerEnd >= innerEnd
}

/** 13 -> "1", 10 -> "10" (college timetable shorthand) */
export function shortHour(h: number) {
  const twelve = h % 12 === 0 ? 12 : h % 12
  return String(twelve)
}

/** "10–11", "12–1" */
export function formatRange(start: number, end: number) {
  if (end >= DAY_END && start < DAY_END) return `${shortHour(start)} onward`
  return `${shortHour(start)}–${shortHour(end)}`
}

/** 11 -> "11 AM", 12 -> "12 PM", 13 -> "1 PM" */
export function meridiemHour(h: number) {
  const suffix = h >= 12 ? 'PM' : 'AM'
  return `${shortHour(h)} ${suffix}`
}

export function formatMeridiemRange(start: number, end: number) {
  return `${meridiemHour(start)}–${meridiemHour(end)}`
}
