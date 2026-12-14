// Cloud sync for Liss's sales memory: client dossiers, solutions catalog, business profile.
//
// localStorage stays the source the UI reads (instant, works offline, works with a local model);
// Supabase is the durable copy shared across devices. Merge rule: newest updatedAt wins.
// Deletions are soft (deleted = true) so they reach every device.

import { supabase } from './supabase'
import { useClientStore, type Client } from '@/stores/clientStore'
import { SETTINGS_CHANGED_EVENT, SETTINGS_STAMP_KEY } from './syncEvents'

const BUSINESS_KEY = 'liss-business-profile'
const SOLUTIONS_KEY = 'liss-solutions'

export type SyncStatus = 'idle' | 'syncing' | 'ok' | 'offline' | 'needs-schema'

interface ClientRow {
  id: string
  data: Client
  deleted: boolean
  updated_at: string
}

function ts(v: string | undefined | null): number {
  const n = v ? Date.parse(v) : NaN
  return Number.isFinite(n) ? n : 0
}

const OWNER_KEY = 'liss-local-owner'

/**
 * localStorage is per browser, not per user. The first account to sync adopts any data already
 * here (e.g. dossiers created before sync existed); a different account starts clean instead of
 * uploading someone else's clients.
 */
function claimLocalData(userId: string) {
  const owner = localStorage.getItem(OWNER_KEY)
  if (owner && owner !== userId) {
    useClientStore.setState({ clients: [] })
    localStorage.removeItem(BUSINESS_KEY)
    localStorage.removeItem(SOLUTIONS_KEY)
    localStorage.removeItem(SETTINGS_STAMP_KEY)
  }
  localStorage.setItem(OWNER_KEY, userId)
}

export function startCloudSync(userId: string, onStatus: (s: SyncStatus) => void): () => void {
  claimLocalData(userId)
  let stopped = false
  let applyingRemote = false
  let timer: ReturnType<typeof setTimeout> | null = null
  /** id → updatedAt we know the cloud has */
  const synced = new Map<string, string>()
  const pendingDeletes = new Set<string>()

  const missingTable = (err: { code?: string; message?: string } | null) =>
    !!err && (err.code === '42P01' || err.code === 'PGRST205' || /does not exist|schema cache/i.test(err.message || ''))

  async function pushClients(list: Client[]) {
    if (!list.length) return true
    const rows = list.map((c) => ({ user_id: userId, id: c.id, data: c, deleted: false, updated_at: c.updatedAt }))
    const { error } = await supabase.from('sales_clients').upsert(rows, { onConflict: 'user_id,id' })
    if (error) return false
    list.forEach((c) => synced.set(c.id, c.updatedAt))
    return true
  }

  async function pushDeletes(ids: string[]) {
    if (!ids.length) return true
    const now = new Date().toISOString()
    const rows = ids.map((id) => ({ user_id: userId, id, data: { id }, deleted: true, updated_at: now }))
    const { error } = await supabase.from('sales_clients').upsert(rows, { onConflict: 'user_id,id' })
    if (error) return false
    ids.forEach((id) => synced.delete(id))
    return true
  }

  async function pullClients(): Promise<boolean> {
    const { data, error } = await supabase.from('sales_clients').select('id, data, deleted, updated_at')
    if (error) {
      onStatus(missingTable(error) ? 'needs-schema' : 'offline')
      return false
    }
    const local = useClientStore.getState().clients
    const byId = new Map(local.map((c) => [c.id, c]))
    const toPush: Client[] = []
    const remoteIds = new Set<string>()

    for (const row of (data || []) as ClientRow[]) {
      remoteIds.add(row.id)
      const mine = byId.get(row.id)
      const remoteTs = row.deleted ? row.updated_at : row.data?.updatedAt || row.updated_at
      if (row.deleted) {
        if (!mine || ts(mine.updatedAt) <= ts(remoteTs)) byId.delete(row.id)
        else toPush.push(mine) // edited here after it was deleted elsewhere: keep it
        continue
      }
      if (!mine || ts(mine.updatedAt) < ts(remoteTs)) {
        byId.set(row.id, row.data)
        synced.set(row.id, row.data.updatedAt)
      } else if (ts(mine.updatedAt) > ts(remoteTs)) {
        toPush.push(mine)
      } else {
        synced.set(row.id, mine.updatedAt)
      }
    }
    for (const c of local) if (!remoteIds.has(c.id)) toPush.push(c)

    const merged = Array.from(byId.values()).sort((a, b) => ts(b.updatedAt) - ts(a.updatedAt))
    applyingRemote = true
    useClientStore.setState({ clients: merged })
    applyingRemote = false
    return pushClients(toPush)
  }

  async function syncSettings(direction: 'pull' | 'push') {
    const localStamp = localStorage.getItem(SETTINGS_STAMP_KEY)
    if (direction === 'pull') {
      const { data, error } = await supabase
        .from('sales_settings')
        .select('business_profile, solutions, updated_at')
        .maybeSingle()
      if (error) return false
      if (data && ts(data.updated_at) > ts(localStamp)) {
        if (data.business_profile) localStorage.setItem(BUSINESS_KEY, JSON.stringify(data.business_profile))
        if (data.solutions) localStorage.setItem(SOLUTIONS_KEY, JSON.stringify(data.solutions))
        localStorage.setItem(SETTINGS_STAMP_KEY, data.updated_at)
        return true
      }
      if (!localStamp) return true // nothing customised anywhere yet
      if (data && ts(data.updated_at) === ts(localStamp)) return true
    }
    const read = (k: string) => {
      try {
        const raw = localStorage.getItem(k)
        return raw ? JSON.parse(raw) : null
      } catch {
        return null
      }
    }
    const { error } = await supabase.from('sales_settings').upsert(
      {
        user_id: userId,
        business_profile: read(BUSINESS_KEY),
        solutions: read(SOLUTIONS_KEY),
        updated_at: localStamp || new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    )
    return !error
  }

  async function flush() {
    if (stopped) return
    onStatus('syncing')
    const clients = useClientStore.getState().clients
    const changed = clients.filter((c) => synced.get(c.id) !== c.updatedAt)
    const dels = Array.from(pendingDeletes)
    pendingDeletes.clear()
    const ok = (await pushClients(changed)) && (await pushDeletes(dels))
    if (!stopped) onStatus(ok ? 'ok' : 'offline')
  }

  function schedule() {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => void flush(), 1200)
  }

  const unsubscribe = useClientStore.subscribe((state, prev) => {
    if (applyingRemote || stopped) return
    const now = new Set(state.clients.map((c) => c.id))
    for (const c of prev.clients) if (!now.has(c.id)) pendingDeletes.add(c.id)
    schedule()
  })

  const onSettings = () => {
    void syncSettings('push').then((ok) => onStatus(ok ? 'ok' : 'offline'))
  }
  window.addEventListener(SETTINGS_CHANGED_EVENT, onSettings)

  // initial pull, then keep pulling when the tab regains focus (another device may have changed things)
  const pullAll = async () => {
    onStatus('syncing')
    const ok = await pullClients()
    if (!ok) return
    const okSettings = await syncSettings('pull')
    if (!stopped) onStatus(okSettings ? 'ok' : 'offline')
  }
  void pullAll()
  const onFocus = () => void pullAll()
  window.addEventListener('focus', onFocus)

  return () => {
    stopped = true
    if (timer) clearTimeout(timer)
    unsubscribe()
    window.removeEventListener(SETTINGS_CHANGED_EVENT, onSettings)
    window.removeEventListener('focus', onFocus)
  }
}
