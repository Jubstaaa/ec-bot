import makeFetchCookie from 'fetch-cookie'
import { CookieJar } from 'tough-cookie'

import type { Site } from './booking.ts'
import type { Credentials } from './config.ts'
import type { BookResult, SessionRow, Suggestion } from './types.ts'

import { loginToken, metaCsrfToken } from './html.ts'
import {
    sessionsOf,
    type SessionsResponse,
    slotsOf,
    type SlotsResponse,
    tutorsOf,
    type TutorsResponse,
} from './responses.ts'

const BASE_URL = 'https://ecdashboard.codivalab.com'
const SESSIONS_TAKE = '30'

interface Session {
    csrf: string
    fetch: typeof fetch
}

export async function connect(credentials: Credentials): Promise<Site> {
    const session = await login(credentials)
    return {
        async availableSlots() {
            const data = await api<SlotsResponse>(
                session,
                '/transactions/get-available-slots'
            )
            return slotsOf(data)
        },
        book(slot, tutor) {
            return api<BookResult>(session, '/transactions/book-session', {
                slot: slot.slot_utc,
                tutor_account_id: tutor.tutor_account_id,
            })
        },
        async sessions() {
            const query = new URLSearchParams({
                sort: JSON.stringify([
                    { desc: true, selector: 'session_start_time' },
                ]),
                take: SESSIONS_TAKE,
            })
            const data = await api<SessionRow[] | SessionsResponse>(
                session,
                `/transactions/get-sessions?${query.toString()}`
            )
            return sessionsOf(data)
        },
        async slotTutors(slot) {
            const data = await api<TutorsResponse>(
                session,
                `/transactions/get-slot-tutors?slot=${encodeURIComponent(slot.slot_utc)}`
            )
            return tutorsOf(data)
        },
        suggestion(slot) {
            return api<Suggestion>(
                session,
                '/transactions/get-slot-suggestion',
                {
                    exclude_ids: [],
                    slot: slot.slot_utc,
                }
            )
        },
    }
}

async function api<T>(
    session: Session,
    path: string,
    payload?: object
): Promise<T> {
    const response = await session.fetch(BASE_URL + path, {
        headers: {
            'accept': 'application/json',
            'x-csrf-token': session.csrf,
            ...(payload ? { 'content-type': 'application/json' } : {}),
        },
        method: payload ? 'POST' : 'GET',
        ...(payload ? { body: JSON.stringify(payload) } : {}),
    })
    const data = (await response.json().catch(() => null)) as null | T
    if (!data) throw new Error(`${path} → HTTP ${response.status}`)
    return data
}

async function login(credentials: Credentials): Promise<Session> {
    const fetchWithCookies = makeFetchCookie(fetch, new CookieJar())

    const loginPage = await fetchWithCookies(`${BASE_URL}/login`, {
        redirect: 'manual',
    })
    const token = loginToken(await loginPage.text())
    if (!token) throw new Error('CSRF _token not found on /login')

    const response = await fetchWithCookies(`${BASE_URL}/login`, {
        body: new URLSearchParams({
            _token: token,
            email: credentials.email,
            password: credentials.password,
            remember: 'on',
        }),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        method: 'POST',
        redirect: 'manual',
    })

    const location = response.headers.get('location') ?? ''
    if (location.includes('/login')) {
        throw new Error('Login rejected — check credentials')
    }
    if (response.status !== 302) {
        throw new Error(`Unexpected login status ${response.status}`)
    }

    const schedule = await fetchWithCookies(`${BASE_URL}/schedule`)
    const csrf = metaCsrfToken(await schedule.text())
    if (!csrf) throw new Error('csrf-token meta not found on /schedule')

    return { csrf, fetch: fetchWithCookies }
}
