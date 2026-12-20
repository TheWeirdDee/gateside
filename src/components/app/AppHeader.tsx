import type { MouseEvent } from 'react';
import { Icon } from '../art/Icon';
import { Mark } from '../art/Logo';

export const STEPS = ['Flight', 'Rights', 'Claim'] as const;

interface Props {
  back: { label: string; href: string; go: (() => void) | null };
  /** 1 to 3 inside a check. Otherwise the name of the screen. */
  step: number | string;
  /** Other claims still open in this tab. */
  open: { name: string; go: () => void }[];
  onStep: (n: number) => void;
  onNew: () => void;
}

/** One header for every app screen: where you came from, where you are, and everything else in the menu. */
export function AppHeader({ back, step, open, onStep, onNew }: Props) {
  const click = (e: MouseEvent) => {
    if (!back.go || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    back.go();
  };
  return (
    <header className="bar app-bar no-print">
      <a className="brand" href="/" aria-label="Gateside">
        <Mark />
        <span>Gateside</span>
      </a>
      <a className="back" href={back.href} onClick={click} aria-label={`Back to ${back.label.toLowerCase()}`}>
        <Icon name="back" />
        <span>{back.label}</span>
      </a>
      {typeof step === 'string' ? (
        <p className="where">{step}</p>
      ) : (
        <nav className="stepper" aria-label={`Step ${step} of 3, ${STEPS[step - 1]}`}>
          <p aria-hidden="true">
            Step {step} of 3<span>: {STEPS[step - 1]}</span>
          </p>
          <ol>
            {STEPS.map((name, i) => (
              <li key={name} className={i + 1 < step ? 'done' : i + 1 === step ? 'on' : undefined}>
                {i + 1 < step ? (
                  <button type="button" onClick={() => onStep(i + 1)}>
                    <span className="num">
                      <Icon name="check" size={14} />
                    </span>
                    {name}
                  </button>
                ) : (
                  <span aria-current={i + 1 === step ? 'step' : undefined}>
                    <span className="num">{i + 1}</span>
                    {name}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <details className="menu">
        <summary aria-label="Menu">
          <i aria-hidden="true" />
        </summary>
        <div className="menu-panel">
          <button type="button" className="menu-new" onClick={onNew}>
            <Icon name="plus" /> Start a new check
          </button>
          {open.map((o) => (
            <button type="button" key={o.name} onClick={o.go}>
              <Icon name="notice" />
              <span>
                <small>Open claim</small>
                {o.name}
              </span>
            </button>
          ))}
          <a href="/sample">
            <Icon name="news" /> Try a reported delay
          </a>
          <a href="/#how">
            <Icon name="route" /> How it works
          </a>
          <a href="/rules">
            <Icon name="book" /> Rules
          </a>
          <a href="/evidence">
            <Icon name="notice" /> Evidence
          </a>
          <a href="/#faq">
            <Icon name="help" /> FAQ
          </a>
          <a href="/">
            <Icon name="home" /> Gateside home
          </a>
        </div>
      </details>
    </header>
  );
}
