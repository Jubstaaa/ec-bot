import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const BASE = 'https://ecdashboard.codivalab.com'
const ENV_CANDIDATES = [
    process.env.EC_BOT_ENV,
    join(dirname(fileURLToPath(import.meta.url)), '.env'),
    join(homedir(), '.ec-bot', '.env'),
].filter(Boolean)

const POOL_DAY = ['21:00', '21:30', '20:30', '22:00']
const HOME_DAY = ['18:30', '19:00', '19:30', '18:00']
const WEEKEND = ['17:00', '17:30', '16:30', '18:00']

const WEEKLY_PLAN = {
    1: POOL_DAY,
    2: HOME_DAY,
    3: POOL_DAY,
    4: HOME_DAY,
    5: POOL_DAY,
    6: WEEKEND,
    0: WEEKEND,
}

const FAVORITE_TUTORS = [
    { id: 15501588, name: 'Mariam' },
    { id: 14252801, name: 'Syla' },
    { id: 13839479, name: 'Jaz' },
    { id: 11492762, name: 'Ash' },
    { id: 10669606, name: 'Pau' },
    { id: 14320349, name: 'Zie' },
    { id: 12507808, name: 'Queeny' },
    { id: 15040208, name: 'Shann' },
]

const DAYS_AHEAD = 4
const MIN_LEAD_MS = 90 * 60 * 1000
const DRY_RUN = process.argv.includes('--dry-run')
const TARGET_DATE_ARG = process.argv.find(a => a.startsWith('--date='))?.slice(7)

const log = (...a) => console.log(new Date().toISOString(), ...a)

function loadEnv() {
    if (process.env.EC_EMAIL && process.env.EC_PASSWORD) return process.env

    const path = ENV_CANDIDATES.find(existsSync)
    if (!path) throw new Error(`no .env found in ${ENV_CANDIDATES.join(', ')}`)

    const env = {}
    for (const line of readFileSync(path, 'utf8').split('\n')) {
        const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)$/)
        if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '')
    }
    if (!env.EC_EMAIL || !env.EC_PASSWORD) throw new Error(`EC_EMAIL / EC_PASSWORD missing in ${path}`)
    return env
}

function createJar() {
    const jar = new Map()
    return {
        absorb(res) {
            for (const c of res.headers.getSetCookie()) {
                const [pair] = c.split(';')
                const i = pair.indexOf('=')
                jar.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim())
            }
        },
        header() {
            return [...jar].map(([k, v]) => `${k}=${v}`).join('; ')
        },
        xsrf() {
            const v = jar.get('XSRF-TOKEN')
            return v ? decodeURIComponent(v) : null
        },
    }
}

async function login(env) {
    const jar = createJar()

    const loginPage = await fetch(`${BASE}/login`, { redirect: 'manual' })
    jar.absorb(loginPage)
    const html = await loginPage.text()
    const token = html.match(/name="_token"\s+value="([^"]+)"/)?.[1]
    if (!token) throw new Error('CSRF _token not found on /login')

    const body = new URLSearchParams({ _token: token, email: env.EC_EMAIL, password: env.EC_PASSWORD, remember: 'on' })
    const res = await fetch(`${BASE}/login`, {
        method: 'POST',
        redirect: 'manual',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', cookie: jar.header() },
        body,
    })
    jar.absorb(res)

    const location = res.headers.get('location') || ''
    if (location.includes('/login')) throw new Error('Login rejected — check credentials')
    if (res.status !== 302) throw new Error(`Unexpected login status ${res.status}`)

    const schedule = await fetch(`${BASE}/schedule`, { headers: { cookie: jar.header() } })
    jar.absorb(schedule)
    const csrf = (await schedule.text()).match(/name="csrf-token"\s+content="([^"]+)"/)?.[1]
    if (!csrf) throw new Error('csrf-token meta not found on /schedule')

    return { jar, csrf }
}

async function api(session, path, payload) {
    const res = await fetch(BASE + path, {
        method: payload ? 'POST' : 'GET',
        headers: {
            accept: 'application/json',
            'x-csrf-token': session.csrf,
            cookie: session.jar.header(),
            ...(payload ? { 'content-type': 'application/json' } : {}),
        },
        ...(payload ? { body: JSON.stringify(payload) } : {}),
    })
    session.jar.absorb(res)
    const data = await res.json().catch(() => null)
    if (!data) throw new Error(`${path} → HTTP ${res.status}`)
    return data
}

const ISTANBUL_PARTS = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
})

function istanbulDate(daysAhead) {
    const parts = Object.fromEntries(
        ISTANBUL_PARTS.formatToParts(new Date(Date.now() + daysAhead * 86400000)).map(p => [p.type, p.value]),
    )
    return `${parts.year}-${parts.month}-${parts.day}`
}

function weekdayOf(isoDate) {
    const d = new Date(`${isoDate}T12:00:00+03:00`)
    return d.getUTCDay()
}

function candidateSlots(slots, isoDate) {
    const preferences = WEEKLY_PLAN[weekdayOf(isoDate)]
    if (!preferences) throw new Error(`no plan for ${isoDate}`)
    const earliest = Date.now() + MIN_LEAD_MS
    const onDate = slots.filter(s => s.slot_date === isoDate && new Date(s.slot_utc).getTime() > earliest)
    return preferences
        .map(time => onDate.find(s => s.slot_time === time && s.tutor_count > 0))
        .filter(Boolean)
}

function favoriteRank(tutor) {
    const i = FAVORITE_TUTORS.findIndex(f => f.id === tutor.tutor_account_id)
    if (i >= 0) return i
    return tutor.is_favorited ? FAVORITE_TUTORS.length : Infinity
}

async function pickFavorite(session, candidates) {
    let best = null
    for (const slot of candidates) {
        const { tutors = [] } = await api(session, `/transactions/get-slot-tutors?slot=${encodeURIComponent(slot.slot_utc)}`)
        for (const tutor of tutors) {
            const rank = favoriteRank(tutor)
            if (rank < (best?.rank ?? Infinity)) best = { slot, tutor, rank, reason: `favorite #${rank + 1}` }
        }
    }
    return best
}

async function pickSuggested(session, slot, targetDate) {
    const suggestion = await api(session, '/transactions/get-slot-suggestion', { slot: slot.slot_utc, exclude_ids: [] })
    if (!suggestion.success || !suggestion.suggestion) {
        log(`${targetDate}: no instructor suggestion — ${suggestion.message}`)
        return null
    }
    return { slot, tutor: suggestion.suggestion, reason: 'site suggestion' }
}

async function scheduledDates(session) {
    const query = new URLSearchParams({
        sort: JSON.stringify([{ selector: 'session_start_time', desc: true }]),
        take: '30',
    })
    const data = await api(session, `/transactions/get-sessions?${query}`)
    const rows = data.data ?? data
    return new Set(rows.filter(r => r.status === 'Scheduled').map(r => r.session_datetime_compact.slice(0, 10)))
}

async function bookDate(session, slots, targetDate) {
    const candidates = candidateSlots(slots, targetDate)
    if (!candidates.length) {
        log(`${targetDate}: no slot matched the plan`)
        return true
    }

    const choice = (await pickFavorite(session, candidates)) ?? (await pickSuggested(session, candidates[0], targetDate))
    if (!choice) return false
    const { slot, tutor, reason } = choice
    log(`${targetDate}: ${slot.slot_display} with ${tutor.display_name ?? tutor.name ?? tutor.tutor_account_id} (${tutor.tutor_account_id}, ${reason})`)

    if (DRY_RUN) {
        log(`${targetDate}: dry run — nothing booked`)
        return true
    }

    const result = await api(session, '/transactions/book-session', {
        slot: slot.slot_utc,
        tutor_account_id: tutor.tutor_account_id,
    })
    if (result.success) {
        log(`${targetDate}: booked — ${result.message}`)
        return true
    }
    log(`${targetDate}: rejected — ${result.message}`)
    return /NOTELIGIBLE|ONLYONE/i.test(result.message || '')
}

async function run() {
    const session = await login(loadEnv())
    log('logged in')

    const booked = await scheduledDates(session)
    const { slots } = await api(session, '/transactions/get-available-slots')
    log(`${slots.length} slots visible, already scheduled: ${[...booked].sort().join(', ') || 'none'}`)

    const targets = TARGET_DATE_ARG
        ? [TARGET_DATE_ARG]
        : Array.from({ length: DAYS_AHEAD + 1 }, (_, i) => istanbulDate(i))

    let ok = true
    for (const date of targets) {
        if (booked.has(date)) continue
        if (!(await bookDate(session, slots, date))) ok = false
    }
    if (!ok) throw new Error('at least one booking failed unexpectedly')
}

run().catch(err => {
    log('ERROR:', err.message)
    process.exit(1)
})
