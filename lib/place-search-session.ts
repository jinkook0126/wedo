import type { PlacePick } from '@/lib/photo-location';

let pending: ((place: PlacePick | null) => void) | null = null;

export function waitForPlacePick() {
  return new Promise<PlacePick | null>((resolve) => {
    pending?.(null);
    pending = resolve;
  });
}

export function finishPlacePick(place: PlacePick | null) {
  pending?.(place);
  pending = null;
}
