import {
  formatDistance,
  formatDistanceDetails,
  formatDistanceKm,
  calculateDistanceMeters,
  getFormattedDistance,
} from '../src/utils/distanceUtils';

describe('Distance Formatting & Accuracy Suite (Phase 4 & Phase 10)', () => {
  describe('formatDistance (direct meters)', () => {
    test('formats distances under 1,000 meters in integer meters', () => {
      expect(formatDistance(100)).toBe('100 m');
      expect(formatDistance(350)).toBe('350 m');
      expect(formatDistance(500)).toBe('500 m');
      expect(formatDistance(800)).toBe('800 m');
      expect(formatDistance(950)).toBe('950 m');
      expect(formatDistance(999.4)).toBe('999 m');
    });

    test('formats route distances with two decimal places and no trailing zeros', () => {
      expect(formatDistance(1000)).toBe('1 km');
      expect(formatDistance(1200)).toBe('1.2 km');
      expect(formatDistance(1250)).toBe('1.25 km');
      expect(formatDistance(2750)).toBe('2.75 km');
      expect(formatDistance(10000)).toBe('10 km');
    });

    test('formats detailed road distance in both km and meters', () => {
      expect(formatDistanceDetails(350)).toBe('0.35 km (350 m)');
      expect(formatDistanceDetails(850)).toBe('0.85 km (850 m)');
      expect(formatDistanceDetails(1000)).toBe('1 km (1,000 m)');
      expect(formatDistanceDetails(2750)).toBe('2.75 km (2,750 m)');
      expect(formatDistanceDetails(2750.8)).toBe('2.75 km (2,751 m)');
      expect(formatDistanceDetails(null)).toBeNull();
    });

    test('NEVER outputs "0.0 km" for small distances below 1km', () => {
      expect(formatDistance(10)).toBe('10 m');
      expect(formatDistance(50)).toBe('50 m');
      expect(formatDistance(1)).toBe('1 m');
      expect(formatDistance(0)).toBe('0 m');
      expect(formatDistance(500)).not.toBe('0.0 km');
      expect(formatDistance(350)).not.toBe('0.0 km');
    });

    test('returns null safely for invalid, negative, NaN or missing distances', () => {
      expect(formatDistance(null)).toBeNull();
      expect(formatDistance(undefined)).toBeNull();
      expect(formatDistance(NaN)).toBeNull();
      expect(formatDistance(-100)).toBeNull();
      expect(formatDistance('350')).toBeNull();
    });
  });

  describe('formatDistanceKm (backend km input from $geoNear)', () => {
    test('correctly converts backend km to meters and formats', () => {
      // 0.35 km = 350 m
      expect(formatDistanceKm(0.35)).toBe('350 m');
      // 0.5 km = 500 m
      expect(formatDistanceKm(0.5)).toBe('500 m');
      // 0.8 km = 800 m
      expect(formatDistanceKm(0.8)).toBe('800 m');
      // 0.95 km = 950 m
      expect(formatDistanceKm(0.95)).toBe('950 m');
      // 1.0 km = 1 km
      expect(formatDistanceKm(1.0)).toBe('1 km');
      // 1.25 km = 1.3 km
      expect(formatDistanceKm(1.25)).toBe('1.3 km');
      // 2.5 km = 2.5 km
      expect(formatDistanceKm(2.5)).toBe('2.5 km');
      // 10 km = 10 km
      expect(formatDistanceKm(10)).toBe('10 km');
    });

    test('returns null for missing or invalid values', () => {
      expect(formatDistanceKm(null)).toBeNull();
      expect(formatDistanceKm(undefined)).toBeNull();
      expect(formatDistanceKm(-1)).toBeNull();
    });
  });

  describe('calculateDistanceMeters (Haversine formula)', () => {
    test('calculates accurate distance between coordinates', () => {
      // Same point = 0 m
      expect(calculateDistanceMeters(28.6139, 77.209, 28.6139, 77.209)).toBe(0);

      // Two points approx 350m apart (e.g. in New Delhi)
      // 0.00315 deg latitude is ~350 meters
      const meters = calculateDistanceMeters(
        28.6139,
        77.209,
        28.61705,
        77.209,
      );
      expect(Math.round(meters)).toBe(350);
      expect(formatDistance(meters)).toBe('350 m');
    });

    test('returns null for invalid coordinates', () => {
      expect(calculateDistanceMeters(100, 77, 28, 77)).toBeNull();
      expect(calculateDistanceMeters(28, 200, 28, 77)).toBeNull();
      expect(calculateDistanceMeters(null, 77, 28, 77)).toBeNull();
    });
  });

  describe('getFormattedDistance (verified road-route integration)', () => {
    test('extracts and formats only an explicit road distance', () => {
      const vendor = {
        name: 'Royal Biryani Kitchen',
        roadDistanceMeters: 350,
      };
      expect(getFormattedDistance(vendor)).toBe('350 m');
    });

    test('reads route distance from a saved order snapshot', () => {
      const tiffinHouse = {
        businessName: 'Maa Ki Rasoi Tiffin',
        pricing: { delivery: { distanceMeters: 2750 } },
      };
      expect(getFormattedDistance(tiffinHouse)).toBe('2.75 km');
    });

    test('does not present straight-line coordinates as a road distance', () => {
      const userCoords = { lat: 28.6139, lng: 77.209 };
      const vendor = {
        name: 'Corner Cafe',
        address: {
          location: {
            type: 'Point',
            coordinates: [77.209, 28.61705], // ~350m north
          },
        },
      };
      expect(getFormattedDistance(vendor, userCoords)).toBeNull();
      expect(getFormattedDistance({ distance: 0.35 })).toBeNull();
    });

    test('handles missing coordinates safely without fake distance', () => {
      const vendorWithoutLocation = {
        name: 'Mystery Kitchen',
      };
      expect(getFormattedDistance(vendorWithoutLocation)).toBeNull();
    });
  });
});
