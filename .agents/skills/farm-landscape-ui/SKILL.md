---
name: farm-landscape-ui
description: Design or review Farm Village HUD, contextual sheets, menus, Thai and English typography, accessibility, landscape layout, feedback, or React UI performance.
---

# Landscape game UI

Read [UI_UX.md](../../../UI_UX.md), [TYPOGRAPHY.md](../../../TYPOGRAPHY.md) and [MOBILE_LANDSCAPE.md](../../../MOBILE_LANDSCAPE.md). For feedback or audio, use the corresponding section of [FARM_VILLAGE_SKILLS.md](../../../FARM_VILLAGE_SKILLS.md).

1. Keep the map visible around a compact HUD and one active sheet. Put costs, requirements, queue timing and disabled reasons next to actions. Keep overlays reachable by touch and keyboard and return focus after closing. Give important state textual feedback in addition to color or sound.
2. Use local licensed Mali and Noto Sans Thai, stable locale keys, and enough line height for Thai marks. Test both languages, long product names, contrast, visible focus, and the 44 CSS px touch target goal.
3. Use dynamic viewport units with a fallback, safe-area insets and internal panel scrolling. Make the portrait rotation gate block gameplay and preserve state. Check short landscape layouts, browser bars and rotation in the documented viewport matrix.
4. Keep animation short and independent of authoritative actions. Respect reduced motion, unlock sound by gesture, and keep settings durable. Read viewport and panel state without feeding pointer positions or frame ticks through React.

For DOM or bundle profiling, use the local Vercel examples on [derived state](references/rerender-derived-state-no-effect.md), [transient refs](references/rerender-use-ref-transient-values.md) and [conditional loading](references/bundle-conditional.md). Keep authoritative data in the domain and Zustand. Measure subscription changes, isolate timer displays, and include required lazy-loaded chunks in the offline cache. These references are scoped to client-side React in Vite. See [third-party notices](../../THIRD_PARTY_LICENSES.md).
