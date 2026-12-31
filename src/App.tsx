import React from 'react';
import PortfolioDashboard from './PortfolioDashboard';

// Access is checked before this code is served: netlify/edge-functions/gate.js
const App: React.FC = () => <PortfolioDashboard />;

export default App;
