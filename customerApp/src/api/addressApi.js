import axios from './axios';

// ─── GET ALL ADDRESSES ────────────────────────────────────
export const getAddresses = async config => {
  const { data } = await axios.get('/customers/addresses', config);
  return data;
};

// ─── ADD NEW ADDRESS ──────────────────────────────────────
export const addAddress = async payload => {
  const { data } = await axios.post('/customers/addresses', payload);
  return data;
};

// ─── UPDATE ADDRESS ───────────────────────────────────────
export const updateAddress = async (addressId, payload) => {
  const { data } = await axios.patch(
    `/customers/addresses/${addressId}`,
    payload,
  );
  return data;
};

// ─── DELETE ADDRESS ───────────────────────────────────────
export const deleteAddress = async addressId => {
  const { data } = await axios.delete(`/customers/addresses/${addressId}`);
  return data;
};

// ─── SET DEFAULT ADDRESS ──────────────────────────────────
export const setDefaultAddress = async addressId => {
  const { data } = await axios.patch(
    `/customers/addresses/${addressId}/default`,
  );
  return data;
};
