export const dynamic = 'force-dynamic'

export async function GET() {
  const azureUrl = process.env.AZURE_DASHBOARD_URL
  const functionKey = process.env.AZURE_DASHBOARD_FUNCTION_KEY

  if (!azureUrl || !functionKey) {
    return Response.json({ error: 'Dashboard API belum dikonfigurasi.' }, { status: 503 })
  }

  try {
    const upstream = await fetch(azureUrl, {
      headers: {
        Accept: 'application/json',
        'x-functions-key': functionKey,
      },
      cache: 'no-store',
    })

    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') || 'application/json',
        'Cache-Control': 'no-store',
      },
    })
  } catch {
    return Response.json({ error: 'Gagal menghubungi Azure Dashboard API.' }, { status: 502 })
  }
}
