import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ConstellationWaveComponent } from '../components/constellation-wave/constellation-wave.component';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [RouterLink, ConstellationWaveComponent],
  template: `
    <header class="top-header">
      <app-constellation-wave zone="header" />
      <a class="brand-wrap" routerLink="/">
        <span class="brand-title">
          <span class="title-space">SPACE</span>
          <span class="title-gallery">GALLERY</span>
        </span>
        <span class="brand-signature">-Anandhu</span>
      </a>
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
        overflow: hidden;
        background: rgba(9, 11, 15, 0.92);
        backdrop-filter: blur(18px);
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      }

      .brand-wrap {
        position: relative;
        z-index: 2;
        display: inline-flex;
        align-items: baseline;
        text-decoration: none;
      }

      .brand-title {
        display: inline-flex;
        align-items: center;
        gap: 0.55em;
        font-family: 'Orbitron', 'Inter', sans-serif;
        font-size: clamp(1.35rem, 2.5vw, 2rem);
        font-weight: 700;
        line-height: 1.05;
        letter-spacing: 0.28em;
        text-indent: 0.28em;
      }

      .title-space {
        color: #f4f4f5;
      }

      .title-gallery {
        color: #ef4444;
        text-shadow: 0 0 22px rgba(239, 68, 68, 0.35);
      }

      .brand-signature {
        position: absolute;
        left: calc(100% - 0.25rem);
        top: 40%;
        white-space: nowrap;
        font-family: 'Wistania', cursive, sans-serif;
        font-size: clamp(1.85rem, 2.8vw, 2.45rem);
        font-weight: 700;
        -webkit-text-stroke: 0.6px rgba(125, 211, 252, 0.65);
        line-height: 1;
        letter-spacing: 0.02em;
        background: linear-gradient(125deg, #e0f2fe 0%, #38bdf8 48%, #2563eb 100%);
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
        filter: drop-shadow(0 0 8px rgba(56, 189, 248, 0.5));
      }
    `,
  ],
})
export class HeaderComponent {}
