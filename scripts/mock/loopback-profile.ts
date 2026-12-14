export const loopbackPreviewOrigin =
  location.protocol === 'http:' && location.hostname === '127.0.0.1'
    ? location.origin
    : 'http://127.0.0.1:4200';
export const loopbackPreviewIssuer = `${loopbackPreviewOrigin}/__mock/identity`;
export const simulatedWorkspace = true;
