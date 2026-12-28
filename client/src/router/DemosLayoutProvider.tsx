import React from "react";
import { withAuthenticationRequired } from "react-oidc-context";
import { Outlet } from "react-router-dom";
import { PrimaryLayout } from "layout/PrimaryLayout";
import { shouldUseMocks } from "config/env";

const ProvideLayout = ({ header, showSideNav }: { header: React.FC; showSideNav: boolean }) => (
  <PrimaryLayout header={header} showSideNav={showSideNav}>
    <Outlet />
  </PrimaryLayout>
);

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
