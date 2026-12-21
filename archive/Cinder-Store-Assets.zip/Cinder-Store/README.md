# Cinder store art

This pack covers all 203 rows of the supplied store catalog. It includes 157 parts, 31 engine swaps, 12 transmission swaps and three engine crates.

## Find an item

Open **Cinder-Store.html** in a browser. The catalog is self-contained and works offline. Select a card for its larger image, description, price, original drawing brief, frame key and PNG links. The left and right arrows move through filtered results. Use **Cinder-Store-Index.png** for a single sheet with all item names in CSV order.

For an individual icon, use the path in **Cinder-Store-Items.csv**. Each row keeps the original name, tier, price, shelf, type, kind, description, accent, sprite, drawing instruction and brief. The completed copy sets Art done to TRUE and adds the file paths and frame coordinates. Blank crate prices remain blank and appear as null in the manifest.

## Choose a resolution

| Folder | Canvas | Good for |
| --- | --- | --- |
| sprites/64 | 64 × 64 | Inventory, equipment slots and store cards |
| sprites/128 | 128 × 128 | Item details and larger previews |

The two sizes were rasterized separately from the same illustrated masters. PNGs use a fixed palette, fully transparent backgrounds and opaque pixels. The objects have different footprints so the small turbo still reads as smaller than the Pro Mod. Display each whole frame at an integer scale with nearest-neighbor filtering. Keep the frame centered. The art has no baked-in text, price label, tier badge or card background.

## Use an atlas

Each atlas has 16 columns and 13 rows. Frames follow the source CSV from left to right. The last five cells are transparent. Coordinates start at the upper left. There is no gap between cells. Each cell includes its own clear margin. The center origin is (0.5, 0.5).

| Texture | Frame map | Sheet size |
| --- | --- | --- |
| atlas/store-64.png | atlas/store-64.json | 1024 × 832 |
| atlas/store-128.png | atlas/store-128.json | 2048 × 1664 |

Use the Asset ID in the CSV or the id field in manifest.json as the frame key. The original Sprite column groups related designs. There are 139 base keys and 64 variants. A base keeps the source sprite key and variants append a double underscore and a normalized item name. Even a sprite name combined with a tier can identify more than one item. For instance, the two Tier 3 piston designs have different crowns and skirts.

The manifest provides byName for an exact name lookup and bySprite for related variants. The index field is zero-based. The sourceRow field counts the header as row 1. The price field is numeric or null. The priceLabel field preserves the CSV formatting. The tier colors are available in tiers. Plain cast parts stay unpainted where the art brief specifies a bare finish. Cinder.gpl contains the color ramps for use in a palette editor.

## Use with Phaser 3

Keep the pack in its own Cinder-Store directory under the game's static root. The loader is an ES module. This example assumes the scene module sits next to that directory and your game's Phaser instance is available globally.

```js
import { loadStoreArt, addStoreItem, storeItems } from './Cinder-Store/phaser-store.js'

export class PartsScene extends Phaser.Scene {
  preload() {
    loadStoreArt(this, 'Cinder-Store', 64)
  }

  create() {
    const part = storeItems(this).find(item => item.name === 'Pro Mod Billet Turbo')
    addStoreItem(this, part.id, 96, 96).setScale(2)
  }
}
```

Enable pixelArt in the game configuration. To load the larger sprites, change the size argument in both calls to 128. The two texture keys are cinder-store-64 and cinder-store-128. If your store already has its own loader, the PNG and matching JSON can be used directly with scene.load.atlas.

The store CSV supplies this pack's catalog. This pack does not update or replace the game's existing economy, database, car library or save data. Model names identify stylized game art. At icon size, fine mechanical details and small fittings are simplified. Some variants use distinct drawings to show geometry changes described in the briefs.

## Checks

Phaser 3.90.0 loaded all 203 named frames at each resolution in a headless texture test. Each extracted image matched its standalone PNG pixel for pixel. The two atlases contain 203 unique images apiece and no partially transparent pixels. Each item was checked against its CSV row. The viewer embeds the Barlow Condensed typeface under the SIL Open Font License included in the file.

