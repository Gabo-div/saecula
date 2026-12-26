# Running Saecula on a server

One Linux server runs everything with Docker Compose: PostgreSQL, Memgraph, the backend, the
site, and Caddy, which receives the visits and renews the HTTPS certificates on its own.

| Address | Goes to |
|---|---|
| `https://<domain>` | The site and the admin panel, with `/api` and `/auth` of the backend |
| `https://api.<domain>` | The backend, for the phone app and MCP |
| `https://www.<domain>` | Redirects to `https://<domain>` |

The commands below are run in this folder, as a user who may use Docker.

## What it needs

- A server with 4 GB of memory and 40 GB of disk, x86 or ARM. Running takes about 350 MB; the
  rest is for building the site.
- [Docker Engine](https://docs.docker.com/engine/install/) 27 or newer, with its Compose plugin.
  Older ones hide the address of the visitors who come through IPv6, and all of them would share
  one limit of sign-in attempts.
- Ports 80 and 443 open.
- DNS records `A` (and `AAAA`, if the server has IPv6) for the domain, `api` and `www`. If they
  are in Cloudflare, use "DNS only": behind its proxy every visitor would have the address of
  Cloudflare, for the same limit.
- A [Resend](https://resend.com) key with the domain verified there. The backend does not start
  without one, because nobody could confirm their email.

## The first time

1. Copy the settings and fill them in:

   ```bash
   cp .env.example .env && chmod 600 .env
   ```

2. Make the server delete its logs after 28 days, as the privacy policy promises. This is for the
   whole server, not only for Saecula:

   ```bash
   sudo install -Dm644 journald.conf /etc/systemd/journald.conf.d/saecula.conf
   sudo systemctl restart systemd-journald
   ```

3. Build and start. The first build takes from 5 to 15 minutes:

   ```bash
   docker compose up -d --build
   ```

4. Load the Bible, the Catechism, the readings, the saints, the pictures and the days. It takes
   about a minute:

   ```bash
   docker compose run --rm content
   ```

   Only once: later it would undo what was changed in the admin panel.

5. Create your account on the site, then make it an admin:

   ```bash
   docker compose exec postgres psql -U saecula -c \
     "UPDATE users SET role = 'admin' WHERE email = 'you@example.com'"
   ```

6. Copy the databases every night. In `/etc/cron.d/saecula`, with the right path:

   ```
   17 3 * * * root /opt/saecula/deploy/backup.sh 2>&1 | systemd-cat -t saecula-backup
   ```

Other services have to know the domain too: the bucket of the pictures must allow `GET` from
`https://<domain>` in its CORS rules, and the Google client needs it among its authorized origins.

## Updating

```bash
git pull
docker compose up -d --build
docker compose restart caddy   # only if the Caddyfile changed
docker image prune -f          # the images it no longer uses
```

The migrations run before the backend starts. `NEXT_PUBLIC_*` values are written into the site
when it is built, so changing `DOMAIN` or `GOOGLE_CLIENT_ID` also needs `--build`.

New readings or days, once their files are in `apps/cli/data` (the USCCB readings always last):

```bash
docker compose run --rm content sh -c 'cli seed --pg-dsn "$POSTGRES_DSN" --neo4j-uri "$NEO4J_URI" \
  --file data/readings_vaticannews.json --file data/readings_usccb.json'
docker compose run --rm content sh -c 'cli daily --pg-dsn "$POSTGRES_DSN" --file data/<days>.json'
```

`cli daily` replaces what the panel saved for the same dates.

## Looking at it

```bash
docker compose ps                    # what is running
docker compose logs -f back          # what the backend says
journalctl -t saecula-backup -n 20   # how the last backups went
```

Nothing warns you when a backup fails: look at that last command from time to time.

## Backups

`backup.sh` leaves a folder per copy in `deploy/backups` and deletes them after 14 days, on the
server and outside. A deleted account is therefore gone from everywhere within the 30 days that
the privacy policy promises; raising `keep_days` above 28 would break that.

If `BACKUP_BUCKET` is set, the copies also go to that bucket. Without it, losing the server loses
everything. It must be a **private** bucket: the one of the pictures is public, and the copies
hold the emails, the notes and the conversations of everybody.

To go back to a copy, which loses everything saved after it and stops the backend for about a minute:

```bash
./restore.sh backups/2027-01-15T031700
```

Accounts deleted after that copy come back with it. Delete them again.

On a new server, do steps 1 to 3 of the first time, bring the copy from the bucket and restore it:

```bash
docker compose run --rm offsite lsf offsite:
docker compose run --rm -v "$PWD/backups:/restore" offsite \
  copy offsite:2027-01-15T031700 /restore/2027-01-15T031700
./restore.sh backups/2027-01-15T031700
```
