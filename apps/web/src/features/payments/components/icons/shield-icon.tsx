import type { SVGProps } from "react";

export function ShieldIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M12 3 5 5.8v5.6c0 4.3 3 8.1 7 9.6 4-1.5 7-5.3 7-9.6V5.8z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M12 3 5 5.8v5.6c0 4.3 3 8.1 7 9.6z" fill="currentColor" />
    </svg>
  );
}
