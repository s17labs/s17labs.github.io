/** Minimal typings for the `gifenc` package (ships none). */
declare module 'gifenc' {
  export interface GifFrameOptions {
    /** Color table for this frame. Required on the first frame written. */
    palette?: [number, number, number][] | [number, number, number, number][] | null;
    /** Delay before the next frame, in milliseconds. */
    delay?: number;
    /** -1 = play once, 0 = loop forever, >0 = loop that many times. Consumed on the first frame. */
    repeat?: number;
    /** Dispose method for this frame. */
    dispose?: number;
    transparent?: boolean;
    transparentIndex?: number;
    colorDepth?: number;
    first?: boolean;
  }

  export interface GifEncoderInstance {
    writeFrame(index: Uint8Array, width: number, height: number, opts?: GifFrameOptions): void;
    finish(): void;
    bytes(): Uint8Array;
  }

  export interface QuantizeOptions {
    format?: 'rgb565' | 'rgb444' | 'rgba4444';
    oneBitAlpha?: boolean | number;
    clearAlpha?: boolean;
    clearAlphaThreshold?: number;
    clearAlphaColor?: number;
  }

  export function GIFEncoder(opts?: { auto?: boolean; initialCapacity?: number }): GifEncoderInstance;
  export function quantize(
    rgba: Uint8Array | Uint8ClampedArray,
    maxColors: number,
    options?: QuantizeOptions,
  ): [number, number, number][];
  export function applyPalette(
    rgba: Uint8Array | Uint8ClampedArray,
    palette: [number, number, number][] | [number, number, number, number][],
    format?: 'rgb565' | 'rgb444' | 'rgba4444',
  ): Uint8Array;
}
