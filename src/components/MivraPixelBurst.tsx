import React from 'react';

interface MivraPixelBurstProps {
  active: boolean;
}

export const MivraPixelBurst: React.FC<MivraPixelBurstProps> = ({ active }) => {
  if (!active) return null;
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
    >
      <span className="mivra-burst-px1 absolute h-1.5 w-1.5 rounded-[1px] bg-[#2563EB]" />
      <span className="mivra-burst-px2 absolute h-1.5 w-1.5 rounded-[1px] bg-[#3B82F6]" />
      <span className="mivra-burst-px3 absolute h-1 w-1 rounded-[1px] bg-[#60A5FA]" />
    </span>
  );
};
