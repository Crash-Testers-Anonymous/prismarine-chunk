const constants = require('./constants')
const paletteContainer = require('./PaletteContainer')
const varInt = require('../common/varInt')
const SingleValueContainer = paletteContainer.SingleValueContainer
const IndirectPaletteContainer = paletteContainer.IndirectPaletteContainer
const DirectPaletteContainer = paletteContainer.DirectPaletteContainer

// 26.4+ stores one biome per block (Strategy.createForBiomes: 16x16x16, linear palettes for 1-4 bits,
// hashmap palettes for 5-8, global above) instead of one per 4x4x4 cell (createForNoiseBiomes).
function layout (fullResolution) {
  return fullResolution
    ? { capacity: constants.BLOCK_SECTION_VOLUME, maxBits: constants.MAX_BITS_PER_FULL_BIOME }
    : { capacity: constants.BIOME_SECTION_VOLUME, maxBits: constants.MAX_BITS_PER_BIOME }
}

class BiomeSection {
  constructor (options) {
    this.noSizePrefix = options?.noSizePrefix // 1.21.5+ writes no size prefix before chunk containers, it's computed dynamically to save 1 byte
    this.fullResolution = !!options?.fullResolution
    const { capacity, maxBits } = layout(this.fullResolution)
    this.data = options?.data ?? new SingleValueContainer({
      noSizePrefix: this.noSizePrefix,
      value: options?.singleValue ?? 0,
      bitsPerValue: constants.MIN_BITS_PER_BIOME,
      capacity,
      maxBits
    })
  }

  getBiomeIndex (pos) {
    return this.fullResolution ? (pos.y << 8) | (pos.z << 4) | pos.x : (pos.y << 4) | (pos.z << 2) | pos.x
  }

  toJson () {
    return this.data.toJson()
  }

  static fromJson (j, fullResolution) {
    return new BiomeSection({
      fullResolution,
      data: paletteContainer.fromJson(j)
    })
  }

  get (pos) {
    return this.data.get(this.getBiomeIndex(pos))
  }

  set (pos, biomeId) {
    this.data = this.data.set(this.getBiomeIndex(pos), biomeId)
  }

  static fromLocalPalette ({ palette, data, noSizePrefix }) {
    return new BiomeSection({
      noSizePrefix,
      data: palette.length === 1
        ? new SingleValueContainer({
          noSizePrefix,
          value: palette[0],
          bitsPerValue: constants.MIN_BITS_PER_BIOME,
          capacity: constants.BIOME_SECTION_VOLUME,
          maxBits: constants.MAX_BITS_PER_BIOME
        })
        : new IndirectPaletteContainer({
          noSizePrefix,
          palette,
          data
        })
    })
  }

  write (smartBuffer) {
    this.data.write(smartBuffer)
  }

  static read (smartBuffer, maxBitsPerBiome = constants.GLOBAL_BITS_PER_BIOME, noSizePrefix, fullResolution) {
    const { capacity, maxBits } = layout(fullResolution)
    const bitsPerBiome = smartBuffer.readUInt8()
    if (bitsPerBiome > Math.max(8, maxBitsPerBiome)) throw new Error(`Bits per biome is too big: ${bitsPerBiome}`)

    // Case 1: Single Value Container (all biomes in the section are the same)
    if (bitsPerBiome === 0) {
      const section = new BiomeSection({
        noSizePrefix,
        fullResolution,
        singleValue: varInt.read(smartBuffer)
      })
      if (!noSizePrefix) smartBuffer.readUInt8()
      return section
    }

    // Case 2: Direct Palette (global palette)
    if (bitsPerBiome > maxBits) {
      return new BiomeSection({
        noSizePrefix,
        fullResolution,
        data: new DirectPaletteContainer({
          noSizePrefix,
          bitsPerValue: maxBitsPerBiome,
          capacity
        }).readBuffer(smartBuffer, bitsPerBiome)
      })
    }

    // Case 3: Indirect Palette (local palette)
    const palette = []
    const paletteLength = varInt.read(smartBuffer)
    for (let i = 0; i < paletteLength; ++i) {
      palette.push(varInt.read(smartBuffer))
    }

    return new BiomeSection({
      fullResolution,
      data: new IndirectPaletteContainer({
        noSizePrefix,
        bitsPerValue: bitsPerBiome,
        capacity,
        maxBits,
        maxBitsPerBlock: maxBitsPerBiome,
        palette
      }).readBuffer(smartBuffer, bitsPerBiome)
    })
  }
}

module.exports = BiomeSection
