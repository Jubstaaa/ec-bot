export interface CookieJar {
    absorb(setCookies: string[]): void
    get(name: string): string | undefined
    header(): string
}

export function createJar(): CookieJar {
    const cookies = new Map<string, string>()
    return {
        absorb(setCookies) {
            for (const setCookie of setCookies) {
                const pair = setCookie.split(';')[0] ?? ''
                const equals = pair.indexOf('=')
                cookies.set(
                    pair.slice(0, equals).trim(),
                    pair.slice(equals + 1).trim()
                )
            }
        },
        get(name) {
            return cookies.get(name)
        },
        header() {
            return [...cookies]
                .map(([name, value]) => `${name}=${value}`)
                .join('; ')
        },
    }
}
