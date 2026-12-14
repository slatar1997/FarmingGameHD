---
name: farm-sprite-art
description: Review licensed Farm Village sprite art, normalize transparent isometric frames, preserve foot anchors, or inspect sprite contact sheets and atlases.
---

# Technical art and sprite processing

Use [ART_DIRECTION.md](../../../ART_DIRECTION.md), [GRAPHICS_STANDARD.md](../../../GRAPHICS_STANDARD.md) and [ASSET_PIPELINE.md](../../../ASSET_PIPELINE.md). The sprite preview workflow and optional helper are adapted from OpenAI Game Studio. See [third-party notices](../../THIRD_PARTY_LICENSES.md).

1. When asset work is authorized, verify each candidate pack's actual license. Record asset ID, author, source, license, checksum, original dimensions, footprint and pivot. Keep source archives and working contact sheets outside `public`.
2. Compare terrain, crops, one pen and one machine in the same scene. Check the 2:1 perspective, scale, light direction, silhouette and alpha edges before processing the larger set. Label geometry used as temporary art.
3. Preserve a shared contact point and scale across frames. Record trim offsets and atlas UV bounds independently of the texture. Validate transparent edges, stable anchors and padding at the supported zooms. Use a single existing image-processing tool when possible.
4. For an optional contact sheet, run `python3 .agents/skills/farm-sprite-art/scripts/render_sprite_preview_sheet.py --frames-dir <normalized-png-directory> --out <scratch-sheet.png>` from the repo root if Pillow is available. The helper centers frames for visual comparison. Check actual pivot and footprint alignment in the game scene.
