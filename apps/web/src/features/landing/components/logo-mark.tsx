import type { SVGProps } from "react";

export function LogoMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" {...props}>
      <g transform="rotate(45 16 16)">
        <ellipse
          cx="16"
          cy="16"
          rx="5"
          ry="10.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          pathLength="100"
          strokeDasharray="80 20"
          strokeDashoffset="-15"
        />
      </g>
      <path d="M4 28 L15.35 15.35 L28 4 L16.65 16.65 Z" fill="currentColor" />
    </svg>
  );
}
