import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import type { CurrentUser } from "components/user/UserContext";
import { developmentMockUser } from "mock-data/userMocks";
import { AdminHeader } from "pages/admin/AdminHeader";
import { TestProvider } from "test-utils/TestProvider";
import { PrimaryLayout } from "./PrimaryLayout";

const STATE_USER: CurrentUser = {
  ...developmentMockUser,
  person: { ...developmentMockUser.person, personType: "demos-state-user" },
};

const renderLayout = (showSideNav: boolean, currentUser: CurrentUser = developmentMockUser) =>
  render(
    <TestProvider currentUser={currentUser}>
      <PrimaryLayout header={AdminHeader} showSideNav={showSideNav}>
        <div data-testid="page-content" />
      </PrimaryLayout>
    </TestProvider>
  );

describe("PrimaryLayout", () => {
  it("renders the given header and page content", () => {
    renderLayout(false);
    expect(screen.getByTestId("close-admin")).toBeInTheDocument();
    expect(screen.getByTestId("page-content")).toBeInTheDocument();
  });

  it("renders the side nav when showSideNav is true", () => {
    renderLayout(true);
    expect(screen.getByTestId("collapse-sidenav")).toBeInTheDocument();
  });

  it("does not render the side nav when showSideNav is false", () => {
    renderLayout(false);
    expect(screen.queryByTestId("collapse-sidenav")).not.toBeInTheDocument();
  });

  it("never renders the side nav for state users", () => {
    renderLayout(true, STATE_USER);
    expect(screen.queryByTestId("collapse-sidenav")).not.toBeInTheDocument();
  });
});
