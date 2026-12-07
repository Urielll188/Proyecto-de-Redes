import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { REFERRAL_COOKIE, REFERRAL_MAX_AGE_SECONDS, sanitizeReferralCode } from '@/lib/referral'

const AI_ROUTES = /^\/api\/(generate|estudio|images|debug|contenido)(\/|$)/

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // auth.getUser() valida la firma del token criptográfico en el servidor
  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Rutas que gastan llaves de IA o imágenes: solo con sesión iniciada
  if (!user && AI_ROUTES.test(request.nextUrl.pathname)) {
    return NextResponse.json({ success: false, ok: false, error: 'Inicia sesión para continuar' }, { status: 401 })
  }

  // Proteger rutas privadas
  if ((request.nextUrl.pathname.startsWith('/dashboard') || request.nextUrl.pathname.startsWith('/admin')) && !user) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  // Guardar sello de referencia (`/?ref=tienda-<slug>`) en cookie de 30 días
  if (request.nextUrl.pathname === '/') {
    const ref = sanitizeReferralCode(request.nextUrl.searchParams.get('ref'))
    if (ref) {
      supabaseResponse.cookies.set(REFERRAL_COOKIE, ref, {
        maxAge: REFERRAL_MAX_AGE_SECONDS,
        path: '/',
        sameSite: 'lax',
        secure: request.nextUrl.protocol === 'https:',
      })
    }
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|robots\\.txt|sitemap\\.xml|opengraph-image|t/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
