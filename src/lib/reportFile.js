export const MAX_REPORT_SIZE = 10 * 1024 * 1024;
export const ACCEPTED_REPORT_ACCEPT = '.jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf';

const ACCEPTED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'application/pdf']);
const ACCEPTED_EXTENSIONS = /\.(jpe?g|png|pdf)$/i;

/**
 * Validate a task completion report file (JPG, JPEG, PNG, PDF up to 10 MB).
 */
export function validateReportFile(file) {
  if (!file) return '';

  const hasValidExt = ACCEPTED_EXTENSIONS.test(file.name || '');
  const hasValidType = !file.type || ACCEPTED_MIME_TYPES.has(file.type);

  if (!hasValidExt || !hasValidType) {
    return 'Choose a JPG, JPEG, PNG, or PDF file.';
  }
  if (file.size > MAX_REPORT_SIZE) {
    return 'File size must not exceed 10 MB.';
  }
  return '';
}

/**
 * Format byte size for compact display in task cards and modals.
 */
export function formatReportSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
