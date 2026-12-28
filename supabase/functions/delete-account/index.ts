// Deletes the signed-in user's files and account. Runs on Supabase's servers,
// so the service role key never reaches the browser.
import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return reply(405, { error: 'Method not allowed' })
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  )

  // Who is asking is decided ONLY by their login token. Never accept a user id
  // from the request, or anyone could delete anyone.
  const token = req.headers.get('Authorization')?.replace('Bearer ', '')
  if (!token) return reply(401, { error: 'Not signed in' })

  const { data, error: userError } = await admin.auth.getUser(token)
  if (userError || !data.user) return reply(401, { error: 'Not signed in' })
  const userId = data.user.id

  // Files first: Supabase will not delete a user who still owns files.
  const bucket = admin.storage.from('study-materials')
  while (true) {
    const { data: files, error: listError } = await bucket.list(userId, {
      limit: 100,
    })
    if (listError) return reply(500, { error: 'Could not list your files' })
    if (files.length === 0) break

    const { data: removed, error: removeError } = await bucket.remove(
      files.map((file) => `${userId}/${file.name}`)
    )
    if (removeError || removed.length === 0) {
      return reply(500, { error: 'Could not delete your files' })
    }
  }

  // Database rows are removed with the user (on delete cascade).
  const { error: deleteError } = await admin.auth.admin.deleteUser(userId)
  if (deleteError) return reply(500, { error: 'Could not delete your account' })

  return reply(200, { deleted: true })
})
