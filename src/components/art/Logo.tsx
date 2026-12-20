/** The mark: a G that is also a clock face. The bar of the letter is one hand, the amber stroke the other. */
export const Mark = ({ size = 26 }: { size?: number }) => (
  <svg className="logo-mark" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <path d="M18.01 5.99A8.5 8.5 0 1 0 20.5 12H12" />
    <path className="hand" d="M12 12V7.2" />
  </svg>
);
