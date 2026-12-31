import React, { createContext, useContext } from 'react';

/** Whether the figures below come from made-up data. Panels and cards read it and tag themselves. */
export const Mocked = createContext(false);
export const useMocked = (real?: boolean): boolean => useContext(Mocked) && !real;

const MockTag: React.FC = () => (
  <span className="mock-tag" title="Dado de exemplo, não veio da corretora">
    <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true">
      <path d="M6 1.5h4M6.8 1.5v4.2L2.9 12.4c-.6 1 .1 2.1 1.2 2.1h7.8c1.1 0 1.8-1.1 1.2-2.1L9.2 5.7V1.5M4.6 10h6.8" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
    Mockado
  </span>
);

export default MockTag;
