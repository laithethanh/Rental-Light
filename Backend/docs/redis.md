# Redis configuration

Redis is a required backend dependency. Configure `REDIS_URL` in the backend `.env` file; development defaults to `redis://127.0.0.1:6379`.

## Start Redis locally

With Docker installed and its daemon running:

```powershell
docker run --detach --name rms-redis --restart unless-stopped --publish 127.0.0.1:6379:6379 redis:7-alpine
```

Then configure:

```dotenv
REDIS_URL=redis://127.0.0.1:6379/0
REDIS_KEY_PREFIX=rms:
REDIS_CONNECT_TIMEOUT_MS=10000
```

To stop/start the same container later, use `docker stop rms-redis` and `docker start rms-redis`.

## Production

- Provide one shared Redis endpoint to every backend instance. Do not use a process-local Redis container or a different Redis database per instance.
- Use a private network, authentication/ACLs, and TLS where supported by the hosting provider. Do not expose Redis directly to the public internet.
- Set `REDIS_URL` explicitly in production. The application refuses to start without it.
- Keep the `REDIS_KEY_PREFIX` unique when multiple applications share a Redis deployment.
- Redis availability is required at startup. The health endpoint reports the Redis status, and the application does not silently fall back to local memory or MySQL.

## Data placement

| Data | Storage | Expiration / behavior |
| --- | --- | --- |
| RBAC access snapshots | Redis | Configured RBAC TTL; invalidated across backend instances when roles or account status change. |
| Rate-limit counters | Redis | Expire automatically at the end of each rate-limit window. |
| OTP challenges and failed attempts | Redis | OTP TTL plus a short expiry-error retention window; OTP hashes are stored, not plaintext codes. |
| OTP resend cooldown and daily-send counters | Redis | Cooldown TTL and a rolling 24-hour send window. |
| Sessions and refresh tokens | MySQL | Unchanged; these remain persisted in the relational database. |

After Redis restarts, RBAC snapshots are rebuilt from MySQL. Active OTPs and rate-limit counters may be lost, so users may need to request a new OTP and rate limits start with empty counters. Session and refresh-token records remain in MySQL.
