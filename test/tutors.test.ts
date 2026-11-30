import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Slot } from '../src/types.ts'

import { bestFavorite, favoriteRank, tutorLabel } from '../src/tutors.ts'

const slotA = { slot_utc: 'a' } as Slot
const slotB = { slot_utc: 'b' } as Slot

test('favoriteRank orders the listed favorites, then site favorites, then the rest', () => {
    assert.equal(favoriteRank({ tutor_account_id: 15501588 }), 0)
    assert.equal(favoriteRank({ tutor_account_id: 15040208 }), 7)
    assert.equal(favoriteRank({ is_favorited: true, tutor_account_id: 99 }), 8)
    assert.equal(favoriteRank({ tutor_account_id: 99 }), Infinity)
})

test('bestFavorite picks the lowest rank across slots and keeps the first slot on a tie', () => {
    const choice = bestFavorite([
        { slot: slotA, tutors: [{ tutor_account_id: 14252801 }] },
        { slot: slotB, tutors: [{ tutor_account_id: 14252801 }] },
    ])
    assert.ok(choice)
    assert.equal(choice.slot, slotA)
    assert.equal(choice.reason, 'favorite #2')
})

test('bestFavorite returns null when nobody is a favorite', () => {
    assert.equal(
        bestFavorite([{ slot: slotA, tutors: [{ tutor_account_id: 5 }] }]),
        null
    )
})

test('tutorLabel prefers display_name, then name, then the id', () => {
    assert.equal(
        tutorLabel({ display_name: 'A', name: 'B', tutor_account_id: 1 }),
        'A'
    )
    assert.equal(tutorLabel({ name: 'B', tutor_account_id: 1 }), 'B')
    assert.equal(tutorLabel({ tutor_account_id: 1 }), '1')
})
