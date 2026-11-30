import type { SessionRow, Slot, Tutor } from './types.ts'

export interface SessionsResponse {
    data: SessionRow[]
}

export interface SlotsResponse {
    slots: Slot[]
}

export interface TutorsResponse {
    tutors?: Tutor[]
}

export function sessionsOf(
    response: SessionRow[] | SessionsResponse
): SessionRow[] {
    return Array.isArray(response) ? response : response.data
}

export function slotsOf(response: SlotsResponse): Slot[] {
    return response.slots
}

export function tutorsOf(response: TutorsResponse): Tutor[] {
    return response.tutors ?? []
}
