const RazorpayCheckout = {
  open: jest.fn(() => Promise.resolve({
    razorpay_order_id: 'test-order',
    razorpay_payment_id: 'test-payment',
    razorpay_signature: 'test-signature',
  })),
};

module.exports = RazorpayCheckout;
