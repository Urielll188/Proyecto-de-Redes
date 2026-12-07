'use server'

import { createClient } from '@/utils/supabase/server'
import { prisma } from '@/lib/prisma'
import { GoogleGenAI, Type } from '@google/genai'
import { revalidatePath } from 'next/cache'
import { refundCredits, type Charge } from '@/lib/billing/ai-credits'
import { chargeActiveBusiness } from '@/lib/billing/with-credits'

export async function refineCopyAction(contentId: string, instruction: string) {
  let charge: Charge | null = null
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return { success: false, message: 'Sesión no válida o expirada.' }
    }

    // 1. Validar usuario y saldo de créditos
    const dbUser = await prisma.user.findUnique({
      where: { supabaseAuthId: user.id },
      select: { id: true }
    })

    if (!dbUser) return { success: false, message: 'Usuario no encontrado.' }

    // 2. Obtener los copys actuales de la Bóveda
    const vaultItem = await prisma.contentVault.findUnique({
      where: { id: contentId, userId: dbUser.id }
    })

    if (!vaultItem) {
      return { success: false, message: 'Campaña no encontrada en la bóveda.' }
    }

    const result = await chargeActiveBusiness(1, `Ajuste con Copiloto: "${instruction.slice(0, 30)}"`)
    if (!result.charge) return { success: false, message: result.error }
    charge = result.charge

    // 3. Preparar prompt de refinamiento con contexto
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })

    const promptText = `ERES UN COPYWRITER SENIOR Y DIRECTOR CREATIVO DE REDES SOCIALES.
Tu tarea es modificar y mejorar los siguientes textos publicitarios de acuerdo a la instrucción específica del usuario.

TEXTOS ACTUALES:
- Instagram / Facebook:
"""${vaultItem.instagramCopy || vaultItem.topic}"""

- Guion TikTok / Reels:
"""${vaultItem.tiktokScript || vaultItem.topic}"""

INSTRUCCIÓN DE RETOQUE DEL USUARIO:
"${instruction}"

REGLAS ESTRICTAS:
1. Aplica la instrucción con precisión manteniendo la alta tasa de conversión.
2. Si la instrucción se refiere solo a una red, ajusta principalmente esa red y mantén la otra coherente.
3. Devuelve ÚNICAMENTE la estructura JSON requerida sin introducciones ni despedidas.`

    const fallbackModels = ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest']
    let responseText: string | null = null
    let lastError: any = null

    for (const modelName of fallbackModels) {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: promptText,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                instagramCopy: { type: Type.STRING, description: "Copy de Instagram actualizado con el ajuste solicitado" },
                tiktokScript: { type: Type.STRING, description: "Guion de TikTok actualizado con el ajuste solicitado" }
              },
              required: ["instagramCopy", "tiktokScript"]
            }
          }
        })

        if (response.text) {
          responseText = response.text
          break
        }
      } catch (err: any) {
        console.warn(`Fallo en refinamiento con ${modelName}:`, err?.message)
        lastError = err
      }
    }

    if (!responseText) {
      throw new Error(lastError?.message || 'Error al conectar con la IA de refinamiento')
    }

    const updatedCopies = JSON.parse(responseText)

    // 4. Guardado en Bóveda (el cobro ya se hizo antes de llamar a la IA)
    await prisma.contentVault.update({
      where: { id: contentId },
      data: {
        instagramCopy: updatedCopies.instagramCopy,
        tiktokScript: updatedCopies.tiktokScript
      }
    })

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/history')

    return { 
      success: true, 
      copies: updatedCopies, 
      message: '¡Contenido actualizado con éxito!' 
    }

  } catch (error: any) {
    if (charge) await refundCredits(prisma, charge)
    console.error('Error en refineCopyAction:', error)
    return { success: false, message: error.message || 'Error interno al procesar con IA.' }
  }
}
