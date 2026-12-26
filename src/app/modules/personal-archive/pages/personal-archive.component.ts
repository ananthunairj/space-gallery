import {
  Component,
  computed,
  HostListener,
  Inject,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';

interface BookPage {
  number: number;
  src: string;
  label: string;
}

type FolderId = 'digitizing-notes';

interface ArchiveBook {
  id: string;
  title: string;
  subtitle: string;
  tag: string;
  folderId: FolderId | null;
  folderName: string | null;
  pageAspect: number;
  spreadAspect: number;
  pages: BookPage[];
}

function buildPages(folderPath: string, count: number): BookPage[] {
  return Array.from({ length: count }, (_, idx) => {
    const num = idx + 1;
    return {
      number: num,
      src: `${folderPath}/${num}.png`,
      label: `Page ${num}`,
    };
  });
}

const ARCHIVE_BOOKS: ArchiveBook[] = [
  {
    id: 'spacecraft-survival',
    title: 'Surviving Inside the Space Craft',
    subtitle: 'Manuscript & field notes on survival systems inside a spacecraft.',
    tag: 'EDITION',
    folderId: null,
    folderName: null,
    pageAspect: 0.735,
    spreadAspect: 1.47,
    pages: buildPages('assets/book_snap', 8),
  },
  {
    id: 'schrodinger-variations',
    title: 'Schrodinger Variations',
    subtitle: 'Handwritten personal notes — Schrodinger variations.',
    tag: 'NOTES',
    folderId: 'digitizing-notes',
    folderName: 'Digitizing My Notes',
    pageAspect: 0.705,
    spreadAspect: 1.41,
    pages: buildPages('assets/personal_notes/schro', 3),
  },
  {
    id: 'schrodinger-equation-proof',
    title: 'Schrodinger Equation Proof',
    subtitle: 'Handwritten personal notes — step-by-step derivation & proof.',
    tag: 'NOTES',
    folderId: 'digitizing-notes',
    folderName: 'Digitizing My Notes',
    pageAspect: 0.708,
    spreadAspect: 1.416,
    pages: buildPages('assets/personal_notes/equation%20proof', 5),
  },
  {
    id: 'world-space-week-certificate',
    title: 'World Space Week 2019',
    subtitle: '',
    tag: 'CERTIFICATE',
    folderId: null,
    folderName: null,
    pageAspect: 1.373,
    spreadAspect: 1.373,
    pages: [
      {
        number: 1,
        src: 'assets/book_snap/Cerificate.png',
        label: 'Certificate',
      },
    ],
  },
];

const ROOT_BOOK = ARCHIVE_BOOKS[0];
const CERTIFICATE_BOOK = ARCHIVE_BOOKS[3];
const NOTES_FOLDER_BOOKS = ARCHIVE_BOOKS.filter(
  (b) => b.folderId === 'digitizing-notes'
);

type FlipDirection = 'next' | 'prev' | null;

@Component({
  selector: 'app-personal-archive',
  standalone: true,
  imports: [CommonModule],
  template: `
    <main class="archive-page" [class.reader-mode]="activeBook() !== null">
      @if (!activeBook()) {
        <!-- ARCHIVE FILE & FOLDER EXPLORER (DEFAULT LANDING VIEW) -->
        <header class="archive-header explorer-header">
          <div>
            <h1>
              @if (currentFolderId() === 'digitizing-notes') {
                Digitizing My Notes
              } @else {
                Personal Archive
              }
            </h1>
            @if (currentFolderId() === 'digitizing-notes') {
              <p>Select a digitized notebook below to open it in the interactive reader.</p>
            }
          </div>
        </header>

        <!-- Explorer Breadcrumb -->
        <nav class="breadcrumb-bar" aria-label="Archive directory breadcrumb">
          <button
            type="button"
            class="crumb-btn"
            [class.current]="currentFolderId() === null"
            (click)="openRoot()"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
              <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1v-9.5z" />
            </svg>
            <span>Personal Archive</span>
          </button>

          @if (currentFolderId() === 'digitizing-notes') {
            <span class="crumb-sep">/</span>
            <span class="crumb-current">Digitizing My Notes</span>
          }
        </nav>

        @if (currentFolderId() === null) {
          <!-- Root Directory: 1 Book + 1 Folder -->
          <section class="library-grid" aria-label="Personal Archive root directory">
            <button type="button" class="entry-card book-entry" (click)="openBook(rootBook.id)">
              <div class="entry-thumb book-cover-thumb">
                <img [src]="rootBook.pages[0].src" [alt]="rootBook.title" loading="lazy" />
                <div class="thumb-spine" aria-hidden="true"></div>
              </div>
              <div class="entry-body">
                <div class="entry-badges">
                  <span class="type-badge book-badge">BOOK</span>
                  <span class="count-badge">{{ rootBook.pages.length }} pages</span>
                </div>
                <h2>{{ rootBook.title }}</h2>
                <p>{{ rootBook.subtitle }}</p>
                <span class="entry-cta">Open Book →</span>
              </div>
            </button>

            <button
              type="button"
              class="entry-card folder-entry"
              (click)="openFolder('digitizing-notes')"
            >
              <div class="entry-thumb folder-preview-thumb" aria-hidden="true">
                <div class="mini-stack">
                  <img
                    class="stack-back"
                    [src]="notesFolderBooks[1].pages[0].src"
                    alt=""
                    loading="lazy"
                  />
                  <img
                    class="stack-front"
                    [src]="notesFolderBooks[0].pages[0].src"
                    alt=""
                    loading="lazy"
                  />
                </div>
                <div class="folder-tab-overlay">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                    <path d="M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6z" />
                  </svg>
                </div>
              </div>
              <div class="entry-body">
                <div class="entry-badges">
                  <span class="type-badge folder-badge">FOLDER</span>
                  <span class="count-badge">{{ notesFolderBooks.length }} files</span>
                </div>
                <h2>Digitizing My Notes</h2>
                <p>Schrodinger Variations and Schrodinger Equation Proof notebooks.</p>
                <span class="entry-cta">Open Folder →</span>
              </div>
            </button>

            <button
              type="button"
              class="entry-card cert-entry"
              (click)="openBook(certBook.id)"
            >
              <div class="entry-thumb book-cover-thumb">
                <img [src]="certBook.pages[0].src" [alt]="certBook.title" loading="lazy" />
              </div>
              <div class="entry-body">
                <div class="entry-badges">
                  <span class="type-badge cert-badge">{{ certBook.tag }}</span>
                  <span class="count-badge">1 page</span>
                </div>
                <h2>{{ certBook.title }}</h2>
                <span class="entry-cta">Open Certificate →</span>
              </div>
            </button>
          </section>
        } @else {
          <!-- Folder Contents: Digitizing My Notes -->
          <section class="library-grid" aria-label="Digitizing My Notes folder contents">
            @for (book of notesFolderBooks; track book.id) {
              <button type="button" class="entry-card book-entry" (click)="openBook(book.id)">
                <div class="entry-thumb book-cover-thumb">
                  <img [src]="book.pages[0].src" [alt]="book.title" loading="lazy" />
                  <div class="thumb-spine" aria-hidden="true"></div>
                </div>
                <div class="entry-body">
                  <div class="entry-badges">
                    <span class="type-badge notes-badge">{{ book.tag }}</span>
                    <span class="count-badge">{{ book.pages.length }} pages</span>
                  </div>
                  <h2>{{ book.title }}</h2>
                  <p>{{ book.subtitle }}</p>
                  <span class="entry-cta">Open Notes →</span>
                </div>
              </button>
            }
          </section>
        }
      } @else {
        <!-- BOOK READER VIEW -->
        <header class="reader-topbar">
          <div class="reader-nav-group">
            <button type="button" class="back-btn" (click)="goBackFromReader()">
              ← Back
            </button>

            <nav class="breadcrumb-bar compact" aria-label="Active document path">
              <button type="button" class="crumb-btn" (click)="openRoot()">
                Personal Archive
              </button>
              @if (activeBook()!.folderName; as folder) {
                <span class="crumb-sep">/</span>
                <button
                  type="button"
                  class="crumb-btn"
                  (click)="openFolder(activeBook()!.folderId!)"
                >
                  {{ folder }}
                </button>
              }
              <span class="crumb-sep">/</span>
              <span class="crumb-current">{{ activeBook()!.title }}</span>
            </nav>
          </div>

          @if (!isCertificate()) {
            <span class="page-counter">
              @if (isMobile()) {
                Page {{ mobileIndex() + 1 }} of {{ activePages().length }}
              } @else {
                {{ desktopCounterLabel() }} of {{ activePages().length }}
              }
            </span>
          }
        </header>

        <section class="book-stage" [attr.aria-label]="activeBook()!.title + ' interactive book'">
          <div class="book-viewport" [class.cert-viewport]="isCertificate()">
            @if (!isMobile()) {
              <!-- DESKTOP / TABLET: FULL-BLEED TWO-PAGE OR SINGLE-PAGE BOOK -->
              <div
                class="book-shell"
                [class.single-spread]="isSinglePageSpread()"
                [class.certificate-frame]="isCertificate()"
                [class.flipping-to-single]="flipDir() === 'next' && !visibleRightPage()"
                [style.--spread-aspect]="isSinglePageSpread() ? activeBook()!.pageAspect : activeBook()!.spreadAspect"
                (touchstart)="onTouchStart($event)"
                (touchend)="onTouchEnd($event)"
              >
                @if (!isCertificate()) {
                  <div class="stack-edge stack-left" aria-hidden="true"></div>
                }
                @if (!isCertificate() && !isSinglePageSpread() && !(flipDir() === 'next' && !visibleRightPage())) {
                  <div class="stack-edge stack-right" aria-hidden="true"></div>
                }

                <div
                  class="book-spread"
                  [class.single-spread]="isSinglePageSpread()"
                  [class.flipping-to-single]="flipDir() === 'next' && !visibleRightPage()"
                >
                  <div class="page-slot page-left" (click)="prevPage()">
                    @if (visibleLeftPage(); as left) {
                      <div class="page-sheet">
                        <img [src]="left.src" [alt]="left.label" decoding="async" />
                        @if (!isCertificate()) {
                          <div class="page-vignette left-vignette" aria-hidden="true"></div>
                          <span class="page-num left-num">{{ left.number }}</span>
                        }
                        <button
                          type="button"
                          class="zoom-pill left-zoom"
                          aria-label="Inspect page full size"
                          (click)="openZoom(left, $event)"
                        >
                          ⤢
                        </button>
                      </div>
                    }
                  </div>

                  @if (!isSinglePageSpread()) {
                    <div class="page-slot page-right" (click)="nextPage()">
                      @if (visibleRightPage(); as right) {
                        <div class="page-sheet">
                          <img [src]="right.src" [alt]="right.label" decoding="async" />
                          <div class="page-vignette right-vignette" aria-hidden="true"></div>
                          <span class="page-num right-num">{{ right.number }}</span>
                          <button
                            type="button"
                            class="zoom-pill right-zoom"
                            aria-label="Inspect page full size"
                            (click)="openZoom(right, $event)"
                          >
                            ⤢
                          </button>
                        </div>
                      }
                    </div>
                  }

                  <!-- Seamless Spine Crease -->
                  @if (!isSinglePageSpread()) {
                    <div class="spine-crease" aria-hidden="true"></div>
                  }

                  <!-- 3D Turning Leaf anchored strictly at center spine (left: 50%, origin: 0% 50%) -->
                  @if (flipDir() === 'next' && flipFrontPage() && flipBackPage()) {
                    <div class="turning-leaf turn-next" aria-hidden="true">
                      <div class="leaf-face leaf-front">
                        <div class="leaf-inner wind-billow-front">
                          <img [src]="flipFrontPage()!.src" alt="" />
                          <div class="page-vignette right-vignette"></div>
                          <div class="wind-sheen"></div>
                        </div>
                      </div>
                      <div class="leaf-face leaf-back">
                        <div class="leaf-inner wind-billow-back">
                          <img [src]="flipBackPage()!.src" alt="" />
                          <div class="page-vignette left-vignette"></div>
                          <div class="wind-sheen back-sheen"></div>
                        </div>
                      </div>
                    </div>
                    <div class="wind-gust gust-next" aria-hidden="true"></div>
                  }

                  @if (flipDir() === 'prev' && flipFrontPage() && flipBackPage()) {
                    <div class="turning-leaf turn-prev" aria-hidden="true">
                      <div class="leaf-face leaf-front">
                        <div class="leaf-inner wind-billow-front">
                          <img [src]="flipFrontPage()!.src" alt="" />
                          <div class="page-vignette right-vignette"></div>
                          <div class="wind-sheen"></div>
                        </div>
                      </div>
                      <div class="leaf-face leaf-back">
                        <div class="leaf-inner wind-billow-back">
                          <img [src]="flipBackPage()!.src" alt="" />
                          <div class="page-vignette left-vignette"></div>
                          <div class="wind-sheen back-sheen"></div>
                        </div>
                      </div>
                    </div>
                    <div class="wind-gust gust-prev" aria-hidden="true"></div>
                  }

                  <!-- On-page translucent Prev / Next arrows -->
                  @if (canGoPrev()) {
                    <button
                      type="button"
                      class="page-arrow arrow-left"
                      [disabled]="flipDir() !== null"
                      aria-label="Previous pages"
                      (click)="prevPage(); $event.stopPropagation()"
                    >
                      ‹
                    </button>
                  }

                  @if (canGoNext()) {
                    <button
                      type="button"
                      class="page-arrow arrow-right"
                      [disabled]="flipDir() !== null"
                      aria-label="Next pages"
                      (click)="nextPage(); $event.stopPropagation()"
                    >
                      ›
                    </button>
                  }
                </div>
              </div>
            } @else {
              <!-- MOBILE: FULL-BLEED SINGLE-PAGE BOOK -->
              <div
                class="mobile-book-wrap"
                (touchstart)="onTouchStart($event)"
                (touchend)="onTouchEnd($event)"
              >
                <div
                  class="mobile-book-frame"
                  [class.certificate-frame]="isCertificate()"
                  [style.--mobile-aspect]="activeBook()!.pageAspect"
                >
                  <div class="mobile-book-inner">
                    @if (!isCertificate()) {
                      <div class="mobile-spine-edge" aria-hidden="true"></div>
                    }

                    @if (mobileUnderlyingPage(); as under) {
                      <div class="mobile-page-layer base-layer">
                        <img [src]="under.src" [alt]="under.label" decoding="async" />
                        @if (!isCertificate()) {
                          <div class="page-vignette right-vignette" aria-hidden="true"></div>
                          <span class="page-num right-num">{{ under.number }}</span>
                        }
                        <button
                          type="button"
                          class="zoom-pill right-zoom"
                          aria-label="Inspect page full size"
                          (click)="openZoom(under, $event)"
                        >
                          ⤢
                        </button>
                      </div>
                    }

                    @if (flipDir() === 'next' && mobileFlipOutgoing()) {
                      <div class="mobile-turn-leaf mobile-turn-next" aria-hidden="true">
                        <div class="leaf-inner wind-billow-front">
                          <img [src]="mobileFlipOutgoing()!.src" alt="" />
                          <div class="page-vignette right-vignette"></div>
                          <div class="wind-sheen"></div>
                        </div>
                      </div>
                      <div class="wind-gust gust-next" aria-hidden="true"></div>
                    }

                    @if (flipDir() === 'prev' && mobileFlipIncoming()) {
                      <div class="mobile-turn-leaf mobile-turn-prev" aria-hidden="true">
                        <div class="leaf-inner wind-billow-back">
                          <img [src]="mobileFlipIncoming()!.src" alt="" />
                          <div class="page-vignette right-vignette"></div>
                          <div class="wind-sheen back-sheen"></div>
                        </div>
                      </div>
                      <div class="wind-gust gust-prev" aria-hidden="true"></div>
                    }

                    @if (canGoPrev()) {
                      <button
                        type="button"
                        class="page-arrow arrow-left mobile-arrow"
                        [disabled]="flipDir() !== null"
                        aria-label="Previous page"
                        (click)="prevPage(); $event.stopPropagation()"
                      >
                        ‹
                      </button>
                    }

                    @if (canGoNext()) {
                      <button
                        type="button"
                        class="page-arrow arrow-right mobile-arrow"
                        [disabled]="flipDir() !== null"
                        aria-label="Next page"
                        (click)="nextPage(); $event.stopPropagation()"
                      >
                        ›
                      </button>
                    }
                  </div>
                </div>
              </div>
            }
          </div>

          @if (activePages().length > 1) {
            <!-- Minimal Page Jump Strip -->
            <nav class="page-dots" aria-label="Jump to page">
              @if (!isMobile()) {
                @for (s of spreadList(); track s) {
                  <button
                    type="button"
                    class="dot-pill"
                    [class.active]="spreadIndex() === s"
                    [disabled]="flipDir() !== null"
                    (click)="jumpToSpread(s)"
                  >
                    {{ spreadDotLabel(s) }}
                  </button>
                }
              } @else {
                @for (p of activePages(); track p.number; let idx = $index) {
                  <button
                    type="button"
                    class="dot-pill"
                    [class.active]="mobileIndex() === idx"
                    [disabled]="flipDir() !== null"
                    (click)="jumpToMobilePage(idx)"
                  >
                    {{ p.number }}
                  </button>
                }
              }
            </nav>
          }
        </section>
      }

      @if (zoomedPage(); as zoomed) {
        <div class="zoom-modal" (click)="zoomedPage.set(null)">
          <div class="zoom-dialog" (click)="$event.stopPropagation()">
            <button
              type="button"
              class="zoom-close"
              aria-label="Close page zoom"
              (click)="zoomedPage.set(null)"
            >
              ✕
            </button>
            <img [src]="zoomed.src" [alt]="zoomed.label" />
            <div class="zoom-caption">
              <strong>{{ activeBook()?.title }}</strong>
              <span>{{ zoomed.label }} of {{ activePages().length }}</span>
            </div>
          </div>
        </div>
      }
    </main>
  `,
  styles: [
    `
      :host {
        flex: 1;
        min-height: 0;
        width: 100%;
        display: flex;
        flex-direction: column;
      }

      .archive-page {
        flex: 1;
        min-height: 0;
        max-width: 1360px;
        width: 100%;
        margin: 0 auto;
        padding: 1.4rem 1.75rem 2.25rem;
        display: flex;
        flex-direction: column;
        gap: 1.15rem;
      }

      .archive-page.reader-mode {
        padding: 0.75rem 1.5rem 1rem;
        gap: 0.65rem;
      }

      .archive-header h1 {
        margin: 0;
        font-family: 'Orbitron', sans-serif;
        font-size: clamp(1.35rem, 2.2vw, 1.95rem);
        color: #f4f4f5;
      }

      .archive-header p {
        margin: 0.35rem 0 0;
        color: #8b92a1;
        font-size: 0.9rem;
        max-width: 640px;
      }

      .breadcrumb-bar {
        display: flex;
        align-items: center;
        gap: 0.45rem;
        flex-wrap: wrap;
        font-size: 0.82rem;
      }

      .breadcrumb-bar.compact {
        font-size: 0.78rem;
      }

      .crumb-btn,
      .back-btn,
      .board-btn,
      .dot-pill {
        font: inherit;
        font-weight: 600;
        cursor: pointer;
        border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.12);
        background: rgba(255, 255, 255, 0.04);
        color: #cbd5e1;
      }

      .crumb-btn {
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
        padding: 0.3rem 0.6rem;
      }

      .crumb-btn svg {
        width: 14px;
        height: 14px;
      }

      .crumb-btn:hover,
      .crumb-btn.current,
      .back-btn:hover,
      .board-btn:hover {
        background: rgba(255, 255, 255, 0.1);
        color: #f8fafc;
      }

      .crumb-sep {
        color: #64748b;
      }

      .crumb-current {
        color: #fcd34d;
        font-weight: 600;
      }

      .library-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
        gap: 1.1rem;
      }

      .entry-card {
        display: grid;
        grid-template-columns: 112px 1fr;
        gap: 1rem;
        align-items: center;
        text-align: left;
        padding: 1rem;
        border-radius: 16px;
        border: 1px solid rgba(255, 255, 255, 0.09);
        background: linear-gradient(145deg, #11151ef0, #0a0c12f5);
        color: inherit;
        font: inherit;
        cursor: pointer;
        transition: 0.18s ease;
      }

      .entry-card:hover { transform: translateY(-2px); border-color: rgba(245, 158, 11, 0.45); }
      .folder-entry:hover { border-color: rgba(56, 189, 248, 0.48); }

      .entry-thumb {
        position: relative;
        width: 112px;
        height: 148px;
        border-radius: 8px;
        overflow: hidden;
        background: #141822;
        box-shadow: 0 10px 22px rgba(0, 0, 0, 0.65);
      }

      .book-cover-thumb img,
      .mini-stack img {
        object-fit: cover;
        display: block;
        filter: blur(2.6px) brightness(0.92);
      }

      .book-cover-thumb img {
        width: 100%;
        height: 100%;
        transform: scale(1.06);
      }

      .thumb-spine {
        position: absolute;
        inset: 0 auto 0 0;
        width: 10px;
        background: linear-gradient(90deg, rgba(0, 0, 0, 0.5), transparent);
      }

      .folder-preview-thumb {
        padding: 0.55rem;
        background: linear-gradient(160deg, #1e293b, #0f172a);
        border: 1px solid rgba(56, 189, 248, 0.25);
      }

      .mini-stack {
        position: relative;
        width: 100%;
        height: 100%;
      }

      .mini-stack img {
        position: absolute;
        width: 72%;
        height: 82%;
        border-radius: 5px;
        border: 1px solid rgba(255, 255, 255, 0.18);
      }

      .mini-stack .stack-back {
        top: 2px;
        right: 2px;
        transform: rotate(5deg);
        opacity: 0.85;
      }

      .mini-stack .stack-front {
        bottom: 2px;
        left: 4px;
        transform: rotate(-3deg);
      }

      .folder-tab-overlay {
        position: absolute;
        bottom: 8px;
        right: 8px;
        width: 28px;
        height: 28px;
        border-radius: 8px;
        display: grid;
        place-items: center;
        background: rgba(15, 23, 42, 0.88);
        border: 1px solid rgba(56, 189, 248, 0.4);
        color: #7dd3fc;
      }

      .folder-tab-overlay svg {
        width: 15px;
        height: 15px;
      }

      .entry-body {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 0.42rem;
      }

      .entry-badges {
        display: flex;
        align-items: center;
        gap: 0.45rem;
      }

      .type-badge {
        font-size: 0.65rem;
        font-weight: 700;
        letter-spacing: 0.08em;
        padding: 0.18rem 0.48rem;
        border-radius: 5px;
        border: 1px solid;
      }

      .book-badge {
        background: rgba(245, 158, 11, 0.16);
        color: #fcd34d;
        border-color: rgba(245, 158, 11, 0.35);
      }

      .folder-badge {
        background: rgba(56, 189, 248, 0.15);
        color: #7dd3fc;
        border-color: rgba(56, 189, 248, 0.35);
      }

      .notes-badge {
        background: rgba(168, 85, 247, 0.16);
        color: #d8b4fe;
        border-color: rgba(168, 85, 247, 0.35);
      }

      .cert-badge {
        background: rgba(16, 185, 129, 0.16);
        color: #6ee7b7;
        border-color: rgba(16, 185, 129, 0.35);
      }

      .cert-entry:hover { border-color: rgba(16, 185, 129, 0.48); }
      .cert-entry .entry-cta { color: #6ee7b7; }

      .count-badge {
        font-size: 0.72rem;
        color: #94a3b8;
        font-weight: 600;
      }

      .entry-body h2 {
        margin: 0;
        font-size: 1.05rem;
        color: #f4f4f5;
      }

      .entry-body p {
        margin: 0;
        font-size: 0.82rem;
        color: #94a3b8;
        line-height: 1.45;
      }

      .entry-cta {
        margin-top: 0.2rem;
        font-size: 0.78rem;
        font-weight: 600;
        color: #fcd34d;
      }

      .folder-entry .entry-cta {
        color: #7dd3fc;
      }

      .reader-topbar {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        flex-wrap: wrap;
      }

      .reader-nav-group {
        display: flex;
        align-items: center;
        gap: 0.65rem;
        flex-wrap: wrap;
      }

      .back-btn {
        padding: 0.36rem 0.72rem;
        color: #f4f4f5;
        font-size: 0.78rem;
      }

      .page-counter {
        padding: 0.34rem 0.8rem;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.12);
        color: #e4e4e7;
        font-size: 0.78rem;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }

      .book-stage {
        --flip-duration: 0.42s;
        flex: 1;
        min-height: 0;
        width: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.65rem;
      }

      .book-viewport {
        flex: 1;
        min-height: 220px;
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        container-type: size;
      }

      .book-shell,
      .mobile-book-frame {
        position: relative;
        border-radius: 8px;
        padding: 5px;
        background: linear-gradient(135deg, #1b202b, #0f131a);
        box-shadow: 0 24px 55px rgba(0, 0, 0, 0.82), 0 0 0 1px rgba(255, 255, 255, 0.12);
      }

      .book-shell {
        width: min(100cqw, calc(100cqh * var(--spread-aspect, 1.44)));
        height: min(100cqh, calc(100cqw / var(--spread-aspect, 1.44)));
        padding: 5px 8px;
      }

      .book-shell.certificate-frame {
        width: min(86cqw, 860px, calc(86cqh * var(--spread-aspect, 1.373)));
        height: min(86cqh, calc(min(86cqw, 860px) / var(--spread-aspect, 1.373)));
        padding: 8px;
      }

      .stack-edge {
        position: absolute;
        inset: 8px auto;
        width: 6px;
        pointer-events: none;
        background: repeating-linear-gradient(90deg, #d1cec5 0 1px, #9499a3 1px 2px);
      }

      .stack-left { left: 2px; border-radius: 3px 0 0 3px; }
      .stack-right { right: 2px; border-radius: 0 3px 3px 0; }

      .book-spread,
      .mobile-book-inner {
        position: relative;
        width: 100%;
        height: 100%;
        border-radius: 4px;
        overflow: hidden;
        background: #0e1117;
        transform-style: preserve-3d;
      }

      .book-spread {
        display: grid;
        grid-template-columns: 1fr 1fr;
        perspective: 2400px;
      }

      .mobile-book-inner { perspective: 1800px; }

      .spine-crease {
        position: absolute;
        inset: 0 auto 0 50%;
        width: 32px;
        transform: translateX(-50%);
        z-index: 12;
        pointer-events: none;
        background: linear-gradient(90deg, transparent, rgba(0, 0, 0, 0.42) 50%, transparent);
      }

      .page-slot,
      .page-sheet,
      .leaf-inner,
      .mobile-page-layer {
        position: relative;
        width: 100%;
        height: 100%;
      }

      .page-slot {
        overflow: hidden;
        cursor: pointer;
        user-select: none;
      }

      .page-sheet img,
      .leaf-inner img,
      .mobile-page-layer img {
        width: 100%;
        height: 100%;
        object-fit: fill;
        display: block;
      }

      .book-spread.single-spread { grid-template-columns: 1fr; }
      .book-shell.flipping-to-single { background: transparent; box-shadow: none; }
      .book-spread.flipping-to-single { background: transparent; }

      .left-vignette { background: linear-gradient(90deg, rgba(0, 0, 0, 0.08), transparent 12% 84%, rgba(0, 0, 0, 0.2)); }
      .right-vignette { background: linear-gradient(270deg, rgba(0, 0, 0, 0.08), transparent 12% 84%, rgba(0, 0, 0, 0.2)); }
      .right-vignette.cover-gutter { background: linear-gradient(90deg, rgba(0, 0, 0, 0.45), transparent 18%); }

      .page-num {
        position: absolute;
        bottom: 0.45rem;
        font-size: 0.7rem;
        font-weight: 700;
        color: #18181b;
        background: rgba(255, 255, 255, 0.72);
        padding: 0.1rem 0.4rem;
        border-radius: 4px;
        pointer-events: none;
      }

      .left-num { left: 0.55rem; }
      .right-num { right: 0.55rem; }

      .zoom-pill {
        position: absolute;
        top: 0.45rem;
        z-index: 16;
        width: 28px;
        height: 28px;
        border-radius: 7px;
        border: 1px solid rgba(255, 255, 255, 0.2);
        background: rgba(9, 11, 15, 0.58);
        color: #f4f4f5;
        font-size: 0.85rem;
        cursor: pointer;
        opacity: 0.75;
      }

      .left-zoom { left: 0.45rem; }
      .right-zoom { right: 0.45rem; }
      .zoom-pill:hover { opacity: 1; }

      .page-arrow {
        position: absolute;
        top: 50%;
        transform: translateY(-50%);
        z-index: 22;
        width: 40px;
        height: 56px;
        border-radius: 12px;
        border: 1px solid rgba(255, 255, 255, 0.18);
        background: rgba(9, 11, 15, 0.34);
        backdrop-filter: blur(8px);
        color: #fff;
        font-size: 1.85rem;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }

      .arrow-left { left: 0.55rem; }
      .arrow-right { right: 0.55rem; }
      .page-arrow:hover:not(:disabled) { background: rgba(9, 11, 15, 0.72); }
      .page-arrow:disabled { opacity: 0.35; cursor: not-allowed; }
      .mobile-arrow { width: 36px; height: 50px; font-size: 1.65rem; }

      .page-vignette,
      .wind-sheen,
      .wind-gust,
      .leaf-face {
        position: absolute;
        inset: 0;
        pointer-events: none;
      }

      .turning-leaf,
      .mobile-turn-leaf {
        position: absolute;
        inset: 0;
        transform-origin: 0% 50%;
        z-index: 15;
        pointer-events: none;
      }

      .turning-leaf {
        left: 50%;
        width: 50%;
        transform-style: preserve-3d;
      }

      .turning-leaf.turn-next { animation: flipPageNext var(--flip-duration) cubic-bezier(0.32, 0.02, 0.2, 1) forwards; }
      .turning-leaf.turn-prev { animation: flipPagePrev var(--flip-duration) cubic-bezier(0.32, 0.02, 0.2, 1) forwards; }

      .leaf-face { backface-visibility: hidden; overflow: hidden; }
      .leaf-back { transform: rotateY(180deg); }
      .wind-billow-front { transform-origin: left center; animation: windBillow var(--flip-duration) ease-in-out forwards; }
      .wind-billow-back { transform-origin: right center; animation: windBillow var(--flip-duration) ease-in-out forwards; }

      .wind-sheen {
        background: linear-gradient(95deg, rgba(0, 0, 0, 0.16), transparent 22%, rgba(255, 255, 255, 0.42) 52%, rgba(0, 0, 0, 0.24));
        animation: windSheenSweep var(--flip-duration) ease-in-out forwards;
      }

      .wind-sheen.back-sheen {
        background: linear-gradient(265deg, rgba(0, 0, 0, 0.16), transparent 22%, rgba(255, 255, 255, 0.38) 52%, rgba(0, 0, 0, 0.24));
      }

      .wind-gust {
        z-index: 17;
        background: linear-gradient(90deg, transparent, rgba(186, 230, 253, 0.14) 50%, transparent);
      }

      .wind-gust.gust-next { animation: gustNext var(--flip-duration) ease-out forwards; }
      .wind-gust.gust-prev { animation: gustPrev var(--flip-duration) ease-out forwards; }

      @keyframes flipPageNext { 0% { transform: rotateY(0); } 100% { transform: rotateY(-180deg); } }
      @keyframes flipPagePrev { 0% { transform: rotateY(-180deg); } 100% { transform: rotateY(0); } }
      @keyframes windBillow { 0%, 100% { transform: scale(1); } 50% { transform: scale(0.985, 1.012); } }
      @keyframes windSheenSweep { 0% { opacity: 0.15; transform: translateX(25%); } 50% { opacity: 0.95; transform: translateX(0); } 100% { opacity: 0.15; transform: translateX(-25%); } }
      @keyframes gustNext { 0%, 100% { opacity: 0; } 0% { transform: translateX(30%); } 50% { opacity: 0.85; } 100% { transform: translateX(-35%); } }
      @keyframes gustPrev { 0%, 100% { opacity: 0; } 0% { transform: translateX(-35%); } 50% { opacity: 0.85; } 100% { transform: translateX(30%); } }

      .mobile-book-wrap {
        --flip-duration: 0.34s;
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      .mobile-book-frame {
        width: min(100cqw, 440px, calc(100cqh * var(--mobile-aspect, 0.72)));
        height: min(100cqh, calc(min(100cqw, 440px) / var(--mobile-aspect, 0.72)));
      }

      .mobile-book-frame.certificate-frame {
        width: min(92vw, 440px, calc(72dvh * var(--mobile-aspect, 1.373)));
        height: min(72dvh, calc(min(92vw, 440px) / var(--mobile-aspect, 1.373)));
        margin: auto;
        padding: 6px;
      }

      .book-viewport.cert-viewport {
        display: grid;
        place-items: center;
        min-height: calc(100dvh - 135px);
      }

      .cert-viewport .mobile-book-wrap {
        height: auto;
        margin: auto;
      }

      .mobile-spine-edge {
        position: absolute;
        inset: 0 auto 0 0;
        width: 16px;
        z-index: 12;
        background: linear-gradient(90deg, rgba(0, 0, 0, 0.34), transparent);
        pointer-events: none;
      }

      .mobile-turn-leaf { backface-visibility: hidden; overflow: hidden; }
      .mobile-turn-next { animation: mOut var(--flip-duration) cubic-bezier(0.32, 0.04, 0.22, 1) forwards; }
      .mobile-turn-prev { animation: mIn var(--flip-duration) cubic-bezier(0.32, 0.04, 0.22, 1) forwards; }
      @keyframes mOut { 0% { transform: rotateY(0); opacity: 1; } 100% { transform: rotateY(-120deg); opacity: 0; } }
      @keyframes mIn { 0% { transform: rotateY(-118deg); opacity: 0.15; } 100% { transform: rotateY(0); opacity: 1; } }

      .page-dots {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        gap: 0.35rem;
        flex-wrap: wrap;
        justify-content: center;
      }

      .dot-pill {
        padding: 0.36rem 0.65rem;
        background: #0d0f14;
        color: #8b92a1;
        font-size: 0.75rem;
        font-variant-numeric: tabular-nums;
      }

      .dot-pill.active {
        background: rgba(245, 158, 11, 0.18);
        border-color: rgba(245, 158, 11, 0.55);
        color: #fcd34d;
      }

      .zoom-modal {
        position: fixed;
        inset: 0;
        z-index: 90;
        display: grid;
        place-items: center;
        padding: 1rem;
        background: rgba(5, 6, 9, 0.92);
        backdrop-filter: blur(12px);
      }

      .zoom-dialog {
        position: relative;
        max-width: 820px;
        width: 100%;
        max-height: 92vh;
        background: #0d0f14;
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 14px;
        overflow: hidden;
        display: flex;
        flex-direction: column;
      }

      .zoom-dialog img {
        width: 100%;
        max-height: 80vh;
        object-fit: contain;
        display: block;
      }

      .zoom-caption {
        padding: 0.8rem 1.1rem;
        display: flex;
        justify-content: space-between;
        font-size: 0.82rem;
      }

      .zoom-caption span { color: #8b92a1; }

      .zoom-close {
        position: absolute;
        top: 0.7rem;
        right: 0.7rem;
        width: 34px;
        height: 34px;
        border-radius: 50%;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(9, 11, 15, 0.86);
        color: #f4f4f5;
        cursor: pointer;
      }

      @media (max-width: 768px) {
        .archive-page { padding: 1rem 0.95rem 2rem; gap: 0.95rem; }
        .archive-page.reader-mode { padding: 0.65rem 0.8rem 0.9rem; gap: 0.55rem; }
        .library-grid { grid-template-columns: 1fr; }
        .entry-card { grid-template-columns: 88px 1fr; gap: 0.85rem; padding: 0.85rem; }
        .entry-thumb { width: 88px; height: 118px; }
      }
    `,
  ],
})
export class PersonalArchiveComponent implements OnInit, OnDestroy {
  readonly rootBook = ROOT_BOOK;
  readonly certBook = CERTIFICATE_BOOK;
  readonly notesFolderBooks = NOTES_FOLDER_BOOKS;

  // Starts closed (file explorer view) so user picks a book or folder first
  readonly currentFolderId = signal<FolderId | null>(null);
  readonly activeBookId = signal<string | null>(null);

  readonly activeBook = computed<ArchiveBook | null>(() => {
    const id = this.activeBookId();
    return id ? ARCHIVE_BOOKS.find((b) => b.id === id) ?? null : null;
  });

  readonly activePages = computed<BookPage[]>(() => this.activeBook()?.pages ?? []);

  readonly spreadList = computed<number[]>(() =>
    Array.from({ length: Math.ceil(this.activePages().length / 2) }, (_, i) => i)
  );

  readonly isMobile = signal<boolean>(false);
  readonly spreadIndex = signal<number>(0);
  readonly mobileIndex = signal<number>(0);
  readonly flipDir = signal<FlipDirection>(null);
  readonly zoomedPage = signal<BookPage | null>(null);

  // Desktop animation transient pages
  readonly flipFrontPage = signal<BookPage | null>(null);
  readonly flipBackPage = signal<BookPage | null>(null);
  private pendingSpread: number | null = null;

  // Mobile animation transient pages
  readonly mobileFlipOutgoing = signal<BookPage | null>(null);
  readonly mobileFlipIncoming = signal<BookPage | null>(null);
  private pendingMobileIndex: number | null = null;

  readonly visibleLeftPage = computed<BookPage | null>(() => {
    const pages = this.activePages();
    const dir = this.flipDir();
    if (dir === 'prev' && this.pendingSpread !== null) {
      return pages[this.pendingSpread * 2] ?? null;
    }
    return pages[this.spreadIndex() * 2] ?? null;
  });

  readonly visibleRightPage = computed<BookPage | null>(() => {
    const pages = this.activePages();
    const dir = this.flipDir();
    if (dir === 'next' && this.pendingSpread !== null) {
      return pages[this.pendingSpread * 2 + 1] ?? null;
    }
    return pages[this.spreadIndex() * 2 + 1] ?? null;
  });

  readonly isSinglePageSpread = computed<boolean>(
    () =>
      this.flipDir() === null &&
      this.visibleLeftPage() !== null &&
      this.visibleRightPage() === null
  );

  readonly isCertificate = computed<boolean>(
    () => this.activeBook()?.tag === 'CERTIFICATE'
  );

  readonly mobileUnderlyingPage = computed<BookPage | null>(() => {
    const pages = this.activePages();
    const dir = this.flipDir();
    if (dir === 'next' && this.pendingMobileIndex !== null) {
      return pages[this.pendingMobileIndex] ?? null;
    }
    return pages[this.mobileIndex()] ?? null;
  });

  readonly desktopCounterLabel = computed<string>(() => {
    const total = this.activePages().length;
    const leftNum = this.spreadIndex() * 2 + 1;
    const rightNum = this.spreadIndex() * 2 + 2;
    return rightNum <= total ? `Pages ${leftNum}–${rightNum}` : `Page ${leftNum}`;
  });

  readonly canGoPrev = computed(() =>
    this.isMobile() ? this.mobileIndex() > 0 : this.spreadIndex() > 0
  );

  readonly canGoNext = computed(() => {
    const pages = this.activePages();
    return this.isMobile()
      ? this.mobileIndex() < pages.length - 1
      : this.spreadIndex() < this.spreadList().length - 1;
  });

  private readonly isBrowser: boolean;
  private flipTimer?: ReturnType<typeof setTimeout>;
  private touchStartX = 0;

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  ngOnInit(): void {
    if (this.isBrowser) {
      this.syncViewportMode();
    }
  }

  ngOnDestroy(): void {
    if (this.flipTimer) clearTimeout(this.flipTimer);
  }

  openRoot(): void {
    this.resetReaderState();
    this.activeBookId.set(null);
    this.currentFolderId.set(null);
  }

  openFolder(folderId: FolderId): void {
    this.resetReaderState();
    this.activeBookId.set(null);
    this.currentFolderId.set(folderId);
  }

  openBook(bookId: string): void {
    const book = ARCHIVE_BOOKS.find((b) => b.id === bookId);
    if (!book) return;
    this.resetReaderState();
    this.currentFolderId.set(book.folderId);
    this.activeBookId.set(bookId);
  }

  goBackFromReader(): void {
    const folderId = this.activeBook()?.folderId;
    if (folderId) {
      this.openFolder(folderId);
    } else {
      this.openRoot();
    }
  }

  private resetReaderState(): void {
    if (this.flipTimer) clearTimeout(this.flipTimer);
    this.pendingSpread = null;
    this.pendingMobileIndex = null;
    this.flipDir.set(null);
    this.flipFrontPage.set(null);
    this.flipBackPage.set(null);
    this.mobileFlipOutgoing.set(null);
    this.mobileFlipIncoming.set(null);
    this.zoomedPage.set(null);
    this.spreadIndex.set(0);
    this.mobileIndex.set(0);
  }

  spreadDotLabel(spread: number): string {
    const total = this.activePages().length;
    const leftNum = spread * 2 + 1;
    const rightNum = spread * 2 + 2;
    return rightNum <= total ? `${leftNum}–${rightNum}` : `${leftNum}`;
  }

  @HostListener('window:resize')
  onResize(): void {
    if (this.isBrowser) {
      this.syncViewportMode();
    }
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(e: KeyboardEvent): void {
    if (this.zoomedPage()) {
      if (e.key === 'Escape') this.zoomedPage.set(null);
      return;
    }
    if (!this.activeBook()) {
      if (e.key === 'Escape' && this.currentFolderId() !== null) {
        this.openRoot();
      }
      return;
    }
    if (e.key === 'ArrowRight') {
      this.nextPage();
    } else if (e.key === 'ArrowLeft') {
      this.prevPage();
    } else if (e.key === 'Escape') {
      this.goBackFromReader();
    }
  }

  private syncViewportMode(): void {
    const nextMobile = window.innerWidth <= 768;
    const total = this.activePages().length;
    const maxSpread = Math.max(0, Math.ceil(total / 2) - 1);
    if (nextMobile !== this.isMobile()) {
      if (total > 0) {
        if (nextMobile) {
          this.mobileIndex.set(Math.min(total - 1, this.spreadIndex() * 2));
        } else {
          this.spreadIndex.set(Math.min(maxSpread, Math.floor(this.mobileIndex() / 2)));
        }
      }
      this.isMobile.set(nextMobile);
    }
  }

  onTouchStart(e: TouchEvent): void {
    if (e.touches.length > 0) {
      this.touchStartX = e.touches[0].clientX;
    }
  }

  onTouchEnd(e: TouchEvent): void {
    if (!this.activeBook() || e.changedTouches.length === 0) return;
    const dx = e.changedTouches[0].clientX - this.touchStartX;
    if (Math.abs(dx) < 42) return;
    if (dx < 0) {
      this.nextPage();
    } else {
      this.prevPage();
    }
  }

  nextPage(): void {
    if (!this.activeBook() || this.flipDir() !== null || !this.canGoNext()) return;

    if (this.isMobile()) {
      this.animateMobileFlip(this.mobileIndex() + 1, 'next');
    } else {
      this.animateDesktopFlip(this.spreadIndex() + 1, 'next');
    }
  }

  prevPage(): void {
    if (!this.activeBook() || this.flipDir() !== null || !this.canGoPrev()) return;

    if (this.isMobile()) {
      this.animateMobileFlip(this.mobileIndex() - 1, 'prev');
    } else {
      this.animateDesktopFlip(this.spreadIndex() - 1, 'prev');
    }
  }

  jumpToSpread(targetSpread: number): void {
    if (this.flipDir() !== null || targetSpread === this.spreadIndex()) return;
    const dir: FlipDirection = targetSpread > this.spreadIndex() ? 'next' : 'prev';
    this.animateDesktopFlip(targetSpread, dir);
  }

  jumpToMobilePage(targetIdx: number): void {
    if (this.flipDir() !== null || targetIdx === this.mobileIndex()) return;
    const dir: FlipDirection = targetIdx > this.mobileIndex() ? 'next' : 'prev';
    this.animateMobileFlip(targetIdx, dir);
  }

  openZoom(page: BookPage, event: Event): void {
    event.stopPropagation();
    this.zoomedPage.set(page);
  }

  private animateDesktopFlip(targetSpread: number, dir: 'next' | 'prev'): void {
    const pages = this.activePages();
    const curSpread = this.spreadIndex();
    this.pendingSpread = targetSpread;

    if (dir === 'next') {
      this.flipFrontPage.set(pages[curSpread * 2 + 1] ?? null);
      this.flipBackPage.set(pages[targetSpread * 2] ?? null);
    } else {
      this.flipFrontPage.set(pages[targetSpread * 2 + 1] ?? null);
      this.flipBackPage.set(pages[curSpread * 2] ?? null);
    }

    this.flipDir.set(dir);

    this.flipTimer = setTimeout(() => {
      this.spreadIndex.set(targetSpread);
      this.pendingSpread = null;
      this.flipDir.set(null);
      this.flipFrontPage.set(null);
      this.flipBackPage.set(null);
    }, 420);
  }

  private animateMobileFlip(targetIdx: number, dir: 'next' | 'prev'): void {
    const pages = this.activePages();
    const curIdx = this.mobileIndex();
    this.pendingMobileIndex = targetIdx;

    if (dir === 'next') {
      this.mobileFlipOutgoing.set(pages[curIdx] ?? null);
      this.mobileFlipIncoming.set(null);
    } else {
      this.mobileFlipOutgoing.set(null);
      this.mobileFlipIncoming.set(pages[targetIdx] ?? null);
    }

    this.flipDir.set(dir);

    this.flipTimer = setTimeout(() => {
      this.mobileIndex.set(targetIdx);
      this.pendingMobileIndex = null;
      this.flipDir.set(null);
      this.mobileFlipOutgoing.set(null);
      this.mobileFlipIncoming.set(null);
    }, 340);
  }
}
