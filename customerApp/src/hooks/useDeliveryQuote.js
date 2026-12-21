import { useEffect, useState } from 'react';
import { quoteOrder } from '../api/customerApi';
import { buildOrderPayload } from '../payments/checkout';

const DEBOUNCE_MS = 300;

const quoteErrorMessage = error =>
  error?.response?.data?.message ||
  error?.message ||
  'Delivery distance is temporarily unavailable.';

export default function useDeliveryQuote({
  items,
  deliveryAddress,
  fallbackVendorId,
  fallbackVendorType,
  enabled = true,
}) {
  const [quote, setQuote] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    if (!enabled || !items?.length || !deliveryAddress) {
      setQuote(null);
      setLoading(false);
      setError('');
      return () => controller.abort();
    }

    setQuote(null);
    setLoading(true);
    setError('');
    const timeout = setTimeout(async () => {
      try {
        const payload = buildOrderPayload({
          items,
          fallbackVendorId,
          fallbackVendorType,
          deliveryAddress,
          paymentMethod: 'upi',
        });
        const response = await quoteOrder(payload, {
          signal: controller.signal,
        });
        if (!active) return;
        if (response?.success && response.data?.pricing) {
          setQuote(response.data);
        } else {
          setError(response?.message || 'The server did not return a quote.');
        }
      } catch (requestError) {
        if (!active || controller.signal.aborted) return;
        setError(quoteErrorMessage(requestError));
      } finally {
        if (active) setLoading(false);
      }
    }, DEBOUNCE_MS);

    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [
    deliveryAddress,
    enabled,
    fallbackVendorId,
    fallbackVendorType,
    items,
    retryCount,
  ]);

  return {
    quote,
    loading,
    error,
    retry: () => setRetryCount(current => current + 1),
  };
}
