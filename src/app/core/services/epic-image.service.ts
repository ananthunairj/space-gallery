import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, map, Observable, of, shareReplay, timeout } from 'rxjs';
import { EpicApiResponse } from '../models/epic-response.model';
import { SpaceGalleryItem } from '../models/space-image.model';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class EpicApiService {
  private readonly naturalLatestUrl = 'https://epic.gsfc.nasa.gov/api/natural';
  private readonly enhancedAvailableUrl = 'https://epic.gsfc.nasa.gov/api/enhanced/available';
  private readonly enhancedArchiveBase = 'https://epic.gsfc.nasa.gov/archive/enhanced';
  private readonly requestTimeoutMs = 6000;

  private latestCache$?: Observable<SpaceGalleryItem[]>;
  private availableDatesCache$?: Observable<string[]>;
  private readonly dateCache = new Map<string, Observable<SpaceGalleryItem[]>>();

  constructor(private _http: HttpClient) {}

  getAvailableDates(maxDate: string): Observable<string[]> {
    if (!this.availableDatesCache$) {
      this.availableDatesCache$ = this._http
        .get<string[]>(this.enhancedAvailableUrl)
        .pipe(
          timeout(4000),
          map((dates) => (dates ?? []).slice().sort((a, b) => b.localeCompare(a))),
          catchError(() => of([])),
          shareReplay({ bufferSize: 1, refCount: false })
        );
    }

    return this.availableDatesCache$.pipe(
      map((dates) => dates.filter((d) => d <= maxDate).slice(0, 8))
    );
  }

  getLatestEarthImages(forceRefresh = false): Observable<SpaceGalleryItem[]> {
    if (this.latestCache$ && !forceRefresh) {
      return this.latestCache$;
    }

    this.latestCache$ = this._http.get<EpicApiResponse[]>(this.naturalLatestUrl).pipe(
      timeout(this.requestTimeoutMs),
      map((items) =>
        (items ?? [])
          .slice(0, 12)
          .map((item, index) => {
            const datePart = (item.date ?? '').split(' ')[0];
            const [year, month, day] = datePart.split('-');
            const imageUrl =
              year && month && day
                ? `${environment.api.nasaEpicImageArchive}/${year}/${month}/${day}/png/${item.image}.png`
                : '';

            return {
              id: item.identifier ?? `earth-latest-${index}`,
              title: `Earth Full-Disk Capture #${index + 1}`,
              description:
                item.caption ||
                'Full-disk sunlit Earth observation captured from deep-space L1 orbit.',
              imageUrl,
              date: datePart || 'Latest',
              category: 'earth' as const,
              locationLabel: 'L1 Lagrange Orbit',
            };
          })
          .filter((item) => Boolean(item.imageUrl))
      ),
      shareReplay({ bufferSize: 1, refCount: false })
    );

    return this.latestCache$;
  }

  getEarthImagesByDate(dateString: string): Observable<SpaceGalleryItem[]> {
    const cached = this.dateCache.get(dateString);
    if (cached) {
      return cached;
    }

    const [year, month, day] = dateString.split('-');
    const url = `${environment.api.nasaEpicApiUrl}/${dateString}`;

    const request$ = this._http.get<EpicApiResponse[]>(url).pipe(
      timeout(this.requestTimeoutMs),
      map((items) =>
        (items ?? []).map((item, index) => ({
          id: item.identifier ?? `earth-${dateString}-${index}`,
          title: `Earth Observation #${index + 1}`,
          description:
            item.caption ||
            'Enhanced natural-color Earth observation from orbital telemetry.',
          imageUrl: `${this.enhancedArchiveBase}/${year}/${month}/${day}/png/${item.image}.png`,
          date: dateString,
          category: 'earth' as const,
          locationLabel: 'Orbital Observatory',
        }))
      ),
      shareReplay({ bufferSize: 1, refCount: false })
    );

    this.dateCache.set(dateString, request$);
    return request$;
  }
}
