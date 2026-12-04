import axios from 'axios';
import Config from 'react-native-config';

const getGoogleAddress = async (latitude, longitude, apiKey) => {
  const response = await axios.get(
    'https://maps.googleapis.com/maps/api/geocode/json',
    {
      params: {
        latlng: `${latitude},${longitude}`,
        key: apiKey,
      },
      timeout: 10000,
    },
  );
  const result = response.data?.results?.[0];
  if (response.data?.status !== 'OK' || !result) return null;

  const components = result.address_components || [];
  const findComponent = type =>
    components.find(component => component.types?.includes(type))?.long_name ||
    '';
  const city = findComponent('locality');
  const state = findComponent('administrative_area_level_1');
  const pincode = findComponent('postal_code');
  let area = findComponent('sublocality_level_1');
  const colony = findComponent('sublocality_level_2');
  const street = findComponent('route');
  const house = findComponent('street_number');
  let landmark = findComponent('point_of_interest');

  if (!area && !colony) area = street;
  if (!landmark) landmark = street || area;

  let fullArea = area;
  if (colony && area && colony !== area) fullArea = `${colony}, ${area}`;
  else if (colony && !area) fullArea = colony;

  const display =
    [house, street, colony, area, city, state, pincode]
      .filter(Boolean)
      .join(', ') ||
    result.formatted_address ||
    '';

  return {
    city,
    state,
    pincode,
    area: fullArea,
    colony,
    street,
    landmark,
    house,
    display,
  };
};

const getOpenStreetMapAddress = async (latitude, longitude) => {
  const response = await axios.get(
    'https://nominatim.openstreetmap.org/reverse',
    {
      params: {
        format: 'json',
        lat: latitude,
        lon: longitude,
        zoom: 18,
        addressdetails: 1,
      },
      headers: {
        'User-Agent':
          'FoodMitra/1.0 (https://food-delivery-platform-ypx6.onrender.com)',
      },
      timeout: 10000,
    },
  );
  const address = response.data?.address;
  if (!address) return null;

  const city = address.city || address.town || address.village || '';
  const state = address.state || '';
  const pincode = address.postcode || '';
  let area =
    address.suburb || address.neighbourhood || address.hamlet || '';
  const colony = address.suburb || address.neighbourhood || '';
  const street = address.road || '';
  const landmark = address.public_building || address.tourism || '';
  const house = address.house_number || '';

  if (!area && !colony) area = street;
  let fullArea = area;
  if (colony && area && colony !== area) fullArea = `${colony}, ${area}`;
  else if (colony && !area) fullArea = colony;

  const display = [colony, area, city, state, pincode]
    .filter(Boolean)
    .join(', ');

  return {
    city,
    state,
    pincode,
    area: fullArea,
    colony,
    street,
    landmark: landmark || street || fullArea,
    house,
    display: [house, street, colony, area, city, state, pincode]
      .filter(Boolean)
      .join(', ') || display,
  };
};

export async function fetchAddressFromCoords(latitude, longitude) {
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw new Error('Valid latitude and longitude are required.');
  }

  const googleMapsApiKey = Config.GOOGLE_MAPS_API_KEY?.trim();
  if (googleMapsApiKey) {
    try {
      const address = await getGoogleAddress(
        latitude,
        longitude,
        googleMapsApiKey,
      );
      if (address) return address;
    } catch {
      console.warn('Google reverse geocoding failed; trying OpenStreetMap.');
    }
  }

  try {
    return await getOpenStreetMapAddress(latitude, longitude);
  } catch {
    console.warn('Reverse geocoding is unavailable.');
    return null;
  }
}
