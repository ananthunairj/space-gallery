import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [RouterLink],
  template: `
    <header class="top-header">
      <a class="brand-title" routerLink="/">SPACE GALLERY</a>
    </header>
  `,
  styles: [
    `
      .top-header {
        position: sticky;
        top: 0;
        z-index: 40;
        height: 68px;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0 2rem;
        background: rgba(9, 11, 15, 0.92);
        backdrop-filter: blur(18px);
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      }

      .brand-title {
        text-decoration: none;
        font-family: 'Orbitron', 'Inter', sans-serif;
        font-size: clamp(1.35rem, 2.5vw, 2rem);
        font-weight: 700;
        letter-spacing: 0.28em;
        text-indent: 0.28em;
        color: #f4f4f5;
      }
    `,
  ],
})
export class HeaderComponent {}
