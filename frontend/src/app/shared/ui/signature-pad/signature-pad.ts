import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, output, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

/**
 * Customer signature drawn with a finger, stylus or mouse.
 * Pointer Events cover touch, pen and mouse with one API. The canvas is sized for the screen's pixel
 * density (devicePixelRatio) so lines stay sharp on phones, and strokes are smoothed with quadratic
 * curves through the midpoints of the sampled points.
 */
@Component({
  selector: 'app-signature-pad',
  imports: [MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pad" [class.pad--empty]="empty()">
      <canvas #canvas aria-label="Signature area: sign with your finger" role="img"></canvas>
      @if (empty()) { <span class="hint">Sign here</span> }
      <span class="line" aria-hidden="true"></span>
    </div>
    <div class="bar">
      <span class="ff-muted small">{{ empty() ? 'Ask the customer to sign above.' : 'Signed.' }}</span>
      <button mat-button type="button" (click)="clear()" [disabled]="empty()"><mat-icon>backspace</mat-icon> Clear</button>
    </div>
  `,
  styles: `
    .pad { position: relative; height: 200px; border: 2px dashed var(--ff-border-strong); border-radius: var(--ff-radius-card); background: var(--ff-surface); touch-action: none; }
    .pad:not(.pad--empty) { border-style: solid; border-color: var(--ff-primary); }
    canvas { position: absolute; inset: 0; width: 100%; height: 100%; cursor: crosshair; touch-action: none; }
    .hint { position: absolute; inset: 0; display: grid; place-items: center; color: var(--ff-border-strong); font-size: 20px; pointer-events: none; }
    .line { position: absolute; left: 24px; right: 24px; bottom: 44px; border-bottom: 1px solid var(--ff-border); pointer-events: none; }
    .bar { display: flex; justify-content: space-between; align-items: center; margin-top: var(--ff-space-1); }
    .small { font-size: 14px; }
  `,
})
export class SignaturePad implements AfterViewInit, OnDestroy {
  readonly changed = output<boolean>(); // emits true when something has been drawn
  protected readonly empty = signal(true);

  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private ctx!: CanvasRenderingContext2D;
  private points: { x: number; y: number }[] = [];
  private drawing = false;
  private resizeObserver?: ResizeObserver;

  ngAfterViewInit(): void {
    const canvas = this.canvasRef().nativeElement;
    this.ctx = canvas.getContext('2d')!;
    this.resize();
    this.resizeObserver = new ResizeObserver(() => { if (this.empty()) this.resize(); });
    this.resizeObserver.observe(canvas);

    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointermove', this.move);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', this.up);
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
  }

  clear(): void {
    const c = this.canvasRef().nativeElement;
    this.ctx.clearRect(0, 0, c.width, c.height);
    this.empty.set(true);
    this.changed.emit(false);
  }

  isEmpty(): boolean {
    return this.empty();
  }

  /** The signature as a PNG (what the API expects). */
  toBlob(): Promise<Blob> {
    return new Promise((resolve, reject) =>
      this.canvasRef().nativeElement.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read the signature'))), 'image/png'));
  }

  private resize(): void {
    const c = this.canvasRef().nativeElement;
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    c.width = c.offsetWidth * ratio;
    c.height = c.offsetHeight * ratio;
    this.ctx.scale(ratio, ratio);
    this.ctx.lineWidth = 2.6;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.ctx.strokeStyle = '#111827';
  }

  private pos(e: PointerEvent) {
    const r = this.canvasRef().nativeElement.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private readonly down = (e: PointerEvent) => {
    e.preventDefault();
    this.canvasRef().nativeElement.setPointerCapture(e.pointerId); // keep receiving moves if the finger leaves the box
    this.drawing = true;
    const p = this.pos(e);
    this.points = [p];
    this.ctx.beginPath();
    this.ctx.arc(p.x, p.y, 1.3, 0, Math.PI * 2); // a tap draws a dot
    this.ctx.fillStyle = '#111827';
    this.ctx.fill();
  };

  private readonly move = (e: PointerEvent) => {
    if (!this.drawing) return;
    e.preventDefault();
    this.points.push(this.pos(e));
    const n = this.points.length;
    if (n < 3) return;
    // smooth curve: from the midpoint of the previous segment, through the last point, to the new midpoint
    const [a, b, c] = [this.points[n - 3]!, this.points[n - 2]!, this.points[n - 1]!];
    this.ctx.beginPath();
    this.ctx.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2);
    this.ctx.quadraticCurveTo(b.x, b.y, (b.x + c.x) / 2, (b.y + c.y) / 2);
    this.ctx.stroke();
    if (this.empty()) {
      this.empty.set(false);
      this.changed.emit(true);
    }
  };

  private readonly up = () => {
    this.drawing = false;
  };
}
