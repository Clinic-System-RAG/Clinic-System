/** Fixed replies used when the assistant must not answer. No AI is involved. */
export function getHoldBackMessage(options: {
  isEmergency: boolean;
  couldNotCheck: boolean;
}): string {
  const emergency =
    "This could be an emergency. Please call 112 or go to the nearest hospital now.\n\n";
  const reason = options.couldNotCheck
    ? "I couldn't check our medical documents right now, so I can't answer this safely. Please try again in a little while, or ask your doctor."
    : "I couldn't find enough information in our medical documents to answer this safely. Please ask your doctor.";
  return (options.isEmergency ? emergency : "") + reason;
}
