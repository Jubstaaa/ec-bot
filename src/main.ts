import { parseArgs } from 'node:util'

import { bookOpenDays } from './booking.ts'
import { loadCredentials } from './config.ts'
import { connect } from './site.ts'

function log(message: string): void {
    process.stdout.write(`${new Date().toISOString()} ${message}\n`)
}

async function run(): Promise<void> {
    const { values } = parseArgs({
        options: {
            'date': { type: 'string' },
            'dry-run': { default: false, type: 'boolean' },
        },
    })
    const site = await connect(loadCredentials())
    log('logged in')
    await bookOpenDays(site, {
        dryRun: values['dry-run'],
        now: new Date(),
        ...(values.date ? { onlyDate: values.date } : {}),
        log,
    })
}

run().catch((error: unknown) => {
    log(`ERROR: ${error instanceof Error ? error.message : String(error)}`)
    process.exit(1)
})
