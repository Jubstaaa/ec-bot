# ec-bot

Books an EnglishCentral Open Talk lesson on the newly opened booking day, for one personal account, and ships as a container image.

## Getting started

Requires Node 26 or newer. The bot has no runtime dependencies, so nothing needs installing to run it.

```sh
EC_EMAIL=you@example.com EC_PASSWORD=change-me node src/main.ts --dry-run
```

`--dry-run` logs the lesson it would book and books nothing.

### Environment

| Variable      | Purpose                                                                                                                  | Example            |
| ------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------ |
| `EC_EMAIL`    | Account email                                                                                                            | `you@example.com`  |
| `EC_PASSWORD` | Account password                                                                                                         | `change-me`        |
| `EC_BOT_ENV`  | Optional path to a dotenv file read when `EC_EMAIL` and `EC_PASSWORD` are not already set (Node's `process.loadEnvFile`) | `/opt/ec-bot/.env` |

Credentials come from the environment only and are never logged.

## Usage

```sh
node src/main.ts [--dry-run] [--date=YYYY-MM-DD]
```

| Option        | Effect                                                                  |
| ------------- | ----------------------------------------------------------------------- |
| `--dry-run`   | Log the slot and tutor that would be booked; book nothing               |
| `--date=DATE` | Handle only that Istanbul calendar day instead of today through today+4 |

Each run looks at today and the next four days in Europe/Istanbul and, for every day without a scheduled lesson:

1. Takes the slots that start more than 90 minutes from now, have a free tutor, and match the weekday plan, in preference order: Monday, Wednesday, Friday 21:00, 21:30, 20:30, 22:00; Tuesday, Thursday 18:30, 19:00, 19:30, 18:00; Saturday, Sunday 17:00, 17:30, 16:30, 18:00.
2. Picks the highest-ranked favorite tutor across those slots (the built-in list first, then tutors the account has favorited). Without a favorite it asks the site for a suggestion for the first matching slot.
3. Books it. The site allows one lesson per day, so a rejection saying the student is not eligible or may book only one is logged and not treated as a failure.

Days with no matching slot are logged and skipped. The process exits with 1 when login fails, a response cannot be parsed, no tutor can be found for a day, or the site rejects a booking for any other reason. Every log line starts with an ISO timestamp.

## Development

```sh
bun install
bun run format:check
bun run lint
bun run typecheck
bun run test
bun run knip
bun run depcruise
bun run jscpd
```

`src/` splits the pure rules (`schedule.ts`, `tutors.ts`, `outcome.ts`, `html.ts`, `cookies.ts`, `config.ts`) from the I/O: `site.ts` talks to the website, `booking.ts` drives a day through a `Site` interface that the tests replace with a fake, and `main.ts` wires them. Tests use `node:test` and the fixtures in `test/fixtures`.

## Deployment

Every merge to `main` builds `ghcr.io/jubstaaa/ec-bot:<full commit sha>` through GitHub Actions after the quality gate, a smoke test and a Trivy scan, pushes it, and releases it on the droplet. Images are pinned by the full sha; there is no `latest`.

The release goes through the droplet's forced command `deploy-app ec-bot` (from [webgooh-stacks](https://github.com/Jubstaaa/webgooh-stacks)): the deploy key can do nothing else. ec-bot is a scheduled job, not a service, so a release only pulls the private image with the workflow's short-lived `GITHUB_TOKEN` and records its tag in `/opt/ec-bot/release.env`; nothing on the droplet logs in to the registry afterwards.

The shared Cronicle runs that tag as the job "EnglishCentral lesson booking" (daily 13:00 Europe/Istanbul). The job lives in webgooh-stacks (`jobs/events/englishcentral-lesson-booking.json` and `jobs/scripts/ec-bot.sh`). `EC_EMAIL` and `EC_PASSWORD` are in `/opt/ec-bot/.env` on the droplet (root, mode 600, no quotes: `docker run --env-file` takes values literally).

GitHub configuration: the `production` environment (deployments from `main` only) holds `DO_HOST`, `DO_USER`, `DO_SSH_KEY` and `DO_KNOWN_HOSTS`.

## License

[MIT](LICENSE)
