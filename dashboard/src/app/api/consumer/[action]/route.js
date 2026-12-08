export const dynamic = 'force-dynamic'

export async function POST(request, { params }) {
  const { action } = await params
  if (!['register', 'verify'].includes(action)) {
    return Response.json({ error: 'Aksi tidak tersedia.' }, { status: 404 })
  }

  const azureBase = process.env.AZURE_CONSUMER_API_URL
  const functionKey = process.env.AZURE_CONSUMER_FUNCTION_KEY
  if (!azureBase || !functionKey) {
    return Response.json({ error: 'Layanan akses API belum dikonfigurasi.' }, { status: 503 })
  }

  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Body harus berupa JSON.' }, { status: 400 })
  }

  try {
    const upstream = await fetch(`${azureBase.replace(/\/$/, '')}/${action}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'x-functions-key': functionKey,
      },
      body: JSON.stringify(body),
      cache: 'no-store',
    })
    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') || 'application/json',
        'Cache-Control': 'no-store, private',
      },
    })
  } catch {
    return Response.json({ error: 'Tidak dapat menghubungi layanan API Azure.' }, { status: 502 })
  }
}
