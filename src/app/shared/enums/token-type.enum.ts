import { HttpContextToken } from "@angular/common/http";

export enum TokenType {
    NASA = 'Nasa'
}


export const TOKEN_TYPE = new HttpContextToken<TokenType>(() => TokenType.NASA)