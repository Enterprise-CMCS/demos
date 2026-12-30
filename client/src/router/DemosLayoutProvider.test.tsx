import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { AuthContext, AuthContextProps } from "react-oidc-context";
import { BrowserRouter, MemoryRouter, Route, Routes } from "react-router-dom";
import { User } from "oidc-client-ts";
import { afterEach, expect, it, vi } from "vitest";
import type { PersonType } from "demos-server";
import { TestUserProvider } from "components/user/UserProvider";
import { developmentMockUser } from "mock-data/userMocks";
import { DemosLayoutProvider } from "./DemosLayoutProvider";
import { LOCAL_COGNITO_CONFIG } from "./cognitoConfig";

vi.unmock("react-oidc-context");
vi.mock("config/env", async (importOriginal) => ({
  ...(await importOriginal<typeof import("config/env")>()),
  shouldUseMocks: () => false,
}));
vi.mock("layout/PrimaryLayout", () => ({
  PrimaryLayout: ({
    children,
    showSideNav,
  }: {
    children: React.ReactNode;
    showSideNav: boolean;
  }) => (
    <div data-testid="primary-layout" data-show-side-nav={showSideNav}>
      {children}
    </div>
  ),
}));

afterEach(() => {
  window.history.replaceState({}, "", "/");
});

it("returns a logged-out email visitor to the linked route after login", async () => {
  const returnUrl = "/deliverables/deliverable-1?tab=documents#uploaded";
  window.history.replaceState({}, "", returnUrl);
  let savedState: unknown;
  const signinRedirect = vi.fn(async (args) => {
    savedState = args.state;
  });
  const auth = {
    isAuthenticated: false,
    isLoading: false,
    signinRedirect,
  } as unknown as AuthContextProps;
  const app = () => (
    <AuthContext.Provider value={auth}>
      <BrowserRouter>
        <Routes>
          <Route element={<DemosLayoutProvider header={() => null} showSideNav={false} />}>
            <Route
              path="/deliverables/:id"
              element={<div data-testid="linked-page">Deliverable</div>}
            />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthContext.Provider>
  );
  const { unmount } = render(app());
  await waitFor(() => expect(signinRedirect).toHaveBeenCalledOnce());
  expect(savedState).toEqual({ returnUrl });
  expect(screen.queryByTestId("linked-page")).not.toBeInTheDocument();
  unmount();

  window.history.replaceState({}, "", "/?code=test-code&state=test-state");
  await LOCAL_COGNITO_CONFIG.onSigninCallback!(
    new User({
      access_token: "test-token",
      token_type: "Bearer",
      profile: { sub: "test-user", iss: "test", aud: "test", exp: 0, iat: 0 },
      userState: savedState,
    })
  );
  auth.isAuthenticated = true;
  render(<TestUserProvider currentUser={developmentMockUser}>{app()}</TestUserProvider>);
  expect(screen.getByTestId("linked-page")).toBeInTheDocument();
  expect(window.location.pathname + window.location.search + window.location.hash).toBe(returnUrl);
  expect(signinRedirect).toHaveBeenCalledOnce();
});

it.each<[PersonType, boolean, boolean]>([
  ["demos-cms-user", true, true],
  ["demos-cms-user", false, false],
  ["demos-state-user", true, false],
  ["demos-state-user", false, false],
])("for %s with showSideNav=%s passes showSideNav=%s", (personType, showSideNav, expected) => {
  const currentUser = {
    ...developmentMockUser,
    person: { ...developmentMockUser.person, personType },
  };
  const auth = { isAuthenticated: true, isLoading: false } as unknown as AuthContextProps;
  render(
    <AuthContext.Provider value={auth}>
      <TestUserProvider currentUser={currentUser}>
        <MemoryRouter>
          <Routes>
            <Route
              path="/"
              element={<DemosLayoutProvider header={() => null} showSideNav={showSideNav} />}
            />
          </Routes>
        </MemoryRouter>
      </TestUserProvider>
    </AuthContext.Provider>
  );
  expect(screen.getByTestId("primary-layout")).toHaveAttribute(
    "data-show-side-nav",
    String(expected)
  );
});
