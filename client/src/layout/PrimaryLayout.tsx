import React from "react";
import { Footer, Header, ToastContainer, ToastProvider } from "components";
import { SideNav } from "./SideNav";
import { DialogProvider } from "components/dialog/DialogContext";
import { getCurrentUser } from "components/user/UserContext";

export const PrimaryLayout = ({
  children,
  header,
  showSideNav,
}: {
  children: React.ReactNode;
  header: React.FC;
  showSideNav: boolean;
}) => {
  const { currentUser } = getCurrentUser();
  const isStateUser = currentUser.person.personType === "demos-state-user";

  return (
    <ToastProvider>
      <DialogProvider>
        <div className="h-screen flex flex-col">
          <Header headerLower={header} />
          <div className="flex flex-1 overflow-hidden bg-gray-primary-layout min-h-0">
            {showSideNav && !isStateUser && <SideNav />}
            <div className="relative flex-1 overflow-auto min-h-0 flex flex-col">
              <main className="p-[16px] flex-1">{children}</main>
            </div>
          </div>
          <Footer />
        </div>
      </DialogProvider>
      <ToastContainer />
    </ToastProvider>
  );
};
