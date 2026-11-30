export function loginToken(html: string): string | undefined {
    return /name="_token"\s+value="([^"]+)"/.exec(html)?.[1]
}

export function metaCsrfToken(html: string): string | undefined {
    return /name="csrf-token"\s+content="([^"]+)"/.exec(html)?.[1]
}
