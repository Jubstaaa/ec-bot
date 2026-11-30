import type {
    BookResult,
    Choice,
    SessionRow,
    Slot,
    Suggestion,
    Tutor,
} from './types.ts'

import { isAlreadyBooked, scheduledDates } from './outcome.ts'
import { candidateSlots, targetDates } from './schedule.ts'
import { bestFavorite, tutorLabel } from './tutors.ts'

export interface Options {
    dryRun: boolean
    log(message: string): void
    now: Date
    onlyDate?: string
}

export interface Site {
    availableSlots(): Promise<Slot[]>
    book(slot: Slot, tutor: Tutor): Promise<BookResult>
    sessions(): Promise<SessionRow[]>
    slotTutors(slot: Slot): Promise<Tutor[]>
    suggestion(slot: Slot): Promise<Suggestion>
}

export async function bookOpenDays(
    site: Site,
    options: Options
): Promise<void> {
    const booked = scheduledDates(await site.sessions())
    const slots = await site.availableSlots()
    options.log(
        `${slots.length} slots visible, already scheduled: ${[...booked].sort().join(', ') || 'none'}`
    )

    let ok = true
    for (const date of targetDates(options.now, options.onlyDate)) {
        if (booked.has(date)) continue
        if (!(await bookDate(site, slots, date, options))) ok = false
    }
    if (!ok) throw new Error('at least one booking failed unexpectedly')
}

async function bookDate(
    site: Site,
    slots: Slot[],
    date: string,
    options: Options
): Promise<boolean> {
    const candidates = candidateSlots(slots, date, options.now)
    const [first] = candidates
    if (!first) {
        options.log(`${date}: no slot matched the plan`)
        return true
    }

    const choice =
        (await pickFavorite(site, candidates)) ??
        (await pickSuggested(site, first, date, options))
    if (!choice) return false
    const { reason, slot, tutor } = choice
    options.log(
        `${date}: ${slot.slot_display} with ${tutorLabel(tutor)} (${tutor.tutor_account_id}, ${reason})`
    )

    if (options.dryRun) {
        options.log(`${date}: dry run — nothing booked`)
        return true
    }

    const result = await site.book(slot, tutor)
    if (result.success) {
        options.log(`${date}: booked — ${result.message ?? ''}`)
        return true
    }
    options.log(`${date}: rejected — ${result.message ?? ''}`)
    return isAlreadyBooked(result.message)
}

async function pickFavorite(
    site: Site,
    candidates: Slot[]
): Promise<Choice | null> {
    const options = []
    for (const slot of candidates) {
        options.push({ slot, tutors: await site.slotTutors(slot) })
    }
    return bestFavorite(options)
}

async function pickSuggested(
    site: Site,
    slot: Slot,
    date: string,
    options: Options
): Promise<Choice | null> {
    const result = await site.suggestion(slot)
    if (!result.success || !result.suggestion) {
        options.log(
            `${date}: no instructor suggestion — ${result.message ?? ''}`
        )
        return null
    }
    return { reason: 'site suggestion', slot, tutor: result.suggestion }
}
