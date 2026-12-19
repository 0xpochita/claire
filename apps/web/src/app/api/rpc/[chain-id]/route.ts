import { proxyRpc } from "@/features/network/services/rpc-proxy";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ "chain-id": string }> },
) {
  const { "chain-id": chainId } = await params;
  return proxyRpc(Number(chainId), await request.json().catch(() => null));
}
