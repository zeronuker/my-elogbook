// The 20px illustrated icons on the sub-tabs (Logbook, Flight Summary, Compliance). Like the main tab icons
// (ELogbookIcons.jsx) they keep their own colours whether the tab is selected or not.
const Svg = ({ children }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">{children}</svg>
);

const PLANE = "M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z";

export const SectorsIcon = () => (
  <Svg>
    <path d="M9 6h12M9 12h12M9 18h12" stroke="#8a93a8" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="4.5" cy="6" r="1.9" fill="#22c55e" />
    <circle cx="4.5" cy="12" r="1.9" fill="#4fc3f7" />
    <circle cx="4.5" cy="18" r="1.9" fill="#FAC775" />
  </Svg>
);

export const CalendarIcon = () => (
  <Svg>
    <rect x="3" y="4" width="18" height="18" rx="2" fill="#dde6f0" stroke="#8a93a8" strokeWidth="0.7" />
    <path d="M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4H3z" fill="#3B8DFF" />
    <path d="M8 2v4M16 2v4" stroke="#8a93a8" strokeWidth="1.6" strokeLinecap="round" />
    <rect x="6" y="13" width="7" height="2.4" rx="1.2" fill="#3FE0C5" />
    <rect x="6" y="17.5" width="11" height="2.4" rx="1.2" fill="#FAC775" />
  </Svg>
);

export const MapIcon = () => (
  <Svg>
    <path d="M3 6l6-3v15l-6 3z" fill="#3B8DFF" opacity="0.4" />
    <path d="M9 3l6 3v15l-6-3z" fill="#3FE0C5" opacity="0.4" />
    <path d="M15 6l6-3v15l-6 3z" fill="#3B8DFF" opacity="0.4" />
    <path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z" stroke="#8a93a8" strokeWidth="1" strokeLinejoin="round" />
    <path d="M6 16c3-1 4-6 8-5s3 3 5 1" stroke="#FAC775" strokeWidth="1.7" strokeDasharray="2 2" strokeLinecap="round" />
    <circle cx="19" cy="12" r="1.9" fill="#e24b4a" />
  </Svg>
);

// The dot colours are the P1 / P1 U/S / P2 colours of the Annual Overview table.
export const AnnualIcon = () => (
  <Svg>
    <rect x="3" y="4" width="18" height="18" rx="2" fill="#1a2230" stroke="#4fc3f7" strokeWidth="1.2" />
    <path d="M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3H3z" fill="#4fc3f7" opacity="0.5" />
    <path d="M8 2v4M16 2v4" stroke="#8a93a8" strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="8" cy="14" r="1.5" fill="#22c55e" />
    <circle cx="12" cy="14" r="1.5" fill="#ef4444" />
    <circle cx="16" cy="14" r="1.5" fill="#eab308" />
    <circle cx="8" cy="18.5" r="1.5" fill="#eab308" />
    <circle cx="12" cy="18.5" r="1.5" fill="#22c55e" />
    <circle cx="16" cy="18.5" r="1.5" fill="#ef4444" />
  </Svg>
);

export const GrandTotalIcon = () => (
  <Svg>
    <path d="M12 2 2 7l10 5 10-5z" fill="#3FE0C5" />
    <path d="M2 12l10 5 10-5" stroke="#3B8DFF" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
    <path d="M2 17l10 5 10-5" stroke="#FAC775" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
  </Svg>
);

export const FlightDutyIcon = () => (
  <Svg>
    <path d="M3 3v18h18" stroke="#8a93a8" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="6" y="13" width="3" height="6" rx="0.6" fill="#22c55e" />
    <rect x="11" y="9" width="3" height="10" rx="0.6" fill="#f5c542" />
    <rect x="16" y="5" width="3" height="14" rx="0.6" fill="#ef4444" />
    <path d="M4.5 7.5h16" stroke="#ffffff" strokeWidth="1" strokeDasharray="2 2" />
  </Svg>
);

export const RecencyIcon = () => (
  <Svg>
    <path d={PLANE} fill="#dde6f0" stroke="#8a93a8" strokeWidth="0.8" strokeLinejoin="round" />
    <circle cx="18" cy="18" r="5" fill="#22c55e" />
    <path d="M15.6 18l1.6 1.6 3-3.2" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);
