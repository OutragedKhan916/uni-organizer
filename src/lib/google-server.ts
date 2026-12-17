import { supabase } from './supabase'

export type ServerReply = { access_token?: string; expires_in?: number; connected?: boolean; revoked?: boolean }

/** Calls the google-token function. Throws with a readable message when it fails or is not deployed. */
export async function googleServer(body: { action: 'token' | 'disconnect' } | { action: 'connect'; code: string }): Promise<ServerReply> {
  if (!supabase) throw new Error('No server is set up.')
  const { data, error } = await supabase.functions.invoke('google-token', { body })
  if (!error) return data as ServerReply
  const said = await (error as { context?: Response }).context?.json?.().catch(() => null)
  throw new Error((said as { error?: string } | null)?.error ?? 'The sign-in server could not be reached.')
}
