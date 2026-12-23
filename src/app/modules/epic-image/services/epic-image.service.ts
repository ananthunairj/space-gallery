import { Injectable } from "@angular/core";
import { map, Observable } from "rxjs";
import { HttpClient } from "@angular/common/http";
import { EpicApiResponse } from "../models/epic-response.model";
import { environment } from "../../../environments/environment";
import { Datetime } from "../../../shared/models/date-time.models";
import { DomSanitizer } from "@angular/platform-browser";


@Injectable({
    providedIn: 'root'
})

export class EpicApiService {

    constructor(private _http: HttpClient, private _sanitizer: DomSanitizer) { }

    EpicImageProcessor(date: Date) : Array<Observable<Blob>> {
        const epicday = date.getDay();
        const epicmonth = date.getMonth();
        const epicyear = date.getFullYear();

        const epicImageDate: Datetime = {
            day: epicday,
            month: epicmonth,
            year: epicyear
        }
        let apiresponses: Observable<EpicApiResponse> = this.GetEpicImageJson(epicImageDate);
        let imageUrls : Array<string> = this.GetImageUrls(apiresponses,epicImageDate);
        return this.GetEpicBlobs(imageUrls);
    }

    GetEpicImageJson(date: Datetime): Observable<EpicApiResponse> {

        const epicUrl = `${environment.api.nasaEpicApiUrl}/${date.year}-${date.month}-${date.day}`
        return this._http.get<EpicApiResponse>(epicUrl)
    }

    GetImageUrls(jsonStream: Observable<EpicApiResponse>, date: Datetime): Array<string> {
        let imageUrlSet: Array<string> = []
        jsonStream.pipe(
            map(obj => {
                imageUrlSet.push(`${environment.api.nasaEpicImageArchive}/${date.year}/${date.month}/${date.day}/png/${obj.image}.png`);
            }
            )
        )
        return imageUrlSet
    }

    GetEpicBlobs(imageUrls: Array<string>): Array<Observable<Blob>> {
        let blobCollection: Array<Observable<Blob>> = [];
        for (let imageUrl in imageUrls) {
            let blob = this._http.get(imageUrl, { responseType: 'blob' });
            blobCollection.push(blob);
        }
        return blobCollection;
    }
}
