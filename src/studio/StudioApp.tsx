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
  const { isAdminAuthenticated, isAuthLoading, isAuthUnavailable, retryStudioAuth } = usePortfolio();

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

  if (!isAdminAuthenticated && isAuthUnavailable) {
    return <main className="studio-auth-page"><section className="studio-auth-card studio-auth-container">
      <h1 className="text-xl font-bold">Unable to verify your session</h1>
      <p className="mt-3">Your saved sign-in is still on this device. Check your connection and try again; you do not need to re-enter your password yet.</p>
      <button className="studio-auth-primary mt-5" onClick={() => void retryStudioAuth()}>Retry connection</button>
      <button className="studio-auth-link mt-4" onClick={onExitStudio}>Return to portfolio</button>
    </section></main>;
  }

  if (!isAdminAuthenticated) {
    return <StudioLogin onSuccess={() => {}} onExit={onExitStudio} />;
  }

  return <StudioLayout onExitStudio={onExitStudio} />;
}

