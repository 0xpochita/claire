import { getSwapStatus } from "@/features/payments/services/one-click";

export function GET(request: Request) {
  return getSwapStatus(new URL(request.url).searchParams);
}
