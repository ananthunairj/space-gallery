import { Injectable } from "@angular/core";
import { HttpEvent, HttpHandlerFn, HttpInterceptorFn, HttpRequest } from "@angular/common/http";
import { Observable } from "rxjs";
import { TOKEN_TYPE, TokenType } from "../../shared/enums/token-type.enum";
import { environment } from "../../environments/environment";

export const AuthInterceptor: HttpInterceptorFn = (
    req: HttpRequest<unknown>, next: HttpHandlerFn
): Observable<HttpEvent<unknown>> => {

    const tokentype = req.context.get(TOKEN_TYPE);
    var modifiedRequest: HttpRequest<unknown>;

    //you can add more context in here on the future..
    switch (tokentype) {
        case TokenType.NASA:
            modifiedRequest = req.clone({
                setHeaders: {
                    Authorization: `Bearer ${environment.tokens.nasaApiToken}`
                }
            });
    }
    return next(modifiedRequest);
}
