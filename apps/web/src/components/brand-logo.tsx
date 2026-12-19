import Image from "next/image";

const LOGOS = {
  "Privacy Pools": "privacy-pools",
  AnomaPay: "anoma",
  Zama: "zama",
  Hinkal: "hinkal",
  Nym: "nym",
  "NEAR Intents": "near",
  Ethereum: "ethereum",
  "BNB Chain": "bnb-chain",
  Base: "base",
  Arc: "arc",
  USDC: "usdc",
  USDT: "usdt",
  Aave: "aave",
} as const;

export type BrandName = keyof typeof LOGOS;

type BrandLogoProps = {
  name: BrandName;
  size?: number;
  className?: string;
};

export function BrandLogo({ name, size = 20, className }: BrandLogoProps) {
  return (
    <Image
      src={`/logos/${LOGOS[name]}.png`}
      alt=""
      width={size}
      height={size}
      className={className}
    />
  );
}
