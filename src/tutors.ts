import type { Choice, Slot, Tutor } from './types.ts'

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

export interface SlotTutors {
    slot: Slot
    tutors: Tutor[]
}

export function bestFavorite(options: SlotTutors[]): Choice | null {
    let best: (Choice & { rank: number }) | null = null
    for (const { slot, tutors } of options) {
        for (const tutor of tutors) {
            const rank = favoriteRank(tutor)
            if (rank < (best?.rank ?? Infinity)) {
                best = { rank, reason: `favorite #${rank + 1}`, slot, tutor }
            }
        }
    }
    return best
}

export function favoriteRank(tutor: Tutor): number {
    const index = FAVORITE_TUTORS.findIndex(
        favorite => favorite.id === tutor.tutor_account_id
    )
    if (index >= 0) return index
    return tutor.is_favorited ? FAVORITE_TUTORS.length : Infinity
}

export function tutorLabel(tutor: Tutor): string {
    return String(tutor.display_name ?? tutor.name ?? tutor.tutor_account_id)
}
