---
name: farm-isometric-renderer
description: Implement or debug Farm Village's Three.js sprite-only scene, grid picking, placement preview, mobile map gestures, or WebGL performance.
---

# Isometric renderer and map input

Read the rendering contract in [TECH_STACK.md](../../../TECH_STACK.md) and the gesture rules in [MOBILE_LANDSCAPE.md](../../../MOBILE_LANDSCAPE.md). Use [PERFORMANCE.md](../../../PERFORMANCE.md) for measurement targets.

1. Own one imperative `WebGLRenderer` per mount. Project tile `(x, y)` to `((x-y)*W/2, (x+y)*H/2)` in screen coordinates, then invert screen Y for the front-facing orthographic camera. Draw transparent pre-rendered sprites or unlit planes. Keep terrain, objects and markers in separate layers, sort by footprint contact point with stable ties, and disable depth writes for painter-sorted layers. Use fixtures with adjacent large footprints to check occlusion.
2. Convert pointer coordinates from the canvas CSS bounding rectangle through inverse camera and grid transforms. Test near diamond edges and after resizing or zooming. Keep occupancy and authoritative placement in the simulation. Surface invalid bounds, locked zones and collisions in the preview and revalidate on confirmation.
3. Capture pointer IDs with Pointer Events. Separate tap, pan, sweep and pinch states. A second pointer, cancellation or portrait transition ends a pending tap. Pinch around its midpoint, clamp zoom and pan, and visit tiles once per explicit plant or harvest sweep. Release map gestures when a sheet owns input.
4. Render on invalidation and during active motion, pause in hidden tabs, and cap DPR according to quality settings. Keep camera motion outside React state. On unmount, remove listeners, cancel frames and dispose owned GPU resources. Exercise context loss and fallback.
5. Measure representative idle and dense scenes during pan, pinch and bulk actions. Compare frame time, draw calls, texture memory estimates and long tasks before changing culling, atlases or batching. Report hardware and browser with the results.

Consult the Three.js lifecycle and render-on-demand references in [SKILL_SOURCES.md](../../../SKILL_SOURCES.md) when the project docs leave an API detail open.
