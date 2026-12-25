'use client';

import React from 'react';
import { usePortfolio } from '@/lib/portfolio-context';
import { StudioLogin } from './auth/StudioLogin';
import { StudioLayout } from './StudioLayout';
import { RefreshCw } from 'lucide-react';

interface StudioAppProps {
  onExitStudio: () => void;
}

export function StudioApp({ onExitStudio }: StudioAppProps) {
  const { isAdminAuthenticated, isAuthLoading } = usePortfolio();

  if (isAuthLoading) {
    return (
      <div className="studio-auth-page">
        <div className="studio-auth-loading" role="status">
          <RefreshCw className="h-8 w-8 animate-spin" />
          <p >Verifying Admin Studio Credentials...</p>
        </div>
      </div>
    );
  }

  if (!isAdminAuthenticated) {
    return <StudioLogin onSuccess={() => {}} onExit={onExitStudio} />;
  }

  return <StudioLayout onExitStudio={onExitStudio} />;
}

