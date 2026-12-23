import * as Location from 'expo-location';
import { Asset, requestPermissionsAsync as requestMediaPermissions } from 'expo-media-library';
import type { ImagePickerAsset } from 'expo-image-picker';
import { Platform } from 'react-native';

export type DraftPhoto = {
  uri: string;
  assetId?: string | null;
  latitude?: number;
  longitude?: number;
  place?: string;
};

export type PlacePick = {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
};

export function hasPhotoLocation(photo: DraftPhoto) {
  return Boolean(photo.place) || (photo.latitude != null && photo.longitude != null);
}

export function storyPlaceFromPhotos(photos: DraftPhoto[], fallback = '') {
  return photos.find((photo) => photo.place)?.place?.trim() || fallback;
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (Array.isArray(value) && value.length >= 3) {
    const [degrees, minutes, seconds] = value.map(Number);
    if ([degrees, minutes, seconds].every(Number.isFinite)) {
      return degrees + minutes / 60 + seconds / 3600;
    }
  }
  return null;
}

export function coordsFromExif(exif: Record<string, unknown> | null | undefined) {
  if (!exif) return null;
  const gps = ((exif['{GPS}'] ?? exif.GPS ?? exif) as Record<string, unknown>) ?? exif;
  let latitude = toNumber(gps.Latitude ?? gps.GPSLatitude ?? exif.GPSLatitude ?? exif.latitude);
  let longitude = toNumber(gps.Longitude ?? gps.GPSLongitude ?? exif.GPSLongitude ?? exif.longitude);
  if (latitude == null || longitude == null) return null;

  const latRef = String(gps.LatitudeRef ?? exif.GPSLatitudeRef ?? '');
  const lngRef = String(gps.LongitudeRef ?? exif.GPSLongitudeRef ?? '');
  if (latRef.toUpperCase() === 'S') latitude = -Math.abs(latitude);
  if (lngRef.toUpperCase() === 'W') longitude = -Math.abs(longitude);
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  if (latitude === 0 && longitude === 0) return null;
  return { latitude, longitude };
}

function placeFromAddress(address: Location.LocationGeocodedAddress | undefined) {
  if (!address) return '';
  const parts = [address.name, address.district, address.city].filter(
    (part, index, list): part is string => Boolean(part) && list.indexOf(part) === index,
  );
  return parts[0] || address.formattedAddress || '';
}

let locationPermissionRequest: Promise<Location.LocationPermissionResponse> | null = null;

function requestLocationPermission() {
  locationPermissionRequest ??= Location.requestForegroundPermissionsAsync().finally(() => {
    locationPermissionRequest = null;
  });
  return locationPermissionRequest;
}

let mediaPermissionRequest: ReturnType<typeof requestMediaPermissions> | null = null;

function requestPhotoLibraryPermission() {
  mediaPermissionRequest ??= requestMediaPermissions(false, ['photo']).finally(() => {
    mediaPermissionRequest = null;
  });
  return mediaPermissionRequest;
}

export async function reversePlaceName(latitude: number, longitude: number) {
  try {
    const permission = await requestLocationPermission();
    if (permission.status !== 'granted') return '';
    const [address] = await Location.reverseGeocodeAsync({ latitude, longitude });
    return placeFromAddress(address);
  } catch {
    return '';
  }
}

function mediaLibraryAssetId(assetId: string) {
  if (Platform.OS === 'ios') {
    return assetId.startsWith('ph://') ? assetId : `ph://${assetId}`;
  }
  if (Platform.OS === 'android') {
    if (assetId.startsWith('content://')) return assetId;
    return `content://media/external/images/media/${assetId}`;
  }
  return assetId;
}

async function coordsFromAsset(assetId: string | null | undefined) {
  if (!assetId) return null;
  try {
    const permission = await requestPhotoLibraryPermission();
    if (permission.status !== 'granted') return null;
    const location = await new Asset(mediaLibraryAssetId(assetId)).getLocation();
    if (!location) return null;
    return { latitude: location.latitude, longitude: location.longitude };
  } catch {
    return null;
  }
}

export async function resolvePickedPhoto(asset: ImagePickerAsset): Promise<DraftPhoto> {
  const photo: DraftPhoto = { uri: asset.uri, assetId: asset.assetId };
  const coords = coordsFromExif(asset.exif ?? undefined) ?? (await coordsFromAsset(asset.assetId));
  if (!coords) return photo;
  const place = (await reversePlaceName(coords.latitude, coords.longitude)) || '위치 확인됨';
  return { ...photo, ...coords, place };
}

export async function currentPlace(): Promise<PlacePick | null> {
  const permission = await requestLocationPermission();
  if (permission.status !== 'granted') return null;
  const current = await Location.getCurrentPositionAsync({});
  const { latitude, longitude } = current.coords;
  const name = (await reversePlaceName(latitude, longitude)) || '현재 위치';
  return { name, address: name, latitude, longitude };
}

type NominatimResult = {
  place_id: number;
  display_name: string;
  name?: string;
  lat: string;
  lon: string;
};

export async function searchPlaces(query: string): Promise<PlacePick[]> {
  const q = query.trim();
  if (!q) return [];
  const url =
    'https://nominatim.openstreetmap.org/search?' +
    new URLSearchParams({
      q,
      format: 'jsonv2',
      addressdetails: '1',
      limit: '10',
      'accept-language': 'ko',
      countrycodes: 'kr',
    }).toString();
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'wedo-app/1.0',
    },
  });
  if (!response.ok) throw new Error('장소 검색에 실패했어요');
  const results = (await response.json()) as NominatimResult[];
  return results.map((item) => ({
    name: item.name?.trim() || item.display_name.split(',')[0]?.trim() || q,
    address: item.display_name,
    latitude: Number(item.lat),
    longitude: Number(item.lon),
  }));
}
