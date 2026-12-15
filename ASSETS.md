# Asset sources
Use local PNGs, consistent isometric angle, no extracted commercial game assets. Sources checked at planning stage; downloads, actual file contents and visual compatibility not yet tested. Verify bundled license, record filename/source/license in assets-manifest.json, retain license notices. No need to generate images.

- Primary: Kenney Isometric Miniature Farm — CC0 — https://kenney-assets.itch.io/isometric-miniature-farm
- Supplement: Grab3D Cozy Isometric Farm Sprites — CC0 — https://grab3d.com/sprites/cozy-isometric-farm/
- Supplement: FreeGameSprites Farm & Ranch — listed CC0 — https://freegamesprites.com/en/packs/farm
- UI: Kenney UI Pack — CC0 — https://kenney.nl/assets/ui-pack
- Audio: Kenney Interface Sounds — CC0 — https://kenney.nl/assets/interface-sounds

Download primary first. Inventory files once, select terrain/soil/buildings/crops/animals/items/decorations/audio. Normalize scale and anchors, use existing PNGs and atlas only if useful. Missing sprites use simple labeled colored geometric placeholders, not stolen assets. Never block gameplay because a decorative sprite is unavailable. If source cannot be downloaded, report URL and continue with placeholders. No external CDN runtime. Bundle licensed Mali and Noto Sans Thai WOFF2 locally with notices. Keep unused source ZIPs outside shipped public folder. Verify all referenced files and license records before release.

See ASSET_PIPELINE.md and GRAPHICS_STANDARD.md. No final placeholder art without explicit approval; temporary labeled geometry only for development.

## Shipped Farm Village artwork

The shipped PNGs are original Farm Village art under CC0 1.0 Universal. Regenerate them with `python3 tools/draw_sprites.py` from the repository root. The drawing modules live beside the entry point. No external artwork was imported for Task 06. Font attribution stays with the bundled OFL notices.

`public/assets/assets-manifest.json` records each source path, image dimensions, footprint, ground anchor, author, license and SHA-256. Trimmed thumbnails include the original canvas size and crop offset. The scene atlas is lossless WebP and its metadata records the file path, packed pivots, padding and checksum. The offline cache includes the atlas image and UI thumbnails. The runtime bundle contains the required sprite identifiers and atlas coordinates. Individual atlas source PNGs and the full metadata remain available for regeneration and inspection.
