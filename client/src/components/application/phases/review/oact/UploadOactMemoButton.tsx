import React from "react";
import { SecondaryButton } from "components/button";

export const UploadOactMemoButton = ({ isReadonly }: { isReadonly: boolean }) => (
  <SecondaryButton size="large" name="oact-upload-memo-button" disabled={isReadonly}>
    Upload Memo
  </SecondaryButton>
);
