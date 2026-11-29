import api from "@/utils/api";
import type { components } from "@shared/contracts.generated";
export { organizationRoles } from "@shared/contracts.generated";
export type Role = components["schemas"]["OrganizationRole"];
export type Organization = components["schemas"]["OrganizationOverview"];
export type Member = components["schemas"]["OrganizationMember"];
export type Invitation = {
  token: string;
  email?: string;
  role: Role;
  expires_at: string;
  is_available: boolean;
  is_reusable?: boolean;
  usage_count: number;
};
const orgPath = (name: string) => `/org/${encodeURIComponent(name)}`;
export const organizations = {
  list: async (search: string, signal?: AbortSignal): Promise<Organization[]> =>
    (await api.get("/org", { params: { search }, signal })).data.organizations,
  get: async (name: string): Promise<Organization> =>
    (await api.get(`/api/organizations/${encodeURIComponent(name)}/overview`))
      .data,
  members: async (name: string): Promise<Member[]> =>
    (await api.get(`/api/organizations/${encodeURIComponent(name)}/members`))
      .data,
  create: (body: components["schemas"]["CreateOrganizationPayload"]) =>
    api.post("/org/create", body),
  add: (name: string, username: string, role: Role) =>
    api.post(`${orgPath(name)}/members`, { username, role }),
  role: (name: string, username: string, role: Role) =>
    api.put(`${orgPath(name)}/members/${encodeURIComponent(username)}`, {
      role,
    }),
  remove: (name: string, username: string) =>
    api.delete(`${orgPath(name)}/members/${encodeURIComponent(username)}`),
  leave: (name: string) => api.post(`${orgPath(name)}/leave`),
  delete: (name: string) => api.delete(orgPath(name)),
  profile: (
    name: string,
    body: components["schemas"]["UpdateOrganizationSettingsRequest"],
  ) => api.put(`/api/organizations/${encodeURIComponent(name)}/settings`, body),
  avatar: (name: string, file: File) => {
    const body = new FormData();
    body.append("file", file);
    return api.post(
      `/api/organizations/${encodeURIComponent(name)}/avatar`,
      body,
    );
  },
  invites: async (name: string): Promise<Invitation[]> =>
    (await api.get(`/api/invitations/org/${encodeURIComponent(name)}/list`))
      .data.invitations,
  invite: (
    name: string,
    body: components["schemas"]["CreateOrgInvitationRequest"],
  ) =>
    api.post(`/api/invitations/org/${encodeURIComponent(name)}/create`, body),
  revoke: (token: string) =>
    api.delete(`/api/invitations/${encodeURIComponent(token)}`),
};
export function message(error: unknown): string {
  const e = error as {
    response?: { data?: { error?: string; detail?: unknown } };
    message?: string;
  };
  const detail = e.response?.data?.detail;
  return (
    e.response?.data?.error ||
    (typeof detail === "string"
      ? detail
      : (detail as { error?: string })?.error) ||
    e.message ||
    "请求失败，请重试"
  );
}
export const roleLabel: Record<Role, string> = {
  no_access: "无私有访问",
  read: "只读",
  contributor: "贡献者",
  write: "写入",
  admin: "管理员",
};
