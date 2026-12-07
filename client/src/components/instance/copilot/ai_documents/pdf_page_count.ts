// A PDF's page count, read from its bytes with no PDF library: each page is
// an object of `/Type /Page`. Most PDFs write those objects in the open; the
// rest pack them into compressed object streams, which are inflated and
// counted the same way. Undefined when neither finds a page (an encrypted
// file, an unusual writer): the caller then says nothing about its length.

const PAGE_RE = /\/Type\s*\/Page(?![s\w])/g;

function pagesIn(text: string): number {
  return text.match(PAGE_RE)?.length ?? 0;
}

async function inflate(bytes: Uint8Array): Promise<string | undefined> {
  try {
    const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(
      new DecompressionStream("deflate"),
    );
    return new TextDecoder("latin1").decode(
      await new Response(stream).arrayBuffer(),
    );
  } catch {
    return undefined;
  }
}

export async function countPdfPages(
  bytes: Uint8Array,
): Promise<number | undefined> {
  const text = new TextDecoder("latin1").decode(bytes);
  const open = pagesIn(text);
  if (open > 0) return open;
  let packed = 0;
  const streamRe = /stream\r?\n/g;
  for (let m = streamRe.exec(text); m !== null; m = streamRe.exec(text)) {
    const dict = text.slice(Math.max(0, m.index - 400), m.index);
    if (!dict.includes("/ObjStm") || !dict.includes("/FlateDecode")) continue;
    const start = m.index + m[0].length;
    const end = text.indexOf("endstream", start);
    if (end < 0) break;
    const inflated = await inflate(bytes.subarray(start, end));
    if (inflated !== undefined) packed += pagesIn(inflated);
    streamRe.lastIndex = end;
  }
  return packed > 0 ? packed : undefined;
}
