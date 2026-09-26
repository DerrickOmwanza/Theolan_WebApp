import { Outlet } from 'react-router-dom';
import Header from '../components/Header.jsx';
import Footer from '../components/Footer.jsx';
import WhatsAppButton from '../components/WhatsAppButton.jsx';

export default function PublicLayout() {
  return (
    <div className="flex flex-col min-h-app-screen">
      <Header />
      {/* pb-20 on mobile: the floating WhatsApp button is fixed at bottom-6
          right-6 and sat on top of page content — on the booking form it
          partially covered the "Continue" button, which is the control that
          advances the booking. Desktop has room, so only phones need the gap. */}
      <main className="flex-1 pb-20 sm:pb-0">
        <Outlet />
      </main>
      <Footer />
      <WhatsAppButton />
    </div>
  );
}
