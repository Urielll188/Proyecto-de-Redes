# BLITZR — Especificación de producto v1

Decisiones tomadas por el usuario el 2026-12-02. Este documento manda sobre `legacy/PROJECT_v0.md` (antes `PROJECT.md`) donde se contradigan.

## Qué es
Un solo servicio SaaS para **cualquier negocio** (emprendedores y empresas, de productos o de servicios) que automatiza su trabajo: buscar clientes, publicar contenido, vender por WhatsApp, dar seguimiento y administrar.
Ningún negocio está escrito en el código. Mallas Tlaxcalli deja de existir en el código: su lógica se reutiliza de forma genérica y después se registra como un cliente más.

## Decisiones
| Tema | Decisión |
|------|----------|
| Cuentas | **Negocio con dueño + empleados.** Un `Business` tiene miembros con roles (`OWNER`, `ADMIN`, `SELLER`, `OPERATOR`). El dueño invita empleados. Un usuario puede pertenecer a más de un negocio. |
| Nichos | Plataforma **modular**. Al registrarse, el negocio elige su giro; una **plantilla de giro** activa los módulos y configura textos, campos y flujos. El dueño puede activar/desactivar módulos. |
| Módulos v1 | Marketing y publicación · Vendedora IA en WhatsApp · Seguimiento de clientes · Cazador de prospectos · Pedidos/Entregas (productos) · Agenda (servicios) · Administración (ventas, comisiones, reportes). |
| WhatsApp | **QR no oficial** (Baileys), una sesión por negocio. |
| Cazador | **Envío automático con límites**: tope diario configurable, pausas aleatorias, verificación `onWhatsApp()`, horario laboral, palabra de baja ("BAJA") que se respeta siempre, calentamiento gradual de números nuevos. El dueño acepta el riesgo de bloqueo al activarlo. |
| Infraestructura | **Web en Vercel** (Next.js) + **motor en VPS** (Node, Docker) para sesiones WhatsApp 24/7, colas y tareas programadas. Postgres y Storage en Supabase. |
| Cobro | **Plan mensual + créditos de IA.** Los créditos y el plan pertenecen al **negocio**, no al usuario. |

## Arquitectura
```
Vercel (Next.js)                         VPS (Docker)
 ├─ Panel por negocio (roles)             └─ services/engine
 ├─ API /api/*  ──── HTTP firmado (HMAC) ──►   ├─ Sesiones WhatsApp (1 por negocio)
 ├─ Stripe (plan + créditos)  ◄── webhook ─    ├─ Vendedora IA / Seguimiento
 └─ IA (Gemini) contenido                      ├─ Cazador (búsqueda + envío con límites)
            │                                  └─ Programador (publicaciones, recordatorios)
            └────────── Supabase Postgres + Storage ──────────┘
```

## Modelo de datos (núcleo)
- `Business`: nombre, giro (`nicheKey`), tipo (`PRODUCTS` | `SERVICES` | `MIXED`), descripción, tono de voz, zonas, WhatsApp, logo, color, módulos activos, plan, créditos, configuración de cada módulo (JSON validado con zod).
- `BusinessMember`: usuario + negocio + rol. `BusinessInvite`: invitaciones por correo.
- `Offering`: producto o servicio, precio, precio anterior, duración, fotos, activo.
- `Contact`: teléfono, nombre, origen (`CAZADOR` | `ENTRANTE` | `MANUAL`), etapa, etiquetas, dio de baja.
- `Conversation` / `Message`: historial de WhatsApp por contacto.
- `Order` (productos) y `Appointment` (servicios).
- `FollowUp`: tareas de seguimiento programadas.
- `ProspectSearch` / `Campaign`: búsquedas del Cazador y envíos con sus límites.
- Lo existente (`Post`, `Publication`, `ContentVault`, `SocialAccount`, `CreditTransaction`) pasa a colgar de `Business`.

## Reutilización de Mallas Tlaxcalli (lógica → genérico)
| Lógica original | Se convierte en |
|-----------------|-----------------|
| Voz de vendedora, "cero alucinación", cierre en 4 datos | Prompt de Vendedora IA armado con el catálogo, tono y datos que pide cada negocio |
| Recuperación 24h/72h de "dejados en visto" | Reglas de seguimiento configurables por negocio |
| Cazador INEGI + Apify en lotes, verificación en Maps | Cazador por giro objetivo y zona, con proveedores intercambiables |
| Comisiones ($2,500 instalación + $200 por paquete) | Reglas de comisión configurables en Administración |
| Banners y copies con precio/oferta | Plantillas de marketing con datos del `Offering` |

Los scripts originales se mueven a `legacy/` una vez reutilizados.
