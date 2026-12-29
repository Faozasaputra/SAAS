export interface PageMeta {
  page: number;
  per_page: number;
  total: number;
  pages: number;
}

export interface PageQueryParams {
  page?: number;
  per_page?: number;
  sort?: string;
  q?: string;
}

export interface ApiEnvelope<T> {
  data: T;
}

export interface PaginatedEnvelope<T, M extends object = PageMeta> {
  data: T[];
  meta: PageMeta & M;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  fields: Record<string, string>;
}

export interface ApiErrorEnvelope {
  error: ApiErrorBody;
}

export interface MessageResult {
  message: string;
}
