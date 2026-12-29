// What guest mode shows as locked: a corner lock on a control, a chip on a section, a greyed section.
// Tapping any of them opens the one "Paid plan" window, which lives in ELogbook.jsx.
import { createContext, useContext } from "react";
import "./paidPlan.css";

export const PaidPlanContext = createContext(() => {});
export const usePaidPlan = () => useContext(PaidPlanContext);

const Lock = ({ size = 9 }) => (
  <svg width={size} height={size} viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <rect x="1.5" y="4.5" width="7" height="4.5" /><path d="M3 4.5V3a2 2 0 0 1 4 0v1.5" />
  </svg>
);

export function PaidChip({ text = "Paid plan" }) {
  const open = usePaidPlan();
  return (
    <button type="button" className="elb-paid" onClick={open}>
      <Lock />{text}
    </button>
  );
}

// Greys its children and takes their taps; the chip stays bright and can be reached by keyboard.
// `text={null}`: no chip here because it sits elsewhere, on the section heading.
export function Locked({ text, className = "", children }) {
  const open = usePaidPlan();
  return (
    <div className={"elb-locked " + className} onClick={(e) => { if (!e.target.closest(".elb-paid")) open(); }}>
      <div className="elb-locked-in" inert>{children}</div>
      {text !== null && <PaidChip text={text} />}
    </div>
  );
}

// `locked` false leaves the children exactly as they are.
export const Lockable = ({ locked, children, ...props }) => (locked ? <Locked {...props}>{children}</Locked> : children);

export const LockTag = () => <span className="elb-locktag" aria-hidden="true"><Lock size={8} /></span>;

// Inside a locked button or label: the words grey out, the corner lock stays bright.
export const LockedLabel = ({ children }) => <><span className="elb-off elb-lockroom">{children}</span><LockTag /></>;
