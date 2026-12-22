import React from "react";
import { ReviewPhaseFormData } from "components/application/phases/review/ReviewPhase";
import { DatePicker } from "components/input/date/DatePicker";
import { CompletableSection } from "layout/completableSection";

type OactReviewSectionFormData = {
  dates: Pick<ReviewPhaseFormData["dates"], "OACT Certification Date">;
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
  return (
    <CompletableSection title="OACT Review" isComplete={isComplete}>
      <p className="text-sm text-text-placeholder mt-1 mb-2">
        Review OACT certification assignment and status.
      </p>
      <div className="grid grid-cols-4 gap-8 text-sm text-text-placeholder">
        <div className="flex flex-col">
          <DatePicker
            label="OACT Certification Date"
            name="datepicker-oact-certification-date"
            value={sectionFormData.dates["OACT Certification Date"]}
            isRequired={isRequired}
            onChange={(val) =>
              setSectionFormData({
                ...sectionFormData,
                dates: {
                  ...sectionFormData.dates,
                  "OACT Certification Date": val,
                },
              })
            }
            isDisabled={isReadonly}
          />
        </div>
      </div>
    </CompletableSection>
  );
};
