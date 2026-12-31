import React from 'react';
import { IconArrowDown, IconArrowUp } from './icons';
import MockTag, { useMocked } from './MockTag';

interface Props {
  label: string;
  value: string;
  sub: React.ReactNode;
  trend?: 'up' | 'down' | 'flat';
  spark?: number[];
  hidden?: boolean;
}

const Spark: React.FC<{ data: number[] }> = ({ data }) => {
  const lo = Math.min(...data);
  const hi = Math.max(...data);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 100},${38 - ((v - lo) / (hi - lo || 1)) * 34}`).join(' ');
  return (
    <svg className="spark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={`0,40 ${pts} 100,40`} />
      <polyline points={pts} vectorEffect="non-scaling-stroke" />
    </svg>
  );
};

const KpiCard: React.FC<Props> = ({ label, value, sub, trend = 'flat', spark, hidden }) => (
  <div className={`kpi ${hidden ? 'is-hidden' : ''}`}>
    <div className="kpi-label">
      {label}
      {useMocked() && <MockTag />}
    </div>
    <div className="kpi-value">{value}</div>
    <div className={`kpi-sub ${trend}`}>
      {trend === 'up' && <IconArrowUp />}
      {trend === 'down' && <IconArrowDown />}
      <span>{sub}</span>
    </div>
    {spark && spark.length > 2 && <Spark data={spark} />}
  </div>
);

export default KpiCard;
