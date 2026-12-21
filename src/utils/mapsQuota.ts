export interface LocationPoint {
  label: string;
  formattedAddress?: string;
  lat?: number;
  lng?: number;
  placeId?: string;
  source: 'gps' | 'places' | 'manual';
}

export const GOOGLE_MAPS_API_KEY: string =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';

export const HAS_GOOGLE_MAPS_KEY = GOOGLE_MAPS_API_KEY.length > 0;

export const MAPS_ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

export const USER_LOCATION_STORAGE_KEY = 'harvestline_user_location_v1';
export const PICKUP_LOCATION_STORAGE_KEY = 'harvestline_pickup_location_v1';

export function dispatchGmpQuotaExceeded(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

export function isGmpQuotaError(err: unknown): boolean {
  if (!err) return false;
  if (typeof err === 'object') {
    const record = err as Record<string, unknown>;
    if (record.status === 429 || record.code === 429) return true;
    if (
      record.status === 'RESOURCE_EXHAUSTED' ||
      record.status === 'OVER_QUERY_LIMIT' ||
      record.code === 'RESOURCE_EXHAUSTED' ||
      record.code === 'OVER_QUERY_LIMIT'
    ) {
      return true;
    }
  }
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('429')
  );
}

export function loadSavedUserLocation(): LocationPoint | null {
  try {
    const raw = localStorage.getItem(USER_LOCATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocationPoint>;
    if (typeof parsed?.label === 'string' && parsed.label.trim().length >= 2) {
      return {
        label: parsed.label.trim().slice(0, 80),
        formattedAddress:
          typeof parsed.formattedAddress === 'string'
            ? parsed.formattedAddress.slice(0, 160)
            : undefined,
        lat: typeof parsed.lat === 'number' ? parsed.lat : undefined,
        lng: typeof parsed.lng === 'number' ? parsed.lng : undefined,
        placeId: typeof parsed.placeId === 'string' ? parsed.placeId : undefined,
        source:
          parsed.source === 'gps' || parsed.source === 'places'
            ? parsed.source
            : 'manual',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveUserLocation(point: LocationPoint | null): void {
  try {
    if (!point) {
      localStorage.removeItem(USER_LOCATION_STORAGE_KEY);
    } else {
      localStorage.setItem(USER_LOCATION_STORAGE_KEY, JSON.stringify(point));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSavedPickupLocation(): LocationPoint | null {
  try {
    const raw = localStorage.getItem(PICKUP_LOCATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocationPoint>;
    if (typeof parsed?.label === 'string' && parsed.label.trim().length >= 2) {
      return {
        label: parsed.label.trim().slice(0, 80),
        formattedAddress:
          typeof parsed.formattedAddress === 'string'
            ? parsed.formattedAddress.slice(0, 160)
            : undefined,
        lat: typeof parsed.lat === 'number' ? parsed.lat : undefined,
        lng: typeof parsed.lng === 'number' ? parsed.lng : undefined,
        placeId: typeof parsed.placeId === 'string' ? parsed.placeId : undefined,
        source:
          parsed.source === 'gps' || parsed.source === 'places'
            ? parsed.source
            : 'manual',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function savePickupLocation(point: LocationPoint | null): void {
  try {
    if (!point) {
      localStorage.removeItem(PICKUP_LOCATION_STORAGE_KEY);
    } else {
      localStorage.setItem(PICKUP_LOCATION_STORAGE_KEY, JSON.stringify(point));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function shortenPlaceLabel(
  displayName?: string | null,
  formattedAddress?: string | null
): string {
  const name = (displayName || '').trim();
  const addr = (formattedAddress || '').trim();
  if (name) {
    return name.slice(0, 60);
  }
  if (addr) {
    const parts = addr
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && s.toLowerCase() !== 'kenya');
    return (parts.slice(0, 2).join(', ') || addr).slice(0, 60);
  }
  return '';
}

export function toLatLngLiteral(
  loc: google.maps.LatLng | google.maps.LatLngLiteral | null | undefined
): { lat: number; lng: number } | null {
  if (!loc) return null;
  const lat = typeof loc.lat === 'function' ? loc.lat() : loc.lat;
  const lng = typeof loc.lng === 'function' ? loc.lng() : loc.lng;
  if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
    return { lat, lng };
  }
  return null;
}
