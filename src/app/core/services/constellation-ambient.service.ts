import { Inject, Injectable, OnDestroy, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Subject } from 'rxjs';

export type ConstellationZone = 'header' | 'sidebar';

export interface ConstellationBurstEvent {
  zone: ConstellationZone;
  constellationIndex: number;
  xRatio: number;
  yRatio: number;
  rotationRad: number;
  scale: number;
  durationMs: number;
}

@Injectable({
  providedIn: 'root',
})
export class ConstellationAmbientService implements OnDestroy {
  private readonly burstSubject = new Subject<ConstellationBurstEvent>();
  readonly bursts$ = this.burstSubject.asObservable();

  private readonly isBrowser: boolean;
  private intervalTimer?: ReturnType<typeof setInterval>;
  private started = false;

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  ensureStarted(): void {
    if (!this.isBrowser || this.started) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    this.started = true;
    this.emitRandomBurst();
    this.intervalTimer = setInterval(() => {
      if (!document.hidden) {
        this.emitRandomBurst();
      }
    }, 2400);
  }

  private emitRandomBurst(): void {
    const zone: ConstellationZone = Math.random() < 0.55 ? 'header' : 'sidebar';
    const xRatio =
      zone === 'header'
        ? Math.random() < 0.5
          ? 0.08 + Math.random() * 0.28 // Left side of title bar
          : 0.64 + Math.random() * 0.28 // Right side of title bar
        : 0.16 + Math.random() * 0.68;

    const yRatio = zone === 'header' ? 0.32 + Math.random() * 0.36 : 0.1 + Math.random() * 0.8;

    this.burstSubject.next({
      zone,
      constellationIndex: Math.floor(Math.random() * 7),
      xRatio,
      yRatio,
      rotationRad: (Math.random() - 0.5) * 0.8,
      scale: zone === 'header' ? 0.82 + Math.random() * 0.28 : 0.88 + Math.random() * 0.36,
      durationMs: 2000,
    });
  }

  ngOnDestroy(): void {
    if (this.intervalTimer) {
      clearInterval(this.intervalTimer);
    }
    this.burstSubject.complete();
  }
}
