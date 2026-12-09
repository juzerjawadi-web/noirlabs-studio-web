import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useInvoices } from './hooks/useInvoices';
import { useClients } from './hooks/useClients';
import { useServices } from './hooks/useServices';
import { useSettings } from './hooks/useSettings';
import { AppShell, AppView } from './components/AppShell';
import { Dashboard } from './components/Dashboard';
import { ToastProvider, useToast } from './components/Toast';
import { CurrencyCode, Invoice } from './types';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { AuthProvider } from './context/AuthContext';
import { SmoothScrollProvider, useSmoothScroll } from './context/SmoothScrollContext';
import { GOOGLE_CLIENT_ID } from './config/auth';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const InvoicesList = React.lazy(() => import('./components/InvoicesList').then(m => ({ default: m.InvoicesList })));
const ClientsView = React.lazy(() => import('./components/ClientsView').then(m => ({ default: m.ClientsView })));
const ServicesView = React.lazy(() => import('./components/ServicesView').then(m => ({ default: m.ServicesView })));
const SettingsView = React.lazy(() => import('./components/SettingsView').then(m => ({ default: m.SettingsView })));
const Editor = React.lazy(() => import('./components/Editor').then(m => ({ default: m.Editor })));

const ViewLoader = () => (
  <div className="w-full min-h-[400px] flex items-center justify-center">
    <div className="w-8 h-8 rounded-full border-2 border-white/20 border-t-white animate-spin" />
  </div>
);

function MainAppContent() {
  const [currentView, setCurrentView] = useState<AppView>('dashboard');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const { scrollTo } = useSmoothScroll();

  const {
    invoices,
    currentInvoice,
    createNew,
    loadInvoice,
    deleteInvoice,
    duplicateInvoice,
    updateCurrent,
    saveCurrent,
    setCurrentInvoice,
  } = useInvoices();

  const hasOpenInvoice = Boolean(currentInvoice);

  React.useEffect(() => {
    scrollTo(0, { immediate: true });
    const id = window.requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });
    return () => window.cancelAnimationFrame(id);
  }, [currentView, hasOpenInvoice]);

  const {
    clients,
    addClient,
    updateClient,
    deleteClient,
  } = useClients();

  const {
    services,
    addService,
    updateService,
    deleteService,
    resetToDefaults,
  } = useServices();

  const {
    settings,
    updateSettings,
  } = useSettings();

  React.useEffect(() => {
    if (settings.defaultCurrency) {
      setCurrency(settings.defaultCurrency);
    }
  }, [settings.defaultCurrency]);

  const handleCreateNewInvoice = (clientId?: string | null) => {
    const newInv = createNew(clientId);
    // Apply studio settings defaults
    newInv.currency = currency;
    newInv.company = { ...settings.company };
    newInv.terms = [...settings.defaultTerms];
    newInv.gstPercent = settings.defaultTaxRate;
    if (clientId) {
      const c = clients.find((item) => item.id === clientId);
      if (c) {
        newInv.client = {
          name: c.name,
          companyName: c.companyName,
          email: c.email,
          phone: c.phone,
          address: c.address,
          projectName: '',
        };
      }
    }
    setCurrentInvoice(newInv);
  };

  const handleCurrencyChange = async (newCurrency: CurrencyCode) => {
    const oldCurrency = currency;
    setCurrency(newCurrency);
    updateSettings({ defaultCurrency: newCurrency });
    
    if (currentInvoice && currentInvoice.items.length > 0 && oldCurrency !== newCurrency) {
      try {
        const res = await fetch(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/${oldCurrency.toLowerCase()}.json`);
        const data = await res.json();
        const rate = data[oldCurrency.toLowerCase()][newCurrency.toLowerCase()];
        
        if (rate) {
          const updatedItems = currentInvoice.items.map(item => ({
            ...item,
            rate: Number((item.rate * rate).toFixed(2))
          }));
          updateCurrent({ currency: newCurrency, items: updatedItems });
        } else {
          updateCurrent({ currency: newCurrency });
        }
      } catch (error) {
        console.error("Failed to fetch exchange rates", error);
        updateCurrent({ currency: newCurrency });
      }
    } else if (currentInvoice) {
      updateCurrent({ currency: newCurrency });
    }
  };

  const handleSaveInvoice = (invoiceToSave?: Invoice) => {
    const inv = invoiceToSave || currentInvoice;
    if (!inv) return;

    // Automatically synchronize client to global clients directory
    const clientName = inv.client?.name?.trim();
    const companyName = inv.client?.companyName?.trim();

    if (clientName || companyName) {
      const existingClient = clients.find(
        (c) =>
          (inv.clientId && c.id === inv.clientId) ||
          (companyName && c.companyName?.trim().toLowerCase() === companyName.toLowerCase()) ||
          (clientName && c.name?.trim().toLowerCase() === clientName.toLowerCase())
      );

      if (existingClient) {
        updateClient(existingClient.id, {
          name: clientName || existingClient.name,
          companyName: companyName || existingClient.companyName,
          email: inv.client.email?.trim() || existingClient.email,
          phone: inv.client.phone?.trim() || existingClient.phone,
          address: inv.client.address?.trim() || existingClient.address,
        });
        inv.clientId = existingClient.id;
      } else {
        const newClient = addClient({
          name: clientName || companyName || 'Client',
          companyName: companyName || clientName || 'Client Organization',
          email: inv.client.email?.trim() || '',
          phone: inv.client.phone?.trim() || '',
          address: inv.client.address?.trim() || '',
        });
        inv.clientId = newClient.id;
      }
    }

    saveCurrent(inv);
  };

  // If currently editing an invoice, show full-screen Editor
  if (currentInvoice) {
    return (
      <React.Suspense fallback={<ViewLoader />}>
        <Editor
          invoice={currentInvoice}
          clients={clients}
          services={services}
          onUpdate={updateCurrent}
          onSave={handleSaveInvoice}
          onClose={() => setCurrentInvoice(null)}
          onAddClient={addClient}
        />
      </React.Suspense>
    );
  }

  // Otherwise render the AppShell with the active view
  return (
    <AppShell
      currentView={currentView}
      onNavigate={(view) => setCurrentView(view)}
      currency={currency}
      onCurrencyChange={handleCurrencyChange}
    >
      <AnimatePresence mode="popLayout">
        <motion.div
          key={currentView}
          initial={{ opacity: 0, y: 8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.98 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          style={{ willChange: 'transform, opacity' }}
        >
          <React.Suspense fallback={<ViewLoader />}>
            {currentView === 'dashboard' && (
              <Dashboard
                invoices={invoices}
                currency={currency}
                onCreateNew={() => handleCreateNewInvoice()}
                onLoad={loadInvoice}
                onDelete={deleteInvoice}
                onDuplicate={duplicateInvoice}
                onNavigate={(view) => setCurrentView(view)}
              />
            )}

            {currentView === 'invoices' && (
              <InvoicesList
                invoices={invoices}
                currency={currency}
                onCreateNew={() => handleCreateNewInvoice()}
                onLoad={loadInvoice}
                onDelete={deleteInvoice}
                onDuplicate={duplicateInvoice}
              />
            )}

            {currentView === 'clients' && (
              <ClientsView
                clients={clients}
                invoices={invoices}
                currency={currency}
                onAddClient={addClient}
                onUpdateClient={updateClient}
                onDeleteClient={deleteClient}
                onCreateInvoiceForClient={(clientId) => handleCreateNewInvoice(clientId)}
              />
            )}

            {currentView === 'services' && (
              <ServicesView
                services={services}
                currency={currency}
                onAddService={addService}
                onUpdateService={updateService}
                onDeleteService={deleteService}
                onResetDefaults={resetToDefaults}
              />
            )}

            {currentView === 'settings' && (
              <SettingsView
                settings={settings}
                onUpdateSettings={updateSettings}
              />
            )}
          </React.Suspense>
        </motion.div>
      </AnimatePresence>
    </AppShell>
  );
}

export default function App() {
  return (
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <AuthProvider>
        <ToastProvider>
          <SmoothScrollProvider>
            <MainAppContent />
          </SmoothScrollProvider>
        </ToastProvider>
      </AuthProvider>
    </GoogleOAuthProvider>
  );
}
