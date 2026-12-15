import react from '@vitejs/plugin-react';

// base './' so the built app works from any folder (static host, Capacitor, or a sub-path).
export default { base: './', plugins: [react()] };
