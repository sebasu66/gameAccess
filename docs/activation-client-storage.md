# Client activation storage

The server returns `cacheable` on both activation redemption and status. It is true only for ordinary database-issued keys and false for private JSON courtesy keys. Missing policy is treated as nonpersistent.

- Ordinary Windows sessions and their entered key share one DPAPI-encrypted record under the current Windows account. The browser preview persists ordinary access in localStorage.
- Courtesy access (2026-12-03, Seba): the entered key is never passed to native storage, but in the Windows app the **session token** is saved in the same DPAPI record (no key). The token is tied to the installation and expires with the server's own date, so restarting the app does not ask for the key again. The browser preview keeps courtesy access in memory only. Pass-display metadata stays removed.
- Native provider requests obtain the same session through read_session.
- If the server rejects the saved token (expired or revoked), it is cleared and the key is asked for again.
- Legacy ordinary token-only records remain readable; their original key cannot be recovered, and My pass explains that instead of inventing a key.
- Expiry/revocation clears the saved key and token and hides My pass. Expiry display metadata for ordinary passes remains available to the login screen.

Deploy the updated API and rebuilt desktop client together. This policy cannot change storage behavior in already-installed older clients.

## Access tier and manual PLUS payments

Both redemption and status expose access_tier (base or plus), supplied by the server. The frontend exposes getActivationTier() and activation change notifications for future feature controls. Ordinary monthly legacy keys migrate to PLUS; hourly legacy keys migrate to BASE. Private JSON courtesy entries may explicitly include access_tier; omitted values default to BASE.

The admin console issues keys with an explicit date/time and tier. Dates entered in the administrator's local timezone are sent as UTC instants. Existing duration-based API issuance remains compatible with the free ad flow; successful activation always has an absolute expiry.

After confirming a payment outside GameAccess, use the PLUS renewal form to extend the same key's expiry. The authenticated POST /admin/access-keys/{id}/renew endpoint rejects revoked keys, BASE keys, naive/past timestamps and dates that shorten the existing expiry. Renewing an expired PLUS key permits its holder to activate again using the same key. No payment provider integration or automatic payment detection is implied.

The active app rechecks status every minute, so renewals and tier changes reach the running client. Actual premium operations must enforce access_tier at their server boundary when those features are added.
