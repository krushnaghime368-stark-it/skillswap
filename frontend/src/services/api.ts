export function apiUrl(path: string): string {
  const baseUrl = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, '') ?? '';
  return `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
}
