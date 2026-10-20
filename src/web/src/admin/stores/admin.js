import { createStore } from "@shared/state";
import { cell, derived } from "@shared/state";
import { verifyAdminToken } from "@admin/utils/api";

/**
 * Admin store - manages admin token in memory only (no persistence)
 */
export const useAdminStore = createStore("admin", () => {
  // State - token is kept in memory only, not persisted
  const token = cell("");
  const isAuthenticated = cell(false);

  // Computed
  const hasToken = derived(() => !!token.value);

  // Actions
  async function login(adminToken) {
    // Verify token is valid before storing
    try {
      const valid = await verifyAdminToken(adminToken);
      if (valid) {
        token.value = adminToken;
        isAuthenticated.value = true;
        return true;
      } else {
        token.value = "";
        isAuthenticated.value = false;
        return false;
      }
    } catch (error) {
      token.value = "";
      isAuthenticated.value = false;
      throw error;
    }
  }
  function logout() {
    token.value = "";
    isAuthenticated.value = false;
  }
  return {
    token,
    isAuthenticated,
    hasToken,
    login,
    logout,
  };
});
