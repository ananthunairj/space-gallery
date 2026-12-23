import { HttpEvent, HttpHandlerFn, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { Observable } from 'rxjs';
import { TOKEN_TYPE, TokenType } from '../models/token-type.enum';
import { environment } from '../../environments/environment';

export const AuthInterceptor: HttpInterceptorFn = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn
): Observable<HttpEvent<unknown>> => {
  const tokenType = req.context.get(TOKEN_TYPE);
  let modifiedRequest = req;

  if (tokenType === TokenType.NASA && environment.tokens?.nasaApiToken) {
    modifiedRequest = req.clone({
      setHeaders: {
        Authorization: `Bearer ${environment.tokens.nasaApiToken}`,
      },
    });
  }

  return next(modifiedRequest);
};
