import { getPrices } from "@/features/payments/services/prices";

export function GET() {
  return getPrices();
}
