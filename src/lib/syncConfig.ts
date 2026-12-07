/** MantleDB sync backend for shared household state (GH Pages has no server). */
export const SYNC_NAMESPACE = 'yaobertsonyums'
export const SYNC_BASE = `https://mantledb.sh/v2/${SYNC_NAMESPACE}`
/** Write/read key for the claimed namespace. Public in the client by design (static host). */
export const SYNC_KEY = '556869590f534b23d929e523134e18f4b816ceb3ce598949d101f1be386e75a1'

/**
 * Permanent shared kitchen for Annie & Drew — everyone on the live site syncs here.
 * No household codes; this id is the single notebook.
 */
export const YUMS_HOUSEHOLD_ID = 'yums-annie-drew-kitchen'
