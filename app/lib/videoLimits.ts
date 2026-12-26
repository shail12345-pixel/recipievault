// Limits for uploaded videos. The phone checks them first, and the server checks them again.
export const MAX_VIDEO_MB = 200;
export const MAX_VIDEO_MINUTES = 5;
export const MAX_VIDEO_BYTES = MAX_VIDEO_MB * 1024 * 1024;
