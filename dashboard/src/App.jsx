// App.jsx - wires the providers together (composition root of the front end).
import { useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router';
import { Toaster } from 'react-hot-toast';
import { createQueryClient } from './lib/queryClient';
import { ServicesProvider } from './context/ServicesContext';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { router } from './router';

export default function App() {
  const [queryClient] = useState(createQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <ServicesProvider>
        <AuthProvider>
          <SocketProvider>
            <RouterProvider router={router} />
            <Toaster position="top-right" toastOptions={{ style: { fontSize: '14px' } }} />
          </SocketProvider>
        </AuthProvider>
      </ServicesProvider>
    </QueryClientProvider>
  );
}
