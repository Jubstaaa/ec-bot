import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import type { SessionRow } from '../src/types.ts'

import { credentialsFrom } from '../src/config.ts'
import { createJar } from '../src/cookies.ts'
import { loginToken, metaCsrfToken } from '../src/html.ts'
import { isAlreadyBooked, scheduledDates } from '../src/outcome.ts'
import {
    sessionsOf,
    type SessionsResponse,
    slotsOf,
    type SlotsResponse,
    tutorsOf,
    type TutorsResponse,
} from '../src/responses.ts'

const fixture = (name: string) =>
    readFileSync(new URL(`fixtures/${name}`, import.meta.url), 'utf8')

test('loginToken reads the hidden _token of the login form', () => {
    assert.equal(loginToken(fixture('login.html')), 'login-token-1')
    assert.equal(loginToken('<html></html>'), undefined)
})

test('metaCsrfToken reads the csrf-token meta of the schedule page', () => {
    assert.equal(metaCsrfToken(fixture('schedule.html')), 'meta-token-2')
    assert.equal(metaCsrfToken('<html></html>'), undefined)
})

test('the cookie jar keeps the latest value per name and sends them back', () => {
    const jar = createJar()
    jar.absorb(['a=1; Path=/; HttpOnly', 'b=x=y; Secure'])
    jar.absorb(['a=2; Path=/'])
    assert.equal(jar.header(), 'a=2; b=x=y')
    assert.equal(jar.get('b'), 'x=y')
    assert.equal(jar.get('c'), undefined)
})

test('scheduledDates keeps the day of Scheduled sessions only', () => {
    const { data } = JSON.parse(fixture('sessions.json')) as {
        data: SessionRow[]
    }
    assert.deepEqual([...scheduledDates(data)], ['2026-11-30'])
})

test('isAlreadyBooked matches the two one-lesson-a-day rejections', () => {
    assert.equal(isAlreadyBooked('ONLYONE per day'), true)
    assert.equal(isAlreadyBooked('student NotEligible'), true)
    assert.equal(isAlreadyBooked('server error'), false)
    assert.equal(isAlreadyBooked(undefined), false)
})

test('credentialsFrom needs both variables', () => {
    assert.deepEqual(
        credentialsFrom({ EC_EMAIL: 'a@b.c', EC_PASSWORD: 'pw' }),
        {
            email: 'a@b.c',
            password: 'pw',
        }
    )
    assert.equal(credentialsFrom({ EC_EMAIL: 'a@b.c' }), null)
    assert.equal(credentialsFrom({}), null)
})

test('slotsOf unwraps the slots of the available-slots response', () => {
    const response = JSON.parse(fixture('slots.json')) as SlotsResponse
    assert.equal(slotsOf(response).length, 6)
})

test('sessionsOf accepts both the wrapped and the bare list shape', () => {
    const wrapped = JSON.parse(fixture('sessions.json')) as SessionsResponse
    const bare = JSON.parse(fixture('sessions-array.json')) as SessionRow[]
    assert.equal(sessionsOf(wrapped).length, 2)
    assert.equal(sessionsOf(bare).length, 1)
})

test('tutorsOf returns the tutors, or an empty list when the key is missing', () => {
    const list = JSON.parse(fixture('tutors-list.json')) as TutorsResponse
    const none = JSON.parse(fixture('tutors-none.json')) as TutorsResponse
    assert.equal(tutorsOf(list).length, 2)
    assert.deepEqual(tutorsOf(none), [])
})
