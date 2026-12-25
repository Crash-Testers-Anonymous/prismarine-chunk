/* eslint-env mocha */
const assert = require('assert')
const { Vec3 } = require('vec3')

// 26.4 sends one biome per block (16x16x16 per section) instead of one per 4x4x4 cell.
describe('26.4 per-block biomes', () => {
  const Chunk = require('../index')('26.4')
  const registry = require('minecraft-data')('26.4')
  const plains = registry.biomesByName.plains.id
  const desert = registry.biomesByName.desert.id
  const river = registry.biomesByName.river.id

  it('keeps neighbouring blocks apart and survives dump/load', () => {
    const chunk = new Chunk({ minY: -64, worldHeight: 384 })
    for (let x = 0; x < 16; x++) chunk.setBiome(new Vec3(x, 70, 3), x % 2 ? desert : plains)
    chunk.setBiome(new Vec3(5, 71, 3), river)
    const loaded = new Chunk({ minY: -64, worldHeight: 384 })
    loaded.load(chunk.dump())
    for (let x = 0; x < 16; x++) assert.strictEqual(loaded.getBiome(new Vec3(x, 70, 3)), x % 2 ? desert : plains)
    assert.strictEqual(loaded.getBiome(new Vec3(5, 71, 3)), river)
    assert.strictEqual(loaded.getBiome(new Vec3(5, 72, 3)), 0)
    assert.ok(loaded.dump().equals(chunk.dump()))
  })

  it('still uses 4x4x4 cells before 26.4', () => {
    const Chunk263 = require('../index')('26.3')
    const chunk = new Chunk263({ minY: -64, worldHeight: 384 })
    chunk.setBiome(new Vec3(0, 70, 0), desert)
    assert.strictEqual(chunk.getBiome(new Vec3(3, 71, 3)), desert)
  })
})
