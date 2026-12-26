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
import { environment } from '../../environments/environment';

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

interface ApodEntry {
  date?: string;
  title?: string;
  explanation?: string;
  url?: string;
  media_type?: string;
}

interface SpaceflightNewsResponse {
  results?: Array<{
    id?: number;
    title?: string;
    summary?: string;
    image_url?: string;
    published_at?: string;
    news_site?: string;
  }>;
}

@Injectable({
  providedIn: 'root',
})
export class SpaceGalleryService {
  private readonly searchApiUrl = 'https://images-api.nasa.gov/search';
  private readonly apodApiUrl = 'https://api.nasa.gov/planetary/apod';
  private readonly spaceNewsApiUrl = 'https://api.spaceflightnewsapi.net/v4/articles/';
  private readonly requestTimeoutMs = 6000;
  private readonly searchCache = new Map<string, Observable<SpaceGalleryItem[]>>();
  private feedCache$?: Observable<SpaceGalleryItem[]>;

  constructor(
    private _http: HttpClient,
    private _epicService: EpicApiService
  ) {}

  getGalleryFeed(forceRefresh = false): Observable<SpaceGalleryItem[]> {
    if (forceRefresh) {
      this.feedCache$ = undefined;
      this.searchCache.clear();
    } else if (this.feedCache$) {
      return this.feedCache$;
    }

    const recentYearStart = '2024';

    const spaceNews$ = this.getLatestSpaceNews();
    const apod$ = this.getLatestApodImage();

    const earth$ = this._epicService.getLatestEarthImages(forceRefresh).pipe(
      map((items) => items.slice(0, 6)),
      timeout(this.requestTimeoutMs),
      catchError(() =>
        this.searchSpaceImages('earth from space orbit', 'earth', 'Low Earth Orbit', 6, recentYearStart)
      )
    );

    const nebula$ = this.searchSpaceImages(
      'nebula supernova star cluster',
      'nebula',
      'Deep Space',
      6,
      recentYearStart
    );
    const planets$ = this.searchSpaceImages(
      'saturn jupiter mars rings',
      'planets',
      'Solar System',
      6,
      recentYearStart
    );
    const cosmos$ = this.searchSpaceImages(
      'spiral galaxy deep field webb',
      'cosmos',
      'Extragalactic',
      6,
      recentYearStart
    );

    this.feedCache$ = merge(spaceNews$, apod$, earth$, nebula$, planets$, cosmos$).pipe(
      scan((acc, batch) => {
        if (batch.length === 0) return acc;
        const seen = new Set(acc.map((item) => item.id));
        const next = batch.filter((item) => !seen.has(item.id));
        if (next.length === 0) return acc;
        return [...acc, ...next].sort((a, b) => b.date.localeCompare(a.date));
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

  private getLatestSpaceNews(): Observable<SpaceGalleryItem[]> {
    const params = new HttpParams().set('limit', '8');
    return this._http.get<SpaceflightNewsResponse>(this.spaceNewsApiUrl, { params }).pipe(
      timeout(this.requestTimeoutMs),
      map((res) =>
        (res.results ?? [])
          .filter((item) => Boolean(item.image_url && item.title))
          .map((item, idx) => ({
            id: `sn-${item.id ?? idx}`,
            title: this.cleanText(item.title ?? 'Space Mission Update'),
            description: this.cleanText(item.summary ?? '').slice(0, 180),
            imageUrl: item.image_url!,
            date: (item.published_at ?? '').split('T')[0] || 'Latest',
            category: 'cosmos' as const,
            locationLabel: item.news_site ? `${item.news_site} · Live` : 'Latest Space Feed',
          }))
      ),
      catchError(() => of([]))
    );
  }

  private getLatestApodImage(): Observable<SpaceGalleryItem[]> {
    const apiKey = environment.tokens?.nasaApiToken || 'DEMO_KEY';
    const params = new HttpParams().set('api_key', apiKey);

    return this._http.get<ApodEntry>(this.apodApiUrl, { params }).pipe(
      timeout(this.requestTimeoutMs),
      map((entry) => {
        if (!entry || entry.media_type !== 'image' || !entry.url) {
          return [];
        }
        return [
          {
            id: `apod-${entry.date ?? 'latest'}`,
            title: this.cleanText(entry.title ?? 'NASA Astronomy Picture of the Day'),
            description: this.cleanText(entry.explanation ?? '').slice(0, 180),
            imageUrl: entry.url,
            date: entry.date ?? 'Latest',
            category: 'cosmos' as const,
            locationLabel: 'NASA APOD · Today',
          },
        ];
      }),
      catchError(() => of([]))
    );
  }

  searchSpaceImages(
    query: string,
    category: Exclude<SpaceCategory, 'all'>,
    locationLabel: string,
    limit = 8,
    yearStart?: string
  ): Observable<SpaceGalleryItem[]> {
    const cacheKey = `${category}:${query.toLowerCase()}:${limit}:${yearStart ?? 'all'}`;
    const cached = this.searchCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    let params = new HttpParams()
      .set('q', query)
      .set('media_type', 'image')
      .set('page_size', String(limit));
    if (yearStart) {
      params = params.set('year_start', yearStart);
    }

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

        return mapped.sort((a, b) => b.date.localeCompare(a.date));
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
