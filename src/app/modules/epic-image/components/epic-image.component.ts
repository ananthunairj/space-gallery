import { input, OnDestroy, OnInit, Component } from "@angular/core";
import { EpicApiService } from "../services/epic-image.service";
import { forkJoin, Observable } from "rxjs";
import { RouterLink } from "@angular/router";


@Component({
  selector: 'epic-images',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './epic-image.component.html',
})

export class EpicImageComponent implements OnInit, OnDestroy {
    images: string[] = [];
    date = input<Date>();

    constructor(private _epicservice: EpicApiService) { }

    ngOnInit(): void {
        const date = this.date();
        if (!date) return

        let blobrequests: Array<Observable<Blob>> = this._epicservice.EpicImageProcessor(date)

        forkJoin(blobrequests).subscribe(
            {
                next: blobs => {
                    this.images = blobs.map(blob => URL.createObjectURL(blob));

                },
                error: err => {
                    console.error('Could not load EPIC images', err);
                }
            });
    }

    ngOnDestroy(): void {
        this.images.forEach(url => URL.revokeObjectURL(url));
    }


}
