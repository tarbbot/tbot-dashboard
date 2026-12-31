import React from 'react';
import { MODULES } from './Sidebar';
import type { ModuleId } from './Sidebar';

const ModuleSoon: React.FC<{ id: ModuleId }> = ({ id }) => {
  const Icon = MODULES.find((x) => x.id === id)?.Icon;
  return (
    <div className="soon">
      {Icon && <Icon size={40} />}
      <p>Esta seção está em desenvolvimento</p>
    </div>
  );
};

export default ModuleSoon;
