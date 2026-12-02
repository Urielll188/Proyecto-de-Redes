# BLITZR

SaaS para que **cualquier negocio** automatice su trabajo: marketing y publicación, vendedora IA por WhatsApp, seguimiento, cazador de prospectos, pedidos/agenda y administración.

- Especificación de producto: [`docs/PRODUCTO_V1.md`](docs/PRODUCTO_V1.md)
- Plan por fases y coordinación entre agentes: [`EQUIPO_AGENTES.md`](EQUIPO_AGENTES.md)

## Stack
Next.js 16 · React 19 · Prisma + Supabase Postgres · Stripe · Gemini. La web va en Vercel; el motor de WhatsApp, en el VPS (Docker).

## Arrancar en local
```bash
export PATH=/root/.local/node/bin:$PATH   # Node 22 en este VPS
cp .env.example .env.local                 # llena las variables
npm ci
npm run dev -- -p 3100                     # el puerto 3000 lo usa Easypanel en el VPS
```

## Comandos
| Comando | Qué hace |
|---|---|
| `npm test` | Pruebas unitarias (Vitest) |
| `TEST_DATABASE_URL=postgresql://postgres:test@127.0.0.1:55432/postgres npm test` | También las de integración (Postgres de prueba `blitzr-pg-test`) |
| `npm run typecheck` | Tipos |
| `npm run lint` | ESLint |
| `npm run build` | Build de producción |

## Estructura
```
src/app/          rutas, páginas y API
src/lib/business  núcleo multi-negocio (contexto, permisos, giros, módulos)
src/lib/billing   planes y créditos (por negocio)
prisma/           esquema y migraciones manuales (migrations-manual/)
tests/            pruebas de integración
docs/             producto y decisiones
legacy/           código histórico de Mallas Tlaxcalli (solo referencia, no se ejecuta)
```
