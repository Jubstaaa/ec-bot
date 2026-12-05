import { parse } from 'node-html-parser'

export function loginToken(html: string): string | undefined {
    return parse(html)
        .querySelector('input[name="_token"]')
        ?.getAttribute('value')
}

export function metaCsrfToken(html: string): string | undefined {
    return parse(html)
        .querySelector('meta[name="csrf-token"]')
        ?.getAttribute('content')
}
