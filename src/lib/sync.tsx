import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { forgetGoogle } from './google'
import { supabase } from './supabase'
import { emptyData, parseData, useStore } from './store'
import { hasContent, hashOf } from './sync-rules'
import type { Data } from './types'

export type Phase = 'checking' | 'signed-out' | 'loading' | 'import' | 'error' | 'ready'
export type SaveState = 'saved' | 'saving' | 'offline'
type Remote = { data: Data; rev: number }
type Result = { error: string; notice?: string }

type Sync = {
  configured: boolean
  phase: Phase
  email: string
  save: SaveState
  /** Something worth telling the person, such as a refresh after a change on another device. */
  notice: string
  /** Data found in this browser from before accounts, offered for import. */
  legacy: Data | null
  retry: () => void
  signIn: (email: string, password: string) => Promise<Result>
  signUp: (email: string, password: string) => Promise<Result>
  emailLink: (email: string) => Promise<Result>
  google: () => Promise<Result>
  signOut: () => Promise<void>
  importLegacy: () => Promise<void>
  startFresh: () => Promise<void>
}
const SyncContext = createContext<Sync | null>(null)

const LEGACY_KEY = 'uni-max:data'
const redirect = () => window.location.origin + window.location.pathname

/** Data an earlier version saved in this browser. Only read, never written. */
function readLegacy(): Data | null {
  try {
    const raw = localStorage.getItem(LEGACY_KEY)
    if (!raw) return null
    const parsed = parseData(JSON.parse(raw))
    return hasContent(parsed) ? parsed : null
  } catch {
    return null
  }
}
const removeLegacy = () => {
  try {
    Object.keys(localStorage).filter((k) => k === LEGACY_KEY || k.startsWith('uni-max:')).forEach((k) => localStorage.removeItem(k))
  } catch { /* nothing to remove */ }
}

export function SyncProvider({ children }: { children: ReactNode }) {
  const { data, update } = useStore()
  const [session, setSession] = useState<Session | null>(null)
  const [checked, setChecked] = useState(!supabase)
  const [load, setLoad] = useState<'loading' | 'import' | 'error' | 'ready'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [save, setSave] = useState<SaveState>('saved')
  const [notice, setNotice] = useState('')
  const [legacy, setLegacy] = useState<Data | null>(null)

  const uid = session?.user.id ?? ''
  const dataRef = useRef(data)
  dataRef.current = data
  const loadRef = useRef(load)
  loadRef.current = load
  const known = useRef({ rev: 0, hash: '' })
  const busy = useRef(false)
  const again = useRef(false)
  const applying = useRef(false)

  const fetchRemote = async (): Promise<Remote | null> => {
    const { data: row, error } = await supabase!.from('user_data').select('data, rev').eq('user_id', uid).maybeSingle()
    if (error) throw error
    return row ? { data: parseData(row.data), rev: row.rev as number } : null
  }

  /** Shows the cloud copy. `known` is set first so the save step sees nothing pending. */
  const apply = (remote: Remote) => {
    known.current = { rev: remote.rev, hash: hashOf(JSON.stringify(remote.data)) }
    applying.current = true
    update(() => remote.data)
  }

  /** Creates this person's row, or adopts the one that appeared first. */
  const create = async (initial: Data) => {
    known.current = { rev: 1, hash: hashOf(JSON.stringify(initial)) }
    applying.current = true
    update(() => initial)
    const { error } = await supabase!.from('user_data').insert({ user_id: uid, data: initial, rev: 1 })
    if (error?.code === '23505') {
      const remote = await fetchRemote()
      if (remote) apply(remote)
    } else if (error) throw error
  }

  /** Saves the screen's data; if the cloud changed first, shows the cloud copy instead. */
  const pushOnce = async () => {
    // Cloud data was just applied and the screen has not caught up; saving now would write the old copy back.
    if (applying.current) return
    const current = dataRef.current
    const hash = hashOf(JSON.stringify(current))
    if (hash === known.current.hash) return
    const rev = known.current.rev
    const { data: rows, error } = await supabase!
      .from('user_data')
      .update({ data: current, rev: rev + 1, updated_at: new Date().toISOString() })
      .eq('user_id', uid)
      .eq('rev', rev)
      .select('rev')
    if (error) throw error
    if (!rows?.length) {
      const remote = await fetchRemote()
      if (remote) apply(remote)
      setNotice('This account was changed on another device, so your screen was refreshed. Your last edit was not saved. Please make it again.')
      return
    }
    known.current = { rev: rev + 1, hash }
    setNotice('')
  }

  /** Saves pending edits one batch at a time, and again if more edits arrive meanwhile. */
  const flush = useCallback(async () => {
    if (!supabase || !uid || loadRef.current !== 'ready') return
    if (busy.current) { again.current = true; return }
    busy.current = true
    try {
      do {
        again.current = false
        await pushOnce()
      } while (again.current)
      setSave(hashOf(JSON.stringify(dataRef.current)) === known.current.hash ? 'saved' : 'saving')
    } catch {
      setSave('offline')
    } finally {
      busy.current = false
    }
  // pushOnce reads only refs and the current uid
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid])

  // Track the signed-in person.
  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data: s }) => { setSession(s.session); setChecked(true) })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => sub.subscription.unsubscribe()
  }, [])

  // Load this person's data after sign-in; forget it after sign-out.
  useEffect(() => {
    if (!supabase) return
    if (!uid) {
      known.current = { rev: 0, hash: '' }
      applying.current = false
      update(() => emptyData())
      setLoad('loading')
      setSave('saved')
      setNotice('')
      setLegacy(null)
      return
    }
    let cancelled = false
    setLoad('loading')
    ;(async () => {
      try {
        const remote = await fetchRemote()
        if (cancelled) return
        if (remote) { apply(remote); setLoad('ready'); return }
        const old = readLegacy()
        if (old) { setLegacy(old); setLoad('import'); return }
        await create(emptyData())
        if (!cancelled) setLoad('ready')
      } catch {
        if (!cancelled) setLoad('error')
      }
    })()
    return () => { cancelled = true }
  // fetchRemote, apply and create read only refs and the current uid
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, attempt])

  // Save edits shortly after they happen.
  useEffect(() => {
    if (!uid || load !== 'ready') return
    if (hashOf(JSON.stringify(data)) === known.current.hash) { applying.current = false; return }
    if (applying.current) return
    setSave((s) => (s === 'offline' ? s : 'saving'))
    const timer = setTimeout(flush, 800)
    return () => clearTimeout(timer)
  }, [data, uid, load, flush])

  // Retry while offline, and pick up changes made on other devices when coming back to the tab.
  useEffect(() => {
    if (!uid || load !== 'ready') return
    const pending = () => hashOf(JSON.stringify(dataRef.current)) !== known.current.hash
    const refresh = async () => {
      if (document.visibilityState !== 'visible' || busy.current) return
      if (pending()) return void flush()
      busy.current = true
      try {
        const remote = await fetchRemote()
        if (remote && remote.rev !== known.current.rev) apply(remote)
        setSave('saved')
      } catch {
        setSave('offline')
      } finally {
        busy.current = false
      }
    }
    const timer = setInterval(() => { if (pending()) void flush() }, 10000)
    window.addEventListener('online', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(timer); window.removeEventListener('online', refresh); document.removeEventListener('visibilitychange', refresh) }
  // fetchRemote and apply read only refs and the current uid
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, load, flush])

  // Edits live only in memory until saved, so warn before the tab closes with unsaved changes.
  useEffect(() => {
    if (save === 'saved') return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [save])

  const signIn: Sync['signIn'] = async (email, password) => {
    const { error } = await supabase!.auth.signInWithPassword({ email, password })
    return { error: error ? (error.message === 'Invalid login credentials' ? 'That email and password do not match. Check them, or use the email link instead.' : error.message) : '' }
  }
  const signUp: Sync['signUp'] = async (email, password) => {
    const { data: out, error } = await supabase!.auth.signUp({ email, password, options: { emailRedirectTo: redirect() } })
    if (error) return { error: error.message }
    return { error: '', notice: out.session ? '' : 'Check your email and open the link to confirm your account.' }
  }
  const emailLink: Sync['emailLink'] = async (email) => {
    const { error } = await supabase!.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect() } })
    return { error: error?.message ?? '', notice: error ? '' : 'Check your email for a sign-in link. Open it in this browser.' }
  }
  const google: Sync['google'] = async () => {
    const { error } = await supabase!.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirect() } })
    return { error: error?.message ?? '' }
  }
  const signOut = async () => { forgetGoogle(); await supabase!.auth.signOut() }

  const finish = async (initial: Data, clearOld: boolean) => {
    try {
      await create(initial)
      if (clearOld) removeLegacy()
      setLegacy(null)
      setLoad('ready')
    } catch {
      setLoad('error')
    }
  }

  return (
    <SyncContext.Provider
      value={{
        configured: Boolean(supabase),
        phase: !checked ? 'checking' : uid ? load : 'signed-out',
        email: session?.user.email ?? '',
        save, notice, legacy,
        retry: () => setAttempt((n) => n + 1),
        signIn, signUp, emailLink, google, signOut,
        importLegacy: () => finish(legacy ?? emptyData(), true),
        startFresh: () => finish(emptyData(), false),
      }}
    >
      {children}
    </SyncContext.Provider>
  )
}

export function useSync() {
  const sync = useContext(SyncContext)
  if (!sync) throw new Error('SyncProvider missing')
  return sync
}
