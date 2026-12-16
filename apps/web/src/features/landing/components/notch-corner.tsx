type NotchCornerProps = {
  className?: string;
};

export function NotchCorner({ className }: NotchCornerProps) {
  return (
    <svg className={className} viewBox="0 0 80 80" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 0H80V80H78Q62 80 53.31 66.57L26.69 25.43Q18 12 2 12H0Z" />
    </svg>
  );
}
