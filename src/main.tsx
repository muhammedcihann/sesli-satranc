import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './ui/App';
import MicTest from './ui/MicTest';
import './ui/styles.css';
import './ui/game.css';
import './ui/voice.css';

const page = window.location.pathname === '/mic-test' ? <MicTest /> : <App />;
createRoot(document.getElementById('root')!).render(<React.StrictMode>{page}</React.StrictMode>);
