import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

// (No StrictMode: it would open each realtime channel twice while developing.)
createRoot(document.getElementById('root')).render(<App />);
