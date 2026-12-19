import { proxyLifi } from "@/features/payments/services/lifi-proxy";

type LifiRouteContext = { params: Promise<{ path: string[] }> };

export async function GET(request: Request, { params }: LifiRouteContext) {
  const { path } = await params;
  return proxyLifi(request, path);
}

export async function POST(request: Request, { params }: LifiRouteContext) {
  const { path } = await params;
  return proxyLifi(request, path);
}
