// This device's storage. Private mode and full storage throw; losing a
// remembered setting is fine, breaking the page over it is not.

export function readStored(key: string): string | null {
  try { return localStorage.getItem(key) } catch { return null }
}

/** null removes the key. */
export function writeStored(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch { /* not remembered, nothing else */ }
}
