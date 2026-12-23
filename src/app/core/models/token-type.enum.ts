import { HttpContextToken } from '@angular/common/http';

export enum TokenType {
  NONE = 'None',
  NASA = 'Nasa',
}

export const TOKEN_TYPE = new HttpContextToken<TokenType>(() => TokenType.NONE);
