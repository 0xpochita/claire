import type { SVGProps } from "react";

export function ShieldOutlineIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M12 3.5 5.5 6v5.2c0 4 2.8 7.5 6.5 8.8 3.7-1.3 6.5-4.8 6.5-8.8V6z" />
    </svg>
  );
}
