import { describe, expect, it, vi } from "vitest";
import { selectManyDemonstrations } from "../../demonstration/queries/selectManyDemonstrations";
import { selectManyAmendments } from "../../amendment/queries/selectManyAmendments";
import { selectManyExtensions } from "../../extension/queries/selectManyExtensions";
import { getManyApplications } from "./getManyApplications";

vi.mock("../../demonstration/queries/selectManyDemonstrations", () => ({
  selectManyDemonstrations: vi.fn()
}));
vi.mock("../../amendment/queries/selectManyAmendments", () => ({
  selectManyAmendments: vi.fn()
}));
vi.mock("../../extension/queries/selectManyExtensions", () => ({
  selectManyExtensions: vi.fn()
}));

describe("getManyApplications", () => {
  it.each([
    ["Demonstration", selectManyDemonstrations],
    ["Amendment", selectManyAmendments],
    ["Extension", selectManyExtensions]
  ] as const)("delegates %s queries with the provided transaction", async (type, select) => {
    const transaction = {};
    const records = [{ id: "1" }];
    vi.mocked(select).mockResolvedValueOnce(records as never);
    expect(await getManyApplications(type, transaction as never)).toBe(records);
    expect(select).toHaveBeenCalledWith({}, transaction);
  });
});
