import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { ConstellationWaveComponent } from '../constellation-wave/constellation-wave.component';
import { MobileNavService } from '../../../core/services/mobile-nav.service';

@Component({
  selector: 'app-side-nav',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, ConstellationWaveComponent],
  template: `
    @if (mobileNav.isOpen()) {
      <div
        class="nav-backdrop"
        aria-hidden="true"
        (click)="mobileNav.close()"
      ></div>
    }

    <aside
      class="left-pane"
      [class.mobile-open]="mobileNav.isOpen()"
      aria-label="Primary navigation"
    >
      <app-constellation-wave zone="sidebar" />
      <div class="mobile-drawer-head">
        <span>NAVIGATION</span>
        <button
          type="button"
          class="drawer-close"
          aria-label="Close navigation menu"
          (click)="mobileNav.close()"
        >
          ✕
        </button>
      </div>
      <nav class="side-nav">
        <a
          routerLink="/"
          routerLinkActive="active"
          [routerLinkActiveOptions]="{ exact: true }"
          (click)="mobileNav.close()"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <ellipse cx="12" cy="12" rx="4" ry="9" />
            <path d="M3.6 9h16.8M3.6 15h16.8" />
          </svg>
          <span>3D Globe</span>
        </a>

        <a routerLink="/isro-hangar" routerLinkActive="active" (click)="mobileNav.close()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M12 2c3.5 2.5 5 6.5 5 11l-5 3-5-3c0-4.5 1.5-8.5 5-11z" />
            <path d="M7 13l-3 3.5V19l3-1M17 13l3 3.5V19l-3-1" />
            <circle cx="12" cy="9" r="1.5" />
          </svg>
          <span>ISRO Vehicles</span>
        </a>

        <a routerLink="/launch-stimulation" routerLinkActive="active" (click)="mobileNav.close()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M3 19c4-7 9-12 17-15" />
            <path d="M15 4h5v5" />
            <path d="M4 20h16" />
          </svg>
          <span>Launch Stimulation</span>
        </a>

        <a routerLink="/epic-image" routerLinkActive="active" (click)="mobileNav.close()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" rx="3" />
            <circle cx="9" cy="10" r="2" />
            <path d="M21 15l-4.5-4.5L7 20" />
          </svg>
          <span>Earth Observatory</span>
        </a>

        <a routerLink="/cosmos" routerLinkActive="active" (click)="mobileNav.close()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z" />
            <circle cx="18.5" cy="17.5" r="1.5" />
            <circle cx="6" cy="18" r="1" />
          </svg>
          <span>Cosmic Feed</span>
        </a>

        <a routerLink="/personal-archive" routerLinkActive="active" (click)="mobileNav.close()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v17H6.5A2.5 2.5 0 0 0 4 22V5.5z" />
            <path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H12v17h5.5A2.5 2.5 0 0 1 20 22V5.5z" />
          </svg>
          <span>Personal Archive</span>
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

      .nav-backdrop {
        display: none;
      }

      .mobile-drawer-head {
        display: none;
      }

      @media (max-width: 820px) {
        .nav-backdrop {
          display: block;
          position: fixed;
          inset: 0;
          z-index: 48;
          background: rgba(5, 6, 9, 0.72);
          backdrop-filter: blur(4px);
        }

        .left-pane {
          position: fixed;
          top: 0;
          left: 0;
          bottom: 0;
          z-index: 50;
          width: min(270px, 82vw);
          height: 100dvh;
          padding: 1rem 0.9rem;
          border-right: 1px solid rgba(255, 255, 255, 0.12);
          border-bottom: none;
          background: #090b0f;
          transform: translateX(-105%);
          transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
          box-shadow: 16px 0 40px rgba(0, 0, 0, 0.7);
          overflow-y: auto;
        }

        .left-pane.mobile-open {
          transform: translateX(0);
        }

        .mobile-drawer-head {
          position: relative;
          z-index: 2;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0.2rem 0.35rem 0.85rem;
          margin-bottom: 0.65rem;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          font-size: 0.72rem;
          font-weight: 700;
          letter-spacing: 0.14em;
          color: #8b92a1;
        }

        .drawer-close {
          width: 30px;
          height: 30px;
          border-radius: 8px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.05);
          color: #f4f4f5;
          cursor: pointer;
        }

        .side-nav {
          position: static;
          flex-direction: column;
          gap: 0.4rem;
        }

        .side-nav a {
          padding: 0.78rem 0.95rem;
          font-size: 0.92rem;
        }
      }
    `,
  ],
})
export class SideNavComponent {
  constructor(readonly mobileNav: MobileNavService) {}
}
