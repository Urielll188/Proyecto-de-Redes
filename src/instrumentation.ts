const EVERY = 10 * 60_000

/** Tareas programadas: corren dentro del servidor de producción, sin servicios externos. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.NODE_ENV !== 'production') return
  const [{ prisma }, { runFollowUps }, { runCampaigns }, { sendFromBusiness }, { EvolutionClient }] = await Promise.all([
    import('@/lib/prisma'),
    import('@/lib/followups/run'),
    import('@/lib/hunter/run'),
    import('@/lib/whatsapp/instance-service'),
    import('@/lib/whatsapp/evolution'),
  ])
  const send = (businessId: string, to: string, text: string) => sendFromBusiness(prisma, businessId, to, text)
  const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 8_000 + Math.random() * 12_000))
  const find = async (instanceName: string, phone: string) => {
    const [match] = await new EvolutionClient().whatsappNumbers(instanceName, [phone])
    return match?.exists ? match.jid : null
  }

  let running = false
  setInterval(async () => {
    if (running) return
    running = true
    await runFollowUps(prisma, send, new Date(), pause).catch((error) => console.error('[seguimiento]', error))
    await runCampaigns(prisma, { find, send }).catch((error) => console.error('[cazador]', error))
    running = false
  }, EVERY)
}
