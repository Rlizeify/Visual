// Spotify access tokens: hands out a valid one, refreshing as needed.
// Storage is tokenStore.ts.

import { CLIENT_ID } from './auth'
import {
  clearLocal,
  disconnect,
  getAccessToken,
  getExpiresAtMs,
  getRefreshToken,
  notifyRefreshInvalid,
  reloadRefreshToken,
  updateAccess,
} from './tokenStore'

// Trigger a proactive refresh when the access token has less than this
// many ms of life left. Spotify access tokens are 1h; 60s of slack is
// enough to absorb network latency and clock drift without burning
// refreshes on every call.
const REFRESH_SKEW_MS = 60_000

// Dedup concurrent refreshes — polling, player actions, and seek can
// all hit the same expiry window at once. Without this, we'd race
// multiple refresh requests and the second one might find the
// refresh_token already rotated.
let inFlightRefresh: Promise<string | null> | null = null

/** A fresh access token, or null: either the link is gone (isUnlinked) or
 *  Spotify couldn't be reached and it is worth trying again. */
export function refreshToken(): Promise<string | null> {
  inFlightRefresh ??= refresh().finally(() => { inFlightRefresh = null })
  return inFlightRefresh
}

async function refresh(): Promise<string | null> {
  const stored = getRefreshToken()
  if (!stored) return null
  const res = await requestToken(stored)
  if (res.ok) return accept(res)
  // 400 / 401: this refresh token is no longer valid. Anything else is an outage.
  if (res.status !== 400 && res.status !== 401) return null

  // Another device may have refreshed since, which replaces the token.
  // Only when the saved one fails too is the link really gone.
  const newer = await reloadRefreshToken()
  if (newer.error) return null
  if (newer.token && newer.token !== stored) {
    const retry = await requestToken(newer.token)
    if (retry.ok) return accept(retry)
    if (retry.status !== 400 && retry.status !== 401) return null
  }
  notifyRefreshInvalid()
  return null
}

function requestToken(refresh_token: string): Promise<Response> {
  return fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, grant_type: 'refresh_token', refresh_token }),
  })
}

async function accept(res: Response): Promise<string | null> {
  const data = await res.json()
  if (!data.access_token || typeof data.expires_in !== 'number') return null
  updateAccess(data.access_token, new Date(Date.now() + data.expires_in * 1000).toISOString(), data.refresh_token)
  return data.access_token as string
}

/** No Spotify account linked (any more). */
export function isUnlinked(): boolean {
  return getRefreshToken() === null
}

/**
 * Returns a usable access token, refreshing proactively if expiry is
 * within REFRESH_SKEW_MS. Returns null if there's no token at all or
 * if the refresh fails terminally (notifyRefreshInvalid will already
 * have fired in the latter case).
 */
export async function getValidAccessToken(): Promise<string | null> {
  const token = getAccessToken()
  const expiresAt = getExpiresAtMs()
  if (!token) return null
  if (expiresAt != null && expiresAt - Date.now() > REFRESH_SKEW_MS) {
    return token
  }
  return refreshToken()
}

/**
 * Sign-out cleanup. Clears in-memory tokens only — the Supabase row
 * persists so the user is still Spotify-linked when they sign back in.
 * To fully unlink, call `disconnectSpotify()`.
 */
export function clearAuth(): void {
  clearLocal()
}

/** Full Spotify unlink — deletes Supabase row + clears in-memory state. */
export const disconnectSpotify = disconnect
