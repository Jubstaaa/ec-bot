import type { Slot } from './types.ts'

const POOL_DAY = ['21:00', '21:30', '20:30', '22:00']
const HOME_DAY = ['18:30', '19:00', '19:30', '18:00']
const WEEKEND = ['17:00', '17:30', '16:30', '18:00']

const WEEKLY_PLAN: Record<number, string[]> = {
    0: WEEKEND,
    1: POOL_DAY,
    2: HOME_DAY,
    3: POOL_DAY,
    4: HOME_DAY,
    5: POOL_DAY,
    6: WEEKEND,
}

const DAYS_AHEAD = 4
const MIN_LEAD_MS = 90 * 60 * 1000
const DAY_MS = 86_400_000

const ISTANBUL_DATE = new Intl.DateTimeFormat('en-US', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
})

export function candidateSlots(
    slots: Slot[],
    isoDate: string,
    now: Date
): Slot[] {
    const preferences = WEEKLY_PLAN[weekdayOf(isoDate)]
    if (!preferences) throw new Error(`no plan for ${isoDate}`)
    const earliest = now.getTime() + MIN_LEAD_MS
    const onDate = slots.filter(
        slot =>
            slot.slot_date === isoDate &&
            new Date(slot.slot_utc).getTime() > earliest
    )
    return preferences.flatMap(time => {
        const match = onDate.find(
            slot => slot.slot_time === time && slot.tutor_count > 0
        )
        return match ? [match] : []
    })
}

export function istanbulDate(now: Date, daysAhead: number): string {
    const parts = Object.fromEntries(
        ISTANBUL_DATE.formatToParts(
            new Date(now.getTime() + daysAhead * DAY_MS)
        ).map(part => [part.type, part.value])
    )
    return `${parts.year}-${parts.month}-${parts.day}`
}

export function targetDates(now: Date, onlyDate?: string): string[] {
    if (onlyDate) return [onlyDate]
    return Array.from({ length: DAYS_AHEAD + 1 }, (_, offset) =>
        istanbulDate(now, offset)
    )
}

export function weekdayOf(isoDate: string): number {
    return new Date(`${isoDate}T12:00:00+03:00`).getUTCDay()
}
