import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Crosshair,
  Loader2,
  MapPin,
  Navigation,
  Route,
  Eye,
  EyeOff,
  AlertCircle,
  WifiOff,
  SignalLow,
  ArrowUpDown,
} from 'lucide-react';
import {
  HAS_GOOGLE_MAPS_KEY,
  MAPS_ATTRIBUTION_IDS,
  dispatchGmpQuotaExceeded,
  isGmpQuotaError,
  shortenPlaceLabel,
  toLatLngLiteral,
  type LocationPoint,
} from '../utils/mapsQuota';

function normalizeKenyaRouteEndpoint(point: LocationPoint): string | google.maps.LatLngLiteral {
  if (
    typeof point.lat === 'number' &&
    typeof point.lng === 'number' &&
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lng)
  ) {
    return { lat: point.lat, lng: point.lng };
  }
  const clean = point.label.trim();
  if (!clean) return '';
  if (clean.toLowerCase().includes('central consolidated hub')) {
    return 'Nairobi, Kenya';
  }
  if (clean.toLowerCase().includes('kenya')) return clean;
  return `${clean}, Kenya`;
}

function serializeEndpoint(ep: string | google.maps.LatLngLiteral): string {
  if (typeof ep === 'string') return ep.trim();
  return `${ep.lat.toFixed(5)},${ep.lng.toFixed(5)}`;
}

// ---------- Hook: Places Autocomplete (New) with Session Token ----------
interface UseKenyaPlacesReturn {
  suggestions: google.maps.places.AutocompleteSuggestion[];
  isLoading: boolean;
  error: string | null;
  resetSession: () => void;
}

function useKenyaAutocomplete(
  inputValue: string,
  enabled: boolean
): UseKenyaPlacesReturn {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  const [suggestions, setSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmed = inputValue.trim();

  useEffect(() => {
    if (!enabled || !placesLib || trimmed.length < 2) {
      if (trimmed.length < 2) {
        lastFetchedKeyRef.current = null;
      }
      setSuggestions((prev) => (prev.length > 0 ? [] : prev));
      setIsLoading(false);
      setError(null);
      return;
    }

    const requestKey = `${trimmed.toLowerCase()}|KE`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      setIsLoading(true);
      setError(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
        includedRegionCodes: ['ke'],
        language: 'en',
        region: 'KE',
      })
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(Array.isArray(res?.suggestions) ? res.suggestions : []);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          if (isGmpQuotaError(err)) {
            dispatchGmpQuotaExceeded();
            setError('Search quota reached — you can still type your town manually.');
          } else {
            setError('Could not load town suggestions right now.');
          }
        });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed && lastFetchedKeyRef.current === requestKey) {
        lastFetchedKeyRef.current = null;
      }
    };
  }, [enabled, placesLib, trimmed]);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
    setSuggestions([]);
    setError(null);
    setIsLoading(false);
  }, []);

  return { suggestions, isLoading, error, resetSession };
}

// ---------- Inner Places-Enabled Input ----------
interface PlacesEnabledInputProps {
  id?: string;
  label?: string;
  placeholder: string;
  value: LocationPoint;
  onChange: (next: LocationPoint) => void;
  showGpsButton?: boolean;
  onGpsDetected?: (point: LocationPoint) => void;
  dotColor?: 'green' | 'dark';
  compact?: boolean;
  disabled?: boolean;
}

const PlacesEnabledInput: React.FC<PlacesEnabledInputProps> = ({
  id,
  label,
  placeholder,
  value,
  onChange,
  showGpsButton = true,
  onGpsDetected,
  dotColor = 'green',
  compact = false,
  disabled = false,
}) => {
  const placesLib = useMapsLibrary('places');
  const [text, setText] = useState(value.label);
  const [focused, setFocused] = useState(false);
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [selecting, setSelecting] = useState(false);
  const isEditingRef = useRef(false);

  useEffect(() => {
    if (!isEditingRef.current) {
      setText(value.label);
    }
  }, [value.label]);

  const { suggestions, isLoading, error, resetSession } = useKenyaAutocomplete(
    text,
    focused && !disabled && !selecting
  );

  const handleSelectSuggestion = async (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => {
    const pred = suggestion.placePrediction;
    if (!pred) return;
    setSelecting(true);
    setGpsError('');
    try {
      const place = pred.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location'],
      });
      const coords = toLatLngLiteral(place.location);
      const niceLabel =
        shortenPlaceLabel(place.displayName, place.formattedAddress) ||
        pred.mainText?.text ||
        pred.text.text;
      const next: LocationPoint = {
        label: niceLabel,
        formattedAddress: place.formattedAddress || pred.text.text,
        lat: coords?.lat,
        lng: coords?.lng,
        placeId: pred.placeId,
        source: 'places',
      };
      isEditingRef.current = false;
      setText(next.label);
      setFocused(false);
      resetSession();
      onChange(next);
    } catch (err) {
      if (isGmpQuotaError(err)) {
        dispatchGmpQuotaExceeded();
      }
      const fallbackLabel = pred.mainText?.text || pred.text.text;
      const fallback: LocationPoint = {
        label: fallbackLabel.slice(0, 60),
        formattedAddress: pred.text.text,
        placeId: pred.placeId,
        source: 'manual',
      };
      isEditingRef.current = false;
      setText(fallback.label);
      setFocused(false);
      resetSession();
      onChange(fallback);
    } finally {
      setSelecting(false);
    }
  };

  const handleDetectGps = () => {
    setGpsError('');
    if (!navigator.geolocation) {
      setGpsError('GPS is not supported on this browser. Type your town instead.');
      return;
    }
    setDetectingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let detectedLabel = `GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
        let formattedAddress = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
        let placeId: string | undefined;

        if (placesLib?.Place?.searchNearby) {
          try {
            const { places } = await placesLib.Place.searchNearby({
              fields: ['displayName', 'formattedAddress', 'location', 'id'],
              locationRestriction: {
                center: { lat, lng },
                radius: 10000,
              },
              maxResultCount: 1,
              rankPreference: 'DISTANCE',
              language: 'en',
              region: 'KE',
            });
            const nearest = places?.[0];
            if (nearest) {
              const resolved = shortenPlaceLabel(
                nearest.displayName,
                nearest.formattedAddress
              );
              if (resolved) detectedLabel = resolved;
              if (nearest.formattedAddress) {
                formattedAddress = nearest.formattedAddress;
              }
              if (nearest.id) placeId = nearest.id;
            }
          } catch (err) {
            if (isGmpQuotaError(err)) {
              dispatchGmpQuotaExceeded();
            }
          }
        }

        const next: LocationPoint = {
          label: detectedLabel,
          formattedAddress,
          lat,
          lng,
          placeId,
          source: 'gps',
        };
        isEditingRef.current = false;
        setText(next.label);
        setFocused(false);
        resetSession();
        onChange(next);
        onGpsDetected?.(next);
        setDetectingGps(false);
      },
      (geoErr) => {
        setDetectingGps(false);
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setGpsError('Location permission denied. Type any town or market below.');
        } else {
          setGpsError('Could not read GPS signal. Search your town or market manually.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  return (
    <div className="relative space-y-1">
      {label && (
        <label
          htmlFor={id}
          className="block text-[11px] font-semibold text-[#35473D]"
        >
          {label}
        </label>
      )}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <span
            aria-hidden="true"
            className={`w-2.5 h-2.5 rounded-full absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
              dotColor === 'green' ? 'bg-[#1B6B3A]' : 'bg-[#14281D]'
            }`}
          />
          <input
            id={id}
            type="text"
            autoComplete="off"
            disabled={disabled}
            value={text}
            placeholder={placeholder}
            onFocus={() => {
              setFocused(true);
              isEditingRef.current = true;
            }}
            onBlur={() => {
              // Allow dropdown button click to register first
              window.setTimeout(() => {
                setFocused(false);
                isEditingRef.current = false;
              }, 200);
            }}
            onChange={(e) => {
              const nextVal = e.target.value;
              isEditingRef.current = true;
              setText(nextVal);
              setGpsError('');
              onChange({
                label: nextVal,
                source: 'manual',
              });
            }}
            className={`w-full pl-8 pr-8 bg-white border border-[#DCE3DA] rounded-xl text-[#14281D] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A] ${
              compact ? 'min-h-[38px] text-xs py-1.5' : 'min-h-[44px] text-sm py-2'
            }`}
          />
          {(isLoading || selecting) && (
            <Loader2 className="w-3.5 h-3.5 text-[#1B6B3A] animate-spin absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          )}
        </div>

        {showGpsButton && (
          <button
            type="button"
            disabled={disabled || detectingGps}
            onClick={handleDetectGps}
            title="Auto-detect my GPS location"
            className={`shrink-0 rounded-xl border border-[#C7DEC9] bg-[#EDF5F0] text-[#14532D] font-semibold hover:bg-[#DCEBDD] disabled:opacity-60 inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
              compact ? 'min-h-[38px] px-2.5 text-[11px]' : 'min-h-[44px] px-3 text-xs'
            }`}
          >
            {detectingGps ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Crosshair className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">
              {detectingGps ? 'Locating...' : 'GPS'}
            </span>
          </button>
        )}
      </div>

      {focused && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 z-40 mt-1 max-h-56 overflow-y-auto bg-white border border-[#DCE3DA] rounded-xl shadow-lg divide-y divide-[#F0F4EE]"
        >
          {suggestions.map((suggestion) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            const main = pred.mainText?.text || pred.text.text;
            const secondary = pred.secondaryText?.text || '';
            return (
              <li key={pred.placeId || pred.text.text}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    void handleSelectSuggestion(suggestion);
                  }}
                  className="w-full text-left px-3 py-2.5 hover:bg-[#EDF5F0] transition-colors flex items-start gap-2"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#1B6B3A] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#14281D] truncate">
                      {main}
                    </p>
                    {secondary && (
                      <p className="text-[11px] text-[#526058] truncate">
                        {secondary}
                      </p>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {(error || gpsError) && (
        <p className="text-[11px] text-[#7A4100] inline-flex items-start gap-1">
          <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
          <span>{gpsError || error}</span>
        </p>
      )}
    </div>
  );
};

// ---------- Offline / Manual Fallback Input ----------
interface ManualFallbackInputProps {
  id?: string;
  label?: string;
  placeholder: string;
  value: LocationPoint;
  onChange: (next: LocationPoint) => void;
  showGpsButton?: boolean;
  onGpsDetected?: (point: LocationPoint) => void;
  dotColor?: 'green' | 'dark';
  compact?: boolean;
}

const ManualFallbackInput: React.FC<ManualFallbackInputProps> = ({
  id,
  label,
  placeholder,
  value,
  onChange,
  showGpsButton = true,
  onGpsDetected,
  dotColor = 'green',
  compact = false,
}) => {
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsError, setGpsError] = useState('');

  const handleDetectGps = () => {
    setGpsError('');
    if (!navigator.geolocation) {
      setGpsError('GPS not supported on this device.');
      return;
    }
    setDetectingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next: LocationPoint = {
          label: `GPS (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          source: 'gps',
        };
        onChange(next);
        onGpsDetected?.(next);
        setDetectingGps(false);
      },
      () => {
        setDetectingGps(false);
        setGpsError('Location unavailable. Type your town or market name.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="space-y-1">
      {label && (
        <label
          htmlFor={id}
          className="block text-[11px] font-semibold text-[#35473D]"
        >
          {label}
        </label>
      )}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <span
            aria-hidden="true"
            className={`w-2.5 h-2.5 rounded-full absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
              dotColor === 'green' ? 'bg-[#1B6B3A]' : 'bg-[#14281D]'
            }`}
          />
          <input
            id={id}
            type="text"
            value={value.label}
            placeholder={placeholder}
            onChange={(e) =>
              onChange({
                label: e.target.value,
                source: 'manual',
              })
            }
            className={`w-full pl-8 pr-3 bg-white border border-[#DCE3DA] rounded-xl text-[#14281D] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A] ${
              compact ? 'min-h-[38px] text-xs py-1.5' : 'min-h-[44px] text-sm py-2'
            }`}
          />
        </div>
        {showGpsButton && (
          <button
            type="button"
            disabled={detectingGps}
            onClick={handleDetectGps}
            title="Auto-detect GPS coordinates"
            className={`shrink-0 rounded-xl border border-[#C7DEC9] bg-[#EDF5F0] text-[#14532D] font-semibold hover:bg-[#DCEBDD] disabled:opacity-60 inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
              compact ? 'min-h-[38px] px-2.5 text-[11px]' : 'min-h-[44px] px-3 text-xs'
            }`}
          >
            {detectingGps ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Crosshair className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">GPS</span>
          </button>
        )}
      </div>
      {gpsError && <p className="text-[11px] text-[#7A4100]">{gpsError}</p>}
    </div>
  );
};

// ---------- Public Single-Location Input (Seller Desk & Header Bar) ----------
export interface LocationPointInputProps {
  id?: string;
  label?: string;
  placeholder: string;
  value: LocationPoint;
  onChange: (next: LocationPoint) => void;
  isOnline: boolean;
  quotaExceeded: boolean;
  showGpsButton?: boolean;
  onGpsDetected?: (point: LocationPoint) => void;
  dotColor?: 'green' | 'dark';
  compact?: boolean;
}

export const LocationPointInput: React.FC<LocationPointInputProps> = ({
  isOnline,
  quotaExceeded,
  ...rest
}) => {
  if (HAS_GOOGLE_MAPS_KEY && isOnline && !quotaExceeded) {
    return <PlacesEnabledInput {...rest} />;
  }
  return <ManualFallbackInput {...rest} />;
};

// ---------- Inner Route Layer (Routes API Compute + Polylines + Advanced Markers) ----------
export interface ComputedRouteInfo {
  distanceKm: number;
  etaMinutes: number;
  originLabel: string;
  destinationLabel: string;
}

interface RouteLayerProps {
  origin: LocationPoint;
  destination: LocationPoint;
  onRouteComputed: (info: ComputedRouteInfo) => void;
  onRouteStatusChange: (status: { loading: boolean; error: string | null }) => void;
}

type ComputeRoutesPromise = ReturnType<
  typeof google.maps.routes.Route.computeRoutes
>;

const RouteLayer: React.FC<RouteLayerProps> = ({
  origin,
  destination,
  onRouteComputed,
  onRouteStatusChange,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const markersRef = useRef<google.maps.marker.AdvancedMarkerElement[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ComputeRoutesPromise;
  } | null>(null);

  const originEndpoint = useMemo(
    () => normalizeKenyaRouteEndpoint(origin),
    [origin.label, origin.lat, origin.lng]
  );
  const destEndpoint = useMemo(
    () => normalizeKenyaRouteEndpoint(destination),
    [destination.label, destination.lat, destination.lng]
  );

  const originKey = serializeEndpoint(originEndpoint);
  const destKey = serializeEndpoint(destEndpoint);

  const originRef = useRef(originEndpoint);
  const destRef = useRef(destEndpoint);
  const originLabelRef = useRef(origin.label);
  const destLabelRef = useRef(destination.label);
  const onRouteComputedRef = useRef(onRouteComputed);
  const onStatusRef = useRef(onRouteStatusChange);

  useEffect(() => {
    originRef.current = originEndpoint;
    destRef.current = destEndpoint;
    originLabelRef.current = origin.label;
    destLabelRef.current = destination.label;
    onRouteComputedRef.current = onRouteComputed;
    onStatusRef.current = onRouteStatusChange;
  });

  useEffect(() => {
    const clearOverlays = () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      markersRef.current.forEach((m) => {
        m.map = null;
      });
      markersRef.current = [];
    };

    if (!originKey || !destKey || originKey.toLowerCase() === destKey.toLowerCase()) {
      clearOverlays();
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onStatusRef.current({ loading: false, error: null });
      return;
    }

    if (!map || !routesLib) return;

    const requestKey = `${originKey}->${destKey}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      markersRef.current.forEach((m) => {
        if (m.map !== map) m.map = map;
      });
      return;
    }

    let cancelled = false;
    const isManualEntry =
      origin.source === 'manual' || destination.source === 'manual';
    const debounceMs = isManualEntry ? 900 : 80;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      let activePromise: ComputeRoutesPromise;

      if (inFlightRef.current?.key === requestKey) {
        activePromise = inFlightRef.current.promise;
      } else {
        clearOverlays();
        activePromise = routesLib.Route.computeRoutes({
          origin: originRef.current,
          destination: destRef.current,
          travelMode: 'DRIVING',
          fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
        });
        inFlightRef.current = { key: requestKey, promise: activePromise };
      }

      onStatusRef.current({ loading: true, error: null });

      activePromise
        .then(async ({ routes }) => {
          if (cancelled) return;
          if (inFlightRef.current?.key === requestKey) {
            inFlightRef.current = null;
          }
          lastFetchedKeyRef.current = requestKey;

          const primaryRoute = routes?.[0];
          if (!primaryRoute) {
            onStatusRef.current({
              loading: false,
              error: 'No driving route found between those two points.',
            });
            return;
          }

          const newPolylines = primaryRoute.createPolylines();
          newPolylines.forEach((poly) => {
            poly.setOptions({
              strokeColor: '#1B6B3A',
              strokeWeight: 5,
              strokeOpacity: 0.92,
            });
            poly.setMap(map);
          });
          polylinesRef.current = newPolylines;

          try {
            const newMarkers = await primaryRoute.createWaypointAdvancedMarkers();
            if (cancelled) {
              newMarkers.forEach((m) => {
                m.map = null;
              });
              return;
            }
            newMarkers.forEach((m) => {
              m.map = map;
            });
            markersRef.current = newMarkers;
          } catch {
            // Non-fatal if waypoint marker creation isn't supported in this runtime
          }

          if (primaryRoute.viewport) {
            map.fitBounds(primaryRoute.viewport, 36);
          }

          const meters = primaryRoute.distanceMeters ?? 0;
          const millis = primaryRoute.durationMillis ?? 0;
          const distanceKm = Math.max(1, Number((meters / 1000).toFixed(1)));
          const etaMinutes = Math.max(5, Math.round(millis / 60000));

          onStatusRef.current({ loading: false, error: null });
          onRouteComputedRef.current({
            distanceKm,
            etaMinutes,
            originLabel: originLabelRef.current,
            destinationLabel: destLabelRef.current,
          });
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          if (inFlightRef.current?.key === requestKey) {
            inFlightRef.current = null;
          }
          lastFetchedKeyRef.current = requestKey;
          if (isGmpQuotaError(err)) {
            dispatchGmpQuotaExceeded();
            onStatusRef.current({
              loading: false,
              error: 'Route quota reached — adjust distance km manually below.',
            });
          } else {
            onStatusRef.current({
              loading: false,
              error: 'Unable to calculate live road route. Adjust distance manually below.',
            });
          }
        });
    }, debounceMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [map, routesLib, originKey, destKey, origin.source, destination.source]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      markersRef.current.forEach((m) => {
        m.map = null;
      });
      markersRef.current = [];
    };
  }, []);

  return null;
};

// ---------- Public Uber/Bolt-Style Pickup -> Destination Picker ----------
interface LocationRoutePickerProps {
  origin: LocationPoint;
  destination: LocationPoint;
  onOriginChange: (next: LocationPoint) => void;
  onDestinationChange: (next: LocationPoint) => void;
  onRouteComputed: (info: ComputedRouteInfo) => void;
  isOnline: boolean;
  lowBandwidth: boolean;
  quotaExceeded: boolean;
  quickDestinations?: string[];
}

export const LocationRoutePicker: React.FC<LocationRoutePickerProps> = ({
  origin,
  destination,
  onOriginChange,
  onDestinationChange,
  onRouteComputed,
  isOnline,
  lowBandwidth,
  quotaExceeded,
  quickDestinations = [],
}) => {
  const [showMap, setShowMap] = useState(true);
  const [routeStatus, setRouteStatus] = useState<{
    loading: boolean;
    error: string | null;
  }>({ loading: false, error: null });
  const [lastRouteSummary, setLastRouteSummary] =
    useState<ComputedRouteInfo | null>(null);

  const canUseLiveMaps = HAS_GOOGLE_MAPS_KEY && isOnline && !quotaExceeded;
  const hasEndpoints =
    origin.label.trim().length >= 2 && destination.label.trim().length >= 2;
  const shouldRenderMap = canUseLiveMaps && !lowBandwidth && showMap && hasEndpoints;

  const handleRouteComputed = useCallback(
    (info: ComputedRouteInfo) => {
      setLastRouteSummary(info);
      onRouteComputed(info);
    },
    [onRouteComputed]
  );

  return (
    <div className="bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Navigation className="w-3.5 h-3.5 text-[#1B6B3A] shrink-0" />
          <p className="text-xs font-semibold text-[#14281D] truncate">
            From &rarr; To Route (All Kenya Towns)
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              const prevOrigin = origin;
              onOriginChange(destination);
              onDestinationChange(prevOrigin);
            }}
            title="Swap From and To locations"
            className="text-[11px] font-semibold text-[#35473D] hover:text-[#1B6B3A] inline-flex items-center gap-1 whitespace-nowrap"
          >
            <ArrowUpDown className="w-3 h-3" />
            <span>Swap</span>
          </button>

          {canUseLiveMaps && !lowBandwidth && (
            <button
              type="button"
              onClick={() => setShowMap((v) => !v)}
              className="text-[11px] font-semibold text-[#1B6B3A] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
            >
              {showMap ? (
                <>
                  <EyeOff className="w-3 h-3" />
                  <span>Hide Map</span>
                </>
              ) : (
                <>
                  <Eye className="w-3 h-3" />
                  <span>Show Map</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Uber/Bolt-style connected From -> To inputs */}
      <div className="relative pl-4 space-y-2.5">
        <span
          aria-hidden="true"
          className="absolute left-[5px] top-6 bottom-5 w-0.5 bg-[#C7DEC9] rounded-full pointer-events-none"
        />
        <span
          aria-hidden="true"
          className="absolute left-[1px] top-[26px] w-2.5 h-2.5 rounded-full bg-[#1B6B3A] ring-2 ring-[#F8FAF7] pointer-events-none"
        />
        <span
          aria-hidden="true"
          className="absolute left-[1px] bottom-[15px] w-2.5 h-2.5 rounded-xs bg-[#14281D] ring-2 ring-[#F8FAF7] pointer-events-none"
        />

        <LocationPointInput
          id="route-origin-input"
          label="From (Pickup Market / Farm / Town)"
          placeholder="e.g., Makuyu Market, Keumbu Market, Kisumu"
          value={origin}
          onChange={onOriginChange}
          isOnline={isOnline}
          quotaExceeded={quotaExceeded}
          showGpsButton
          dotColor="green"
          compact
        />

        <LocationPointInput
          id="route-dest-input"
          label="To (Where to Deliver / Destination)"
          placeholder="e.g., Murang'a Town, Keroka, Westlands"
          value={destination}
          onChange={onDestinationChange}
          isOnline={isOnline}
          quotaExceeded={quotaExceeded}
          showGpsButton
          dotColor="dark"
          compact
        />
      </div>

      {/* Quick shortcut chips for popular corridors */}
      {quickDestinations.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {quickDestinations.map((place) => {
            const active =
              destination.label.trim().toLowerCase() === place.toLowerCase();
            return (
              <button
                key={place}
                type="button"
                onClick={() =>
                  onDestinationChange({
                    label: place,
                    source: 'manual',
                  })
                }
                className={`min-h-[30px] px-2 py-0.5 rounded-lg text-[10px] font-semibold border transition-colors ${
                  active
                    ? 'border-[#1B6B3A] bg-[#1B6B3A] text-white'
                    : 'border-[#DCE3DA] bg-white text-[#35473D] hover:bg-[#EDF5F0]'
                }`}
              >
                {place}
              </button>
            );
          })}
        </div>
      )}

      {/* Status Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        {routeStatus.loading ? (
          <span className="inline-flex items-center gap-1.5 text-[#1B6B3A] font-medium">
            <Loader2 className="w-3 h-3 animate-spin" />
            <span>Calculating road route...</span>
          </span>
        ) : routeStatus.error ? (
          <span className="inline-flex items-start gap-1 text-[#7A4100]">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{routeStatus.error}</span>
          </span>
        ) : lowBandwidth ? (
          <span className="inline-flex items-center gap-1.5 text-[#4B5B51]">
            <SignalLow className="w-3.5 h-3.5 text-[#1B6B3A]" />
            <span>Lite Mode active — map tiles hidden to save data.</span>
          </span>
        ) : !isOnline ? (
          <span className="inline-flex items-center gap-1.5 text-[#7A4100]">
            <WifiOff className="w-3.5 h-3.5" />
            <span>Offline — using local distance estimate.</span>
          </span>
        ) : lastRouteSummary && canUseLiveMaps ? (
          <span className="inline-flex items-center gap-1.5 text-[#14532D] font-semibold tabular-nums">
            <Route className="w-3.5 h-3.5 text-[#1B6B3A]" />
            <span>
              Live road route: {lastRouteSummary.distanceKm} km · ~
              {lastRouteSummary.etaMinutes} mins drive
            </span>
          </span>
        ) : (
          <span className="text-[#526058]">
            Pick any Kenyan town or market (even smaller trading centres) to calculate exact distance.
          </span>
        )}
      </div>

      {/* Live Map Preview (Explicit height prevents 0x0 collapse) */}
      {shouldRenderMap && (
        <div className="w-full h-[220px] rounded-xl overflow-hidden border border-[#DCE3DA] bg-[#EDF2EC]">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={{ lat: -0.7839, lng: 37.004 }}
            defaultZoom={9}
            gestureHandling="greedy"
            disableDefaultUI={true}
            zoomControl={true}
            internalUsageAttributionIds={MAPS_ATTRIBUTION_IDS}
          >
            <RouteLayer
              origin={origin}
              destination={destination}
              onRouteComputed={handleRouteComputed}
              onRouteStatusChange={setRouteStatus}
            />
          </GoogleMap>
        </div>
      )}
    </div>
  );
};
