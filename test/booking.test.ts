import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import type {
    BookResult,
    SessionRow,
    Slot,
    Suggestion,
    Tutor,
} from '../src/types.ts'

import { bookOpenDays, type Options, type Site } from '../src/booking.ts'

const fixture = (name: string): unknown =>
    JSON.parse(
        readFileSync(new URL(`fixtures/${name}`, import.meta.url), 'utf8')
    )
const { slots } = fixture('slots.json') as { slots: Slot[] }
const { data: sessions } = fixture('sessions.json') as { data: SessionRow[] }
const tutorsBySlot: Record<string, Tutor[]> = {
    '2026-12-01T16:00:00Z': [
        { display_name: 'Stranger', is_favorited: false, tutor_account_id: 1 },
        { display_name: 'Pau', is_favorited: true, tutor_account_id: 10669606 },
    ],
    '2026-12-01T16:30:00Z': [
        {
            display_name: 'Mariam',
            is_favorited: true,
            tutor_account_id: 15501588,
        },
    ],
    '2026-12-05T14:00:00Z': [
        { display_name: 'Unlisted', is_favorited: true, tutor_account_id: 2 },
    ],
}

interface Fake {
    booked: string[]
    logs: string[]
    options: Options
    site: Site
}

function fake(
    overrides: Partial<{
        book: BookResult
        suggestion: Suggestion
    }> = {},
    dryRun = false,
    onlyDate?: string
): Fake {
    const booked: string[] = []
    const logs: string[] = []
    const site: Site = {
        availableSlots: () => Promise.resolve(slots),
        book(slot, tutor) {
            booked.push(`${slot.slot_utc}/${tutor.tutor_account_id}`)
            return Promise.resolve(
                overrides.book ?? { message: 'ok', success: true }
            )
        },
        sessions: () => Promise.resolve(sessions),
        slotTutors: slot => Promise.resolve(tutorsBySlot[slot.slot_utc] ?? []),
        suggestion: () =>
            Promise.resolve(
                overrides.suggestion ?? { message: 'none', success: false }
            ),
    }
    const options: Options = {
        dryRun,
        log: message => logs.push(message),
        now: new Date('2026-11-30T10:00:00Z'),
        ...(onlyDate ? { onlyDate } : {}),
    }
    return { booked, logs, options, site }
}

test('books the best favorite of the preferred slots and skips days already scheduled', async () => {
    const { booked, logs, options, site } = fake({}, false, '2026-12-01')
    await bookOpenDays(site, options)
    assert.deepEqual(booked, ['2026-12-01T16:30:00Z/15501588'])
    assert.ok(logs.some(line => line.includes('booked')))
})

test('an already scheduled day is not touched', async () => {
    const { booked, options, site } = fake({}, false, '2026-11-30')
    await bookOpenDays(site, options)
    assert.deepEqual(booked, [])
})

test('a dry run logs the choice and books nothing', async () => {
    const { booked, logs, options, site } = fake({}, true, '2026-12-01')
    await bookOpenDays(site, options)
    assert.deepEqual(booked, [])
    assert.ok(logs.some(line => line.includes('dry run')))
    assert.ok(logs.some(line => line.includes('Mariam')))
})

test('takes a favorite flagged by the site even when it is not on the list', async () => {
    const { booked, options, site } = fake({}, false, '2026-12-05')
    await bookOpenDays(site, options)
    assert.deepEqual(booked, ['2026-12-05T14:00:00Z/2'])
})

test('falls back to the site suggestion for the first candidate when no favorite is available', async () => {
    const suggestion = {
        success: true,
        suggestion: { display_name: 'Pick', tutor_account_id: 7 },
    }
    const base = fake({ suggestion }, false, '2026-12-01')
    const site: Site = { ...base.site, slotTutors: () => Promise.resolve([]) }
    await bookOpenDays(site, base.options)
    assert.deepEqual(base.booked, ['2026-12-01T16:00:00Z/7'])
    assert.ok(base.logs.some(line => line.includes('site suggestion')))
})

test('fails when there is no favorite and no suggestion', async () => {
    const base = fake({}, false, '2026-12-01')
    const site: Site = { ...base.site, slotTutors: () => Promise.resolve([]) }
    await assert.rejects(
        bookOpenDays(site, base.options),
        /at least one booking failed unexpectedly/
    )
})

test('a one-lesson-a-day rejection is not a failure', async () => {
    const { options, site } = fake(
        { book: { message: 'ONLYONE', success: false } },
        false,
        '2026-12-01'
    )
    await bookOpenDays(site, options)
})

test('any other rejection fails the run', async () => {
    const { options, site } = fake(
        { book: { message: 'boom', success: false } },
        false,
        '2026-12-01'
    )
    await assert.rejects(bookOpenDays(site, options))
})

test('a day without a matching slot is skipped', async () => {
    const { booked, logs, options, site } = fake({}, false, '2026-12-03')
    await bookOpenDays(site, options)
    assert.deepEqual(booked, [])
    assert.ok(logs.some(line => line.includes('no slot matched the plan')))
})
