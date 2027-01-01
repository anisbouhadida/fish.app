import { NgOptimizedImage } from '@angular/common';
import { Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import {
  arrivalRipple,
  Ripple,
  signInRipple,
  WATERLINE_HEIGHT,
  WATERLINE_TOP,
  WATERLINE_WIDTH,
  WaterlineRipple,
} from './waterline-ripple';

@Component({
  selector: 'app-waterline',
  imports: [NgOptimizedImage],
  host: { 'aria-hidden': 'true' },
  template: `
    <div class="artwork" [class.ready]="ready()">
      <img
        #art
        ngSrc="waterline.jpg"
        width="1254"
        height="1254"
        alt=""
        priority
        (load)="onLoad()"
      />
      <canvas #water [width]="width" [height]="height" hidden></canvas>
    </div>
  `,
  styleUrl: './waterline.scss',
})
export class Waterline {
  private readonly art = viewChild.required<ElementRef<HTMLImageElement>>('art');
  private readonly water = viewChild.required<ElementRef<HTMLCanvasElement>>('water');
  private readonly destroyRef = inject(DestroyRef);
  private motionPreference?: MediaQueryList;
  private context?: CanvasRenderingContext2D;
  private source?: ImageData;
  private frame?: ImageData;
  private animation?: number;
  private animationFailed = false;

  protected readonly width = WATERLINE_WIDTH;
  protected readonly height = WATERLINE_HEIGHT;

  protected readonly ready = signal(false);
  private loading = false;
  private submitted = false;

  protected async onLoad(): Promise<void> {
    if (this.loading || this.ready()) return;
    this.loading = true;
    const image = this.art().nativeElement;
    let decoded = true;
    try {
      if (image.decode) await image.decode();
    } catch {
      decoded = false;
    }
    if (this.destroyRef.destroyed || (!decoded && !image.naturalWidth)) return;
    this.ready.set(true);
    if (!decoded) return;
    this.motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
    const stopOnReducedMotion = () => {
      if (this.motionPreference?.matches) this.stop();
    };
    this.motionPreference.addEventListener('change', stopOnReducedMotion);
    this.destroyRef.onDestroy(() => {
      this.motionPreference?.removeEventListener('change', stopOnReducedMotion);
      if (this.animation !== undefined) cancelAnimationFrame(this.animation);
    });
    if (!this.submitted) this.play(arrivalRipple);
  }

  ripple(): void {
    this.submitted = true;
    this.play(signInRipple);
  }

  private play(wave: Ripple): void {
    if (this.animationFailed || !this.motionPreference || this.motionPreference.matches) return;
    try {
      this.start(wave);
    } catch {
      this.disableAnimation();
    }
  }

  private start(wave: Ripple): void {
    const image = this.art().nativeElement;
    const canvas = this.water().nativeElement;
    if (!image.getBoundingClientRect().width || document.hidden) return;
    if (!this.context) {
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) {
        this.disableAnimation();
        return;
      }
      context.drawImage(image, 0, -WATERLINE_TOP, WATERLINE_WIDTH, WATERLINE_WIDTH);
      this.source = context.getImageData(0, 0, WATERLINE_WIDTH, WATERLINE_HEIGHT);
      this.frame = context.createImageData(WATERLINE_WIDTH, WATERLINE_HEIGHT);
      this.context = context;
    }
    const context = this.context;
    const source = this.source!;
    const frame = this.frame!;
    this.stop();
    const ripple = new WaterlineRipple(wave);
    const start = performance.now();
    const update = (now: number) => {
      const elapsed = Math.max(0, now - start);
      if (elapsed >= wave.duration || document.hidden) {
        this.stop();
        return;
      }
      try {
        ripple.render(source, frame, elapsed);
        context.putImageData(frame, 0, 0);
        canvas.hidden = false;
        this.animation = requestAnimationFrame(update);
      } catch {
        this.disableAnimation();
      }
    };
    this.animation = requestAnimationFrame(update);
  }

  private disableAnimation(): void {
    this.animationFailed = true;
    this.stop();
  }

  private stop(): void {
    if (this.animation !== undefined) cancelAnimationFrame(this.animation);
    this.animation = undefined;
    this.water().nativeElement.hidden = true;
  }
}
