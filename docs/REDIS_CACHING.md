# Redis Caching

## Architecture

Redis is an optional cache-aside layer for selected successful JSON `GET`
responses. MongoDB remains the source of truth. If `REDIS_URL` is unset, Redis
cannot connect, a Redis command fails, or a cache value is malformed, the
request continues to the existing controller and MongoDB path.

The backend creates one Redis client in `server/services/redisCache.js`.
`server.js` connects it after MongoDB and closes it during graceful shutdown.
The client disables its offline command queue, uses bounded connection and
command timeouts, and applies capped reconnect backoff. Redis configuration or
connection errors are logged without exposing the URL or credentials and do
not prevent the API from starting.

Responses are cached only for `GET`, only after a successful 2xx JSON response,
and only when `success` is not `false`. A request with `Cache-Control: no-cache`
bypasses the cache. No Redis cache is used to make payment, financial, order,
inventory, room, table, or booking decisions.

## Configuration

Set these variables in the backend environment:

| Variable | Required | Purpose |
| --- | --- | --- |
| `REDIS_URL` | No | Redis connection URL. Unset means caching is disabled. |
| `CACHE_KEY_SECRET` | No | Secret HMAC salt for request-key hashing. If unset, the customer JWT secret is used. |

Use a long, random `CACHE_KEY_SECRET` shared by all backend instances. Do not
commit actual secrets or expose `REDIS_URL` to clients. `server/.env.example`
contains commented optional settings.

## Cache keys and TTLs

Keys use the `foodmitra:v1:public:` prefix. The route namespace and, where
applicable, vendor scope are followed by an HMAC-SHA256 digest of stable,
sorted request parameters. Raw query values are therefore not stored in Redis
keys.

| Data | Namespaces | TTL |
| --- | --- | ---: |
| Customer categories | `customer-categories` | 300 seconds |
| Vendor global categories | `vendor-global-categories` | 300 seconds |
| Vendor menu | `vendor-menu:<vendorId>` | 45 seconds |
| Customer dish discovery | `customer-dishes` | 30 seconds |
| Nearby and filtered vendor discovery | `nearby-vendors`, `filtered-vendors` | 20 seconds |
| Fast delivery vendors | `fast-vendors` | 20 seconds |
| Top vendors | `top-vendors` | 30 seconds |
| Service-area coverage result | `service-area-coverage` | 60 seconds |

Location discovery coordinates are normalized to five decimal places before
key generation; the service-area coverage check uses six. The normalized values
are HMACed and are not written as plaintext key components. Other request
filters and pagination are included in each request digest.

The public vendor profile endpoint is intentionally not cached because its
current controller returns a broad vendor document. Admin dashboard metrics
and sensitive or user-specific responses are also excluded.

## Invalidation

Successful writes trigger best-effort invalidation after the HTTP response
finishes. Failed writes and `GET` requests do not invalidate:

| Change | Invalidated cache |
| --- | --- |
| Vendor menu item, vendor category, or menu import mutation | That vendor's menu and customer dish discovery |
| Vendor public/profile, location, approval, activation, or availability change | That vendor's menu, customer dishes, and vendor discovery results |
| Global category mutation | Customer/global categories, vendor menus, and customer dishes |
| Service-area mutation | Nearby/filtered/fast/top vendor results and coverage checks |

Invalidation uses Redis `SCAN` with prefix matching and batched deletes; it
does not use blocking `KEYS`. Failures are logged. If Redis itself is
unavailable during invalidation, existing cache entries can remain until their
TTL expires. TTLs therefore also bound staleness during an outage.

## Monitoring

The admin-authenticated endpoint
`GET /api/2026/admin/dashboard/cache/status` reports in-process cache metrics:
enabled/connected state, read hits and misses, bypasses, writes, invalidated
keys, errors, invalid JSON, and average origin response time for cache-eligible
responses. It does not return Redis connection settings or secrets.

Redis connection, reconnect, cache operation, invalidation, and malformed JSON
events are logged with structured event names. Metrics are process-local and
are not aggregated across multiple Node workers or instances.

## Failure handling and critical workflows

- Redis reads and writes have a 100 ms timeout. A failure falls back to the
  controller rather than returning an error-shaped cache result.
- Invalid JSON is treated as a miss and the bad entry is deleted.
- The Redis client reconnects with capped exponential backoff; the API does not
  wait for Redis to recover.
- Checkout continues to use the existing MongoDB serviceability validation.
  Discovery cache contents are not accepted as checkout authorization.
- Payment/provider status, settlements, COD collections/deposits, refunds,
  order assignment, inventory, and booking availability/confirmation are not
  cached or changed by this work.

## Performance and deployment notes

No measured performance improvement is claimed: a Redis-backed benchmark and
production workload measurements were not available during implementation.
Cache hit/miss and origin latency metrics are provided to support later
measurement. Existing indexes were reviewed; no MongoDB indexes were added
without query-plan or workload evidence.

Deployments may run without Redis, but caching will remain disabled until a
reachable Redis service and `REDIS_URL` are configured. Configure Redis
availability, authentication, TLS, memory limits, eviction policy, and network
access according to the deployment environment. Monitor Redis memory and the
admin cache status endpoint after rollout.

## Validation and known limitations

`server/tests/redisCache.test.js` covers cache hit/miss, TTL expiry, malformed
JSON, unavailable Redis fallback, location-key privacy, vendor isolation,
write invalidation, and response invalidation behavior. These unit tests use a
fake Redis client; they do not prove behavior against a live Redis service or
provide a performance benchmark.

Redis invalidation is best-effort and distributed cache metrics are not
aggregated. The vendor profile endpoint remains uncached pending a safe public
response projection. The implementation intentionally adds no critical-path
Redis dependency.
