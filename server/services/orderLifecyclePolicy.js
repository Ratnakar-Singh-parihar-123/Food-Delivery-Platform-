export const mayCustomerCancelOrder = (status) => status === "placed";

export const mayVendorAcceptOrder = (status, deadline, now = new Date()) =>
  status === "placed" && (!deadline || new Date(deadline) > now);

export const mayVendorRejectOrder = (status) => status === "placed";
