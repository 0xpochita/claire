type NotchCornerProps = {
  className?: string;
};

export function NotchCorner({ className }: NotchCornerProps) {
  return (
    <svg className={className} viewBox="0 0 64 80" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 0H64V80H62Q52 80 46.93 71.38L17.07 20.62Q12 12 2 12H0Z" />
    </svg>
  );
}
