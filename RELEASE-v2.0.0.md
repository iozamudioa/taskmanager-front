# Task Manager Front — v2.0.0
## Domestic Operations, Reimagined

17 de diciembre de 2026 · Cierre de evolución UX

La lista del refrigerador no escaló. Así que ahora tenemos una plataforma doméstica con roles, agenda, tablero, PWA y partículas. Porque aparentemente lavar los platos necesitaba arquitectura de software.

## De dónde venimos

La primera generación resolvió la operación doméstica. La segunda busca que operarla no sea otra tarea doméstica.

## Qué evolucionó

- **Onboarding:** selección de casa y perfil en una experiencia unificada, tarjetas y jerarquía visual renovadas. PIN ampliado y centrado en el viewport visible al abrir el teclado.
- **Agenda y tablero:** navegación por fechas, calendario semanal, vistas adaptadas a tamaño de pantalla y rol, indicadores de progreso, filtros de miembros y recarga. Menos ruido visual, más contexto operativo.
- **Actividades:** creación, edición, clonación, detalle y acciones contextualizadas por fecha y permisos; ajustes de prioridades, imágenes, horarios y modales. La tarea sigue siendo lavar, pero ahora tiene una interfaz digna.
- **Regla de Cecy:** feedback de celebración y continuidad de la agenda al completar actividades. La motivación también tiene requisitos funcionales.
- **Identidad visual:** partículas ambientales persistentes en app-root, rastro del mouse y explosiones al tocar fondos reconocidos. Los fuegos artificiales de completar tareas son independientes. Se limita la generación y se respeta la preferencia de movimiento reducido.
- **PWA y entrega:** manifiesto, icono, service worker y configuración Woodpecker. Angular standalone, SSR y API existente siguen siendo la base.

## Evidencia del cambio

Comparación previa a este documento: main (d90c5e5) → feature/ui-redesign-v2.

- 228 commits de evolución; 0 commits de atraso.
- 21 archivos afectados; +1909 / -568 líneas.

| Archivo | Estado | + | - |
|---|---|---:|---:|
| `.woodpecker.yml` | added | 24 | 0 |
| `public/app-icon.svg` | added | 1 | 0 |
| `public/manifest.webmanifest` | added | 19 | 0 |
| `public/sw.js` | added | 4 | 0 |
| `src/app/app.ts` | modified | 149 | 3 |
| `src/app/main/dashboard/components/create-task-modal/create-task-modal.component.html` | modified | 6 | 6 |
| `src/app/main/dashboard/dashboard.component.html` | modified | 359 | 210 |
| `src/app/main/dashboard/dashboard.component.ts` | modified | 500 | 100 |
| `src/app/onboarding/onboarding.routes.ts` | modified | 1 | 1 |
| `src/app/onboarding/pages/create-house/create-house.component.html` | modified | 2 | 2 |
| `src/app/onboarding/pages/create-user/create-user.component.html` | modified | 4 | 4 |
| `src/app/onboarding/pages/find-user/find-user.component.html` | modified | 2 | 2 |
| `src/app/onboarding/pages/invite-members/invite-members.component.html` | modified | 3 | 3 |
| `src/app/onboarding/pages/join-house/join-house.component.html` | modified | 2 | 2 |
| `src/app/onboarding/pages/select-user/select-user.component.css` | modified | 90 | 175 |
| `src/app/onboarding/pages/select-user/select-user.component.html` | modified | 29 | 9 |
| `src/app/onboarding/pages/select-user/select-user.component.ts` | modified | 38 | 6 |
| `src/index.html` | modified | 3 | 0 |
| `src/main.ts` | modified | 4 | 0 |
| `src/styles.css` | modified | 10 | 1 |
| `src/styles.dashboard.css` | modified | 659 | 44 |

## Criterios de cierre

- [ ] Build de producción y SSR exitosos.
- [ ] Validar selección de casa, perfiles y PIN con teclado móvil.
- [ ] Validar agenda y tablero por rol, fechas y acciones.
- [ ] Validar regla de Cecy, persistencia de partículas y clics en fondo.
- [ ] Verificar instalación PWA y despliegue de producción.

La comparación confirma cambios de código, no resultados de pruebas. El último build reportado falló por TS2347; se corrigió el tipado de ElementRef, pero falta confirmar el resultado posterior.

## Filosofía de esta entrega

No agregamos partículas para que las tareas se hagan solas. Todavía no hemos conseguido ese milagro distribuido. Evolucionamos la experiencia para que saber qué toca hacer sea más fácil que inventar una excusa.
