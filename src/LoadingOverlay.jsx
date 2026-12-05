import DrawnLoader from "@brand/DrawnLoader";
import { useScrollLock } from "./useScrollLock";

function LoadingOverlay({ closing }) {
  useScrollLock(true);

  return (
    <div
      className={'elb-fade' + (closing ? ' elb-closing' : '')}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        background: 'var(--cb-surface-0)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '16px',
        boxSizing: 'border-box'
      }}
    >
      <DrawnLoader art="book" message="Setting up your logbook" steps={['SIGN IN', 'FLIGHTS', 'TOTALS', 'READY']} />
    </div>
  )
}

export default LoadingOverlay
