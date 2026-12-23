import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import {
  catchError,
  map,
  merge,
  Observable,
  of,
  scan,
  shareReplay,
  tap,
  timeout,
} from 'rxjs';
import { SpaceCategory, SpaceGalleryItem } from '../models/space-image.model';
import { EpicApiService } from './epic-image.service';

interface ImageSearchResponse {
  collection?: {
    items?: Array<{
      data?: Array<{
        nasa_id?: string;
        title?: string;
        description?: string;
        date_created?: string;
      }>;
      links?: Array<{
        href?: string;
        rel?: string;
      }>;
    }>;
  };
}

@Injectable({
  providedIn: 'root',
})
export class SpaceGalleryService {
  private readonly searchApiUrl = 'https://images-api.nasa.gov/search';
  private readonly requestTimeoutMs = 5000;
  private readonly searchCache = new Map<string, Observable<SpaceGalleryItem[]>>();
  private feedCache$?: Observable<SpaceGalleryItem[]>;

  constructor(
    private _http: HttpClient,
    private _epicService: EpicApiService
  ) {}

  getGalleryFeed(forceRefresh = false): Observable<SpaceGalleryItem[]> {
    if (this.feedCache$ && !forceRefresh) {
      return this.feedCache$;
    }

    const earth$ = this._epicService.getLatestEarthImages().pipe(
      map((items) => items.slice(0, 6)),
      timeout(this.requestTimeoutMs),
      catchError(() =>
        this.searchSpaceImages('earth from space orbit', 'earth', 'Low Earth Orbit', 6)
      )
    );

    const nebula$ = this.searchSpaceImages(
      'nebula supernova star cluster',
      'nebula',
      'Deep Space',
      6
    );
    const planets$ = this.searchSpaceImages(
      'saturn jupiter mars rings',
      'planets',
      'Solar System',
      6
    );
    const cosmos$ = this.searchSpaceImages(
      'spiral galaxy deep field',
      'cosmos',
      'Extragalactic',
      6
    );

    this.feedCache$ = merge(nebula$, planets$, cosmos$, earth$).pipe(
      scan((acc, batch) => {
        if (batch.length === 0) return acc;
        const seen = new Set(acc.map((item) => item.id));
        const next = batch.filter((item) => !seen.has(item.id));
        return next.length > 0 ? [...acc, ...next] : acc;
      }, [] as SpaceGalleryItem[]),
      tap((items) => {
        if (items.length === 0) {
          this.feedCache$ = undefined;
        }
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    );

    return this.feedCache$;
  }

  searchSpaceImages(
    query: string,
    category: Exclude<SpaceCategory, 'all'>,
    locationLabel: string,
    limit = 8
  ): Observable<SpaceGalleryItem[]> {
    const cacheKey = `${category}:${query.toLowerCase()}:${limit}`;
    const cached = this.searchCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const params = new HttpParams()
      .set('q', query)
      .set('media_type', 'image')
      .set('page_size', String(limit));

    const request$ = this._http.get<ImageSearchResponse>(this.searchApiUrl, { params }).pipe(
      timeout(this.requestTimeoutMs),
      map((res) => {
        const items = res.collection?.items ?? [];
        const mapped: SpaceGalleryItem[] = [];

        for (const entry of items) {
          const meta = entry.data?.[0];
          const preview = entry.links?.find((l) => l.rel === 'preview' && l.href)?.href;
          if (!meta || !preview) continue;

          mapped.push({
            id: meta.nasa_id ?? `${category}-${mapped.length}`,
            title: this.cleanText(meta.title ?? 'Deep Space Capture'),
            description: this.cleanText(
              meta.description ?? 'High-resolution astronomical observation.'
            ).slice(0, 180),
            imageUrl: preview,
            date: (meta.date_created ?? '').split('T')[0] || 'Archive',
            category,
            locationLabel,
          });
        }

        return mapped;
      }),
      catchError(() => {
        this.searchCache.delete(cacheKey);
        return of([]);
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    );

    this.searchCache.set(cacheKey, request$);
    return request$;
  }

  private cleanText(text: string): string {
    return text.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  }
}
