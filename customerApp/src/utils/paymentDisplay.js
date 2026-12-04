export const getPaymentMethodLabel = method => {
  const normalizedMethod = String(method || '').toLowerCase();
  if (normalizedMethod === 'cash') return 'COD';
  if (normalizedMethod === 'upi') return 'UPI';
  if (normalizedMethod === 'razorpay') return 'Online / UPI';
  return method ? String(method) : 'Unknown';
};
