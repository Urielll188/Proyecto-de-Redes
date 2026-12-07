import { ImageResponse } from 'next/og'

export const alt = 'BLITZR — Vende por WhatsApp y Facebook con IA'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          background: '#080707',
          color: '#f6efe8',
          position: 'relative',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        {/* Resplandor cobre sutil en esquina superior derecha */}
        <div
          style={{
            position: 'absolute',
            top: '-140px',
            right: '-120px',
            width: '520px',
            height: '520px',
            borderRadius: '9999px',
            background: 'radial-gradient(circle, rgba(235,164,99,0.28) 0%, rgba(8,7,7,0) 70%)',
            display: 'flex',
          }}
        />
        {/* Resplandor violeta sutil en esquina inferior izquierda */}
        <div
          style={{
            position: 'absolute',
            bottom: '-160px',
            left: '-100px',
            width: '460px',
            height: '460px',
            borderRadius: '9999px',
            background: 'radial-gradient(circle, rgba(124,92,255,0.22) 0%, rgba(8,7,7,0) 70%)',
            display: 'flex',
          }}
        />

        {/* Marca: triángulo cobre con la B + BLITZR */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '24px',
          }}
        >
          <div
            style={{
              width: '112px',
              height: '104px',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <svg width="112" height="104" viewBox="0 0 112 104" fill="none">
              <polygon points="56,4 108,98 4,98" fill="#eba463" />
            </svg>
            <div
              style={{
                position: 'absolute',
                top: '36px',
                left: '0',
                right: '0',
                display: 'flex',
                justifyContent: 'center',
                fontSize: '52px',
                fontWeight: 900,
                lineHeight: 1,
                color: '#080707',
              }}
            >
              B
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <div
              style={{
                fontSize: '54px',
                fontWeight: 900,
                letterSpacing: '-0.04em',
                lineHeight: 1,
                color: '#f6efe8',
              }}
            >
              BLITZR
            </div>
            <div
              style={{
                fontSize: '20px',
                fontWeight: 700,
                color: '#eba463',
                letterSpacing: '0.06em',
              }}
            >
              PARA NEGOCIOS PEQUEÑOS DE MÉXICO
            </div>
          </div>
        </div>

        {/* Titular principal */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '22px',
            maxWidth: '980px',
          }}
        >
          <div
            style={{
              fontSize: '68px',
              fontWeight: 900,
              lineHeight: 1.04,
              letterSpacing: '-0.04em',
              color: '#f6efe8',
            }}
          >
            Vende por WhatsApp y Facebook con IA
          </div>
          <div
            style={{
              fontSize: '26px',
              lineHeight: 1.35,
              color: '#b3a89d',
            }}
          >
            Catálogo con foto, vendedora IA 24/7 y publicaciones listas cada día.
          </div>
        </div>

        {/* Pastillas inferiores */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '12px 24px',
              borderRadius: '9999px',
              background: 'rgba(235,164,99,0.16)',
              border: '1px solid rgba(235,164,99,0.4)',
              color: '#eba463',
              fontSize: '22px',
              fontWeight: 700,
            }}
          >
            Catálogo con foto
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '12px 24px',
              borderRadius: '9999px',
              background: 'rgba(94,234,212,0.14)',
              border: '1px solid rgba(94,234,212,0.35)',
              color: '#5eead4',
              fontSize: '22px',
              fontWeight: 700,
            }}
          >
            Vendedora IA en WhatsApp
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '12px 24px',
              borderRadius: '9999px',
              background: 'rgba(185,164,255,0.14)',
              border: '1px solid rgba(185,164,255,0.35)',
              color: '#cbbcff',
              fontSize: '22px',
              fontWeight: 700,
            }}
          >
            Tienda en línea
          </div>
        </div>
      </div>
    ),
    { ...size }
  )
}
