// Supabase Edge Function: keeps Google Calendar connected.
// It holds each person's long-lived Google key and hands the app a fresh one-hour pass on request.
// Needs the secrets GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, and the table in supabase/google-tokens.sql.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
// @ts-ignore: Deno understands npm: imports; the editor's TypeScript does not.
import { createClient } from 'npm:@supabase/supabase-js@2'

// What this file uses from Deno, described for the editor.
declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (request: Request) => Promise<Response>): void }

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const google = (path: string, params: Record<string, string>) =>
  fetch(`https://oauth2.googleapis.com/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  })

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  if (request.method !== 'POST') return reply({ error: 'Use POST.' }, 405)

  const clientId = Deno.env.get('GOOGLE_CLIENT_ID')
  const clientSecret = Deno.env.get('GOOGLE_CLIENT_SECRET')
  if (!clientId || !clientSecret) return reply({ error: 'The Google secrets are not set on the server.' }, 500)

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  // Only the signed-in person can reach their own key.
  const jwt = (request.headers.get('Authorization') ?? '').replace(/^Bearer /, '')
  const { data: auth } = await db.auth.getUser(jwt)
  const user = auth?.user
  if (!user) return reply({ error: 'Sign in again.' }, 401)

  const body = ((await request.json().catch(() => null)) ?? {}) as { action?: string; code?: string }
  const table = () => db.from('google_tokens')
  const credentials = { client_id: clientId, client_secret: clientSecret }

  if (body.action === 'connect' && body.code) {
    const res = await google('token', { ...credentials, code: body.code, grant_type: 'authorization_code', redirect_uri: 'postmessage' })
    const out = await res.json()
    if (!res.ok) return reply({ error: 'Google refused the sign-in. Check that the client ID and secret on the server match the app.' }, 400)
    if (out.refresh_token) {
      const { error } = await table().upsert({ user_id: user.id, refresh_token: out.refresh_token, updated_at: new Date().toISOString() })
      if (error) return reply({ error: 'Could not save the connection. Run supabase/google-tokens.sql.' }, 500)
    } else {
      // Google only sends the long-lived key on a fresh permission. Withdraw the old one so the next try gets it.
      const { data: row } = await table().select('user_id').eq('user_id', user.id).maybeSingle()
      if (!row) {
        await google('revoke', { token: out.access_token })
        return reply({ error: 'Google needs your permission once more. Press Connect Google Calendar again.' }, 409)
      }
    }
    return reply({ access_token: out.access_token, expires_in: out.expires_in })
  }

  const { data: row, error } = await table().select('refresh_token').eq('user_id', user.id).maybeSingle()
  if (error) return reply({ error: 'Run supabase/google-tokens.sql.' }, 500)

  if (body.action === 'disconnect') {
    if (row) await google('revoke', { token: row.refresh_token })
    await table().delete().eq('user_id', user.id)
    return reply({ connected: false })
  }

  if (body.action === 'token') {
    if (!row) return reply({ connected: false })
    const res = await google('token', { ...credentials, refresh_token: row.refresh_token, grant_type: 'refresh_token' })
    const out = await res.json()
    if (res.ok) return reply({ access_token: out.access_token, expires_in: out.expires_in })
    // The permission was withdrawn or has lapsed, so the stored key is no use.
    if (out.error === 'invalid_grant') {
      await table().delete().eq('user_id', user.id)
      return reply({ connected: false, revoked: true })
    }
    return reply({ error: 'Google could not renew the connection.' }, 502)
  }

  return reply({ error: 'Unknown request.' }, 400)
})
