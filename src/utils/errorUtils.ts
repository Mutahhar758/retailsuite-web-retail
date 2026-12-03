/**
 * Converts technical upload errors into clean, presentable user-friendly messages.
 */
export function getPresentableUploadErrorMessage(
  err: any,
  fallbackMessage: string = 'Unable to upload image. Please try again.'
): string {
  if (!err) return fallbackMessage;

  // 1. HTTP Status code checks
  const status = err?.response?.status;
  if (status === 413) {
    return 'The selected image is too large. Please choose a smaller file.';
  }
  if (status === 415) {
    return 'The image format is not supported. Please select a JPG, PNG, or WebP image.';
  }
  if (status === 401 || status === 403) {
    return 'You do not have permission to upload files.';
  }
  if (status === 502 || status === 503 || status === 504) {
    return 'The file storage service is temporarily unavailable. Please try again later.';
  }

  // 2. Network / SSL / Connection issues
  const code = err?.code || '';
  const messageStr = (err?.message || '').toLowerCase();
  if (
    code === 'ERR_NETWORK' ||
    code === 'ECONNABORTED' ||
    messageStr.includes('network error') ||
    messageStr.includes('failed to fetch') ||
    messageStr.includes('certificate') ||
    messageStr.includes('cert_') ||
    messageStr.includes('timeout')
  ) {
    return 'Unable to reach the storage server. Please report to Bizgrip Solutions';
  }

  // 3. Check for API-provided message
  const serverMsg = err?.response?.data?.metadata?.message || err?.response?.data?.message || err?.message;
  if (serverMsg && typeof serverMsg === 'string') {
    const trimmed = serverMsg.trim();
    const lower = trimmed.toLowerCase();

    // Ignore raw stack traces, syntax dumps, or raw JSON
    const isRawTechnicalDump =
      lower.includes('exception') ||
      lower.includes('stacktrace') ||
      lower.includes('nullreference') ||
      lower.includes('at retailer.') ||
      lower.includes('http/1') ||
      trimmed.startsWith('{') ||
      trimmed.startsWith('<');

    if (!isRawTechnicalDump && trimmed.length > 0 && trimmed.length < 150) {
      return trimmed;
    }
  }

  return fallbackMessage;
}

/**
 * Extracts a clean user-facing error message from RetailSuite API responses
 * (supports HttpResponseDto metadata.message, ErrorResult messages/exception,
 * and ASP.NET Core validation ProblemDetails).
 */
export function getApiErrorMessage(
  err: any,
  fallbackMessage: string = 'An unexpected error occurred.'
): string {
  if (!err) return fallbackMessage;

  const data = err?.response?.data;

  // 1. RetailSuite ExceptionMiddleware / HttpResponseDto
  const metaMsg = data?.metadata?.message;
  if (typeof metaMsg === 'string' && metaMsg.trim().length > 0) {
    return metaMsg.trim();
  }

  // 2. Direct message or messages array
  if (typeof data?.message === 'string' && data.message.trim().length > 0) {
    return data.message.trim();
  }
  if (Array.isArray(data?.messages) && data.messages.length > 0) {
    const joined = data.messages.filter((m: any) => typeof m === 'string' && m.trim()).join('\n');
    if (joined) return joined;
  }
  if (typeof data?.exception === 'string' && data.exception.trim().length > 0) {
    return data.exception.trim();
  }

  // 3. ASP.NET Core Validation ProblemDetails (errors dictionary)
  if (data?.errors && typeof data.errors === 'object') {
    const msgs = Object.values(data.errors)
      .flat()
      .filter((m: any) => typeof m === 'string' && m.trim());
    if (msgs.length > 0) {
      return msgs.join('\n');
    }
  }
  if (typeof data?.title === 'string' && data.title.trim().length > 0) {
    return data.title.trim();
  }

  // 4. Plain string body
  if (typeof data === 'string' && data.trim().length > 0 && !data.trim().startsWith('<')) {
    return data.trim();
  }

  // 5. Fallback to non-generic axios message
  if (typeof err?.message === 'string' && err.message.trim().length > 0 && !err.message.startsWith('Request failed with status code')) {
    return err.message.trim();
  }

  return fallbackMessage;
}
