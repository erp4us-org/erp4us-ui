const maxPdfBytes = 10 * 1024 * 1024;

export type OwnerPdf =
  | { kind: 'ready'; pdf: Blob }
  | { kind: 'denied' | 'missing' | 'draft' | 'unavailable' };

/** A printable A4 document an owner renders (quotation, order confirmation).
 * Drafts have no document (409). The bytes stay in the browser; nothing is
 * stored. */
export async function readOwnerPdf(
  path: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<OwnerPdf> {
  try {
    const response = await fetch(path, {
      headers: { ...headers, Accept: 'application/pdf' },
      signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
      cache: 'no-store',
      redirect: 'error',
    });
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (response.status === 404) return { kind: 'missing' };
    if (response.status === 409) return { kind: 'draft' };
    const type = response.headers.get('Content-Type') ?? '';
    const length = Number(response.headers.get('Content-Length') ?? 0);
    if (
      !response.ok ||
      !/^application\/pdf(?:;|$)/i.test(type) ||
      length > maxPdfBytes
    )
      return { kind: 'unavailable' };
    const pdf = await response.blob();
    if (!pdf.size || pdf.size > maxPdfBytes) return { kind: 'unavailable' };
    return { kind: 'ready', pdf: new Blob([pdf], { type: 'application/pdf' }) };
  } catch {
    return { kind: 'unavailable' };
  }
}

/** Open a PDF read through the owner in a new tab without storing it. */
export function openPdfBlob(pdf: Blob) {
  const url = URL.createObjectURL(pdf);
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
