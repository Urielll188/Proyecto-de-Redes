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
| WhatsApp | **QR no oficial** vía **Evolution API v2** (ya instalada en el VPS, stack `agencia_topdiegozc`). Una instancia por negocio. Decidido 2026-12-03: no se programa un motor propio de sesiones. |
| Cazador | **Envío automático con límites**: tope diario configurable, pausas aleatorias, verificación `onWhatsApp()`, horario laboral, palabra de baja ("BAJA") que se respeta siempre, calentamiento gradual de números nuevos. El dueño acepta el riesgo de bloqueo al activarlo. |
| Infraestructura | **Web en Vercel** (Next.js) + **Evolution API en el VPS** (sesiones WhatsApp 24/7). La lógica (vendedora, seguimiento, cazador) vive en la web; las tareas programadas corren con Vercel Cron. Postgres y Storage en Supabase. |
| Cobro | **Plan mensual + créditos de IA.** Los créditos y el plan pertenecen al **negocio**, no al usuario. |

## Arquitectura
```
Vercel (Next.js)                                        VPS (Easypanel)
 ├─ Panel por negocio (roles)                            └─ Evolution API v2
 ├─ /api/whatsapp/instance  ── apikey ──────────────────►    ├─ 1 instancia por negocio (QR)
 │    (conectar, QR, estado, desconectar)                    └─ envía / recibe mensajes
 ├─ /api/whatsapp/webhook/{negocio}/{token} ◄── eventos ──┘
 │    └─ guarda contacto + conversación → Vendedora IA (Gemini) → responde por Evolution
 ├─ Stripe (plan + créditos por negocio) ◄── webhook
 └─ Cron (seguimientos, cazador con límites, publicaciones programadas)
            │
            └────────── Supabase Postgres + Storage
```

### Flujo de un mensaje de WhatsApp
1. Evolution manda el evento al webhook del negocio. La URL lleva un token HMAC (`WHATSAPP_WEBHOOK_SECRET`): nadie puede inyectar mensajes de otro negocio.
2. Se guarda contacto, conversación y mensaje (sin duplicados si Evolution reintenta).
3. "BAJA" → el contacto queda dado de baja y se cancelan sus seguimientos. Siempre se respeta.
4. Si una persona del negocio contesta desde su teléfono, la IA se pausa en ese chat.
5. Si el módulo `ventas_ia` está activo y hay créditos: se cobra 1 crédito y la vendedora responde **solo con el catálogo** del negocio. Pide los datos de cierre del giro.
6. Cuando tiene todos los datos o el cliente pide a una persona → pasa a humano, deja un resumen en el contacto y lo marca `NEGOCIANDO`.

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
