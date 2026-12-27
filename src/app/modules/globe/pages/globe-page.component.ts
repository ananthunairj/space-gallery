import { Component, signal } from '@angular/core';
import { SpaceGlobeComponent } from '../components/space-globe.component';

@Component({
  selector: 'app-globe-page',
  standalone: true,
  imports: [SpaceGlobeComponent],
  template: `
    <main class="globe-page">
      <div class="globe-stage">
        <app-space-globe
          [autoRotate]="autoRotate()"
          (zoomedInChange)="isZoomedIn.set($event)"
        />
        @if (!isZoomedIn()) {
          <button
            type="button"
            class="spin-toggle"
            (click)="autoRotate.set(!autoRotate())"
          >
            {{ autoRotate() ? 'Pause Rotation' : 'Resume Rotation' }}
          </button>
        }
      </div>
    </main>
  `,
  styles: [
    `
      :host {
        flex: 1;
        display: flex;
        min-height: 0;
      }

      .globe-page {
        flex: 1;
        display: flex;
        width: 100%;
        height: 100%;
        min-height: 460px;
        padding: 0;
        margin: 0;
      }

      .globe-stage {
        position: relative;
        width: 100%;
        height: 100%;
        border-radius: 0;
        border: none;
        overflow: hidden;
      }

      .spin-toggle {
        position: absolute;
        right: 1.25rem;
        bottom: 1.25rem;
        z-index: 15;
        padding: 0.46rem 0.95rem;
        border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(13, 15, 20, 0.86);
        backdrop-filter: blur(12px);
        color: #e4e4e7;
        font: inherit;
        font-size: 0.76rem;
        font-weight: 600;
        cursor: pointer;
        transition: border-color 0.2s ease, background 0.2s ease;
      }

      .spin-toggle:hover {
        border-color: rgba(255, 255, 255, 0.32);
        background: rgba(24, 27, 36, 0.95);
      }

      @media (max-width: 820px) {
        .globe-page {
          min-height: 400px;
        }

        .spin-toggle {
          right: 0.65rem;
          bottom: 0.65rem;
          padding: 0.4rem 0.75rem;
          font-size: 0.72rem;
        }
      }
    `,
  ],
})
export class GlobePageComponent {
  readonly autoRotate = signal<boolean>(true);
  readonly isZoomedIn = signal<boolean>(false);
}
