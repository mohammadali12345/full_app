export type Paginated<T> = {
  items: T[];
  nextCursor?: string | null;
};

export type ApiError = {
  status: number;
  message: string;
  code?: string;
  details?: unknown;
};
