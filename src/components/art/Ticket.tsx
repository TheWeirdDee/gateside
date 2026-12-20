import type { ReactNode } from 'react';
import { hhmm, longDay, type Minute } from '../../lib/time';
import { Plane } from './Icon';
import { cityCode } from './RouteMap';

interface Props {
  airline?: string;
  from?: string;
  to?: string;
  scheduled?: Minute | undefined;
  newTime?: Minute | undefined;
  children?: ReactNode;
}
const End = ({ name, blank }: { name: string; blank: string }) => (
  <div>
    <b key={name} className={name ? undefined : 'blank'}>
      {name ? (cityCode(name) ?? name.slice(0, 3).toUpperCase()) : '---'}
    </b>
    <span>{name || blank}</span>
  </div>
);

/** The flight as a boarding pass. It fills in as the passenger answers. */
export function Ticket({ airline, from = '', to = '', scheduled, newTime, children }: Props) {
  return (
    <div className="ticket">
      <div className="ticket-top">
        <p className="ticket-line">
          <span>{airline || 'Airline'}</span>
          <span className="mono">{scheduled === undefined ? 'Date' : longDay(scheduled)}</span>
        </p>
        <div className="ticket-route">
          <End name={from} blank="From" />
          <span className="ticket-path" aria-hidden="true">
            <Plane />
          </span>
          <End name={to} blank="To" />
        </div>
        <p className="ticket-time mono">
          <span className={newTime === undefined ? undefined : 'was'}>
            {scheduled === undefined ? '--:--' : hhmm(scheduled)}
          </span>
          {newTime !== undefined && <span className="flip">{hhmm(newTime)}</span>}
        </p>
      </div>
      {children && <div className="ticket-stub">{children}</div>}
    </div>
  );
}
