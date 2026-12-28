import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, it, expect, vi, Mock } from "vitest";
import { DemosRouter } from "./DemosRouter";
import * as envMod from "config/env";

const { currentUserState } = vi.hoisted(() => ({
  currentUserState: {
    currentUser: {
      id: "user-1",
      username: "test.user",
      person: {
        id: "person-1",
        firstName: "Test",
        lastName: "User",
        fullName: "Test User",
        email: "test.user@example.com",
        personType: "demos-cms-user",
      },
    },
  },
}));

vi.mock("config/env", async (importOriginal) => {
  const actual = await importOriginal<typeof import("config/env")>();
  return {
    ...actual,
    getAppMode: vi.fn(() => "test"),
    isLocalDevelopment: vi.fn(() => false),
    shouldUseMocks: vi.fn(() => true),
    isMockUnauthenticated: vi.fn(() => false),
  };
});

vi.mock("components/user/UserContext", () => ({
  getCurrentUser: () => ({ currentUser: currentUserState.currentUser }),
}));

vi.mock("components/user/UserProvider", () => ({
  UserProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("react-oidc-context", () => {
  const signinRedirect = vi.fn();
  const signoutRedirect = vi.fn();
  const removeUser = vi.fn();
  const revokeTokens = vi.fn();

  // Simple passthrough HOC so routes render without real auth logic

  type WithAuthenticationRequired = <P extends object>(
    Component: React.ComponentType<P>,
    options?: unknown
  ) => React.ComponentType<P>;

  const withAuthenticationRequired: WithAuthenticationRequired = (Component) => {
    const Wrapped: React.FC<React.ComponentProps<typeof Component>> = (props) => (
      <Component {...props} />
    );

    // Readable display name without using `any`
    const named = Component as { displayName?: string; name?: string };
    Wrapped.displayName = `withAuthenticationRequired(${named.displayName ?? named.name ?? "Component"})`;

    return Wrapped;
  };

  return {
    AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    withAuthenticationRequired,
    useAuth: () => ({
      isAuthenticated: true, // so protected routes render
      isLoading: false,
      user: { id_token: "fake" },
      signinRedirect,
      signoutRedirect,
      removeUser,
      revokeTokens,
      activeNavigator: undefined,
    }),
  };
});

vi.mock("./DemosApolloProvider", async () => {
  const { MockedProvider } = await import("@apollo/client/testing");
  const DemosApolloProvider = ({ children }: { children: React.ReactNode }) => (
    <MockedProvider mocks={[]}>{children}</MockedProvider>
  );
  return { DemosApolloProvider };
});

vi.mock("pages/debug", () => ({
  ComponentLibrary: () => <div>ComponentLibrary</div>,
  TestHooks: () => <div>TestHooks</div>,
  DialogSandbox: () => <div>DialogSandbox</div>,
}));
vi.mock("pages/debug/AuthDebugComponent", () => ({
  AuthDebugComponent: () => <div>AuthDebugComponent</div>,
}));
vi.mock("layout/PrimaryLayout", () => ({
  PrimaryLayout: ({
    children,
    header,
    showSideNav,
  }: {
    children: React.ReactNode;
    header: React.FC;
    showSideNav: boolean;
  }) => (
    <div data-testid="primary-layout" data-header={header.name} data-show-side-nav={showSideNav}>
      PrimaryLayout{children}
    </div>
  ),
}));
vi.mock("pages/DemonstrationsPage", () => ({
  DemonstrationsPage: () => <div>DemonstrationsPage</div>,
  DEMONSTRATIONS_PAGE_QUERY: {},
}));
vi.mock("pages/DemonstrationDetail/index", () => ({
  DemonstrationDetail: () => <div>DemonstrationDetail</div>,
}));
vi.mock("pages/deliverables/DeliverablesPage", () => ({
  DeliverablesPage: () => <div>DeliverablesPage</div>,
}));
vi.mock("pages/ReportsPage", () => ({
  ReportsPage: () => <div>ReportsPage</div>,
}));
vi.mock("pages/references/ReferencesPage", () => ({
  ReferencesPage: () => <div>ReferencesPage</div>,
}));
vi.mock("pages/admin/AdminPage", () => ({
  AdminPage: () => <div>AdminPage</div>,
}));

describe("DemosRouter", () => {
  beforeEach(() => {
    currentUserState.currentUser.person.personType = "demos-cms-user";
    (envMod.isLocalDevelopment as unknown as Mock).mockReturnValue(false);
  });

  it("renders the DemonstrationsPage at root path for CMS users", async () => {
    window.history.pushState({}, "Home", "/");
    render(<DemosRouter />);
    await waitFor(() => expect(screen.getByText("DemonstrationsPage")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText("PrimaryLayout")).toBeInTheDocument());
  });

  it("renders the DeliverablesPage at root path for state users", async () => {
    currentUserState.currentUser.person.personType = "demos-state-user";
    window.history.pushState({}, "Home", "/");
    render(<DemosRouter />);
    await waitFor(() => expect(screen.getByText("DeliverablesPage")).toBeInTheDocument());
  });

  it("renders the Demonstrations page at /demonstrations", async () => {
    window.history.pushState({}, "Demonstrations", "/demonstrations");
    render(<DemosRouter />);
    await waitFor(() => expect(screen.getByText("DemonstrationsPage")).toBeInTheDocument());
  });

  it("redirects state users from /demonstrations to their deliverables home page", async () => {
    currentUserState.currentUser.person.personType = "demos-state-user";
    window.history.pushState({}, "Demonstrations", "/demonstrations");
    render(<DemosRouter />);
    await waitFor(() => expect(screen.getByText("DeliverablesPage")).toBeInTheDocument());
    expect(screen.queryByText("DemonstrationsPage")).not.toBeInTheDocument();
  });

  it("redirects state users from demonstration detail URLs to their deliverables home page", async () => {
    currentUserState.currentUser.person.personType = "demos-state-user";
    window.history.pushState({}, "Demonstration Detail", "/demonstrations/demo-1");
    render(<DemosRouter />);
    await waitFor(() => expect(screen.getByText("DeliverablesPage")).toBeInTheDocument());
    expect(screen.queryByText("DemonstrationDetail")).not.toBeInTheDocument();
  });

  it("renders the Deliverables page at /deliverables", async () => {
    window.history.pushState({}, "Deliverables", "/deliverables");
    render(<DemosRouter />);
    await waitFor(() => expect(screen.getByText("DeliverablesPage")).toBeInTheDocument());
  });

  it("renders the Reports page at /reports", async () => {
    window.history.pushState({}, "Reports", "/reports");
    render(<DemosRouter />);
    await waitFor(() => expect(screen.getByText("ReportsPage")).toBeInTheDocument());
  });

  it("redirects state users from /reports to their deliverables home page", async () => {
    currentUserState.currentUser.person.personType = "demos-state-user";
    window.history.pushState({}, "Reports", "/reports");
    render(<DemosRouter />);
    await waitFor(() => expect(screen.getByText("DeliverablesPage")).toBeInTheDocument());
    expect(screen.queryByText("ReportsPage")).not.toBeInTheDocument();
  });

  it("redirects OACT users from /deliverables to the home page", async () => {
    currentUserState.currentUser.person.personType = "demos-oact-user";
    window.history.pushState({}, "Deliverables", "/deliverables");
    render(<DemosRouter />);
    await waitFor(() => expect(screen.getByText("DemonstrationsPage")).toBeInTheDocument());
    expect(screen.queryByText("DeliverablesPage")).not.toBeInTheDocument();
  });

  it("redirects OACT users from deliverable detail URLs to the home page", async () => {
    currentUserState.currentUser.person.personType = "demos-oact-user";
    window.history.pushState({}, "Deliverable Detail", "/deliverables/deliverable-1");
    render(<DemosRouter />);
    await waitFor(() => expect(screen.getByText("DemonstrationsPage")).toBeInTheDocument());
  });

  it("renders the Reports page at /reports for OACT users", async () => {
    currentUserState.currentUser.person.personType = "demos-oact-user";
    window.history.pushState({}, "Reports", "/reports");
    render(<DemosRouter />);
    await waitFor(() => expect(screen.getByText("ReportsPage")).toBeInTheDocument());
  });

  it("renders the References page at /references", async () => {
    window.history.pushState({}, "References", "/references");
    render(<DemosRouter />);
    await waitFor(() => expect(screen.getByText("ReferencesPage")).toBeInTheDocument());
  });

  it("renders component debug routes in development mode", async () => {
    (envMod.isLocalDevelopment as unknown as Mock).mockReturnValue(true);

    window.history.pushState({}, "Components", "/components");
    render(<DemosRouter />);
    await waitFor(() => expect(screen.getByText("ComponentLibrary")).toBeInTheDocument());
  });

  it("renders auth debug routes in development mode", async () => {
    (envMod.isLocalDevelopment as unknown as Mock).mockReturnValue(true);
    window.history.pushState({}, "Auth", "/auth");
    render(<DemosRouter />);
    await waitFor(() => expect(screen.getByText("AuthDebugComponent")).toBeInTheDocument());
  });

  it("does not render debug routes outside development mode", () => {
    (envMod.isLocalDevelopment as unknown as Mock).mockReturnValue(false);

    window.history.pushState({}, "Components", "/components");
    render(<DemosRouter />);
    expect(screen.queryByText("ComponentLibrary")).not.toBeInTheDocument();
  });

  it.each([
    ["/", "DefaultHeaderLower", true],
    ["/demonstrations", "DefaultHeaderLower", true],
    ["/demonstrations/demo-1", "DemonstrationDetailHeader", false],
    ["/deliverables", "DefaultHeaderLower", true],
    ["/deliverables/deliverable-1", "DeliverableDetailHeader", false],
    ["/reports", "DefaultHeaderLower", true],
    ["/references", "ReferencesHeader", false],
    ["/admin", "AdminHeader", false],
    ["/not-a-page", "DefaultHeaderLower", true],
    ["/admin/not-a-page", "DefaultHeaderLower", false],
    ["/references/not-a-page", "DefaultHeaderLower", false],
    ["/demonstrations/demo-1/not-a-page", "DefaultHeaderLower", false],
    ["/deliverables/deliverable-1/not-a-page", "DefaultHeaderLower", false],
  ])("composes the layout for %s with %s and showSideNav=%s", (path, header, showSideNav) => {
    currentUserState.currentUser.person.personType = "demos-admin";
    window.history.pushState({}, "", path);
    render(<DemosRouter />);
    const layout = screen.getByTestId("primary-layout");
    expect(layout).toHaveAttribute("data-header", header);
    expect(layout).toHaveAttribute("data-show-side-nav", String(showSideNav));
  });

  it.each([
    "/not-a-page",
    "/admin/not-a-page",
    "/references/not-a-page",
    "/demonstrations/demo-1/not-a-page",
    "/deliverables/deliverable-1/not-a-page",
  ])("renders the 404 page at %s", (path) => {
    window.history.pushState({}, "", path);
    render(<DemosRouter />);
    expect(screen.getByText("404: Page Not Found")).toBeInTheDocument();
  });

  describe("admin", () => {
    it("allows access to the admin page for admin users", async () => {
      currentUserState.currentUser.person.personType = "demos-admin";
      window.history.pushState({}, "Admin", "/admin");
      render(<DemosRouter />);
      await waitFor(() => expect(screen.getByText("AdminPage")).toBeInTheDocument());
    });
    it.each(["demos-state-user", "demos-cms-reviewer-user"] as const)(
      "blocks access to the admin page for %s",
      async (personType) => {
        currentUserState.currentUser.person.personType = personType;
        window.history.pushState({}, "Admin", "/admin");
        render(<DemosRouter />);
        await waitFor(() => expect(screen.queryByText("AdminPage")).not.toBeInTheDocument());
      }
    );
  });
});
