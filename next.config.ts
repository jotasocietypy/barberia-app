import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // No generar archivos para agentes de IA en el repo al correr `next dev`.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // Permite abrir la app como filo.localhost:3000 (la barbería se resuelve por el subdominio).
  allowedDevOrigins: ['*.localhost'],
};

export default nextConfig;
