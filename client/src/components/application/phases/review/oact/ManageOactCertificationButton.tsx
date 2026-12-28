import React from "react";
import { Button } from "components/button";

export const ManageOactCertificationButton = ({ isReadonly }: { isReadonly: boolean }) => (
  <Button size="large" name="oact-manage-certification-button" disabled={isReadonly}>
    Manage Certification
  </Button>
);
