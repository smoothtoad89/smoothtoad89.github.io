// Safari lacks async iteration of ReadableStream, which pdf.js uses for text extraction (search, quick-jump tabs).
if (typeof ReadableStream !== 'undefined' && !ReadableStream.prototype[Symbol.asyncIterator]) {
  const it = async function* () {
    const r = this.getReader();
    try { for (;;) { const { done, value } = await r.read(); if (done) return; yield value; } }
    finally { try { r.releaseLock(); } catch (e) {} }
  };
  ReadableStream.prototype[Symbol.asyncIterator] = it;
  if (!ReadableStream.prototype.values) ReadableStream.prototype.values = it;
}
