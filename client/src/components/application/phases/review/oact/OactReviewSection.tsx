import React from "react";
import { CompletableSection } from "layout/completableSection";
import { OactCertificationDate } from "./OactCertificationDate";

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
      <div className="grid grid-cols-4 gap-8 text-sm text-text-placeholder">
        <div className="flex flex-col">
          <OactCertificationDate
            certificationDate={sectionFormData.dates["OACT Certification Date"] ?? ""}
            setCertificationDate={setOactCertificationDate}
            isRequired={isRequired}
            isReadonly={isReadonly}
          />
        </div>
      </div>
    </CompletableSection>
  );
};
