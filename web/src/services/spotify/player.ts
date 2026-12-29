import { getValidAccessToken } from './tokens'
import { pollPlaybackState } from './polling'

/** One player command, then a re-poll once Spotify has caught up. A failed
 *  command (offline, no active device) changes nothing, and the poll shows
 *  the real state. */
async function command(method: 'PUT' | 'POST', path: string, settleMs = 200): Promise<void> {
  try {
    const token = await getValidAccessToken()
    if (!token) return
    const res = await fetch(`https://api.spotify.com/v1/me/player/${path}`, { method, headers: { Authorization: `Bearer ${token}` } })
    if (!res.ok) console.warn(`[spotify] ${path} failed: ${res.status}`)
  } catch (err) {
    console.warn(`[spotify] ${path} failed:`, err)
  }
  setTimeout(pollPlaybackState, settleMs)
}

export const play = () => command('PUT', 'play')
export const pause = () => command('PUT', 'pause')
export const nextTrack = () => command('POST', 'next', 500)
export const previousTrack = () => command('POST', 'previous', 500)
export const seek = (ms: number) => command('PUT', `seek?position_ms=${Math.max(0, Math.round(ms))}`)
export const toggleShuffle = (on: boolean) => command('PUT', `shuffle?state=${on}`)
