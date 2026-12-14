// Enable the official domain only after Swiggy approves the callback.
// The localhost developer flow has a separate registration.
export const awaitingApproval = process.env.NEXT_PUBLIC_HOSTED_DEMO === '1'
  && process.env.NEXT_PUBLIC_SWIGGY_MCP_APPROVED !== '1'
