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

Every merge to `main` builds `ghcr.io/jubstaaa/ec-bot:<full commit sha>` through GitHub Actions after the quality gate, a smoke test and a Trivy scan. Images are pinned by the full sha; there is no `latest`.

The droplet runs the pinned image from the shared Cronicle as the job "EnglishCentral lesson booking" (daily 13:00 Europe/Istanbul). The job lives in [webgooh-stacks](https://github.com/Jubstaaa/webgooh-stacks) (`jobs/events/englishcentral-lesson-booking.json` and `jobs/scripts/ec-bot.sh`).

### Cutover from the script directory to the image

Nothing below touches the old directory `/opt/cronicle/data/scripts/ec-bot`, so it keeps working until the Cronicle job is switched.

One-time, on the droplet as root:

1. Let Docker pull the private image: create a classic personal access token with only `read:packages` and run `docker login ghcr.io -u Jubstaaa` (the token is stored in `/root/.docker/config.json`). Alternatively make the package public in its GitHub settings; the image holds code only, no credentials.
2. Copy the credentials next to the image's name, readable by root only:

    ```sh
    install -d -m 700 /opt/ec-bot
    install -m 600 /opt/cronicle/data/scripts/ec-bot/.env /opt/ec-bot/.env
    ```

    `docker run --env-file` takes values literally, so `EC_EMAIL=...` and `EC_PASSWORD=...` must have no surrounding quotes. Remove them if the old file has any.

For each release, with `SHA` set to the full commit sha of the `main` commit whose workflow run succeeded:

1. Pull it: `docker pull ghcr.io/jubstaaa/ec-bot:$SHA`
2. Dry run (logs in to the real site, books nothing): `docker run --rm --init --env-file /opt/ec-bot/.env ghcr.io/jubstaaa/ec-bot:$SHA --dry-run`
3. Real run (safe to repeat: days that already have a lesson are skipped): `docker run --rm --init --env-file /opt/ec-bot/.env ghcr.io/jubstaaa/ec-bot:$SHA`

To make Cronicle use the image, change the event the way the "droplet backup" event runs on the host over ssh, in a pull request to webgooh-stacks (not applied by hand):

- `jobs/events/englishcentral-lesson-booking.json`: set `plugin` to `sshplug` and `params` to `{ "script_file": "scripts/ec-bot.sh", "ssh_cmd": "bash -", "ssh_host": "sftp://root@host.docker.internal:22?privateKey=/opt/cronicle/data/.ssh/host_key" }`, as in `droplet-backup.json`; the `annotate` and `json` params belong to shellplug, so drop them. Keep title, timing, retries and timeout.
- `jobs/scripts/ec-bot.sh`:

    ```bash
    #!/bin/bash
    echo "trap: kill $$"
    exec docker run --rm --init --env-file /opt/ec-bot/.env ghcr.io/jubstaaa/ec-bot:<full sha>
    ```

After the sync, run the job once from the Cronicle UI and check the log: each line carries its own timestamp, so annotation is not needed.

Moving to a newer release means changing the sha in `jobs/scripts/ec-bot.sh` through a webgooh-stacks pull request, after the dry run above.

### Rollback

- To an older image: put its sha back in `jobs/scripts/ec-bot.sh` (every merged commit keeps its image).
- To the old script: revert the webgooh-stacks pull request that switched the event, so the job runs `/opt/cronicle/data/scripts/ec-bot/ec-bot.mjs` again. Keep that directory for about a week after the cutover before deleting it; `/opt/ec-bot` can stay or be removed.

## License

[MIT](LICENSE)
