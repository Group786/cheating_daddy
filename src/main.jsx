import React from 'react';
import ReactDOM from 'react-dom/client';
import { CheatingDaddyApp } from './components';
import './index.css'; // For global/root styles

const root = ReactDOM.createRoot(document.getElementById('root'));

root.render(
  <React.StrictMode>
    <CheatingDaddyApp />
  </React.StrictMode>
);