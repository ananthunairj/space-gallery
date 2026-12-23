import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-side-nav',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <aside class="left-pane" aria-label="Primary navigation">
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
      </nav>
    </aside>
  `,
  styles: [
    `
      .left-pane {
        width: 232px;
        height: 100%;
        flex-shrink: 0;
        padding: 1.25rem 0.85rem;
        background: #090b0f;
        border-right: 1px solid rgba(255, 255, 255, 0.08);
      }

      .side-nav {
        position: sticky;
        top: 5.25rem;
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
          padding: 0.65rem 0.85rem;
          border-right: none;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
        }

        .side-nav {
          position: static;
          flex-direction: row;
          justify-content: center;
          flex-wrap: wrap;
          gap: 0.45rem;
        }

        .side-nav a {
          padding: 0.5rem 0.85rem;
          font-size: 0.84rem;
        }
      }
    `,
  ],
})
export class SideNavComponent {}
