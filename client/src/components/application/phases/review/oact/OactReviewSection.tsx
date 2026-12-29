import React from "react";
import { CompletableSection } from "layout/completableSection";
import { OactCertificationDate } from "./OactCertificationDate";
import { OactAssigneePicker } from "./OactAssigneePicker";
import { ManageOactCertificationButton } from "./ManageOactCertificationButton";
import { UploadOactMemoButton } from "./UploadOactMemoButton";

const SECTION_MAIN_MESSAGE = "Complete the assignment and certification steps below.";
const STEP_ONE_MESSAGE = "Select an OACT Lead and lcick Assign to notify them of their assignment.";
const STEP_TWO_MESSAGE = "Upload the OACT Certification Memo and enter the certification date.s";

const AssignOactLeadStep = ({ isReadonly }: { isReadonly: boolean }) => (
  <div className="border-border-rules br-2 pr-2">
    <span className="font-bold text-l">STEP 1 - ASSIGN OACT LEAD</span>
    <p className="text-sm text-text-placeholder mt-1 mb-2">{STEP_ONE_MESSAGE}</p>
    <OactAssigneePicker isReadonly={isReadonly} />
  </div>
);

const CertifyOactStep = ({ isReadonly }: { isReadonly: boolean }) => (
  <div>
    <span className="font-bold">STEP 2 - CERTIFY OACT REVIEW</span>
    <p className="text-sm text-text-placeholder mt-1 mb-2">{STEP_TWO_MESSAGE}</p>
    <UploadOactMemoButton isReadonly={isReadonly} />
    <OactCertificationDate
      certificationDate=""
      setCertificationDate={() => {}}
      isRequired={false}
      isReadonly={isReadonly}
    />
    <ManageOactCertificationButton isReadonly={isReadonly} />
  </div>
);

export const OactReviewSection = ({
  isComplete,
  isReadonly,
}: {
  isComplete: boolean;
  isReadonly: boolean;
}) => {
  return (
    <CompletableSection title="OACT Review" isComplete={isComplete}>
      <p className="text-sm text-text-placeholder mt-1 mb-2">{SECTION_MAIN_MESSAGE}</p>
      <div className="grid grid-cols-2 divide-x-2 divide divide-border-rules">
        <AssignOactLeadStep isReadonly={isReadonly} />
        <CertifyOactStep isReadonly={isReadonly} />
      </div>
    </CompletableSection>
  );
};
