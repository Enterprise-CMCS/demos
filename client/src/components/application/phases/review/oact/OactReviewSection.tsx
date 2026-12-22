import React from "react";
import { CompletableSection } from "layout/completableSection";
import { OactCertificationDate } from "./OactCertificationDate";
import { OactAssigneePicker } from "./OactAssigneePicker";
import { ManageOactCertificationButton } from "./ManageOactCertificationButton";

type OactReviewSectionFormData = {
  dates: { "OACT Certification Date"?: string };
};

export const OactReviewSection = ({
  sectionFormData,
  setSectionFormData,
  isComplete,
  isRequired,
  isReadonly,
}: {
  sectionFormData: OactReviewSectionFormData;
  setSectionFormData: (data: OactReviewSectionFormData) => void;
  isComplete: boolean;
  isRequired: boolean;
  isReadonly: boolean;
}) => {
  const setOactCertificationDate = (date: string) =>
    setSectionFormData({
      ...sectionFormData,
      dates: { ...sectionFormData.dates, "OACT Certification Date": date },
    });

  return (
    <CompletableSection title="OACT Review" isComplete={isComplete}>
      <p className="text-sm text-text-placeholder mt-1 mb-2">
        Review OACT certification assignment and status.
      </p>
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          <OactAssigneePicker isReadonly={isReadonly} />
          <div>
            <OactCertificationDate
              certificationDate={sectionFormData.dates["OACT Certification Date"] ?? ""}
              setCertificationDate={setOactCertificationDate}
              isRequired={isRequired}
              isReadonly={isReadonly}
            />
          </div>
        </div>
        <div className="w-fit self-end">
          <ManageOactCertificationButton isReadonly={isReadonly} />
        </div>
      </div>
    </CompletableSection>
  );
};
