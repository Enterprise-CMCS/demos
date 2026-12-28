import React from "react";
import { withAuthenticationRequired } from "react-oidc-context";
import { Outlet } from "react-router-dom";
import { PrimaryLayout } from "layout/PrimaryLayout";
import { getCurrentUser } from "components/user/UserContext";
import { shouldUseMocks } from "config/env";

const ProvideLayout = ({ header, showSideNav }: { header: React.FC; showSideNav: boolean }) => {
  const { currentUser } = getCurrentUser();
  const isStateUser = currentUser.person.personType === "demos-state-user";

  return (
    <PrimaryLayout header={header} showSideNav={showSideNav && !isStateUser}>
      <Outlet />
    </PrimaryLayout>
  );
};

const ProvideLayoutWithAuth = withAuthenticationRequired(ProvideLayout, {
  OnRedirecting: () => <></>,
  signinRedirectArgs: {
    get state() {
      return {
        returnUrl: window.location.pathname + window.location.search + window.location.hash,
      };
    },
  },
});

export const DemosLayoutProvider = shouldUseMocks() ? ProvideLayout : ProvideLayoutWithAuth;
