'use client';

import React, { createContext, useContext } from 'react';
import { useClients as useClientsHook } from '@/hooks/useClients';
import { useAuth } from '@/contexts/AuthContext';

// Re-export types from useClients for convenience
export type { Client, ClientTask, ClientInput, TaskInput, ClientProject, ProjectInput } from '@/hooks/useClients';

type ClientContextType = ReturnType<typeof useClientsHook>;

const ClientContext = createContext<ClientContextType | undefined>(undefined);

export function ClientProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const clientsData = useClientsHook(user?.id);

  return (
    <ClientContext.Provider value={clientsData}>
      {children}
    </ClientContext.Provider>
  );
}

export function useClients() {
  const context = useContext(ClientContext);
  if (context === undefined) {
    throw new Error('useClients must be used within a ClientProvider');
  }
  return context;
}