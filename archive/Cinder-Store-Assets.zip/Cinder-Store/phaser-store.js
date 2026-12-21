// Standalone Cinder store art loader for Phaser 3 (ES module).
// Point folder at the root of the extracted pack.
export function loadStoreArt(scene, folder = "Cinder-Store", size = 64) {
  if (![64, 128].includes(size)) throw new RangeError("Choose 64 or 128")
  const base = folder.replace(/\/$/, "")
  const key = "cinder-store-" + size
  if (!scene.cache.json.exists("cinder-store-manifest")) {
    scene.load.json("cinder-store-manifest", base + "/manifest.json")
  }
  if (!scene.textures.exists(key)) {
    const path = base + "/atlas/store-" + size
    scene.load.atlas(key, path + ".png", path + ".json")
  }
}
export function storeItems(scene) {
  return scene.cache.json.get("cinder-store-manifest").items
}
export function addStoreItem(scene, nameOrId, x, y, size = 64) {
  const data = scene.cache.json.get("cinder-store-manifest")
  const id = data.byName[nameOrId] || nameOrId
  const texture = "cinder-store-" + size
  if (!scene.textures.exists(texture) || !scene.textures.get(texture).has(id)) {
    throw new Error("Missing store frame " + nameOrId + " at " + size + "px")
  }
  return scene.add.image(x, y, texture, id).setOrigin(0.5)
}
