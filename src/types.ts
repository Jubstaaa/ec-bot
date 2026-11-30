export interface BookResult {
    message?: string
    success: boolean
}

export interface Choice {
    reason: string
    slot: Slot
    tutor: Tutor
}

export interface SessionRow {
    session_datetime_compact: string
    status: string
}

export interface Slot {
    slot_date: string
    slot_display: string
    slot_time: string
    slot_utc: string
    tutor_count: number
}

export interface Suggestion {
    message?: string
    success: boolean
    suggestion?: Tutor
}

export interface Tutor {
    display_name?: string
    is_favorited?: boolean
    name?: string
    tutor_account_id: number
}
