import { Component, computed, Inject, OnDestroy, OnInit, PLATFORM_ID, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { interval, Subscription } from 'rxjs';
import { SpaceGalleryService } from '../../../core/services/space-gallery.service';
import { SpaceCategory, SpaceGalleryItem } from '../../../core/models/space-image.model';

@Component({
  selector: 'app-cosmos-feed',
  standalone: true,
  imports: [FormsModule],
  template: `
    <main class="cosmos-page">
      <section class="gallery-section">
        <div class="gallery-header">
          <div>
            <div class="eyebrow-row">
              <div class="eyebrow">
                <span class="pulse"></span>
                <span>LIVE DEEP SPACE FEED</span>
              </div>
              @if (lastUpdated()) {
                <span class="updated-chip">Updated {{ lastUpdated() }}</span>
              }
            </div>
            <h1>Cosmic Feed</h1>
            <p>Latest captures from NASA APOD, EPIC Earth orbit, and deep-space observatories.</p>
          </div>

          <div class="header-tools">
            <form class="search-box" (ngSubmit)="onSearch()">
              <input
                type="search"
                name="searchQuery"
                [(ngModel)]="searchQuery"
                placeholder="Search galaxies, Mars, aurora..."
                aria-label="Search space images"
              />
              <button type="submit">Search</button>
            </form>

            <button
              type="button"
              class="refresh-btn"
              [disabled]="loading() || refreshing()"
              (click)="refreshFeed()"
            >
              <span class="refresh-icon" [class.spinning]="refreshing()" aria-hidden="true">↻</span>
              {{ refreshing() ? 'Refreshing...' : 'Refresh' }}
            </button>
          </div>
        </div>

        <div class="filter-pills" role="tablist" aria-label="Image categories">
          @for (cat of categories; track cat.id) {
            <button
              type="button"
              class="filter-pill"
              [class.active]="activeCategory() === cat.id"
              (click)="selectCategory(cat.id)"
            >
              {{ cat.label }}
            </button>
          }
        </div>

        @if (loading()) {
          <div class="skeleton-grid" aria-busy="true">
            @for (n of [1, 2, 3, 4, 5, 6]; track n) {
              <div class="skeleton-card"></div>
            }
          </div>
        } @else if (errorMessage()) {
          <div class="status-banner error" role="alert">
            {{ errorMessage() }}
            <button type="button" class="btn-secondary" (click)="loadInitialFeed(true)">Retry</button>
          </div>
        } @else if (filteredItems().length === 0) {
          <div class="status-banner">
            No captures matched this filter. Try another cosmic region or search term.
          </div>
        } @else {
          <div class="gallery-grid">
            @for (item of filteredItems(); track item.id) {
              <article
                class="space-card"
                tabindex="0"
                (click)="selectedItem.set(item)"
                (keydown.enter)="selectedItem.set(item)"
              >
                <div class="card-media">
                  <img [src]="item.imageUrl" [alt]="item.title" loading="lazy" decoding="async" />
                  <span class="card-badge">{{ item.locationLabel }}</span>
                </div>
                <div class="card-body">
                  <h3>{{ item.title }}</h3>
                  <p>{{ item.description }}</p>
                  <div class="card-meta">
                    <span>{{ item.category.toUpperCase() }}</span>
                    <span>{{ item.date }}</span>
                  </div>
                </div>
              </article>
            }
          </div>
        }
      </section>

      @if (selectedItem(); as item) {
        <div class="lightbox" (click)="selectedItem.set(null)">
          <div class="lightbox-dialog" (click)="$event.stopPropagation()">
            <button
              type="button"
              class="lightbox-close"
              aria-label="Close preview"
              (click)="selectedItem.set(null)"
            >
              ✕
            </button>
            <img [src]="item.imageUrl" [alt]="item.title" />
            <div class="lightbox-info">
              <span class="card-badge">{{ item.locationLabel }} · {{ item.date }}</span>
              <h3>{{ item.title }}</h3>
              <p>{{ item.description }}</p>
            </div>
          </div>
        </div>
      }
    </main>
  `,
  styles: [
    `
      .cosmos-page {
        max-width: 1280px;
        width: 100%;
        margin: 0 auto;
        padding: 2rem 2rem 4rem;
      }

      .eyebrow-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.45rem 0.65rem;
      }

      .eyebrow {
        display: inline-flex;
        align-items: center;
        gap: 0.45rem;
        padding: 0.34rem 0.75rem;
        border-radius: 6px;
        background: rgba(16, 185, 129, 0.1);
        border: 1px solid rgba(16, 185, 129, 0.28);
        color: #6ee7b7;
        font-size: 0.68rem;
        font-weight: 600;
        letter-spacing: 0.1em;
        white-space: nowrap;
      }

      .updated-chip {
        display: inline-flex;
        align-items: center;
        padding: 0.3rem 0.65rem;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.1);
        color: #a1a1aa;
        font-size: 0.7rem;
        font-weight: 500;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }

      .pulse {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #10b981;
        box-shadow: 0 0 10px #10b981;
      }

      .gallery-header {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: flex-end;
        gap: 1.25rem;
      }

      .gallery-header h1 {
        margin: 0.85rem 0 0;
        font-size: clamp(1.9rem, 3.2vw, 2.7rem);
      }

      .gallery-header p {
        margin: 0.35rem 0 0;
        color: #8b92a1;
      }

      .search-box {
        display: flex;
        gap: 0.4rem;
        background: #0d0f14;
        border: 1px solid rgba(255, 255, 255, 0.12);
        padding: 0.3rem;
        border-radius: 10px;
      }

      .search-box input {
        background: transparent;
        border: none;
        outline: none;
        color: #f4f4f5;
        padding: 0.48rem 0.85rem;
        min-width: 220px;
        font: inherit;
        font-size: 0.88rem;
      }

      .search-box button {
        border: none;
        border-radius: 7px;
        padding: 0.5rem 1.05rem;
        background: #f4f4f5;
        color: #090b0f;
        font: inherit;
        font-size: 0.84rem;
        font-weight: 600;
        cursor: pointer;
      }

      .header-tools {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        flex-wrap: wrap;
      }

      .refresh-btn {
        display: inline-flex;
        align-items: center;
        gap: 0.45rem;
        padding: 0.56rem 0.95rem;
        border-radius: 10px;
        background: #0d0f14;
        border: 1px solid rgba(255, 255, 255, 0.14);
        color: #f4f4f5;
        font: inherit;
        font-size: 0.84rem;
        font-weight: 600;
        cursor: pointer;
        transition: border-color 0.18s ease, background 0.18s ease;
      }

      .refresh-btn:hover:not(:disabled) {
        border-color: rgba(16, 185, 129, 0.5);
        background: rgba(16, 185, 129, 0.1);
      }

      .refresh-btn:disabled {
        opacity: 0.55;
        cursor: not-allowed;
      }

      .refresh-icon {
        display: inline-block;
        font-size: 0.95rem;
        line-height: 1;
      }

      .refresh-icon.spinning {
        animation: spinIcon 0.9s linear infinite;
      }

      @keyframes spinIcon {
        to {
          transform: rotate(360deg);
        }
      }

      .updated-at {
        color: #a7f3d0;
        font-weight: 500;
      }

      .filter-pills {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin: 1.5rem 0 2rem;
      }

      .filter-pill {
        padding: 0.46rem 0.95rem;
        border-radius: 8px;
        background: #0d0f14;
        border: 1px solid rgba(255, 255, 255, 0.1);
        color: #8b92a1;
        font: inherit;
        font-size: 0.84rem;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.18s ease;
      }

      .filter-pill:hover {
        color: #f4f4f5;
        border-color: rgba(255, 255, 255, 0.25);
      }

      .filter-pill.active {
        color: #090b0f;
        background: #f4f4f5;
        border-color: #f4f4f5;
        font-weight: 600;
      }

      .gallery-grid,
      .skeleton-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
        gap: 1.5rem;
      }

      .skeleton-card {
        height: 340px;
        border-radius: 14px;
        background: linear-gradient(110deg, #0d0f14 25%, #181b24 50%, #0d0f14 75%);
        background-size: 200% 100%;
        animation: shimmer 1.4s infinite linear;
      }

      @keyframes shimmer {
        to {
          background-position-x: -200%;
        }
      }

      .space-card {
        display: flex;
        flex-direction: column;
        border-radius: 14px;
        overflow: hidden;
        background: #0d0f14;
        border: 1px solid rgba(255, 255, 255, 0.08);
        cursor: pointer;
        transform-style: preserve-3d;
        transition: transform 0.25s ease, box-shadow 0.25s ease, border-color 0.25s ease;
      }

      .space-card:hover {
        transform: perspective(900px) translateY(-5px) rotateX(1.5deg);
        border-color: rgba(255, 255, 255, 0.25);
        box-shadow: 0 20px 44px rgba(0, 0, 0, 0.75);
      }

      .card-media {
        position: relative;
        aspect-ratio: 16 / 10;
        overflow: hidden;
        background: #050608;
      }

      .card-media img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        transition: transform 0.45s ease;
      }

      .space-card:hover .card-media img {
        transform: scale(1.06);
      }

      .card-badge {
        position: absolute;
        left: 0.75rem;
        bottom: 0.75rem;
        padding: 0.26rem 0.65rem;
        border-radius: 6px;
        background: rgba(9, 11, 15, 0.86);
        border: 1px solid rgba(255, 255, 255, 0.14);
        color: #e4e4e7;
        font-size: 0.7rem;
        font-weight: 600;
      }

      .card-body {
        display: flex;
        flex-direction: column;
        gap: 0.55rem;
        padding: 1.15rem 1.25rem 1.25rem;
        flex: 1;
      }

      .card-body h3 {
        margin: 0;
        font-size: 1.05rem;
        line-height: 1.35;
      }

      .card-body p {
        margin: 0;
        color: #8b92a1;
        font-size: 0.88rem;
        line-height: 1.55;
        display: -webkit-box;
        -webkit-line-clamp: 3;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }

      .card-meta {
        margin-top: auto;
        padding-top: 0.65rem;
        display: flex;
        justify-content: space-between;
        font-size: 0.75rem;
        color: #71717a;
        letter-spacing: 0.06em;
      }

      .status-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        padding: 1.25rem 1.5rem;
        border-radius: 12px;
        background: #0d0f14;
        border: 1px solid rgba(255, 255, 255, 0.1);
        color: #d4d4d8;
      }

      .status-banner.error {
        border-color: rgba(248, 113, 113, 0.45);
        color: #fecaca;
      }

      .lightbox {
        position: fixed;
        inset: 0;
        z-index: 80;
        display: grid;
        place-items: center;
        padding: 1.5rem;
        background: rgba(5, 6, 8, 0.88);
        backdrop-filter: blur(12px);
      }

      .lightbox-dialog {
        position: relative;
        max-width: 880px;
        width: 100%;
        max-height: 90vh;
        overflow: auto;
        border-radius: 16px;
        background: #0d0f14;
        border: 1px solid rgba(255, 255, 255, 0.16);
      }

      .lightbox-dialog img {
        display: block;
        width: 100%;
        max-height: 60vh;
        object-fit: contain;
        background: #050608;
      }

      .lightbox-info {
        padding: 1.35rem 1.5rem 1.6rem;
      }

      .lightbox-info .card-badge {
        position: static;
        display: inline-block;
        margin-bottom: 0.75rem;
      }

      .lightbox-info h3 {
        margin: 0 0 0.5rem;
        font-size: 1.3rem;
      }

      .lightbox-info p {
        margin: 0;
        color: #8b92a1;
        line-height: 1.6;
      }

      .lightbox-close {
        position: absolute;
        top: 0.9rem;
        right: 0.9rem;
        width: 36px;
        height: 36px;
        border-radius: 50%;
        border: 1px solid rgba(255, 255, 255, 0.2);
        background: rgba(9, 11, 15, 0.88);
        color: #f4f4f5;
        cursor: pointer;
        font-size: 1rem;
      }

      .btn-secondary {
        padding: 0.52rem 1.05rem;
        border-radius: 8px;
        background: #141720;
        color: #f4f4f5;
        border: 1px solid rgba(255, 255, 255, 0.18);
        font: inherit;
        font-size: 0.84rem;
        font-weight: 600;
        cursor: pointer;
      }

      @media (max-width: 640px) {
        .cosmos-page {
          padding: 1.25rem 1rem 3rem;
        }

        .eyebrow {
          font-size: 0.64rem;
          letter-spacing: 0.07em;
          padding: 0.28rem 0.62rem;
        }

        .updated-chip {
          font-size: 0.66rem;
          padding: 0.25rem 0.55rem;
        }

        .header-tools {
          width: 100%;
        }

        .search-box {
          flex: 1;
          width: 100%;
        }

        .refresh-btn {
          width: 100%;
          justify-content: center;
        }

        .search-box input {
          min-width: 0;
          flex: 1;
        }

        .filter-pills {
          margin: 1.1rem 0 1.35rem;
        }

        .gallery-grid,
        .skeleton-grid {
          grid-template-columns: 1fr;
          gap: 1rem;
        }

        .lightbox {
          padding: 0.75rem;
        }

        .lightbox-info {
          padding: 1rem 1.1rem 1.25rem;
        }
      }
    `,
  ],
})
export class CosmosFeedComponent implements OnInit, OnDestroy {
  readonly categories: Array<{ id: SpaceCategory; label: string }> = [
    { id: 'all', label: 'All Regions' },
    { id: 'earth', label: 'Earth' },
    { id: 'nebula', label: 'Nebulae' },
    { id: 'planets', label: 'Planets' },
    { id: 'cosmos', label: 'Deep Cosmos' },
  ];

  readonly items = signal<SpaceGalleryItem[]>([]);
  readonly activeCategory = signal<SpaceCategory>('all');
  readonly loading = signal<boolean>(true);
  readonly refreshing = signal<boolean>(false);
  readonly lastUpdated = signal<string>('');
  readonly errorMessage = signal<string>('');
  readonly selectedItem = signal<SpaceGalleryItem | null>(null);

  searchQuery = '';
  private autoRefreshSub?: Subscription;
  private feedSub?: Subscription;

  readonly filteredItems = computed(() => {
    const category = this.activeCategory();
    const list = this.items();
    return category === 'all' ? list : list.filter((item) => item.category === category);
  });

  constructor(
    private _galleryService: SpaceGalleryService,
    @Inject(PLATFORM_ID) private _platformId: object
  ) {}

  ngOnInit(): void {
    if (isPlatformBrowser(this._platformId)) {
      this.loadInitialFeed();
      this.autoRefreshSub = interval(5 * 60 * 1000).subscribe(() => {
        if (!document.hidden && !this.searchQuery.trim()) {
          this.refreshFeed();
        }
      });
    } else {
      this.loading.set(false);
    }
  }

  ngOnDestroy(): void {
    this.autoRefreshSub?.unsubscribe();
    this.feedSub?.unsubscribe();
  }

  loadInitialFeed(forceRefresh = false): void {
    this.feedSub?.unsubscribe();
    if (forceRefresh && this.items().length > 0) {
      this.refreshing.set(true);
    } else {
      this.loading.set(true);
    }
    this.errorMessage.set('');
    this.feedSub = this._galleryService.getGalleryFeed(forceRefresh).subscribe({
      next: (items) => {
        this.items.set(items);
        if (items.length > 0) {
          this.loading.set(false);
          this.lastUpdated.set(
            new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          );
        }
      },
      error: () => {
        this.errorMessage.set('Unable to reach the space imagery API right now.');
        this.loading.set(false);
        this.refreshing.set(false);
      },
      complete: () => {
        this.loading.set(false);
        this.refreshing.set(false);
      },
    });
  }

  refreshFeed(): void {
    this.searchQuery = '';
    this.loadInitialFeed(true);
  }

  selectCategory(category: SpaceCategory): void {
    this.activeCategory.set(category);
  }

  onSearch(): void {
    const query = this.searchQuery.trim();
    if (!query) {
      this.activeCategory.set('all');
      this.loadInitialFeed();
      return;
    }

    this.loading.set(true);
    this.errorMessage.set('');
    this.activeCategory.set('all');
    this._galleryService.searchSpaceImages(query, 'cosmos', 'Search Result', 12).subscribe({
      next: (results) => {
        this.items.set(results);
        this.loading.set(false);
      },
      error: () => {
        this.errorMessage.set('Search request failed. Please try again.');
        this.loading.set(false);
      },
    });
  }
}
