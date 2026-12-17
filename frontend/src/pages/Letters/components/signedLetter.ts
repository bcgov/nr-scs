/**
 * A letter request with its signatory, for the letters whose API requires one (scaler authorization,
 * scale site authorization, mark site designation). LetterOptionsPage refuses to send those without a
 * signature block (signatureBlockRequired), so this only states what its validation already ensured; if a
 * request ever got here unsigned, it fails with a message in the page's banner rather than a 400.
 */
export const signedLetter = <T extends { scaleSignatoryBlockId?: number }>(
  payload: T,
): T & { scaleSignatoryBlockId: number } => {
  const { scaleSignatoryBlockId } = payload;
  if (scaleSignatoryBlockId == null) {
    throw new Error('Select a letter signature before sending this letter.');
  }
  return { ...payload, scaleSignatoryBlockId };
};
