// Offline assignment data kept in this browser. Every key ends with the
// user's id, so one account never reads another account's data.

const PREFIX = 'yaruki.assignments.'

export function cacheKey(userId: string) {
  return `${PREFIX}cache.${userId}`
}

export function queueKey(userId: string) {
  return `${PREFIX}queue.${userId}`
}

// Removes saved assignment copies (including the old shared keys). Each user's
// unsynced offline changes stay under their own key, so they are not lost.
export function clearAssignmentCache(storage: Storage) {
  for (const key of Object.keys(storage)) {
    if (key === `${PREFIX}cache` || key.startsWith(`${PREFIX}cache.`)) {
      storage.removeItem(key)
    }
  }
  storage.removeItem(`${PREFIX}queue`)
}
