import type { PlacePick } from '@/lib/photo-location';

const SEARCH_URL = 'https://places.googleapis.com/v1/places:searchText';
const SEARCH_FIELDS = 'places.id,places.displayName,places.formattedAddress,places.location,nextPageToken';
const PAGE_SIZE = 20;

export type PlaceResult = PlacePick & {
  placeId: string;
};

export type PlaceSearchPage = {
  places: PlaceResult[];
  nextPageToken: string | null;
};

type LocalizedText = { text?: string };

type TextSearchPlace = {
  id?: string;
  displayName?: LocalizedText;
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
};

type TextSearchResponse = {
  places?: TextSearchPlace[];
  nextPageToken?: string;
  error?: { message?: string };
};

function placesKey() {
  const key = process.env.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY;
  if (!key) throw new Error('Google Places API 키가 없어요');
  return key;
}

async function placesError(response: Response) {
  const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
  return new Error(body?.error?.message || '장소 검색에 실패했어요');
}

export async function searchPlaces(query: string, pageToken?: string): Promise<PlaceSearchPage> {
  const textQuery = query.trim();
  if (!textQuery) return { places: [], nextPageToken: null };

  const response = await fetch(SEARCH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': placesKey(),
      'X-Goog-FieldMask': SEARCH_FIELDS,
    },
    body: JSON.stringify({
      textQuery,
      languageCode: 'ko',
      regionCode: 'kr',
      pageSize: PAGE_SIZE,
      ...(pageToken ? { pageToken } : {}),
    }),
  });
  if (!response.ok) throw await placesError(response);

  const data = (await response.json()) as TextSearchResponse;
  const places = (data.places ?? [])
    .filter(
      (place): place is TextSearchPlace & { id: string; location: { latitude: number; longitude: number } } =>
        Boolean(place.id) && place.location?.latitude != null && place.location?.longitude != null,
    )
    .map((place) => {
      const name = place.displayName?.text?.trim() || textQuery;
      return {
        placeId: place.id,
        name,
        address: place.formattedAddress?.trim() || name,
        latitude: place.location.latitude,
        longitude: place.location.longitude,
      };
    });
  return { places, nextPageToken: data.nextPageToken?.trim() || null };
}
