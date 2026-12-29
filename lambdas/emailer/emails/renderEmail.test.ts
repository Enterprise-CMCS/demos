import { describe, expect, it } from "vitest";

import { renderEmail } from "./renderEmail";

const deliverableInput = {
  recipients: {
    to: [],
    bcc: ["cms.owner@example.com"],
  },
  demonstration: {
    id: "demonstration-1",
    name: "Medicaid Demonstration",
    stateName: "Maryland",
  },
  deliverable: {
    id: "deliverable-1",
    name: "Quarterly Budget Report",
    deliverableTypeId: "Close Out Report",
    dueDate: "2026-06-01T12:00:00.000Z",
    extensionDecision: "Approved" as const,
    previousDueDate: "2026-05-01T12:00:00.000Z",
    requestedDueDate: "2026-07-01T12:00:00.000Z",
    statusId: "Upcoming",
  },
};

const multipleDeliverablesInput = {
  recipients: deliverableInput.recipients,
  demonstration: deliverableInput.demonstration,
  deliverables: [
    deliverableInput.deliverable,
    {
      ...deliverableInput.deliverable,
      id: "deliverable-2",
      name: "DY1Q2 Quarterly Budget Report",
      dueDate: "2026-09-01T12:00:00.000Z",
    },
  ],
};

const demonstrationDetails = {
  Demonstration: "Medicaid Demonstration",
  State: "Maryland",
};

const deliverableDetails = {
  ...demonstrationDetails,
  "Deliverable type": "Close Out Report",
  Deliverable: "Quarterly Budget Report",
  "Current due date": "2026-06-01",
};

const templateCases = [
  {
    emailType: "Deliverable Created",
    input: deliverableInput,
    subject: "CMS DEMOS Deliverable: Deliverable Created",
    expectedDetails: { ...deliverableDetails, Action: "Deliverable Created" },
    expectedText: [
      "You have been assigned a new Close Out Report deliverable",
      "Action: Deliverable Created",
    ],
  },
  {
    emailType: "Deliverable Due Date Updated",
    input: deliverableInput,
    subject: "CMS DEMOS Deliverable: Deliverable Due Date Updated",
    expectedDetails: {
      ...deliverableDetails,
      Action: "Deliverable Due Date Updated",
      "Previous due date": "2026-05-01",
    },
    expectedText: [
      "A Close Out Report deliverable has a new due date",
      "Previous due date: 2026-05-01",
    ],
  },
  {
    emailType: "Deliverable Submitted",
    input: deliverableInput,
    subject: "CMS DEMOS Deliverable: Deliverable Submitted",
    expectedDetails: { ...deliverableDetails, Action: "Deliverable Submitted" },
    expectedText: [
      "A Close Out Report deliverable has been submitted",
      "Action: Deliverable Submitted",
    ],
  },
  {
    emailType: "Deliverable Accepted",
    input: deliverableInput,
    subject: "CMS DEMOS Deliverable: Accepted",
    expectedDetails: { ...deliverableDetails, Action: "Accepted" },
    expectedText: ["CMS has Accepted a Close Out Report deliverable", "Action: Accepted"],
  },
  {
    emailType: "Deliverable Approved",
    input: deliverableInput,
    subject: "CMS DEMOS Deliverable: Approved",
    expectedDetails: { ...deliverableDetails, Action: "Approved" },
    expectedText: ["CMS has Approved a Close Out Report deliverable", "Action: Approved"],
  },
  {
    emailType: "Deliverable Received and Filed",
    input: deliverableInput,
    subject: "CMS DEMOS Deliverable: Received and Filed",
    expectedDetails: { ...deliverableDetails, Action: "Received and Filed" },
    expectedText: [
      "CMS has Received and Filed a Close Out Report deliverable",
      "Action: Received and Filed",
    ],
  },
  {
    emailType: "Extension Requested",
    input: deliverableInput,
    subject: "CMS DEMOS Deliverable: Extension Requested",
    expectedDetails: {
      ...deliverableDetails,
      Action: "Extension Requested",
      "Requested due date": "2026-07-01",
    },
    expectedText: [
      "A state user has requested an extension for a Close Out Report deliverable",
      "Requested due date: 2026-07-01",
    ],
  },
  {
    emailType: "Extension Decision Made",
    input: deliverableInput,
    subject: "CMS DEMOS Deliverable: Extension Decision Made",
    expectedDetails: {
      ...deliverableDetails,
      Action: "Extension Decision Made",
      "Previous due date": "2026-05-01",
    },
    expectedText: [
      "CMS has Approved an extension request for your Close Out Report deliverable",
      "Previous due date: 2026-05-01",
    ],
  },
  {
    emailType: "Resubmission Requested",
    input: deliverableInput,
    subject: "CMS DEMOS Deliverable: Resubmission Requested",
    expectedDetails: {
      ...deliverableDetails,
      Action: "Resubmission Requested",
      "Previous due date": "2026-05-01",
    },
    expectedText: [
      "CMS has requested a resubmission for a Close Out Report deliverable",
      "Previous due date: 2026-05-01",
    ],
  },
  {
    emailType: "Deliverable Comment",
    input: deliverableInput,
    subject: "CMS DEMOS Deliverable: New Comment",
    expectedDetails: { ...demonstrationDetails, Deliverable: "Quarterly Budget Report" },
    expectedText: [
      "A new comment has been added to a Close Out Report deliverable",
      "Demonstration: Medicaid Demonstration",
      "Deliverable: Quarterly Budget Report",
      "View this deliverable and the full comment thread in the DEMOS system:",
    ],
  },
  {
    emailType: "Multiple Deliverables Created",
    input: multipleDeliverablesInput,
    subject: "CMS DEMOS Deliverables: Multiple Deliverables Created",
    expectedDetails: {
      ...demonstrationDetails,
      "Deliverable type": "Close Out Report",
      Deliverables: "Quarterly Budget Report, DY1Q2 Quarterly Budget Report",
      Action: "Multiple Deliverables Created",
    },
    expectedText: [
      "You have been assigned new Close Out Report deliverables",
      "https://localhost:3000/deliverables/deliverable-1 due on 2026-06-01",
      "https://localhost:3000/deliverables/deliverable-2 due on 2026-09-01",
      "Deliverables: Quarterly Budget Report, DY1Q2 Quarterly Budget Report",
    ],
  },
];

const singleDeliverableEmailTypes = templateCases
  .map(({ emailType }) => emailType)
  .filter((emailType) => emailType !== "Multiple Deliverables Created");

function cleanHtml(html: string): string {
  return html.replaceAll("<!-- -->", "");
}

describe("renderEmail", () => {
  it.each(templateCases)(
    "renders bold detail labels for $emailType",
    async ({ emailType, expectedDetails, input }) => {
      const payload = await renderEmail(emailType, input);

      for (const [label, value] of Object.entries(expectedDetails)) {
        expect(cleanHtml(payload.html)).toContain(`<strong>${label}:</strong> ${value}`);
        expect(payload.text).toContain(`${label}: ${value}`);
      }
    }
  );

  it.each([
    {
      emailType: "Deliverable Due Date Reminder",
      input: { ...deliverableInput, reminderStage: "Five Days Prior" },
      expectedDetails: {
        ...demonstrationDetails,
        "Deliverable type": "Close Out Report",
        Deliverable: "Quarterly Budget Report",
        Reminder: "due in 5 days",
        "Due date": "2026-06-01",
        Status: "Upcoming",
      },
    },
    {
      emailType: "Demonstration Expiration Date Reminder",
      input: {
        recipients: deliverableInput.recipients,
        demonstration: {
          ...deliverableInput.demonstration,
          expirationDate: "2026-06-01T12:00:00.000Z",
        },
        reminderStage: "Thirty Days Prior",
        isStateUser: false,
      },
      expectedDetails: {
        ...demonstrationDetails,
        "Days Until Expiration": "30",
        "Expiration Date": "2026-06-01",
      },
    },
  ])("renders bold detail labels for $emailType", async ({ emailType, expectedDetails, input }) => {
    const payload = await renderEmail(emailType, input);

    for (const [label, value] of Object.entries(expectedDetails)) {
      expect(cleanHtml(payload.html)).toContain(`<strong>${label}:</strong> ${value}`);
      expect(payload.text).toContain(`${label}: ${value}`);
    }
  });

  it.each([
    [true, "discuss a renewal or other actions"],
    [false, "View this demonstration and any renewal details"],
  ])(
    "uses renewal terminology in expiration reminders for state user %s",
    async (isStateUser, text) => {
      const payload = await renderEmail("Demonstration Expiration Date Reminder", {
        recipients: deliverableInput.recipients,
        demonstration: {
          ...deliverableInput.demonstration,
          expirationDate: "2026-06-01T12:00:00.000Z",
        },
        reminderStage: "Thirty Days Prior",
        isStateUser,
      });
      expect(payload.text).toContain(text);
    }
  );

  it.each(["Demonstration", "Amendment", "Extension", "Renewal"])(
    "renders bold expected approval reminder labels for %s",
    async (applicationTypeId) => {
      const isDemonstration = applicationTypeId === "Demonstration";
      const payload = await renderEmail("Application Expected Approval Date Reminder", {
        recipients: deliverableInput.recipients,
        application: {
          id: "application-1",
          applicationTypeId,
          name: isDemonstration ? "Medicaid Demonstration" : "Test Application",
          stateName: "Maryland",
          parentDemonstrationId: "demonstration-1",
          parentDemonstrationName: "Medicaid Demonstration",
          expectedApprovalDate: "2026-06-01T12:00:00.000Z",
        },
      });
      const expectedDetails = {
        ...demonstrationDetails,
        "Days Until Expected Approval": "7",
        "Expected approval date": "2026-06-01",
        "Application Type": applicationTypeId === "Extension" ? "Renewal" : applicationTypeId,
        ...(!isDemonstration ? { "Application Title": "Test Application" } : {}),
      };

      for (const [label, value] of Object.entries(expectedDetails)) {
        expect(cleanHtml(payload.html)).toContain(`<strong>${label}:</strong> ${value}`);
        expect(payload.text).toContain(`${label}: ${value}`);
      }
      if (isDemonstration) {
        expect(payload.html).not.toContain("Application Title:");
        expect(payload.text).not.toContain("Application Title:");
      } else {
        expect(payload.html).toContain(
          `${applicationTypeId === "Amendment" ? "amendment" : "renewal"}=application-1`
        );
      }
    }
  );

  it("renders every registered template", async () => {
    for (const { emailType, expectedText, input, subject } of templateCases) {
      const payload = await renderEmail(emailType, input);

      expect(payload.to).toEqual([]);
      expect(payload.bcc).toEqual(["cms.owner@example.com"]);
      expect(payload.subject).toBe(subject);
      expect(payload.text).toContain("Medicaid Demonstration");
      expect(payload.text).toContain("State: Maryland");
      expect(cleanHtml(payload.html)).toContain("Medicaid Demonstration");
      expect(cleanHtml(payload.html)).toContain("Maryland");
      for (const text of expectedText) {
        expect(payload.text).toContain(text);
      }
      if (emailType === "Deliverable Comment") {
        expect(cleanHtml(payload.html)).toContain(
          "A new comment has been added to a Close Out Report deliverable"
        );
        for (const label of ["Deliverable type:", "Action:", "Current due date:"]) {
          expect(payload.text).not.toContain(label);
          expect(payload.html).not.toContain(label);
        }
      }
    }
  });

  it("requires multiple deliverables for the grouped template", async () => {
    await expect(
      renderEmail("Multiple Deliverables Created", {
        ...multipleDeliverablesInput,
        deliverables: [deliverableInput.deliverable],
      })
    ).rejects.toThrow("Multiple Deliverables Created email requires at least two deliverables.");
  });

  it("reports missing template-specific values", async () => {
    await expect(
      renderEmail("Deliverable Due Date Updated", {
        ...deliverableInput,
        deliverable: {
          ...deliverableInput.deliverable,
          previousDueDate: undefined,
        },
      })
    ).rejects.toThrow(
      "Missing value for deliverable.previousDueDate while rendering Deliverable Due Date Updated.data"
    );

    await expect(
      renderEmail("Extension Requested", {
        ...deliverableInput,
        deliverable: {
          ...deliverableInput.deliverable,
          requestedDueDate: undefined,
        },
      })
    ).rejects.toThrow(
      "Missing value for deliverable.requestedDueDate while rendering Extension Requested.data"
    );

    await expect(
      renderEmail("Extension Decision Made", {
        ...deliverableInput,
        deliverable: {
          ...deliverableInput.deliverable,
          extensionDecision: undefined,
        },
      })
    ).rejects.toThrow(
      "Missing value for deliverable.extensionDecision while rendering Extension Decision Made.data"
    );

    await expect(
      renderEmail("Resubmission Requested", {
        ...deliverableInput,
        deliverable: {
          ...deliverableInput.deliverable,
          previousDueDate: undefined,
        },
      })
    ).rejects.toThrow(
      "Missing value for deliverable.previousDueDate while rendering Resubmission Requested.data"
    );
  });

  it("reports unknown templates", async () => {
    await expect(renderEmail("Unknown Email", deliverableInput)).rejects.toThrow(
      "Unsupported email type: Unknown Email"
    );
  });

  it("reports invalid recipient data", async () => {
    await expect(
      renderEmail("Deliverable Created", {
        ...deliverableInput,
        recipients: undefined,
      })
    ).rejects.toThrow("Missing value for recipients while rendering Deliverable Created.data");

    await expect(
      renderEmail("Deliverable Created", {
        ...deliverableInput,
        recipients: {
          to: [{ address: "cms.owner@example.com" }],
        },
      })
    ).rejects.toThrow("Invalid to email recipient at index 0: name is required.");
  });

  it("reports invalid deliverable payload shapes", async () => {
    await expect(
      renderEmail("Deliverable Created", {
        ...deliverableInput,
        demonstration: "not-an-object",
      })
    ).rejects.toThrow(
      "Invalid value for demonstration while rendering Deliverable Created.data: expected an object."
    );

    await expect(
      renderEmail("Deliverable Created", {
        ...deliverableInput,
        deliverable: {
          ...deliverableInput.deliverable,
          name: 42,
        },
      })
    ).rejects.toThrow(
      "Invalid value for deliverable.name while rendering Deliverable Created.data: expected a string."
    );

    await expect(
      renderEmail("Extension Decision Made", {
        ...deliverableInput,
        deliverable: {
          ...deliverableInput.deliverable,
          extensionDecision: "Maybe",
        },
      })
    ).rejects.toThrow(
      "Invalid value for deliverable.extensionDecision while rendering Extension Decision Made.data: expected Approved or Denied."
    );
  });

  it("all single-deliverable templates validate their common fields", async () => {
    for (const emailType of singleDeliverableEmailTypes) {
      await expect(
        renderEmail(emailType, {
          ...deliverableInput,
          deliverable: {
            ...deliverableInput.deliverable,
            name: undefined,
          },
        })
      ).rejects.toThrow(`Missing value for deliverable.name while rendering ${emailType}.data`);
    }
  });

  it("preserves an empty recipient list for the handler to skip", async () => {
    const email = await renderEmail("Deliverable Created", {
      ...deliverableInput,
      recipients: {
        to: [],
        bcc: [],
      },
    });

    expect(email).toEqual(expect.objectContaining({ to: [], bcc: [] }));
  });
});
