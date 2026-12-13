import React from 'react';
import { VesselId } from '../types/game';

interface VesselIconProps {
  vesselId: VesselId;
  className?: string;
}

export const VesselIcon: React.FC<VesselIconProps> = ({ vesselId, className = 'h-7 w-7' }) => {
  switch (vesselId) {
    case 'skiff':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <path
            d="M5 21.5L9.5 27.5H26.5L31 21.5H5Z"
            fill="#92400E"
            stroke="#FDE68A"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <rect x="26.5" y="17.5" width="4.5" height="3.2" rx="1" fill="#CBD5E1" />
          <path d="M12.5 14L19 25M22.5 14L17 25" stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'catamaran':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="6" y="19" width="24" height="5.5" rx="2" fill="#0E7490" stroke="#22D3EE" strokeWidth="1.2" />
          <rect x="10.5" y="12" width="12" height="7" rx="1.5" fill="#E2E8F0" stroke="#38BDF8" strokeWidth="1.1" />
          <rect x="11.5" y="9.5" width="10" height="2" rx="0.8" fill="#1D4ED8" />
          <circle cx="29" cy="21.5" r="2.8" fill="#D97706" stroke="#FEF08A" strokeWidth="1" />
        </svg>
      );

    case 'trawler':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <path
            d="M4.5 20.5L8.5 27H27.5L32 19.5H4.5Z"
            fill="#0284C7"
            stroke="#BAE6FD"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <rect x="11" y="12.5" width="10" height="7" rx="1.2" fill="#F1F5F9" />
          <path d="M15.5 7.5V12.5M12.5 9H18.5" stroke="#FACC15" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="28.5" cy="22" r="3" fill="#0F172A" stroke="#38BDF8" strokeWidth="1.3" />
        </svg>
      );

    case 'sweeper':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <path
            d="M5 20.5L9 27H27L31.5 19.5H5Z"
            fill="#7E22CE"
            stroke="#E9D5FF"
            strokeWidth="1.2"
          />
          <rect x="11" y="13" width="9.5" height="6.5" rx="1.2" fill="#F8FAFC" />
          <path d="M23.5 17.5L31.5 13.5M25 22L32 24" stroke="#FACC15" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="31.5" cy="13.5" r="2" fill="#22D3EE" />
          <circle cx="32" cy="24" r="2" fill="#22D3EE" />
        </svg>
      );

    case 'guardian':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="5" y="19" width="26" height="6.5" rx="2.4" fill="#059669" stroke="#6EE7B7" strokeWidth="1.3" />
          <rect x="11.5" y="11.5" width="12.5" height="7.5" rx="1.5" fill="#F8FAFC" />
          <rect x="10" y="9" width="15.5" height="2.4" rx="1" fill="#1D4ED8" stroke="#93C5FD" strokeWidth="0.8" />
          <circle cx="29.5" cy="22" r="3.2" fill="#D97706" stroke="#FDE047" strokeWidth="1.2" />
          <circle cx="8" cy="16.5" r="2.2" fill="#22C55E" />
        </svg>
      );
  }
};
