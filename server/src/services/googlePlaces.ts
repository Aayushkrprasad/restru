import { env } from '../config/env';

export interface PlaceSearchResult {
  placeId: string;
  name: string;
  address: string;
  rating?: number;
  userRatingsTotal?: number;
  types?: string[];
  photoName?: string;
}

export interface PlaceDetailsResult {
  placeId: string;
  name: string;
  address: string;
  phone: string;
  website: string;
  location?: { lat: number; lng: number };
  openingHours: string[];
  rating?: number;
  userRatingsTotal?: number;
  photos: string[];
}

export function isGooglePlacesConfigured(): boolean {
  return Boolean(env.googlePlacesApiKey && env.googlePlacesApiKey.trim().length > 10);
}

/**
 * Search restaurants using Google Places API (New v1 Text Search).
 * Key stays strictly on the server and is never exposed to clients.
 */
export async function searchRestaurantsGooglePlaces(
  query: string,
): Promise<PlaceSearchResult[]> {
  if (!isGooglePlacesConfigured()) {
    throw new Error('GOOGLE_PLACES_NOT_CONFIGURED');
  }

  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': env.googlePlacesApiKey,
      'X-Goog-FieldMask':
        'places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.types,places.photos',
    },
    body: JSON.stringify({
      textQuery: query,
      includedType: 'restaurant',
      maxResultCount: 8,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Places search failed (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as {
    places?: Array<{
      id: string;
      displayName?: { text?: string };
      formattedAddress?: string;
      rating?: number;
      userRatingCount?: number;
      types?: string[];
      photos?: Array<{ name?: string }>;
    }>;
  };

  return (data.places || []).map((p) => ({
    placeId: p.id,
    name: p.displayName?.text || 'Unnamed Restaurant',
    address: p.formattedAddress || '',
    rating: p.rating,
    userRatingsTotal: p.userRatingCount,
    types: p.types || [],
    photoName: p.photos?.[0]?.name,
  }));
}

/**
 * Fetch detailed restaurant metadata from Google Places API (New v1).
 * Photos are returned as proxy URLs (/api/admin/places/photo?name=...) so the API key stays secret.
 */
export async function getRestaurantDetailsGooglePlaces(
  placeId: string,
): Promise<PlaceDetailsResult> {
  if (!isGooglePlacesConfigured()) {
    throw new Error('GOOGLE_PLACES_NOT_CONFIGURED');
  }

  const fieldMask = [
    'id',
    'displayName',
    'formattedAddress',
    'internationalPhoneNumber',
    'nationalPhoneNumber',
    'websiteUri',
    'location',
    'regularOpeningHours.weekdayDescriptions',
    'rating',
    'userRatingCount',
    'photos.name',
  ].join(',');

  const res = await fetch(
    `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`,
    {
      headers: {
        'X-Goog-Api-Key': env.googlePlacesApiKey,
        'X-Goog-FieldMask': fieldMask,
      },
    },
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Places details failed (${res.status}): ${errText}`);
  }

  const p = (await res.json()) as {
    id: string;
    displayName?: { text?: string };
    formattedAddress?: string;
    internationalPhoneNumber?: string;
    nationalPhoneNumber?: string;
    websiteUri?: string;
    location?: { latitude?: number; longitude?: number };
    regularOpeningHours?: { weekdayDescriptions?: string[] };
    rating?: number;
    userRatingCount?: number;
    photos?: Array<{ name?: string }>;
  };

  const photoUrls = (p.photos || [])
    .slice(0, 6)
    .map((ph) => ph.name)
    .filter((n): n is string => Boolean(n))
    .map((name) => `/api/admin/places/photo?name=${encodeURIComponent(name)}`);

  return {
    placeId: p.id,
    name: p.displayName?.text || '',
    address: p.formattedAddress || '',
    phone: p.internationalPhoneNumber || p.nationalPhoneNumber || '',
    website: p.websiteUri || '',
    location:
      typeof p.location?.latitude === 'number' && typeof p.location?.longitude === 'number'
        ? { lat: p.location.latitude, lng: p.location.longitude }
        : undefined,
    openingHours: p.regularOpeningHours?.weekdayDescriptions || [],
    rating: p.rating,
    userRatingsTotal: p.userRatingCount,
    photos: photoUrls,
  };
}

export async function fetchGooglePlacePhoto(
  photoName: string,
  maxWidthPx = 800,
): Promise<{ contentType: string; buffer: Buffer }> {
  if (!isGooglePlacesConfigured()) {
    throw new Error('GOOGLE_PLACES_NOT_CONFIGURED');
  }
  const res = await fetch(
    `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=${maxWidthPx}&key=${encodeURIComponent(env.googlePlacesApiKey)}`,
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch photo (${res.status})`);
  }
  const contentType = res.headers.get('content-type') || 'image/jpeg';
  const buffer = Buffer.from(await res.arrayBuffer());
  return { contentType, buffer };
}
