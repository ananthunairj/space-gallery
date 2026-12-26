import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { ConstellationWaveComponent } from '../constellation-wave/constellation-wave.component';

@Component({
  selector: 'app-side-nav',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, ConstellationWaveComponent],
  template: `
    <aside class="left-pane" aria-label="Primary navigation">
      <app-constellation-wave zone="sidebar" />
      <nav class="side-nav">
        <a
          routerLink="/"
          routerLinkActive="active"
          [routerLinkActiveOptions]="{ exact: true }"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <ellipse cx="12" cy="12" rx="4" ry="9" />
            <path d="M3.6 9h16.8M3.6 15h16.8" />
          </svg>
          <span>3D Globe</span>
        </a>

        <a routerLink="/isro-hangar" routerLinkActive="active">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M12 2c3.5 2.5 5 6.5 5 11l-5 3-5-3c0-4.5 1.5-8.5 5-11z" />
            <path d="M7 13l-3 3.5V19l3-1M17 13l3 3.5V19l-3-1" />
            <circle cx="12" cy="9" r="1.5" />
          </svg>
          <span>ISRO 3D Hangar</span>
        </a>

        <a routerLink="/cosmos" routerLinkActive="active">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z" />
            <circle cx="18.5" cy="17.5" r="1.5" />
            <circle cx="6" cy="18" r="1" />
          </svg>
          <span>Cosmic Feed</span>
        </a>

        <a routerLink="/epic-image" routerLinkActive="active">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" rx="3" />
            <circle cx="9" cy="10" r="2" />
            <path d="M21 15l-4.5-4.5L7 20" />
          </svg>
          <span>Earth Observatory</span>
        </a>

        <a routerLink="/launch-stimulation" routerLinkActive="active">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M3 19c4-7 9-12 17-15" />
            <path d="M15 4h5v5" />
            <path d="M4 20h16" />
          </svg>
          <span>Launch Stimulation</span>
        </a>
      </nav>
    </aside>
  `,
  styles: [
    `
      .left-pane {
        position: relative;
        width: 232px;
        height: 100%;
        flex-shrink: 0;
        padding: 1.25rem 0.85rem;
        overflow: hidden;
        background: #090b0f;
        border-right: 1px solid rgba(255, 255, 255, 0.08);
      }

      .side-nav {
        position: sticky;
        top: 5.25rem;
        z-index: 2;
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
      }

      .side-nav a {
        display: flex;
        align-items: center;
        gap: 0.8rem;
        padding: 0.78rem 0.95rem;
        border-radius: 10px;
        color: #8b92a1;
        text-decoration: none;
        font-size: 0.9rem;
        font-weight: 500;
        border: 1px solid transparent;
        transition: color 0.18s ease, background 0.18s ease, border-color 0.18s ease;
      }

      .side-nav a svg {
        width: 19px;
        height: 19px;
        flex-shrink: 0;
      }

      .side-nav a:hover {
        color: #f4f4f5;
        background: rgba(255, 255, 255, 0.05);
      }

      .side-nav a.active {
        color: #090b0f;
        background: #f4f4f5;
        font-weight: 600;
      }

      @media (max-width: 820px) {
        .left-pane {
          width: 100%;
          height: auto;
          padding: 0.5rem 0.65rem;
          border-right: none;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          overflow-x: auto;
          overflow-y: hidden;
          -webkit-overflow-scrolling: touch;
          scrollbar-width: none;
        }

        .left-pane::-webkit-scrollbar {
          display: none;
        }

        .side-nav {
          position: static;
          flex-direction: row;
          justify-content: flex-start;
          flex-wrap: nowrap;
          gap: 0.4rem;
          width: max-content;
          min-width: 100%;
        }

        .side-nav a {
          padding: 0.46rem 0.78rem;
          font-size: 0.8rem;
          gap: 0.45rem;
          white-space: nowrap;
          flex-shrink: 0;
        }

        .side-nav a svg {
          width: 16px;
          height: 16px;
        }
      }
    `,
  ],
})
export class SideNavComponent {}
