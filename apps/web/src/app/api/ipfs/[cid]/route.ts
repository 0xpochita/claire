import { getIpfsArtifact } from "@/features/payments/services/ipfs-proxy";

export async function GET(_request: Request, { params }: { params: Promise<{ cid: string }> }) {
  const { cid } = await params;
  return getIpfsArtifact(cid);
}
