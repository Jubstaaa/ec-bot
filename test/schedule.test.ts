import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import type { Slot } from '../src/types.ts'

import {
    candidateSlots,
    istanbulDate,
    targetDates,
    weekdayOf,
} from '../src/schedule.ts'

const { slots } = JSON.parse(
    readFileSync(new URL('fixtures/slots.json', import.meta.url), 'utf8')
) as { slots: Slot[] }
const NOW = new Date('2026-11-30T10:00:00Z')

test('istanbulDate rolls over at Istanbul midnight, not UTC midnight', () => {
    assert.equal(
        istanbulDate(new Date('2026-11-30T20:59:00Z'), 0),
        '2026-11-30'
    )
    assert.equal(
        istanbulDate(new Date('2026-11-30T21:00:00Z'), 0),
        '2026-12-01'
    )
    assert.equal(
        istanbulDate(new Date('2026-11-30T21:00:00Z'), 4),
        '2026-12-05'
    )
})

test('weekdayOf reads the Istanbul calendar day', () => {
    assert.equal(weekdayOf('2026-11-30'), 1)
    assert.equal(weekdayOf('2026-12-05'), 6)
    assert.equal(weekdayOf('2026-12-06'), 0)
})

test('targetDates covers today plus four days, or just the requested date', () => {
    assert.deepEqual(targetDates(NOW), [
        '2026-11-30',
        '2026-12-01',
        '2026-12-02',
        '2026-12-03',
        '2026-12-04',
    ])
    assert.deepEqual(targetDates(NOW, '2026-12-05'), ['2026-12-05'])
})

test('candidateSlots follows the weekday preference order and skips slots without tutors', () => {
    const times = candidateSlots(slots, '2026-12-01', NOW).map(
        slot => slot.slot_time
    )
    assert.deepEqual(times, ['19:00', '19:30'])
})

test('candidateSlots follows the weekend preference order', () => {
    const times = candidateSlots(slots, '2026-12-05', NOW).map(
        slot => slot.slot_time
    )
    assert.deepEqual(times, ['17:00', '17:30'])
})

test('candidateSlots drops slots starting within 90 minutes', () => {
    const lateNow = new Date('2026-11-30T16:31:00Z')
    assert.deepEqual(candidateSlots(slots, '2026-11-30', lateNow), [])
    assert.equal(candidateSlots(slots, '2026-11-30', NOW).length, 1)
})
