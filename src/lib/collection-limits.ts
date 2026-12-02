/** Shared browser/gateway limits for the legacy collections document.
 * Large collections retain the same IDs and schema. The total byte limit
 * still applies to all collections combined. */
export const MAX_COLLECTION_MEMBERS = 5000;
export const MAX_COLLECTIONS = 500;
export const MAX_PERSONAL_DOCUMENT_BYTES = 640 * 1024;
