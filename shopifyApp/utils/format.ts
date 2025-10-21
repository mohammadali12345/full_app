export const formatPoints = (pts: number) =>
  new Intl.NumberFormat().format(pts);

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleString();
