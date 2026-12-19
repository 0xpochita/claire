import { BrandLogo } from "@/components/brand-logo";

import type { Chain, Token } from "../types";
import styles from "./token-avatar.module.css";

type TokenAvatarProps = {
  token: Token;
  chain: Chain;
  size?: number;
};

export function TokenAvatar({ token, chain, size = 28 }: TokenAvatarProps) {
  return (
    <span className={styles.avatar} style={{ width: size, height: size }}>
      <BrandLogo name={token.logo} size={size} className={styles.token} />
      <BrandLogo name={chain.logo} size={Math.round(size * 0.42)} className={styles.chain} />
    </span>
  );
}
