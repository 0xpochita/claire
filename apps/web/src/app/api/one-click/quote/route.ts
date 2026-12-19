import { requestQuote } from "@/features/payments/services/one-click";

export async function POST(request: Request) {
  return requestQuote(await request.json().catch(() => null));
}
