import React from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { DemonstrationDetail } from "pages/DemonstrationDetail/index";
import { DemosApolloProvider } from "./DemosApolloProvider";
import { DemosAuthProvider } from "./DemosAuthProvider";
import { getCurrentUser } from "components/user/UserContext";
import { UserProvider } from "components/user/UserProvider";
import { DemonstrationsPage } from "pages/DemonstrationsPage";
import { ComponentLibrary, DialogSandbox } from "pages/debug";
import { IconLibrary } from "pages/debug/IconLibrary";
import { AuthDebugComponent } from "pages/debug/AuthDebugComponent";
import { TablesSandbox } from "pages/debug/TablesSandbox";
import { isLocalDevelopment } from "config/env";
import { DemosLayoutProvider } from "./DemosLayoutProvider";
import { DocumentDetailPage } from "pages/DocumentDetails/DocumentDetail";
import { DeliverablesPage } from "pages/deliverables/DeliverablesPage";
import { ReportsPage } from "pages/ReportsPage";
import { AdminPage } from "pages/admin/AdminPage";
import { RequireRole } from "./RequireRole";
import { PersonType } from "demos-server";
import { ReferencesPage } from "pages/references/ReferencesPage";
import { DefaultHeaderLower } from "components/header/DefaultHeaderLower";
import { DemonstrationDetailHeader } from "pages/DemonstrationDetail/DemonstrationDetailHeader";
import { DeliverableDetailHeader } from "pages/deliverables/DeliverableDetailHeader";
import { AdminHeader } from "pages/admin/AdminHeader";
import { ReferencesHeader } from "pages/references/ReferencesHeader";
import { DeliverableDetailsRoute } from "router/routes/DeliverableDetailsRoute";

const ALL_ROUTES_ACCESS_ROLES: PersonType[] = [
  "demos-admin",
  "demos-cms-user",
  "demos-cms-reviewer-user",
  "demos-restricted-cms-user",
];

const DEMONSTRATION_ACCESS_ROLES: PersonType[] = [...ALL_ROUTES_ACCESS_ROLES, "demos-oact-user"];

const DELIVERABLES_ACCESS_ROLES: PersonType[] = [...ALL_ROUTES_ACCESS_ROLES, "demos-state-user"];

const REPORTS_ACCESS_ROLES: PersonType[] = [...ALL_ROUTES_ACCESS_ROLES, "demos-oact-user"];

const NotFound = () => <div>404: Page Not Found</div>;

const HomePage = () => {
  const { currentUser } = getCurrentUser();

  return currentUser.person.personType === "demos-state-user" ? (
    <DeliverablesPage />
  ) : (
    <DemonstrationsPage />
  );
};

export const DemosRouter: React.FC = () => {
  return (
    <DemosAuthProvider>
      <DemosApolloProvider>
        <UserProvider>
          <BrowserRouter>
            <Routes>
              <Route path="document/:id" element={<DocumentDetailPage />} />
              <Route
                element={<DemosLayoutProvider header={DefaultHeaderLower} showSideNav={true} />}
              >
                <Route path="*" element={<NotFound />} />
                <Route path="/" element={<HomePage />} />
                <Route
                  path="demonstrations"
                  element={
                    <RequireRole allowedRoles={DEMONSTRATION_ACCESS_ROLES}>
                      <DemonstrationsPage />
                    </RequireRole>
                  }
                />
                <Route
                  path="deliverables"
                  element={
                    <RequireRole allowedRoles={DELIVERABLES_ACCESS_ROLES}>
                      <DeliverablesPage />
                    </RequireRole>
                  }
                />
                <Route
                  path="reports"
                  element={
                    <RequireRole allowedRoles={REPORTS_ACCESS_ROLES}>
                      <ReportsPage />
                    </RequireRole>
                  }
                />
                {isLocalDevelopment() && (
                  <>
                    <Route path="components" element={<ComponentLibrary />} />
                    <Route path="icons" element={<IconLibrary />} />
                    <Route path="auth" element={<AuthDebugComponent />} />
                    <Route path="dialogs" element={<DialogSandbox />} />
                    <Route path="tables" element={<TablesSandbox />} />
                  </>
                )}
              </Route>
              <Route
                element={<DemosLayoutProvider header={DefaultHeaderLower} showSideNav={false} />}
              >
                <Route path="admin/*" element={<NotFound />} />
                <Route path="references/*" element={<NotFound />} />
                <Route path="demonstrations/:demonstrationId/*" element={<NotFound />} />
                <Route path="deliverables/:deliverableId/*" element={<NotFound />} />
              </Route>
              <Route
                element={<DemosLayoutProvider header={ReferencesHeader} showSideNav={false} />}
              >
                <Route path="references" element={<ReferencesPage />} />
              </Route>
              <Route
                element={
                  <DemosLayoutProvider header={DemonstrationDetailHeader} showSideNav={false} />
                }
              >
                <Route
                  path="demonstrations/:demonstrationId"
                  element={
                    <RequireRole allowedRoles={DEMONSTRATION_ACCESS_ROLES}>
                      <DemonstrationDetail />
                    </RequireRole>
                  }
                />
              </Route>
              <Route
                element={
                  <DemosLayoutProvider header={DeliverableDetailHeader} showSideNav={false} />
                }
              >
                <Route
                  path="deliverables/:deliverableId"
                  element={
                    <RequireRole allowedRoles={DELIVERABLES_ACCESS_ROLES}>
                      <DeliverableDetailsRoute />
                    </RequireRole>
                  }
                />
              </Route>
              <Route element={<DemosLayoutProvider header={AdminHeader} showSideNav={false} />}>
                <Route
                  path="admin"
                  element={
                    <RequireRole allowedRoles={["demos-admin"]}>
                      <AdminPage />
                    </RequireRole>
                  }
                />
              </Route>
            </Routes>
          </BrowserRouter>
        </UserProvider>
      </DemosApolloProvider>
    </DemosAuthProvider>
  );
};
