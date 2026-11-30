export interface Credentials {
    email: string
    password: string
}

export function credentialsFrom(env: NodeJS.ProcessEnv): Credentials | null {
    const email = env.EC_EMAIL
    const password = env.EC_PASSWORD
    return email && password ? { email, password } : null
}

export function loadCredentials(): Credentials {
    const envFile = process.env.EC_BOT_ENV
    if (!credentialsFrom(process.env) && envFile) process.loadEnvFile(envFile)
    const credentials = credentialsFrom(process.env)
    if (!credentials) throw new Error('EC_EMAIL / EC_PASSWORD missing')
    return credentials
}
