import "server-only";

const GATEWAYS = [
  "https://gateway.pinata.cloud/ipfs",
  "https://w3s.link/ipfs",
  "https://ipfs.io/ipfs",
  "https://dweb.link/ipfs",
];
const CID_PATTERN = /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{50,})$/;
const MAX_CACHED = 40;
const cache = new Map<string, ArrayBuffer>();

async function fetchFromGateways(cid: string) {
  for (const gateway of GATEWAYS) {
    try {
      const response = await fetch(`${gateway}/${cid}`, {
        redirect: "follow",
        signal: AbortSignal.timeout(60_000),
      });
      if (response.ok) {
        return await response.arrayBuffer();
      }
    } catch {
      continue;
    }
  }
  return undefined;
}

export async function getIpfsArtifact(cid: string) {
  if (!CID_PATTERN.test(cid)) {
    return Response.json({ error: "Invalid CID" }, { status: 400 });
  }
  let body = cache.get(cid);
  if (!body) {
    body = await fetchFromGateways(cid);
    if (!body) {
      return Response.json({ error: "Artifact unavailable" }, { status: 502 });
    }
    if (cache.size >= MAX_CACHED) {
      cache.delete(cache.keys().next().value ?? "");
    }
    cache.set(cid, body);
  }
  return new Response(body, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
