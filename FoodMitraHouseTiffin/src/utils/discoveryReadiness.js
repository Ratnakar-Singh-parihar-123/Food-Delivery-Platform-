const blockerMessages = {
  approval_required: 'FoodMitra approval is required before customer discovery.',
  house_inactive: 'This Tiffin House is inactive. Contact FoodMitra support.',
  location_missing: 'Add and submit a valid kitchen pin in Kitchen Profile.',
  location_not_verified:
    'The kitchen location is awaiting FoodMitra verification.',
  no_available_meals:
    'Mark at least one priced meal as available in Menu.',
  offline: 'The house is offline. Switch to Online after setup is complete.',
};

export const getDiscoveryReadinessPresentation = (readiness, isOnline) => {
  if (!Array.isArray(readiness?.blockers)) {
    return {
      ready: false,
      messages: ['Visibility status is unavailable. Pull to refresh and try again.'],
    };
  }

  const blockers = new Set(readiness.blockers);
  blockers.delete('offline');
  if (!isOnline) blockers.add('offline');

  const messages = [...blockers].map(blocker => {
    if (
      blocker === 'location_not_verified' &&
      readiness.locationStatus === 'needs_correction'
    ) {
      return readiness.locationCorrectionReason
        ? `Location correction requested: ${readiness.locationCorrectionReason}`
        : 'FoodMitra requested a kitchen location correction. Contact support.';
    }
    return (
      blockerMessages[blocker] ||
      'Refresh visibility status or contact FoodMitra support.'
    );
  });

  return {
    ready: messages.length === 0,
    messages: messages.length
      ? messages
      : [
          'Your house is eligible for nearby discovery when customer location is serviceable.',
        ],
  };
};
