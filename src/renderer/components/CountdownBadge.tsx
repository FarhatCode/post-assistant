interface Props {
  label: string;
  remainingMs: number;
}

import { formatCountdown } from '@shared/time';

export function CountdownBadge({ label, remainingMs }: Props) {
  return (
    <span className="countdown" aria-live="polite">
      {label}
      <strong>{formatCountdown(remainingMs)}</strong>
    </span>
  );
}
