/** The mark: a gate with the light on inside. */
export const Mark = ({ size = 24 }: { size?: number }) => (
  <svg className="logo-mark" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <path d="M2 22V12a10 10 0 0 1 20 0v10h-5V12a5 5 0 0 0-10 0v10z" />
    <path className="door" d="M9.5 22V12a2.5 2.5 0 0 1 5 0v10z" />
  </svg>
);
