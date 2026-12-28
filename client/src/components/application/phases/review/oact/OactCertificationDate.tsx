import { DatePicker } from "components/input/date/DatePicker";
import React from "react";

export const OactCertificationDate = ({
  certificationDate,
  setCertificationDate,
  isRequired,
  isReadonly,
}: {
  certificationDate: string;
  setCertificationDate: (date: string) => void;
  isRequired: boolean;
  isReadonly: boolean;
}) => {
  return (
    <DatePicker
      label="OACT Certification Date"
      name="datepicker-oact-certification-date"
      value={certificationDate}
      isRequired={isRequired}
      onChange={setCertificationDate}
      isDisabled={isReadonly}
    />
  );
};
