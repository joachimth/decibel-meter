/** Power spectrum of real blocks with a Hann window. The bins add up to the mean square of the signal. */
export class PowerSpectrum {
  readonly bins: Float64Array
  private readonly re: Float64Array
  private readonly im: Float64Array
  private readonly cos: Float64Array
  private readonly sin: Float64Array
  private readonly window: Float64Array
  private readonly reversed: Uint32Array

  constructor(readonly size: number) {
    const half = size / 2
    this.bins = new Float64Array(half)
    this.re = new Float64Array(size)
    this.im = new Float64Array(size)
    this.cos = Float64Array.from({ length: half }, (_, i) => Math.cos((2 * Math.PI * i) / size))
    this.sin = Float64Array.from({ length: half }, (_, i) => Math.sin((2 * Math.PI * i) / size))
    this.window = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size))
    const bits = Math.log2(size)
    this.reversed = Uint32Array.from({ length: size }, (_, i) => {
      let r = 0
      for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b)
      return r
    })
  }

  /** Analyse the `size` samples of a ring buffer that end just before `end`. */
  compute(ring: Float32Array, end: number): Float64Array {
    const { size, re, im, cos, sin } = this
    const start = end - size + ring.length
    for (let i = 0; i < size; i++) {
      re[this.reversed[i]] = ring[(start + i) % ring.length] * this.window[i]
    }
    im.fill(0)
    for (let len = 2; len <= size; len *= 2) {
      const half = len / 2
      const stride = size / len
      for (let block = 0; block < size; block += len) {
        for (let k = 0; k < half; k++) {
          const c = cos[k * stride]
          const s = sin[k * stride]
          const p = block + k
          const q = p + half
          const tr = re[q] * c + im[q] * s
          const ti = im[q] * c - re[q] * s
          re[q] = re[p] - tr
          im[q] = im[p] - ti
          re[p] += tr
          im[p] += ti
        }
      }
    }
    const scale = 2 / (size * size * 0.375) // one-sided, Hann window
    for (let k = 1; k < size / 2; k++) this.bins[k] = (re[k] * re[k] + im[k] * im[k]) * scale
    this.bins[0] = 0
    return this.bins
  }
}
