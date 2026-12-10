import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildContextUserFromClaims } from "./auth";
import type { AuthorizationClaims, ContextUser } from "./auth";
import { buildContext } from "./context";

vi.mock("./auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./auth")>()),
  buildContextUserFromClaims: vi.fn(),
}));

const claims: AuthorizationClaims = {
  sub: "sub-123",
  email: "user@example.com",
  role: "demos-admin",
  givenName: "Test",
  familyName: "User",
  externalUserId: "external-123",
  authTime: new Date(1779211277000),
};

const user: ContextUser = {
  id: "user-123",
  cognitoSubject: claims.sub,
  personTypeId: "demos-admin",
  permissions: [],
};

describe("buildContext", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("builds the user and creates fresh loaders for each request", async () => {
    vi.mocked(buildContextUserFromClaims).mockResolvedValue(user);

    const first = await buildContext(claims);
    const second = await buildContext(claims);

    expect(buildContextUserFromClaims).toHaveBeenCalledTimes(2);
    expect(buildContextUserFromClaims).toHaveBeenCalledWith(claims);
    expect(first.user).toBe(user);
    expect(second.user).toBe(user);
    expect(first.loaders).not.toBe(second.loaders);
    expect(first.loaders.demonstrationById).not.toBe(second.loaders.demonstrationById);
    expect(first.dataSources.amendment).not.toBe(second.dataSources.amendment);
  });

  it("propagates errors while building the user", async () => {
    const error = new Error("Unable to build user");
    vi.mocked(buildContextUserFromClaims).mockRejectedValue(error);

    await expect(buildContext(claims)).rejects.toBe(error);
  });
});
