import { Component, Inject, OnInit, PLATFORM_ID, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { EpicApiService } from '../../../core/services/epic-image.service';
import { SpaceGalleryItem } from '../../../core/models/space-image.model';
import {
  buildConsecutivePastDates,
  formatDateDaysAgo,
} from '../../../core/helpers/date-format.helper';

@Component({
  selector: 'epic-images',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './epic-image.component.html',
  styleUrl: './epic-image.component.css',
})
export class EpicImageComponent implements OnInit {
  private readonly minDaysOffset = 6;

  readonly images = signal<SpaceGalleryItem[]>([]);
  readonly loading = signal<boolean>(false);
  readonly errorMessage = signal<string>('');
  readonly maxAvailableDate = formatDateDaysAgo(this.minDaysOffset);
  readonly availableDates = signal<string[]>(buildConsecutivePastDates(this.minDaysOffset, 6));
  readonly selectedDate = signal<string>(this.maxAvailableDate);

  constructor(
    private _epicService: EpicApiService,
    @Inject(PLATFORM_ID) private _platformId: object
  ) {}

  ngOnInit(): void {
    if (isPlatformBrowser(this._platformId)) {
      this.loadAvailableDatesAndInitial();
    }
  }

  loadAvailableDatesAndInitial(): void {
    this.loadByDate(this.maxAvailableDate, true);

    this._epicService.getAvailableDates(this.maxAvailableDate).subscribe((dates) => {
      if (dates.length > 0) {
        this.availableDates.set(dates);
        if (!dates.includes(this.selectedDate())) {
          this.loadByDate(dates[0], true);
        }
      }
    });
  }

  selectDate(dateString: string): void {
    if (!dateString) return;
    const clamped = dateString > this.maxAvailableDate ? this.maxAvailableDate : dateString;
    this.loadByDate(clamped, false);
  }

  onDateChange(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    if (!value) return;
    this.selectDate(value);
  }

  private loadByDate(dateString: string, fallbackToLatest: boolean): void {
    this.selectedDate.set(dateString);
    this.loading.set(true);
    this.errorMessage.set('');

    this._epicService.getEarthImagesByDate(dateString).subscribe({
      next: (items) => {
        if (items.length === 0 && fallbackToLatest) {
          this.loadLatestFallback();
          return;
        }
        this.images.set(items);
        this.loading.set(false);
      },
      error: () => {
        if (fallbackToLatest) {
          this.loadLatestFallback();
          return;
        }
        this.errorMessage.set('Could not load Earth images for that date.');
        this.loading.set(false);
      },
    });
  }

  private loadLatestFallback(): void {
    this._epicService.getLatestEarthImages().subscribe({
      next: (items) => {
        this.images.set(items);
        const latestDate = items[0]?.date;
        if (latestDate && latestDate !== 'Latest' && latestDate <= this.maxAvailableDate) {
          this.selectedDate.set(latestDate);
        }
        this.loading.set(false);
      },
      error: () => {
        this.errorMessage.set('Could not load Earth observatory images.');
        this.loading.set(false);
      },
    });
  }
}
