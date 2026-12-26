/**
 * @atlas
 * @kind type
 * @partOf primitive:shared
 * @uses none
 */
export type Messages = { readonly [key: string]: string | Messages };
type Translation<T> = {
  readonly [K in keyof T]?: T[K] extends string ? string : Translation<T[K]>;
};
export type Resolved<T> = T extends string ? string : { readonly [K in keyof T]: Resolved<T[K]> };

export type Localization<T extends Messages = Messages> = {
  readonly id: string;
  readonly locales: { en: T } & Readonly<Record<string, Translation<T>>>;
};
