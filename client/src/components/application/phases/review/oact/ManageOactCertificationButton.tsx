import React from "react";
import { Button } from "components/button";

export const ManageOactCertificationButton = ({ isReadonly }: { isReadonly: boolean }) => (
  <Button name="oact-manage-certification-button" disabled={isReadonly}>
    Manage Certification
  </Button>
);
