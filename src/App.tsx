/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { I18nProvider } from '@/src/i18n';
import { AuthProvider } from '@/src/contexts/AuthContext';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { OfflineIndicator } from '@/src/components/OfflineIndicator';
import { PublicLayout } from '@/src/components/PublicLayout';
import {
  RequireAdmin,
  RequireAuthOnly,
  RequireOperator,
  RequireProfile,
} from '@/src/components/ProtectedRoute';

import { HomePage } from '@/src/pages/public/HomePage';
import { FarmPage } from '@/src/pages/public/FarmPage';
import { TanksPage } from '@/src/pages/public/TanksPage';
import { HowItWorksCalcPage } from '@/src/pages/public/HowItWorksCalcPage';
import { FaqPage } from '@/src/pages/public/FaqPage';
import { ContactPage } from '@/src/pages/public/ContactPage';
import { VisitPage } from '@/src/pages/public/VisitPage';
import { AuthPage } from '@/src/pages/public/AuthPage';
import { CompleteProfilePage } from '@/src/pages/public/CompleteProfilePage';

import { InvestorLayout } from '@/src/pages/investor/InvestorLayout';
import { InvestorHomePage } from '@/src/pages/investor/InvestorHomePage';
import { InvestorInvestPage } from '@/src/pages/investor/InvestorInvestPage';
import { InvestorCycleDetailPage } from '@/src/pages/investor/InvestorCycleDetailPage';
import { InvestorReservationPaymentPage } from '@/src/pages/investor/InvestorReservationPaymentPage';
import { InvestorHoldingsPage } from '@/src/pages/investor/InvestorHoldingsPage';
import { InvestorProfilePage } from '@/src/pages/investor/InvestorProfilePage';
import { InvestorStatementPage } from '@/src/pages/investor/InvestorStatementPage';
import { InvestorComingSoonPage } from '@/src/pages/investor/InvestorComingSoonPage';

import { OperatorLayout } from '@/src/pages/operator/OperatorLayout';
import { OperatorDashboardPage } from '@/src/pages/operator/OperatorDashboardPage';

import { AdminLayout } from '@/src/pages/admin/AdminLayout';
import { AdminDashboardPage } from '@/src/pages/admin/AdminDashboardPage';
import { AdminApprovalsPage } from '@/src/pages/admin/AdminApprovalsPage';
import { AdminLeadsVisitsPage } from '@/src/pages/admin/AdminLeadsVisitsPage';
import { AdminTanksPage } from '@/src/pages/admin/AdminTanksPage';
import { AdminCyclesPage } from '@/src/pages/admin/AdminCyclesPage';
import { AdminReservationsPage } from '@/src/pages/admin/AdminReservationsPage';
import { AdminFinancePage } from '@/src/pages/admin/AdminFinancePage';
import { AdminProductionPage } from '@/src/pages/admin/AdminProductionPage';
import { AdminPayoutsPage } from '@/src/pages/admin/AdminPayoutsPage';
import { AdminUnitsPage } from '@/src/pages/admin/AdminUnitsPage';
import { AdminCrmPage } from '@/src/pages/admin/AdminCrmPage';
import { AdminVisitsPage } from '@/src/pages/admin/AdminVisitsPage';
import { AdminShowcasePage } from '@/src/pages/admin/AdminShowcasePage';
import { AdminAuditPage } from '@/src/pages/admin/AdminAuditPage';
import { AdminUsersPage } from '@/src/pages/admin/AdminUsersPage';
import { AdminSettingsPage } from '@/src/pages/admin/AdminSettingsPage';

export default function App() {
  return (
    <ErrorBoundary>
      <I18nProvider>
        <AuthProvider>
          <BrowserRouter>
            <OfflineIndicator />
            <Routes>
              {/* Public Site Routes */}
              <Route element={<PublicLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/fazenda" element={<FarmPage />} />
                <Route path="/tanques" element={<TanksPage />} />
                <Route path="/como-calculamos" element={<HowItWorksCalcPage />} />
                <Route path="/faq" element={<FaqPage />} />
                <Route path="/contato" element={<ContactPage />} />
                <Route path="/visita" element={<VisitPage />} />
              </Route>

              {/* Auth & Onboarding */}
              <Route path="/entrar" element={<AuthPage />} />
              <Route
                path="/completar-perfil"
                element={
                  <RequireAuthOnly>
                    <CompleteProfilePage />
                  </RequireAuthOnly>
                }
              />

              {/* Investor Portal (Phases 1 & 2) */}
              <Route
                path="/investidor"
                element={
                  <RequireProfile>
                    <InvestorLayout />
                  </RequireProfile>
                }
              >
                <Route index element={<InvestorHomePage />} />
                <Route path="onde-investir" element={<InvestorInvestPage />} />
                <Route path="onde-investir/:cycleId" element={<InvestorCycleDetailPage />} />
                <Route path="reserva/:reservationId" element={<InvestorReservationPaymentPage />} />
                <Route path="pagamento/:reservationId" element={<InvestorReservationPaymentPage />} />
                <Route path="meus-investimentos" element={<InvestorHoldingsPage />} />
                <Route path="extrato" element={<InvestorStatementPage />} />
                <Route path="perfil" element={<InvestorProfilePage />} />
              </Route>

              {/* Operator Panel */}
              <Route
                path="/operador"
                element={
                  <RequireOperator>
                    <OperatorLayout />
                  </RequireOperator>
                }
              >
                <Route index element={<OperatorDashboardPage />} />
              </Route>

              {/* Admin Panel (Role Protected) */}
              <Route
                path="/admin"
                element={
                  <RequireAdmin>
                    <AdminLayout />
                  </RequireAdmin>
                }
              >
                <Route index element={<AdminDashboardPage />} />
                <Route path="cadastros" element={<AdminApprovalsPage />} />
                <Route path="leads-visitas" element={<AdminLeadsVisitsPage />} />
                <Route path="tanques" element={<AdminTanksPage />} />
                <Route path="ciclos" element={<AdminCyclesPage />} />
                <Route path="reservas" element={<AdminReservationsPage />} />
                <Route path="financeiro" element={<AdminFinancePage />} />
                <Route path="producao" element={<AdminProductionPage />} />
                <Route path="pagamentos" element={<AdminPayoutsPage />} />
                <Route path="unidades" element={<AdminUnitsPage />} />
                <Route path="crm" element={<AdminCrmPage />} />
                <Route path="visitas" element={<AdminVisitsPage />} />
                <Route path="vitrine" element={<AdminShowcasePage />} />
                <Route path="auditoria" element={<AdminAuditPage />} />
                <Route path="usuarios" element={<AdminUsersPage />} />
                <Route path="configuracoes" element={<AdminSettingsPage />} />
              </Route>

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </I18nProvider>
    </ErrorBoundary>
  );
}
