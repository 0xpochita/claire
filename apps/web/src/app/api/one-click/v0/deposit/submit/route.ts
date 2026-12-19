import { submitDeposit } from "@/features/payments/services/one-click";

export async function POST(request: Request) {
  return submitDeposit(await request.json().catch(() => null));
}
