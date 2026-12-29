import React from "react";
import { CompletableSection } from "layout/completableSection";
import { ReviewPhaseFormData } from "components/application/phases/review/ReviewPhase";
import { OactCertificationDate } from "./OactCertificationDate";
import { OactAssigneePicker } from "./OactAssigneePicker";
import { ManageOactCertificationButton } from "./ManageOactCertificationButton";
import { UploadOactMemoButton } from "./UploadOactMemoButton";

type OactFormData = {
  dates: Pick<ReviewPhaseFormData["dates"], "OACT Certification Date">;
};

const SECTION_MAIN_MESSAGE = "Complete the assignment and certification steps below.";
const STEP_ONE_MESSAGE = "Select an OACT Lead and lcick Assign to notify them of their assignment.";
const STEP_TWO_MESSAGE = "Upload the OACT Certification Memo and enter the certification date.s";

const AssignOactLeadStep = ({
  isReadonly,
  isRequired,
}: {
  isReadonly: boolean;
  isRequired: boolean;
}) => (
  <div>
    <span className="font-bold text-l">STEP 1 - ASSIGN OACT LEAD</span>
    <p className="text-sm text-text-placeholder mt-1 mb-2">{STEP_ONE_MESSAGE}</p>
    <OactAssigneePicker isReadonly={isReadonly} isRequired={isRequired} />
  </div>
);

const CertifyOactStep = ({
  sectionFormData,
  setSectionFormData,
  isReadonly,
  isRequired,
}: {
  sectionFormData: OactFormData;
  setSectionFormData: (data: OactFormData) => void;
  isReadonly: boolean;
  isRequired: boolean;
}) => (
  <div>
    <span className="font-bold">STEP 2 - CERTIFY OACT REVIEW</span>
    <p className="text-sm text-text-placeholder mt-1 mb-2">{STEP_TWO_MESSAGE}</p>
    <div className="flex flex-col gap-2">
      <div>
        <UploadOactMemoButton isReadonly={isReadonly} />
      </div>
      <OactCertificationDate
        certificationDate={sectionFormData.dates["OACT Certification Date"] ?? ""}
        setCertificationDate={(date) =>
          setSectionFormData({
            ...sectionFormData,
            dates: { ...sectionFormData.dates, "OACT Certification Date": date },
          })
        }
        isRequired={isRequired}
        isReadonly={isReadonly}
      />
    </div>
  </div>
);

export const OactReviewSection = ({
  sectionFormData,
  setSectionFormData,
  isComplete,
  isReadonly,
  isRequired,
}: {
  sectionFormData: OactFormData;
  setSectionFormData: (data: OactFormData) => void;
  isComplete: boolean;
  isReadonly: boolean;
  isRequired: boolean;
}) => {
  return (
    <CompletableSection title="OACT Review" isComplete={isComplete}>
      <p className="text-sm text-text-placeholder mt-1 mb-2">{SECTION_MAIN_MESSAGE}</p>
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2 divide-x-2 divide divide-border-rules">
          <AssignOactLeadStep isReadonly={isReadonly} isRequired={isRequired} />
          <CertifyOactStep
            sectionFormData={sectionFormData}
            setSectionFormData={setSectionFormData}
            isReadonly={isReadonly}
            isRequired={isRequired}
          />
        </div>
        <div className="self-end">
          <ManageOactCertificationButton isReadonly={isReadonly} />
        </div>
      </div>
    </CompletableSection>
  );
};
