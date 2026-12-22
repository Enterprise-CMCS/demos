import React from "react";
import { ReviewPhaseFormData } from "components/application/phases/review/ReviewPhase";
import { DatePicker } from "components/input/date/DatePicker";
import { Textarea } from "components/input";
import { CompletableSection } from "layout/completableSection";
import { addDays, format, parseISO } from "date-fns";
import { CMS_OSORA_CLEARANCE_DATE_TYPES } from "demos-server-constants";

type CmsOsoraClearanceSectionFormData = {
  dates: Pick<ReviewPhaseFormData["dates"], (typeof CMS_OSORA_CLEARANCE_DATE_TYPES)[number]>;
  notes: Pick<ReviewPhaseFormData["notes"], "CMS (OSORA) Clearance">;
};

export const CmsOsoraClearanceSection = ({
  sectionFormData,
  setSectionFormData,
  isComplete,
  isReadonly,
  hideNotes = false,
}: {
  sectionFormData: CmsOsoraClearanceSectionFormData;
  setSectionFormData: (data: CmsOsoraClearanceSectionFormData) => void;
  isComplete: boolean;
  isReadonly: boolean;
  hideNotes?: boolean;
}) => {
  return (
    <CompletableSection title="CMS (OSORA) Clearance" isComplete={isComplete}>
      <p className="text-sm text-text-placeholder mt-1 mb-2">
        Demonstrations with the highest Scrutiny require a signature from the Office of the
        Administrator for full federal clearance through OSORA.
      </p>
      <div className="grid grid-cols-4 gap-8 text-sm text-text-placeholder">
        <div className="flex flex-col">
          <DatePicker
            label="Submit Approval Package to OSORA"
            name="datepicker-submit-approval-package-to-osora"
            value={sectionFormData.dates["Submit Approval Package to OSORA"]}
            isRequired
            onChange={(val) => {
              // if there isnt a clearance end date, set it to two weeks after the submission date
              let cmsOsoraClearanceEndDate = sectionFormData.dates["CMS (OSORA) Clearance End"];
              if (val && !cmsOsoraClearanceEndDate) {
                const newDate = addDays(parseISO(val), 14);
                cmsOsoraClearanceEndDate = format(newDate, "yyyy-MM-dd");
              }
              setSectionFormData({
                ...sectionFormData,
                dates: {
                  ...sectionFormData.dates,
                  "CMS (OSORA) Clearance End": cmsOsoraClearanceEndDate,
                  "Submit Approval Package to OSORA": val,
                },
              });
            }}
            isDisabled={isReadonly}
          />
        </div>
        <div className="flex flex-col">
          <DatePicker
            label="OSORA R1 Comments Due"
            name="datepicker-osora-r1-comments-due-date"
            value={sectionFormData.dates["OSORA R1 Comments Due"]}
            isRequired
            onChange={(val) =>
              setSectionFormData({
                ...sectionFormData,
                dates: {
                  ...sectionFormData.dates,
                  "OSORA R1 Comments Due": val,
                },
              })
            }
            isDisabled={isReadonly}
          />
        </div>
        <div className="flex flex-col">
          <DatePicker
            label="OSORA R2 Comments Due"
            name="datepicker-osora-r2-comments-due-date"
            value={sectionFormData.dates["OSORA R2 Comments Due"]}
            isRequired
            onChange={(val) =>
              setSectionFormData({
                ...sectionFormData,
                dates: {
                  ...sectionFormData.dates,
                  "OSORA R2 Comments Due": val,
                },
              })
            }
            isDisabled={isReadonly}
          />
        </div>
        <div className="flex flex-col">
          <DatePicker
            label="CMS (OSORA) Clearance End"
            name="datepicker-cms-osora-clearance-end-date"
            value={sectionFormData.dates["CMS (OSORA) Clearance End"]}
            isRequired
            onChange={(val) =>
              setSectionFormData({
                ...sectionFormData,
                dates: {
                  ...sectionFormData.dates,
                  "CMS (OSORA) Clearance End": val,
                },
              })
            }
            isDisabled={isReadonly}
          />
        </div>
        {!hideNotes && (
          <div className="col-span-2 flex flex-col">
            <Textarea
              name="input-cms-osora-notes"
              label="Notes"
              placeholder="Enter notes..."
              value={sectionFormData.notes["CMS (OSORA) Clearance"] || ""}
              onChange={(val) =>
                setSectionFormData({
                  ...sectionFormData,
                  notes: {
                    ...sectionFormData.notes,
                    "CMS (OSORA) Clearance": val,
                  },
                })
              }
              isDisabled={isReadonly}
            />
          </div>
        )}
      </div>
    </CompletableSection>
  );
};
