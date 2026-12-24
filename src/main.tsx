import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Route, Routes } from 'react-router-dom';
import 'leaflet/dist/leaflet.css';
import './theme.css';
import './styles.css';
import TripList from './pages/TripList';
import TripForm from './pages/TripForm';
import TripDetail from './pages/TripDetail';
import BookingForm from './pages/BookingForm';
import WishForm from './pages/WishForm';
import TripSummary from './pages/TripSummary';
import ExpenseForm from './pages/ExpenseForm';
import Settings from './pages/Settings';
import AiPlan from './pages/AiPlan';
import AiArrange from './pages/AiArrange';
import AiIdeas from './pages/AiIdeas';
import Guide from './pages/Guide';
import AuthGate from './components/AuthGate';
import { AuthProvider } from './lib/auth';

// Xin trình duyệt giữ dữ liệu lâu dài (Safari ít xoá hơn khi app đã được cài lên màn hình chính).
navigator.storage?.persist?.().catch(() => {});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* HashRouter: đường dẫn dạng #/trip/... để chạy được trên GitHub Pages */}
    <AuthProvider>
      <AuthGate>
        <HashRouter>
          <Routes>
            <Route path="/" element={<TripList />} />
            <Route path="/trip/new" element={<TripForm />} />
            <Route path="/trip/:id" element={<TripDetail />} />
            <Route path="/trip/:id/edit" element={<TripForm />} />
            <Route path="/trip/:id/booking/:bookingId" element={<BookingForm />} />
            <Route path="/trip/:id/wish/:wishId" element={<WishForm />} />
            <Route path="/trip/:id/summary" element={<TripSummary />} />
            <Route path="/trip/:id/expense/:expenseId" element={<ExpenseForm />} />
            <Route path="/trip/:id/ai-plan" element={<AiPlan />} />
            <Route path="/trip/:id/ai-ideas" element={<AiIdeas />} />
            <Route path="/trip/:id/ai-arrange" element={<AiArrange />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/guide" element={<Guide />} />
          </Routes>
        </HashRouter>
      </AuthGate>
    </AuthProvider>
  </StrictMode>,
);
