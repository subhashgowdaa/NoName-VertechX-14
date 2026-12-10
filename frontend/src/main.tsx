import { createRoot } from 'react-dom/client';
import SecureApp from './SecureApp';
import './index.css';

createRoot(
  document.getElementById('root')!
).render(<SecureApp />);
