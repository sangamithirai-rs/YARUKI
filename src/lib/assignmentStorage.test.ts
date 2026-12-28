import { describe, expect, it } from 'vitest'
import { cacheKey, clearAssignmentCache, queueKey } from './assignmentStorage'

describe('clearAssignmentCache', () => {
  it('removes saved assignments but keeps each user\'s unsynced changes', () => {
    const data: Record<string, string> = {}
    // A small stand-in for localStorage: its items show up in Object.keys().
    Object.defineProperty(data, 'removeItem', {
      value: (key: string) => delete data[key],
    })
    data[cacheKey('a')] = 'x'
    data[queueKey('a')] = 'x'
    data['yaruki.assignments.cache'] = 'x'
    data['yaruki.assignments.queue'] = 'x'
    data['yaruki.prefs.v1'] = 'x'

    clearAssignmentCache(data as unknown as Storage)

    expect(Object.keys(data).sort()).toEqual(
      ['yaruki.prefs.v1', queueKey('a')].sort()
    )
  })
})
