import type { SVGProps } from "react";

export function LogoMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" {...props}>
      <circle cx="16" cy="16" r="16" fill="currentColor" />
      <path
        d="M20.5 11.2A6 6 0 1 0 20.5 20.8"
        fill="none"
        stroke="#05050a"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
