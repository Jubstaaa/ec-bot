import type { SessionRow } from './types.ts'

const DATE_LENGTH = 10
const ALREADY_BOOKED = /NOTELIGIBLE|ONLYONE/i

export function isAlreadyBooked(message: string | undefined): boolean {
    return ALREADY_BOOKED.test(message ?? '')
}

export function scheduledDates(rows: SessionRow[]): Set<string> {
    return new Set(
        rows
            .filter(row => row.status === 'Scheduled')
            .map(row => row.session_datetime_compact.slice(0, DATE_LENGTH))
    )
}
