// The artwork is square. Only the water below the horizon is sampled and distorted.
export const WATERLINE_WIDTH = 800;
export const WATERLINE_TOP = 523;
export const WATERLINE_HEIGHT = WATERLINE_WIDTH - WATERLINE_TOP;

export interface Ripple {
  x: number;
  y: number;
  duration: number;
  speed: number;
  strength: number;
}

export const arrivalRipple: Ripple = { x: 398, y: 34, duration: 2100, speed: 355, strength: 1 };
export const signInRipple: Ripple = { x: 564, y: 25, duration: 1500, speed: 414, strength: 0.88 };

// Perspective compresses the concentric wavefronts toward the horizon.
export class WaterlineRipple {
  private readonly distance = new Float32Array(WATERLINE_WIDTH * WATERLINE_HEIGHT);
  private readonly normalX = new Float32Array(this.distance.length);
  private readonly normalY = new Float32Array(this.distance.length);
  private readonly depth = new Float32Array(WATERLINE_HEIGHT);
  private readonly slope = new Float32Array(1150);

  constructor(private readonly wave: Ripple) {
    for (let y = 0; y < WATERLINE_HEIGHT; y++) {
      const z = ((y - wave.y) * 3.95) / (1 + y * 0.0018);
      this.depth[y] = Math.min(1, y / 13) * Math.min(1, (WATERLINE_HEIGHT - y - 1) / 42);
      for (let x = 0; x < WATERLINE_WIDTH; x++) {
        const i = y * WATERLINE_WIDTH + x;
        const dx = x - wave.x;
        const radius = Math.sqrt(dx * dx + z * z + 1);
        this.distance[i] = radius;
        this.normalX[i] = dx / radius;
        this.normalY[i] = z / radius;
      }
    }
  }

  render(source: ImageData, frame: ImageData, elapsed: number): void {
    const seconds = elapsed / 1000;
    const envelope = Math.max(0, 1 - elapsed / this.wave.duration);
    const amplitude = this.wave.strength * Math.min(1, seconds * 9) * envelope ** 1.45;
    for (let radius = 0; radius < this.slope.length; radius++) {
      const offset = radius - seconds * this.wave.speed;
      const packet = Math.exp(-((offset / (offset > 0 ? 48 : 128)) ** 2));
      this.slope[radius] = amplitude * packet * Math.sin(offset * 0.078) * Math.min(1, radius / 35);
    }

    const pixels = frame.data;
    const original = source.data;
    pixels.set(original);
    for (let y = 1; y < WATERLINE_HEIGHT - 1; y++) {
      for (let x = 1; x < WATERLINE_WIDTH - 1; x++) {
        const i = y * WATERLINE_WIDTH + x;
        const radius = this.distance[i];
        const k = Math.floor(radius);
        const slope =
          (this.slope[k] + (this.slope[k + 1] - this.slope[k]) * (radius - k)) *
          this.depth[y] *
          Math.min(1, x / 12, (WATERLINE_WIDTH - x - 1) / 12);
        if (Math.abs(slope) < 0.0003) continue;

        // Bilinear sampling preserves the fine detail of the reflected fins.
        const sx = Math.max(0, Math.min(WATERLINE_WIDTH - 1.01, x + slope * this.normalX[i] * 13));
        const sy = Math.max(0, Math.min(WATERLINE_HEIGHT - 1.01, y + slope * this.normalY[i] * 9));
        const left = Math.floor(sx);
        const top = Math.floor(sy);
        const fx = sx - left;
        const fy = sy - top;
        const start = (top * WATERLINE_WIDTH + left) * 4;
        const shine = slope * this.normalY[i] * 23 + slope * slope * 17;
        for (let channel = 0; channel < 3; channel++) {
          const a = start + channel;
          const b = a + WATERLINE_WIDTH * 4;
          const near = original[a] + (original[a + 4] - original[a]) * fx;
          const far = original[b] + (original[b + 4] - original[b]) * fx;
          pixels[4 * i + channel] = near + (far - near) * fy + shine;
        }
      }
    }
  }
}
