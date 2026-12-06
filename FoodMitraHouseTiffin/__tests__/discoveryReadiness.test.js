import { getDiscoveryReadinessPresentation } from '../src/utils/discoveryReadiness';

describe('getDiscoveryReadinessPresentation', () => {
  it('explains blockers and includes an admin location correction reason', () => {
    const result = getDiscoveryReadinessPresentation(
      {
        blockers: ['location_not_verified', 'no_available_meals'],
        locationStatus: 'needs_correction',
        locationCorrectionReason: 'The map pin is outside the service area.',
      },
      true,
    );

    expect(result.ready).toBe(false);
    expect(result.messages).toEqual([
      'Location correction requested: The map pin is outside the service area.',
      'Mark at least one priced meal as available in Menu.',
    ]);
  });

  it('treats online status as a separate discovery requirement', () => {
    const readiness = {
      blockers: ['offline'],
      locationStatus: 'verified',
    };

    expect(
      getDiscoveryReadinessPresentation(readiness, false).messages,
    ).toEqual([
      'The house is offline. Switch to Online after setup is complete.',
    ]);
    expect(
      getDiscoveryReadinessPresentation(readiness, true).ready,
    ).toBe(true);
  });

  it('does not claim visibility when readiness data is unavailable', () => {
    expect(getDiscoveryReadinessPresentation(null, true)).toEqual({
      ready: false,
      messages: [
        'Visibility status is unavailable. Pull to refresh and try again.',
      ],
    });
  });
});
