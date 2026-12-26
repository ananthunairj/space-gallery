import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import {
  catchError,
  map,
  Observable,
  of,
  shareReplay,
  switchMap,
  throwError,
  timeout,
} from 'rxjs';
import { EpicApiResponse } from '../models/epic-response.model';
import { SpaceGalleryItem } from '../models/space-image.model';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class EpicApiService {
  private readonly naturalLatestUrl = 'https://epic.gsfc.nasa.gov/api/natural';
  private readonly enhancedLatestUrl = 'https://epic.gsfc.nasa.gov/api/enhanced';
  private readonly naturalByDateUrl = 'https://epic.gsfc.nasa.gov/api/natural/date';
  private readonly enhancedAvailableUrl = 'https://epic.gsfc.nasa.gov/api/enhanced/available';
  private readonly naturalAvailableUrl = 'https://epic.gsfc.nasa.gov/api/natural/available';
  private readonly enhancedArchiveBase = 'https://epic.gsfc.nasa.gov/archive/enhanced';
  private readonly requestTimeoutMs = 15000;

  private latestCache$?: Observable<SpaceGalleryItem[]>;
  private availableDatesCache$?: Observable<string[]>;
  private readonly dateCache = new Map<string, Observable<SpaceGalleryItem[]>>();

  constructor(private _http: HttpClient) {}

  getAvailableDates(maxDate: string): Observable<string[]> {
    if (!this.availableDatesCache$) {
      this.availableDatesCache$ = this._http
        .get<string[]>(this.enhancedAvailableUrl)
        .pipe(
          timeout(this.requestTimeoutMs),
          catchError(() =>
            this._http.get<string[]>(this.naturalAvailableUrl).pipe(timeout(this.requestTimeoutMs))
          ),
          map((dates) => (dates ?? []).slice().sort((a, b) => b.localeCompare(a))),
          catchError((err) => {
            this.availableDatesCache$ = undefined;
            return throwError(() => err);
          }),
          shareReplay({ bufferSize: 1, refCount: false })
        );
    }

    return this.availableDatesCache$.pipe(
      map((dates) => dates.filter((d) => d <= maxDate).slice(0, 8)),
      catchError(() => of([]))
    );
  }

  getLatestEarthImages(forceRefresh = false): Observable<SpaceGalleryItem[]> {
    if (this.latestCache$ && !forceRefresh) {
      return this.latestCache$;
    }

    const mapLatest = (
      items: EpicApiResponse[],
      archiveBase: string,
      labelPrefix: string
    ): SpaceGalleryItem[] =>
      (items ?? [])
        .slice(0, 12)
        .map((item, index) => {
          const datePart = (item.date ?? '').split(' ')[0];
          const [year, month, day] = datePart.split('-');
          const imageUrl =
            year && month && day
              ? `${archiveBase}/${year}/${month}/${day}/png/${item.image}.png`
              : '';

          return {
            id: item.identifier ?? `earth-latest-${index}`,
            title: `${labelPrefix} #${index + 1}`,
            description:
              item.caption ||
              'Full-disk sunlit Earth observation captured from deep-space L1 orbit.',
            imageUrl,
            date: datePart || 'Latest',
            category: 'earth' as const,
            locationLabel: 'L1 Lagrange Orbit',
          };
        })
        .filter((item) => Boolean(item.imageUrl));

    this.latestCache$ = this._http.get<EpicApiResponse[]>(this.naturalLatestUrl).pipe(
      timeout(this.requestTimeoutMs),
      map((items) =>
        mapLatest(items, environment.api.nasaEpicImageArchive, 'Earth Full-Disk Capture')
      ),
      catchError(() => of([] as SpaceGalleryItem[])),
      switchMap((naturalItems) => {
        if (naturalItems.length > 0) {
          return of(naturalItems);
        }
        return this._http.get<EpicApiResponse[]>(this.enhancedLatestUrl).pipe(
          timeout(this.requestTimeoutMs),
          map((items) => mapLatest(items, this.enhancedArchiveBase, 'Earth Observation'))
        );
      }),
      catchError((err) => {
        this.latestCache$ = undefined;
        return throwError(() => err);
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    );

    return this.latestCache$;
  }

  getEarthImagesByDate(dateString: string, forceRefresh = false): Observable<SpaceGalleryItem[]> {
    const cached = this.dateCache.get(dateString);
    if (cached && !forceRefresh) {
      return cached;
    }

    const [year, month, day] = dateString.split('-');
    const enhancedUrl = `${environment.api.nasaEpicApiUrl}/${dateString}`;
    const naturalUrl = `${this.naturalByDateUrl}/${dateString}`;

    const mapEpicList = (
      items: EpicApiResponse[],
      archiveBase: string,
      descriptionFallback: string
    ): SpaceGalleryItem[] =>
      (items ?? []).map((item, index) => ({
        id: item.identifier ?? `earth-${dateString}-${index}`,
        title: `Earth Observation #${index + 1}`,
        description: item.caption || descriptionFallback,
        imageUrl: `${archiveBase}/${year}/${month}/${day}/png/${item.image}.png`,
        date: dateString,
        category: 'earth' as const,
        locationLabel: 'Orbital Observatory',
      }));

    const request$ = this._http.get<EpicApiResponse[]>(enhancedUrl).pipe(
      timeout(this.requestTimeoutMs),
      map((items) =>
        mapEpicList(
          items,
          this.enhancedArchiveBase,
          'Enhanced natural-color Earth observation from orbital telemetry.'
        )
      ),
      catchError(() => of([] as SpaceGalleryItem[])),
      switchMap((enhancedItems) => {
        if (enhancedItems.length > 0) {
          return of(enhancedItems);
        }
        return this._http.get<EpicApiResponse[]>(naturalUrl).pipe(
          timeout(this.requestTimeoutMs),
          map((items) =>
            mapEpicList(
              items,
              environment.api.nasaEpicImageArchive,
              'Natural-color full-disk Earth observation from orbital telemetry.'
            )
          )
        );
      }),
      catchError((err) => {
        this.dateCache.delete(dateString);
        return throwError(() => err);
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    );

    this.dateCache.set(dateString, request$);
    return request$;
  }
}
