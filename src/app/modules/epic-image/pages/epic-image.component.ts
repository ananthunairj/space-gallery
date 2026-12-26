import {
  Component,
  computed,
  ElementRef,
  HostListener,
  Inject,
  OnInit,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { EpicApiService } from '../../../core/services/epic-image.service';
import { SpaceGalleryItem } from '../../../core/models/space-image.model';
import { formatDateDaysAgo } from '../../../core/helpers/date-format.helper';

interface CalendarDayCell {
  dateStr: string;
  dayNum: number;
  inMonth: boolean;
  disabled: boolean;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

@Component({
  selector: 'epic-images',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './epic-image.component.html',
  styleUrl: './epic-image.component.css',
})
export class EpicImageComponent implements OnInit {
  private readonly minDaysOffset = 7;

  readonly weekdays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  readonly images = signal<SpaceGalleryItem[]>([]);
  readonly loading = signal<boolean>(true);
  readonly hasAttemptedLoad = signal<boolean>(false);
  readonly errorMessage = signal<string>('');
  readonly maxAvailableDate = signal<string>(formatDateDaysAgo(this.minDaysOffset));
  readonly selectedDate = signal<string>(this.maxAvailableDate());

  private activeRequestId = 0;

  // Custom calendar state (guarantees strict disabled cells + explicit OK API call)
  readonly calendarOpen = signal<boolean>(false);
  readonly pendingDate = signal<string>(this.maxAvailableDate());
  readonly viewYear = signal<number>(Number(this.maxAvailableDate().slice(0, 4)));
  readonly viewMonth = signal<number>(Number(this.maxAvailableDate().slice(5, 7)) - 1);

  readonly monthLabel = computed(() => `${MONTH_NAMES[this.viewMonth()]} ${this.viewYear()}`);

  readonly canGoNextMonth = computed(() => {
    const maxStr = this.maxAvailableDate();
    const maxYear = Number(maxStr.slice(0, 4));
    const maxMonth = Number(maxStr.slice(5, 7)) - 1;
    const y = this.viewYear();
    const m = this.viewMonth();
    return y < maxYear || (y === maxYear && m < maxMonth);
  });

  readonly calendarDays = computed<CalendarDayCell[]>(() => {
    const year = this.viewYear();
    const month = this.viewMonth();
    const maxStr = this.maxAvailableDate();

    const firstDay = new Date(year, month, 1);
    const startWeekday = firstDay.getDay();
    const cells: CalendarDayCell[] = [];

    for (let i = 0; i < 42; i++) {
      const cellDate = new Date(year, month, 1 - startWeekday + i);
      const cy = cellDate.getFullYear();
      const cm = String(cellDate.getMonth() + 1).padStart(2, '0');
      const cd = String(cellDate.getDate()).padStart(2, '0');
      const dateStr = `${cy}-${cm}-${cd}`;

      cells.push({
        dateStr,
        dayNum: cellDate.getDate(),
        inMonth: cellDate.getMonth() === month,
        disabled: dateStr > maxStr,
      });
    }

    return cells;
  });

  constructor(
    private _epicService: EpicApiService,
    private _elRef: ElementRef<HTMLElement>,
    @Inject(PLATFORM_ID) private _platformId: object
  ) {}

  ngOnInit(): void {
    if (isPlatformBrowser(this._platformId)) {
      const freshMax = formatDateDaysAgo(this.minDaysOffset);
      this.maxAvailableDate.set(freshMax);
      if (this.selectedDate() > freshMax) {
        this.selectedDate.set(freshMax);
      }
      this.pendingDate.set(this.selectedDate());
      this.syncCalendarMonth(this.selectedDate());
      this.loadAvailableDatesAndInitial();
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.calendarOpen()) return;
    const host = this._elRef.nativeElement;
    const picker = host.querySelector('.date-control');
    if (picker && !picker.contains(event.target as Node)) {
      this.calendarOpen.set(false);
    }
  }

  @HostListener('window:keydown.escape')
  onEscape(): void {
    this.calendarOpen.set(false);
  }

  loadAvailableDatesAndInitial(): void {
    const maxDate = this.maxAvailableDate();
    const requestId = ++this.activeRequestId;
    this.loading.set(true);
    this.errorMessage.set('');

    this._epicService.getAvailableDates(maxDate).subscribe({
      next: (dates) => {
        if (requestId !== this.activeRequestId) return;
        if (dates.length > 0) {
          this.tryCandidateDates(dates, 0, requestId);
        } else {
          this.loadLatestFallback(requestId);
        }
      },
      error: () => {
        if (requestId !== this.activeRequestId) return;
        this.loadLatestFallback(requestId);
      },
    });
  }

  private tryCandidateDates(dates: string[], index: number, requestId: number): void {
    if (requestId !== this.activeRequestId) return;
    if (index >= dates.length) {
      this.loadLatestFallback(requestId);
      return;
    }

    const candidate = dates[index];
    this.selectedDate.set(candidate);
    this.pendingDate.set(candidate);
    this.syncCalendarMonth(candidate);

    this._epicService.getEarthImagesByDate(candidate, false).subscribe({
      next: (items) => {
        if (requestId !== this.activeRequestId) return;
        if (items.length > 0) {
          this.images.set(items);
          this.hasAttemptedLoad.set(true);
          this.loading.set(false);
          return;
        }
        this.tryCandidateDates(dates, index + 1, requestId);
      },
      error: () => {
        if (requestId !== this.activeRequestId) return;
        this.tryCandidateDates(dates, index + 1, requestId);
      },
    });
  }

  toggleCalendar(): void {
    const next = !this.calendarOpen();
    if (next) {
      this.pendingDate.set(this.selectedDate());
      this.syncCalendarMonth(this.selectedDate());
    }
    this.calendarOpen.set(next);
  }

  prevMonth(): void {
    const m = this.viewMonth();
    if (m === 0) {
      this.viewYear.update((y) => y - 1);
      this.viewMonth.set(11);
    } else {
      this.viewMonth.set(m - 1);
    }
  }

  nextMonth(): void {
    if (!this.canGoNextMonth()) return;
    const m = this.viewMonth();
    if (m === 11) {
      this.viewYear.update((y) => y + 1);
      this.viewMonth.set(0);
    } else {
      this.viewMonth.set(m + 1);
    }
  }

  pickCalendarDay(cell: CalendarDayCell): void {
    if (cell.disabled || cell.dateStr > this.maxAvailableDate()) return;
    this.pendingDate.set(cell.dateStr);
    if (!cell.inMonth) {
      this.syncCalendarMonth(cell.dateStr);
    }
  }

  confirmCalendarDate(): void {
    const maxDate = this.maxAvailableDate();
    const chosen = this.pendingDate() > maxDate ? maxDate : this.pendingDate();
    this.calendarOpen.set(false);
    this.loadByDate(chosen, false, true);
  }

  cancelCalendar(): void {
    this.pendingDate.set(this.selectedDate());
    this.calendarOpen.set(false);
  }

  selectDate(dateString: string): void {
    if (!dateString) return;
    const maxDate = this.maxAvailableDate();
    if (dateString > maxDate) return;
    this.pendingDate.set(dateString);
    this.syncCalendarMonth(dateString);
    this.calendarOpen.set(false);
    this.loadByDate(dateString, false, true);
  }

  private syncCalendarMonth(dateStr: string): void {
    const [y, m] = dateStr.split('-').map(Number);
    if (!Number.isNaN(y) && !Number.isNaN(m)) {
      this.viewYear.set(y);
      this.viewMonth.set(m - 1);
    }
  }

  private loadByDate(dateString: string, fallbackToLatest: boolean, forceRefresh: boolean): void {
    const maxDate = this.maxAvailableDate();
    const safeDate = dateString > maxDate ? maxDate : dateString;
    const requestId = ++this.activeRequestId;
    this.selectedDate.set(safeDate);
    this.pendingDate.set(safeDate);
    this.loading.set(true);
    this.errorMessage.set('');

    this._epicService.getEarthImagesByDate(safeDate, forceRefresh).subscribe({
      next: (items) => {
        if (requestId !== this.activeRequestId) return;
        if (items.length === 0 && fallbackToLatest) {
          this.loadLatestFallback(requestId);
          return;
        }
        this.images.set(items);
        this.hasAttemptedLoad.set(true);
        this.loading.set(false);
      },
      error: () => {
        if (requestId !== this.activeRequestId) return;
        if (fallbackToLatest) {
          this.loadLatestFallback(requestId);
          return;
        }
        this.errorMessage.set('Could not load Earth images for that date.');
        this.hasAttemptedLoad.set(true);
        this.loading.set(false);
      },
    });
  }

  private loadLatestFallback(requestId: number): void {
    const maxDate = this.maxAvailableDate();
    this._epicService.getLatestEarthImages().subscribe({
      next: (items) => {
        if (requestId !== this.activeRequestId) return;
        this.images.set(items);
        const latestDate = items[0]?.date;
        if (latestDate && latestDate !== 'Latest') {
          const safe = latestDate > maxDate ? maxDate : latestDate;
          this.selectedDate.set(safe);
          this.pendingDate.set(safe);
          this.syncCalendarMonth(safe);
        }
        this.hasAttemptedLoad.set(true);
        this.loading.set(false);
      },
      error: () => {
        if (requestId !== this.activeRequestId) return;
        this.errorMessage.set('Could not load Earth observatory images.');
        this.hasAttemptedLoad.set(true);
        this.loading.set(false);
      },
    });
  }
}
